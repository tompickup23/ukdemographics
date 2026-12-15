import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  CEREMONIAL_INDEX_PATH,
  CEREMONIAL_SOURCE,
  COMBINED_INDEX_PATH,
  COMBINED_SOURCE,
  GROUPED_TITLE_MAX,
  METRO_INDEX_PATH,
  POLICE_INDEX_PATH,
  ceremonialCounties,
  ceremonialEntries,
  combinedAuthorities,
  groupedAreas,
  groupedTitle,
  isGroupedChangePath
} from "../src/lib/grouped-areas";
import { getGroup, groupsOfType, GREAT_BRITAIN, siteCode, UNITED_KINGDOM } from "../src/lib/areas/registry";
import { canReport } from "../src/lib/areas/dataset-coverage";
import { sumOver } from "../src/lib/areas/aggregate";
import { changeCounties } from "../src/lib/change-areas";
import { CHANGE_LATEST_YEAR, partsBetween, spanSentences, sumChange, yearParts, yearSentences } from "../src/lib/population-change";
import { getIndexableSitePaths } from "../src/lib/site";
import { DASHES, LOADED_WORDS, RANKING_WORDS } from "../src/lib/map";

/**
 * Combined authorities and ceremonial counties as sums of whole councils
 * (src/lib/grouped-areas.ts). No published figure is pinned: the sums are checked against
 * population-change.json member by member and against population-estimates.json, built from
 * a different ONS workbook by a different script, including ONS's own county council rows.
 * Membership is pinned for Lancashire only, because the site's owner sits on its county
 * council and the three Lancashires must never be confused.
 */
const read = (p: string) => JSON.parse(fs.readFileSync(path.resolve(p), "utf8"));
const change = read("src/data/live/population-change.json");
const estimates = read("src/data/live/population-estimates.json");
const lookupPath = "data/geography/lookups/lad-to-combined-authority.json";
const lookup = read(lookupPath);
const lookupSource = read("data/geography/lookups/lad-to-combined-authority.source.json");
const cca = read("src/data/lookups/combined-county-authorities.json").authorities as Record<string, unknown>;
const years: number[] = change.years;
const KEYS = ["population", "births", "deaths", "internalIn", "internalOut", "internationalIn", "internationalOut", "other"] as const;
const sorted = (xs: string[]) => [...xs].sort();

describe("combined authority membership", () => {
  it("is ONS's December 2026 lookup, file unchanged since it was recorded", () => {
    const sha = crypto.createHash("sha256").update(fs.readFileSync(lookupPath)).digest("hex");
    expect(sha).toBe(COMBINED_SOURCE.sha256);
    expect(sha).toBe(lookupSource.sha256);
    expect(COMBINED_SOURCE.edition).toBe(lookupSource.edition);
    const byCa = new Map<string, string[]>();
    for (const row of lookup.rows) byCa.set(row.CAUTH26CD, [...(byCa.get(row.CAUTH26CD) ?? []), row.LAD26CD]);
    const areas = combinedAuthorities();
    expect(sorted(areas.map((a) => a.code))).toEqual(sorted([...byCa.keys()]));
    for (const a of areas) {
      expect(sorted(getGroup(a.code)!.members), a.name).toEqual(sorted(byCa.get(a.code)!));
      expect(a.name, a.code).toBe(lookup.rows.find((r: { CAUTH26CD: string }) => r.CAUTH26CD === a.code).CAUTH26NM);
    }
  });

  it("names as combined county authorities only areas the registry holds as combined authorities", () => {
    for (const code of Object.keys(cca)) expect(getGroup(code)?.type, code).toBe("combined-authority");
    for (const a of combinedAuthorities()) {
      expect(a.kindWords, a.code).toBe(code(a.code) ? "combined county authority" : "combined authority");
      expect(!!a.legislation, a.code).toBe(code(a.code));
    }
    function code(c: string) { return c in cca; }
  });
});

