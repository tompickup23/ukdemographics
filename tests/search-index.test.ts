import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildSearchIndex, indexedPaths, STATIC_PAGES, type FindingInput } from "../src/lib/site-search";
import { figureText, typeText } from "../src/lib/search-match";
import { getIndexableSitePaths, getPublicPlaceAreas, buildPlacePath } from "../src/lib/site";
import { OBSERVED_COUNCIL_COUNT, PCON_COUNT } from "../src/lib/coverage";
import { placeEstimate, MYE_LATEST_YEAR } from "../src/lib/population-headline";
import { countyPopulation } from "../src/lib/counties";
import { changeCounties } from "../src/lib/change-areas";
import { getAllPcons } from "../src/lib/pcon-data";
import { getPconPopulation } from "../src/lib/pcon-population";

// The site search index (audit of 14 December 2026, D2 and D3). The built index is also
// held to the built sitemap by scripts/check/search-index-coverage.mjs.

const findings: FindingInput[] = fs
  .readdirSync("src/content/findings")
  .filter((f) => f.endsWith(".md"))
  .map((f) => {
    const text = fs.readFileSync(path.join("src/content/findings", f), "utf8");
    return {
      path: `/findings/${f.replace(/\.md$/, "")}/`,
      title: /^headline:\s*"?(.*?)"?\s*$/m.exec(text)![1],
      category: /^category:\s*(\S+)/m.exec(text)![1],
    };
  });
const index = buildSearchIndex(findings);
const reached = indexedPaths(index);
const count = (type: string) => index.entries.filter((e) => e.type === type).length;

describe("search index coverage", () => {
  it("reaches every page the sitemap is built from, and every finding", () => {
    const missing = [...getIndexableSitePaths(), ...findings.map((f) => f.path)].filter((p) => !reached.has(p));
    expect(missing).toEqual([]);
  });

  it("indexes nothing the sitemap does not list", () => {
    const listed = new Set([...getIndexableSitePaths(), ...findings.map((f) => f.path)]);
    expect([...reached].filter((p) => !listed.has(p))).toEqual([]);
  });

  it("holds every council and constituency once, with the counts from coverage.ts", () => {
    expect(count("council")).toBe(OBSERVED_COUNCIL_COUNT);
    expect(count("constituency")).toBe(PCON_COUNT);
    expect(count("finding")).toBe(findings.length);
    expect(count("uk-pyramid")).toBe(4);
    expect(count("static")).toBe(0);
    expect(index.entries.filter((e) => STATIC_PAGES.some((s) => s.path === e.path))).toHaveLength(STATIC_PAGES.length);
  });

  it("holds each council's pyramid and change page under the council, not as entries", () => {
    for (const area of getPublicPlaceAreas()) {
      const e = index.entries.find((x) => x.path === buildPlacePath(area))!;
      expect(e.sub).toEqual(["pyramid", "change"]);
    }
    expect(index.entries.some((e) => /\/places\/[^/]+\/population-(pyramid|change)\/$/.test(e.path) && e.type === "council")).toBe(false);
  });
});

describe("search index figures", () => {
  it("gives each council the mid-year estimate its page leads with", () => {
    for (const area of getPublicPlaceAreas()) {
      const e = index.entries.find((x) => x.path === buildPlacePath(area))!;
      expect(e.pop, area.areaName).toEqual([placeEstimate(area.areaCode)!.population, "mye"]);
    }
  });

  it("gives each county council area the sum of its councils, equal to ONS's own county row", () => {
    for (const c of changeCounties()) {
      const e = index.entries.find((x) => x.path === c.placePath)!;
      expect(e.pop![0], c.name).toBe(countyPopulation[c.code].series[String(MYE_LATEST_YEAR)]);
    }
  });

  it("gives a constituency the ONS estimate its page shows, and none where the page has none", () => {
    for (const p of getAllPcons()) {
      const e = index.entries.find((x) => x.path === `/constituencies/${p.slug}/`)!;
      const pop = getPconPopulation(p.code);
      expect(e.pop?.[0] ?? null, p.name).toBe(pop ? pop.population : null);
    }
    expect(index.entries.find((x) => x.path === "/constituencies/burnley/")!.pop?.[1]).toBe("pcon");
    expect(index.entries.filter((x) => x.type === "constituency" && x.where === "Scotland" && x.pop)).toEqual([]);
  });

  it("names a source with its year for every figure", () => {
    for (const e of index.entries.filter((x) => x.pop)) {
      const s = index.sources[e.pop![1]];
      expect(s, e.path).toBeTruthy();
      // ONS for every figure but Northern Ireland's constituencies, which are NISRA's.
      expect(s.line).toMatch(e.pop![1] === "ni-pcon" ? /^Constituencies in Northern Ireland: Northern Ireland Statistics and Research Agency \(NISRA\)/ : /ONS|Office for National Statistics/);
      expect(s.line).toContain(s.label.replace("mid-", ""));
      expect(figureText(index, e)).toContain(s.label);
    }
  });
});

describe("search index wording", () => {
  const shown = index.entries.flatMap((e) => [e.name, typeText(index, e), figureText(index, e) ?? "", ...(e.alt ?? [])]);
  const all = [...shown, ...Object.values(index.sources).map((s) => s.line), ...Object.values(index.types), ...Object.values(index.subs).map((s) => s.label)];

  it("carries no ethnic group code, share or Census 2021 count", () => {
    // Findings keep their own headlines, which may name a group; every other entry is held here.
    const text = JSON.stringify({ ...index, entries: index.entries.filter((e) => e.type !== "finding") });
    expect(text).not.toMatch(/\bWBI\b|wbi|White British/i);
    expect(text).not.toMatch(/"(population|wbiNow|wbi2051|wbiPct2021|description|priority)"/);
    // Each council's figure is not its own Census 2021 count, which the index used to show.
    const same = getPublicPlaceAreas().filter((a) => index.entries.find((e) => e.path === buildPlacePath(a))!.pop?.[0] === a.population);
    expect(same.map((a) => a.areaName)).toEqual([]);
  });

  it("uses no dash as punctuation", () => {
    expect(all.filter((t) => /[–—]| - |&mdash;|&ndash;/.test(t))).toEqual([]);
  });
});
