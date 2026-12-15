import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  METRO_INDEX_PATH,
  METRO_SOURCE,
  POLICE_INDEX_PATH,
  POLICE_SOURCE,
  alsoShownOn,
  ceremonialCounties,
  combinedAuthorities,
  groupedAreas,
  groupedHeadline,
  groupedTitle,
  metroEntries,
  metropolitanCounties,
  policeEntries,
  policeForceAreas
} from "../src/lib/grouped-areas";
import { getGroup, groupsOfType, siteMembersOf } from "../src/lib/areas/registry";
import { changeCounties, changeRegions } from "../src/lib/change-areas";
import { CHANGE_LATEST_YEAR, partsBetween, spanSentences, yearParts, yearSentences } from "../src/lib/population-change";
import { getIndexableSitePaths } from "../src/lib/site";
import { DASHES, LOADED_WORDS, RANKING_WORDS } from "../src/lib/map";

/**
 * Metropolitan counties and police force areas as sums of whole councils
 * (src/lib/grouped-areas.ts, register idea I1006). No published figure is typed here:
 * sums are checked member by member against population-change.json, against the council
 * rows of population-estimates.json (a different workbook and script), and for the
 * metropolitan counties against ONS's own MYE4 and MYE3 rows. The one page per set of
 * councils rule is pinned area by area, because it decides which pages exist.
 */
const read = (p: string) => JSON.parse(fs.readFileSync(path.resolve(p), "utf8"));
const change = read("src/data/live/population-change.json");
const estimates = read("src/data/live/population-estimates.json");
const years: number[] = change.years;
const KEYS = ["population", "births", "deaths", "internalIn", "internalOut", "internationalIn", "internationalOut", "other"] as const;
const sorted = (xs: string[]) => [...xs].sort();
const key = (xs: string[]) => sorted(xs).join();
const newAreas = () => [...metropolitanCounties(), ...policeForceAreas()];

describe("membership", () => {
  it("is ONS's December 2026 police force area lookup, file unchanged since it was recorded", () => {
    const file = POLICE_SOURCE.file;
    const sha = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
    expect(sha).toBe(POLICE_SOURCE.sha256);
    expect(sha).toBe(read(file.replace(/\.json$/, ".source.json")).sha256);
    const lookup = read(file);
    const byPfa = new Map<string, Set<string>>();
    for (const row of lookup.rows) byPfa.set(row.PFA26CD, (byPfa.get(row.PFA26CD) ?? new Set()).add(row.LAD26CD));
    const entries = policeEntries();
    expect(sorted(entries.map((e) => e.code))).toEqual(sorted([...byPfa.keys()]));
    for (const e of entries) expect(sorted(getGroup(e.code)!.members), e.name).toEqual(sorted([...byPfa.get(e.code)!]));
  });

  it("is ONS's December 2026 county lookup for the six metropolitan counties", () => {
    const file = METRO_SOURCE.file;
    const sha = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
    expect(sha).toBe(METRO_SOURCE.sha256);
    expect(metroEntries().map((e) => e.code)).toEqual(groupsOfType("metropolitan-county").map((g) => g.code).sort());
    expect(metroEntries().length).toBe(6);
  });

  it("lists every police force area in England and Wales, 39 English and 4 Welsh", () => {
    const codes = policeEntries().map((e) => e.code);
    expect(codes.filter((c) => c.startsWith("E23")).length).toBe(39);
    expect(codes.filter((c) => c.startsWith("W15")).length).toBe(4);
  });
});