describe("Lancashire: county council area, ceremonial county and combined county authority", () => {
  const county = getGroup("E10000017")!;
  const ceremonial = getGroup("CER-E10000017")!;
  const combined = getGroup("E47000018")!;

  it("is 12, 14 and 14 councils (the police force area 14 too), and the two extra councils are Blackburn with Darwen and Blackpool", () => {
    expect(county.members.length).toBe(12);
    expect(ceremonial.members.length).toBe(14);
    expect(combined.members.length).toBe(14);
    expect(sorted(getGroup("E23000003")!.members)).toEqual(sorted(combined.members));
    expect(sorted(ceremonial.members)).toEqual(sorted(combined.members));
    expect(sorted(ceremonial.members.filter((m) => !county.members.includes(m)))).toEqual(["E06000008", "E06000009"]);
    expect(county.members.every((m) => ceremonial.members.includes(m))).toBe(true);
  });

  it("is shown once: the combined authority page names the ceremonial county and says which councils differ", () => {
    const page = combinedAuthorities().find((a) => a.code === "E47000018")!;
    expect(page.path).toBe("/places/combined-authorities/lancashire/population-change/");
    expect(page.kindWords).toBe("combined county authority");
    expect(page.sameAs.map((s) => s.words)).toEqual(["the ceremonial county of Lancashire", "the Lancashire police force area"]);
    const entry = ceremonialEntries().find((e) => e.code === "CER-E10000017")!;
    expect(entry.shownOn).toEqual({ path: page.path, how: "combined-authority", words: "the Lancashire combined county authority area" });
    expect(entry.countyCouncilCount).toBe(12);
    expect(entry.extra.map((x) => x.name)).toEqual(["Blackburn with Darwen", "Blackpool"]);
    expect(ceremonialCounties().some((c) => c.name === "Lancashire")).toBe(false);
    // The county council area keeps its own page, with its own 12 districts.
    expect(changeCounties().find((c) => c.code === "E10000017")!.members.length).toBe(12);
  });
});

describe("one page per set of councils", () => {
  it("publishes no grouped page with the same councils as another page", () => {
    const sets = new Map<string, string>();
    for (const c of changeCounties()) sets.set(sorted(c.members).join(), c.path);
    for (const a of groupedAreas()) {
      const key = sorted(a.members).join();
      expect(sets.get(key), `${a.path} repeats ${sets.get(key)}`).toBeUndefined();
      sets.set(key, a.path);
    }
  });

  it("lists every ceremonial county the registry holds once, on the page that covers it", () => {
    const entries = ceremonialEntries();
    expect(entries.length).toBe(groupsOfType("ceremonial-county").length);
    const paths = new Set(getIndexableSitePaths());
    for (const e of entries) {
      expect(paths.has(e.shownOn.path), e.name).toBe(true);
      const g = getGroup(e.code)!;
      const cc = getGroup(g.countyCouncilArea!)!;
      expect(e.countyCouncilCount).toBe(cc.members.length);
      expect(e.extra.length).toBe(g.members.length - cc.members.length);
      if (e.shownOn.how === "county-council-area") expect(e.extra.length).toBe(0);
      if (e.shownOn.how === "own") expect(ceremonialCounties().some((c) => c.code === e.code)).toBe(true);
    }
  });

  it("names a metropolitan county with the same councils on its combined authority page", () => {
    for (const a of combinedAuthorities()) {
      const metro = groupsOfType("metropolitan-county").filter((m) => sorted(m.members).join() === sorted(getGroup(a.code)!.members).join());
      expect(a.sameAs.filter((s) => s.words.startsWith("the metropolitan county")).map((s) => s.code), a.name).toEqual(metro.map((m) => m.code));
    }
  });
});

describe("every grouped total is the sum of its councils", () => {
  it("adds each series up member by member from population-change.json", () => {
    for (const a of groupedAreas()) {
      expect(a.change.sumOf, a.name).toBe(a.members.length);
      for (const key of KEYS) {
        (a.change[key] as number[]).forEach((v, i) => {
          expect(v, `${a.name} ${key} ${i}`).toBe(a.members.reduce((t, m) => t + change.areas[m][key][i], 0));
        });
      }
      for (const p of yearParts(a.change)) expect(p.start + p.natural + p.internalNet + p.internationalNet + p.other, `${a.name} ${p.to}`).toBe(p.end);
    }
  });

  it("gives the population the council rows of a different ONS workbook give, in every year", () => {
    for (const a of groupedAreas()) {
      years.forEach((y, i) => expect(a.change.population[i], `${a.name} ${y}`).toBe(a.members.reduce((t, m) => t + estimates.areas[m].series[y], 0)));
    }
  });

  it("gives each ceremonial county ONS's own county council row plus the councils outside it (MYE4 and MYE3)", () => {
    for (const e of ceremonialEntries()) {
      const g = getGroup(e.code)!;
      const total = sumChange(e.code, e.name, g.members.map(siteCode));
      const county = estimates.counties[g.countyCouncilArea!];
      const extra = e.extra.map((x) => estimates.areas[x.code]);
      years.forEach((y, i) => expect(total.population[i], `${e.name} ${y}`).toBe(county.series[y] + extra.reduce((t, a) => t + a.series[y], 0)));
      const p = partsBetween(total, CHANGE_LATEST_YEAR - 1, CHANGE_LATEST_YEAR);
      const c = (k: string) => county.components[k] + extra.reduce((t, a) => t + a.components[k], 0);
      expect([p.births, p.deaths, p.internalNet, p.internationalNet, p.other], e.name)
        .toEqual([c("births"), c("deaths"), c("internalMigrationNet"), c("internationalMigrationNet"), c("other")]);
    }
  });

  it("holds no ONS row of its own for any combined authority, so none is claimed", () => {
    for (const a of combinedAuthorities()) {
      expect(estimates.counties[a.code], a.code).toBeUndefined();
      expect(estimates.areas[a.code], a.code).toBeUndefined();
    }
  });
});

