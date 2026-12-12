import { createHash } from "node:crypto";
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import { changeCounties, changeRegions } from "../src/lib/change-areas";
import {
  ENGLAND,
  ENGLAND_AND_WALES,
  GREAT_BRITAIN,
  NORTHERN_IRELAND,
  SCOTLAND,
  UNITED_KINGDOM,
  WALES,
  allCouncils,
  countriesOf,
  getCouncil,
  getGroup,
  groupsContaining,
  groupsOfType,
  isWithin,
  membersOf,
  registryCounts,
  siteCode,
  siteMembersOf
} from "../src/lib/areas/registry";

const readJson = (p: string) => JSON.parse(fs.readFileSync(p, "utf8"));
const LOOKUPS = "data/geography/lookups";

describe("area registry: the council list", () => {
  it("holds the 361 councils of the United Kingdom, by country", () => {
    expect(allCouncils()).toHaveLength(361);
    expect(registryCounts.councils).toBe(361);
    expect(membersOf(ENGLAND)).toHaveLength(296);
    expect(membersOf(WALES)).toHaveLength(22);
    expect(membersOf(SCOTLAND)).toHaveLength(32);
    expect(membersOf(NORTHERN_IRELAND)).toHaveLength(11);
  });

  it("builds the unions from whole countries", () => {
    expect(membersOf(ENGLAND_AND_WALES)).toHaveLength(318);
    expect(membersOf(GREAT_BRITAIN)).toHaveLength(350);
    expect(membersOf(UNITED_KINGDOM)).toHaveLength(361);
    expect(countriesOf(GREAT_BRITAIN)).toEqual([ENGLAND, SCOTLAND, WALES]);
    expect(isWithin(ENGLAND, ENGLAND_AND_WALES)).toBe(true);
    expect(isWithin(GREAT_BRITAIN, ENGLAND_AND_WALES)).toBe(false);
  });

  it("holds every council this site publishes, under the code the site uses", () => {
    const site = Object.keys(readJson("src/data/live/ethnic-projections.json").areas).sort();
    expect(siteMembersOf(ENGLAND_AND_WALES).sort()).toEqual(site);
    // Barnsley and Sheffield: ONS has reissued the code, the site keeps the earlier one.
    expect(siteCode("E08000038")).toBe("E08000016");
    expect(getCouncil("E08000016")?.name).toBe("Barnsley");
    expect(getCouncil("E08000019")?.code).toBe("E08000039");
  });

  it("names every council as the held boundary file does", () => {
    const names = new Map<string, string>(
      readJson("data/geography/lad26-uk-bsc.geojson").features.map((f: any) => [f.properties.LAD26CD, f.properties.LAD26NM])
    );
    for (const c of allCouncils()) expect(c.name).toBe(names.get(c.code));
  });

  it("throws for a code it does not hold, so a typo cannot read as an empty area", () => {
    expect(() => membersOf("E99999999")).toThrow(/neither a council nor a larger area/);
  });
});

describe("area registry: held lookups", () => {
  it("each held lookup still matches the sha256 in its source record", () => {
    const keys = fs.readdirSync(LOOKUPS).filter((f) => f.endsWith(".source.json")).map((f) => f.replace(".source.json", ""));
    expect(keys.sort()).toEqual(["lad-to-combined-authority", "lad-to-country", "lad-to-county", "lad-to-police-force-area", "lad-to-region"]);
    for (const key of keys) {
      const source = readJson(`${LOOKUPS}/${key}.source.json`);
      const sha = createHash("sha256").update(fs.readFileSync(`${LOOKUPS}/${key}.json`)).digest("hex");
      expect(sha, key).toBe(source.sha256);
      expect(source.publisher).toBe("Office for National Statistics");
    }
  });

  it("the registry file is what the build script writes from the held lookups", () => {
    const registry = readJson("src/data/lookups/area-registry.json");
    for (const lookup of registry.sources.filter((s: any) => s.file.startsWith(LOOKUPS))) {
      expect(readJson(lookup.file.replace(".json", ".source.json")).sha256).toBe(lookup.sha256);
    }
  });
});

describe("area registry: larger areas", () => {
  it("counts each kind", () => {
    expect(groupsOfType("region")).toHaveLength(9);
    expect(groupsOfType("county")).toHaveLength(21);
    expect(groupsOfType("metropolitan-county")).toHaveLength(6);
    expect(groupsOfType("ceremonial-county")).toHaveLength(21);
    expect(groupsOfType("union")).toHaveLength(3);
    expect(groupsOfType("country")).toHaveLength(4);
  });

  it("puts every English council in exactly one region, and the regions make England", () => {
    const all = groupsOfType("region").flatMap((r) => r.members);
    expect(all).toHaveLength(296);
    expect(new Set(all).size).toBe(296);
    expect([...all].sort()).toEqual([...membersOf(ENGLAND)].sort());
  });

  it("agrees with the regions the site already publishes", () => {
    for (const region of changeRegions()) {
      const code = region.code === "W92000004" ? WALES : region.code;
      expect(siteMembersOf(code).sort(), region.name).toEqual([...region.members].sort());
    }
  });

  it("agrees with the county council areas the site already publishes", () => {
    const published = changeCounties();
    expect(published).toHaveLength(21);
    for (const county of published) {
      expect(getGroup(county.code)?.name).toBe(county.name);
      expect(siteMembersOf(county.code).sort(), county.name).toEqual([...county.members].sort());
    }
  });

  it("reads Lancashire three ways", () => {
    // The county council area: 12 districts.
    expect(membersOf("E10000017")).toHaveLength(12);
    // The ceremonial county: those 12 with Blackburn with Darwen and Blackpool.
    const ceremonial = getGroup("CER-E10000017")!;
    expect(ceremonial.basis).toBe("Lancashire, Blackburn and Blackpool");
    expect(ceremonial.members).toHaveLength(14);
    expect(ceremonial.members).toContain("E06000008");
    expect(ceremonial.members).toContain("E06000009");
    // The combined authority has the same 14 councils.
    const combined = groupsOfType("combined-authority").find((g) => g.name === "Lancashire")!;
    expect(combined.members).toEqual(ceremonial.members);
    // Burnley sits in all three, in the North West, in England.
    const kinds = groupsContaining("E07000117").map((g) => g.type);
    for (const kind of ["county", "ceremonial-county", "combined-authority", "region", "country", "police-force-area", "union"]) {
      expect(kinds).toContain(kind);
    }
  });

  it("builds each ceremonial county from the Lieutenancies Act entry, and no more", () => {
    const held = readJson("src/data/lookups/ceremonial-county-unitaries.json").counties;
    for (const group of groupsOfType("ceremonial-county")) {
      const county = getGroup(group.countyCouncilArea!)!;
      const unitaries = (held[county.code]?.unitaries ?? []).map((u: any) => u.code);
      expect([...group.members].sort()).toEqual([...county.members, ...unitaries].sort());
    }
  });

  it("gives every council in England and Wales one police force area, and none elsewhere", () => {
    for (const c of allCouncils()) {
      const inEw = c.country === ENGLAND || c.country === WALES;
      expect(Boolean(c.policeForceArea), c.name).toBe(inEw);
    }
    const all = groupsOfType("police-force-area").flatMap((g) => g.members);
    expect(new Set(all).size).toBe(318);
  });

  it("lists no council twice in any area", () => {
    for (const type of ["region", "county", "combined-authority", "police-force-area", "ceremonial-county", "union"] as const) {
      for (const g of groupsOfType(type)) expect(new Set(g.members).size, g.name).toBe(g.members.length);
    }
  });
});