describe("one page per set of councils", () => {
  // Pinned: the page that shows each area. A change to the registry that moves one fails here.
  const SHOWN_ON: Record<string, string> = {
    E11000001: "combined-authority", E11000002: "own", E11000003: "combined-authority", E11000005: "combined-authority",
    E11000006: "combined-authority", E11000007: "own",
    E23000001: "own", E23000002: "own", E23000003: "combined-authority", E23000004: "metropolitan-county", E23000005: "combined-authority",
    E23000006: "own", E23000007: "own", E23000008: "own", E23000009: "combined-authority", E23000010: "combined-authority",
    E23000011: "combined-authority", E23000012: "own", E23000013: "own", E23000014: "combined-authority", E23000015: "ceremonial-county",
    E23000016: "own", E23000017: "county-council-area", E23000018: "ceremonial-county", E23000019: "ceremonial-county",
    E23000020: "county-council-area", E23000021: "own", E23000022: "own", E23000023: "combined-authority", E23000024: "county-council-area",
    E23000025: "county-council-area", E23000026: "own", E23000027: "county-council-area", E23000028: "ceremonial-county", E23000029: "own",
    E23000030: "own", E23000031: "county-council-area", E23000032: "ceremonial-county", E23000033: "own", E23000034: "council",
    E23000035: "own", E23000036: "own", E23000037: "county-council-area", E23000038: "own", E23000039: "own",
    W15000001: "own", W15000002: "own", W15000003: "own", W15000004: "own"
  };

  it("shows each metropolitan county and police force area on the page pinned for it", () => {
    const got = Object.fromEntries([...metroEntries(), ...policeEntries()].map((e) => [e.code, e.shownOn.how]));
    expect(got).toEqual(SHOWN_ON);
    expect(metropolitanCounties().length).toBe(2);
    expect(policeForceAreas().length).toBe(22);
  });

  it("publishes no page with the same councils as another page, councils included", () => {
    const sets = new Map<string, string>();
    for (const g of [...changeRegions(), ...changeCounties()]) sets.set(key(g.members), g.path);
    for (const a of groupedAreas()) {
      const k = key(a.members);
      expect(sets.get(k), `${a.path} repeats ${sets.get(k)}`).toBeUndefined();
      sets.set(k, a.path);
      expect(a.members.length, a.path).toBeGreaterThan(1);
    }
  });

  it("sends every area with no page of its own to a built page with exactly its councils", () => {
    const paths = new Set(getIndexableSitePaths());
    const byPath = new Map<string, string[]>();
    for (const g of [...changeRegions(), ...changeCounties(), ...groupedAreas()]) byPath.set(g.path, g.members);
    for (const e of [...metroEntries(), ...policeEntries()]) {
      expect(paths.has(e.shownOn.path), `${e.name} ${e.shownOn.path}`).toBe(true);
      const members = getGroup(e.code)!.members;
      if (e.shownOn.how === "council") {
        expect(members.length).toBe(1);
        continue;
      }
      expect(key(byPath.get(e.shownOn.path)!), e.name).toBe(key(siteMembersOf(e.code)));
    }
  });

  it("names the area on the page that shows it", () => {
    for (const e of [...metroEntries(), ...policeEntries()]) {
      if (e.shownOn.how === "own" || e.shownOn.how === "council") continue;
      const grouped = groupedAreas().find((a) => a.path === e.shownOn.path);
      const named = grouped ? grouped.sameAs.map((s) => s.words) : alsoShownOn(e.shownOn.path);
      expect(named, `${e.name} on ${e.shownOn.path}`).toContain(e.words);
    }
  });

  it("pins Merseyside and Greater Manchester: one met county page, one combined authority page", () => {
    const mersey = metropolitanCounties().find((a) => a.code === "E11000002")!;
    expect(mersey.path).toBe("/places/metropolitan-counties/merseyside/population-change/");
    expect(mersey.sameAs.map((s) => s.words)).toEqual(["the Merseyside police force area"]);
    const gm = combinedAuthorities().find((a) => a.code === "E47000001")!;
    expect(gm.sameAs.map((s) => s.words)).toEqual(["the metropolitan county of Greater Manchester", "the Greater Manchester police force area"]);
    expect(alsoShownOn("/places/counties/norfolk/population-change/")).toEqual(["the ceremonial county of Norfolk", "the Norfolk police force area"]);
    expect(ceremonialCounties().find((a) => a.code === "CER-E10000016")!.sameAs.map((s) => s.words)).toEqual(["the Kent police force area"]);
  });
});