describe("refusals", () => {
  it("refuses an area with a council outside the councils the file covers", () => {
    for (const code of [GREAT_BRITAIN, UNITED_KINGDOM]) {
      const r = canReport("population-change", code);
      expect(r.ok, code).toBe(false);
    }
    const scot = groupsOfType("police-force-area").find((g) => g.code.startsWith("S"));
    if (scot) expect(canReport("population-change", scot.code).ok).toBe(false);
    expect(() => sumChange("TEST", "Test", ["E06000008", "S12000033"])).toThrow();
  });

  it("refuses a total when one member has no figure", () => {
    const missing = "E06000009";
    const r = sumOver("E47000018", "population-change", (c) => (c === missing ? undefined : change.areas[c].population.at(-1)));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain("Blackpool");
  });
});

describe("addresses, titles, words and order", () => {
  it("lists combined authorities in ONS code order, ceremonial counties and members A to Z", () => {
    const codes = combinedAuthorities().map((a) => a.code);
    expect(codes).toEqual(sorted(codes));
    const names = ceremonialEntries().map((e) => e.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    for (const a of groupedAreas()) {
      const m = a.memberLinks.map((x) => x.name);
      expect(m, a.name).toEqual([...m].sort((x, y) => x.localeCompare(y)));
    }
  });

  it("gives every page an address in the sitemap list, unique, under its index", () => {
    const paths = getIndexableSitePaths();
    expect(paths).toContain(COMBINED_INDEX_PATH);
    expect(paths).toContain(CEREMONIAL_INDEX_PATH);
    const mine = groupedAreas().map((a) => a.path);
    expect(new Set(mine).size).toBe(mine.length);
    for (const a of groupedAreas()) {
      expect(paths).toContain(a.path);
      expect(isGroupedChangePath(a.path)).toBe(true);
      expect(a.path.startsWith({ "combined-authority": COMBINED_INDEX_PATH, "ceremonial-county": CEREMONIAL_INDEX_PATH, "metropolitan-county": METRO_INDEX_PATH, "police-force-area": POLICE_INDEX_PATH }[a.kind])).toBe(true);
      expect(a.csvPath).toMatch(/^\/data\/population-change\/(combined-authorities|ceremonial-counties|metropolitan-counties|police-force-areas)\/[a-z0-9-]+\.csv$/);
    }
  });

  it("keeps every title to 85 characters with the suffix, and no two alike", () => {
    const titles = groupedAreas().map((a) => groupedTitle(a));
    for (const t of titles) expect(t.length, t).toBeLessThanOrEqual(GROUPED_TITLE_MAX);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("puts no dash, ranking word or loaded verb in anything people read", () => {
    const faults: string[] = [];
    const texts = [CEREMONIAL_SOURCE.title, CEREMONIAL_SOURCE.note, COMBINED_SOURCE.title, fs.readFileSync("src/data/lookups/combined-county-authorities.json", "utf8")];
    for (const a of groupedAreas()) {
      texts.push(a.label, groupedTitle(a), ...yearSentences(a.change), ...spanSentences(a.change), ...a.sameAs.map((s) => s.words));
      if (a.basis) texts.push(a.basis);
    }
    for (const e of ceremonialEntries()) texts.push(e.basis, e.shownOn.words);
    for (const t of texts) if (DASHES.test(t) || RANKING_WORDS.test(t) || LOADED_WORDS.test(t)) faults.push(t.slice(0, 120));
    expect(faults).toEqual([]);
  });
});