describe("every new total is the sum of its councils", () => {
  it("adds each series up member by member, and the parts add up in every year", () => {
    for (const a of newAreas()) {
      expect(a.change.sumOf, a.name).toBe(a.members.length);
      for (const k of KEYS) {
        (a.change[k] as number[]).forEach((v, i) => expect(v, `${a.name} ${k} ${i}`).toBe(a.members.reduce((t, m) => t + change.areas[m][k][i], 0)));
      }
      for (const p of yearParts(a.change)) expect(p.start + p.natural + p.internalNet + p.internationalNet + p.other, `${a.name} ${p.to}`).toBe(p.end);
    }
  });

  it("gives the population the council rows of a different ONS workbook give, in every year", () => {
    for (const a of newAreas()) {
      years.forEach((y, i) => expect(a.change.population[i], `${a.name} ${y}`).toBe(a.members.reduce((t, m) => t + estimates.areas[m].series[y], 0)));
    }
  });

  it("equals ONS's own row for every metropolitan county, every year (MYE4) and the latest year's parts (MYE3)", () => {
    expect(Object.keys(estimates.metropolitanCounties).sort()).toEqual(groupsOfType("metropolitan-county").map((g) => g.code).sort());
    for (const g of groupsOfType("metropolitan-county")) {
      const row = estimates.metropolitanCounties[g.code];
      expect(row.geography, g.code).toBe("Metropolitan County");
      const members = siteMembersOf(g.code);
      years.forEach((y, i) => {
        const total = members.reduce((t: number, m: string) => t + change.areas[m].population[i], 0);
        expect(total, `${g.name} ${y}`).toBe(row.series[y]);
      });
      const own = metropolitanCounties().find((a) => a.code === g.code) ?? combinedAuthorities().find((a) => key(a.members) === key(members))!;
      const p = partsBetween(own.change, CHANGE_LATEST_YEAR - 1, CHANGE_LATEST_YEAR);
      const c = row.components;
      expect([p.births, p.deaths, p.internalNet, p.internationalNet, p.other], g.name)
        .toEqual([c.births, c.deaths, c.internalMigrationNet, c.internationalMigrationNet, c.other]);
    }
    for (const a of metropolitanCounties()) {
      expect(a.onsRow).toBe(true);
      expect(groupedHeadline(a).basis).toBe("ons-row");
    }
    for (const a of policeForceAreas()) expect(groupedHeadline(a).basis).toBe("sum");
  });
});

describe("addresses, titles, words and order", () => {
  it("lists metropolitan counties in ONS code order and police force areas A to Z", () => {
    const m = metroEntries().map((e) => e.code);
    expect(m).toEqual(sorted(m));
    const p = policeEntries().map((e) => e.name);
    expect(p).toEqual([...p].sort((a, b) => a.localeCompare(b)));
    expect(policeForceAreas().map((a) => a.name)).toEqual(policeEntries().filter((e) => e.shownOn.how === "own").map((e) => e.name));
  });

  it("puts every page and both indexes in the sitemap list", () => {
    const paths = getIndexableSitePaths();
    for (const p of [METRO_INDEX_PATH, POLICE_INDEX_PATH, ...newAreas().map((a) => a.path)]) expect(paths, p).toContain(p);
  });

  it("calls ONS's \"London, City of\" the City of London and the Metropolitan Police area a force area", () => {
    expect(policeEntries().find((e) => e.code === "E23000034")!.name).toBe("City of London");
    const met = policeForceAreas().find((a) => a.code === "E23000001")!;
    expect(met.label).toBe("Metropolitan Police force area");
    expect(met.members.length).toBe(32);
  });

  it("keeps titles to 85 characters and puts no dash, ranking word, loaded verb or crime word in anything people read", () => {
    const faults: string[] = [];
    const texts = [METRO_SOURCE.title, POLICE_SOURCE.title];
    for (const a of newAreas()) {
      const t = groupedTitle(a);
      expect(t.length, t).toBeLessThanOrEqual(85);
      texts.push(a.label, t, ...yearSentences(a.change), ...spanSentences(a.change), ...a.sameAs.map((s) => s.words));
    }
    for (const e of [...metroEntries(), ...policeEntries()]) texts.push(e.words, e.shownOn.words);
    for (const t of texts) if (DASHES.test(t) || RANKING_WORDS.test(t) || LOADED_WORDS.test(t) || /\b(crime|offence|arrest|stop and search)/i.test(t)) faults.push(t.slice(0, 120));
    expect(faults).toEqual([]);
  });
});
