/**
 * Council pages for the 32 councils of Scotland and the 11 of Northern Ireland
 * (src/lib/uk-councils.ts, src/components/UkCouncilPage.astro): population and age
 * from ONS's UK detailed time series, release MYE25UK. NISRA's census count by ethnic group on
 * the Northern Irish pages is in tests/ni-census-ethnic-group.test.ts. Every figure the page states is
 * re-read here from the committed file; a handful of workbook cells are pinned by sheet
 * and cell, and re-read from the workbook itself where it is held (it is not in CI).
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

import {
  UK_COUNCIL_CODES,
  UK_COUNCIL_PYRAMID_SOURCE,
  isUkCouncil,
  medianAge,
  pyramidCodes,
  pyramidFor,
  pyramidPagePath,
  summarise,
  PYRAMID_BASE_YEAR,
  PYRAMID_LATEST_YEAR
} from "../src/lib/age-pyramid";
import {
  BAND_LABELS,
  UK_COUNCIL_CSV_COLUMNS,
  UK_COUNCIL_TOTAL_SOURCE_LINE,
  councilFigures,
  councilTitle,
  headlineFigure,
  leadSentence,
  seriesPicture,
  SERIES_GEOMETRY,
  totalsInTens,
  ukCouncil,
  ukCouncilCsvRows,
  ukCouncils,
  ukCouncilsByCountry
} from "../src/lib/uk-councils";
import { ukPopulationQuestion } from "../src/lib/population-question";
import { AREA_TITLE_MAX, fitTitle, plainTitleForms } from "../src/lib/area-headline";
import { NORTHERN_IRELAND, SCOTLAND, allCouncils } from "../src/lib/areas/registry";
import { OBSERVED_COUNCIL_COUNT, PLACE_COUNT, UK_ONLY_COUNCIL_COUNT, formatObservedCouncilCount } from "../src/lib/coverage";
import { getPublicPlaceAreas, slugifyAreaName, ukCouncilPagePaths } from "../src/lib/site";

type Rows = number[][];
const uk = JSON.parse(fs.readFileSync("src/data/live/age-pyramids-uk.json", "utf8")) as {
  years: number[];
  countries: Record<string, { name: string; totals: number[] }>;
  areas: Record<string, { name: string; totals: number[]; M: Rows; F: Rows; locators: { myeb3Row: number; myeb1Rows: [number, number] } }>;
};
const sum = (a: number[]) => a.reduce((t, v) => t + v, 0);
const DASHES = /[–—]| - /;

// Cells of myebtablesuk20112025.xlsx (ONS, release MYE25UK, published 1 October 2026),
// read on 15 December 2026. MYEB3 column D is population_2011 and column FB population_2025;
// MYEB1 column F is population_2011 and column T population_2025.
const PINNED = [
  { code: "S12000049", name: "Glasgow City", myeb3Row: 324, pop2011: 593060, pop2025: 654330, myeb1Row: 60427, female0in2011: 3581, female0in2025: 3087 },
  { code: "S12000013", name: "Na h-Eileanan Siar", myeb3Row: 329, pop2011: 27690, pop2025: 25770, myeb1Row: 61337, female0in2011: 106, female0in2025: 73 },
  { code: "N09000003", name: "Belfast", myeb3Row: 301, pop2011: 333895, pop2025: 351927, myeb1Row: 64067, female0in2011: 2276, female0in2025: 1721 },
  { code: "N09000002", name: "Armagh City, Banbridge and Craigavon", myeb3Row: 300, pop2011: 200298, pop2025: 223044, myeb1Row: 63885, female0in2011: 1528, female0in2025: 1165 }
];

describe("Scottish and Northern Irish councils: which and how many", () => {
  it("are the 32 council areas of Scotland and the 11 districts of Northern Ireland, every one in the registry", () => {
    expect(UK_COUNCIL_CODES).toHaveLength(43);
    expect(UK_COUNCIL_CODES.filter((c) => c.startsWith("S12"))).toHaveLength(32);
    expect(UK_COUNCIL_CODES.filter((c) => c.startsWith("N09"))).toHaveLength(11);
    const registry = allCouncils().filter((c) => c.country === SCOTLAND || c.country === NORTHERN_IRELAND).map((c) => c.code).sort();
    expect([...UK_COUNCIL_CODES].sort()).toEqual(registry);
  });

  it("counts 361 councils with an observed estimate: 318 with a profile and 43 with a short page", () => {
    expect(UK_ONLY_COUNCIL_COUNT).toBe(43);
    expect(OBSERVED_COUNCIL_COUNT).toBe(361);
    expect(OBSERVED_COUNCIL_COUNT).toBe(PLACE_COUNT + UK_ONLY_COUNCIL_COUNT);
    expect(OBSERVED_COUNCIL_COUNT).toBe(allCouncils().length);
    expect(formatObservedCouncilCount()).toBe("361 councils");
  });

  it("leaves the 318 England and Wales councils as they were", () => {
    expect(pyramidCodes()).toHaveLength(318);
    for (const code of UK_COUNCIL_CODES) expect(pyramidCodes()).not.toContain(code);
  });

  it("lists Scotland then Northern Ireland, each A to Z, never by value", () => {
    const groups = ukCouncilsByCountry();
    expect(groups.map((g) => g.country)).toEqual(["Scotland", "Northern Ireland"]);
    for (const g of groups) {
      const names = g.councils.map((c) => c.name);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    }
    expect(ukCouncils().map((c) => c.code)).toEqual(groups.flatMap((g) => g.councils.map((c) => c.code)));
  });

  it("takes slugs no other page takes", () => {
    const taken = new Set([
      ...getPublicPlaceAreas().map((a) => slugifyAreaName(a.areaName)),
      ...fs.readdirSync("src/pages/places").map((f) => f.replace(/\.astro$/, ""))
    ]);
    const slugs = ukCouncils().map((c) => c.slug);
    expect(new Set(slugs).size).toBe(43);
    for (const s of slugs) expect(taken.has(s), s).toBe(false);
    expect(ukCouncil("S12000013").slug).toBe("na-h-eileanan-siar");
    expect(ukCouncil("N09000002").slug).toBe("armagh-city-banbridge-and-craigavon");
  });

  it("gives every council a page and a pyramid in the sitemap", () => {
    const paths = ukCouncilPagePaths();
    expect(paths).toHaveLength(86);
    for (const c of ukCouncils()) {
      expect(paths).toContain(c.path);
      expect(paths).toContain(c.pyramidPath);
      expect(pyramidPagePath(c.code)).toBe(c.pyramidPath);
      expect(isUkCouncil(c.code)).toBe(true);
    }
  });
});

describe("Scottish and Northern Irish councils: the figures", () => {
  it("states MYEB3's total every year, equal to the sum of MYEB1's single years", () => {
    for (const code of UK_COUNCIL_CODES) {
      const a = uk.areas[code];
      const c = ukCouncil(code);
      expect(c.series.map((s) => s.year)).toEqual(uk.years);
      expect(c.series.map((s) => s.population)).toEqual(a.totals);
      uk.years.forEach((_, yi) => expect(sum(a.M[yi]) + sum(a.F[yi]), `${code} ${uk.years[yi]}`).toBe(a.totals[yi]));
    }
  });

  it("adds each country's councils up to ONS's own country row every year", () => {
    for (const country of [SCOTLAND, NORTHERN_IRELAND]) {
      const members = UK_COUNCIL_CODES.filter((c) => (country === SCOTLAND ? c.startsWith("S") : c.startsWith("N")));
      uk.years.forEach((_, yi) => expect(sum(members.map((c) => uk.areas[c].totals[yi])), `${country} ${uk.years[yi]}`).toBe(uk.countries[country].totals[yi]));
    }
  });

  it("matches the pinned workbook cells", () => {
    for (const p of PINNED) {
      const a = uk.areas[p.code];
      expect(a.name).toBe(p.name);
      expect(a.locators.myeb3Row).toBe(p.myeb3Row);
      expect(a.locators.myeb1Rows).toEqual([p.myeb1Row, p.myeb1Row + 181]);
      expect(a.totals[0]).toBe(p.pop2011); // MYEB3!D<row>
      expect(a.totals[a.totals.length - 1]).toBe(p.pop2025); // MYEB3!FB<row>
      expect(a.F[0][0]).toBe(p.female0in2011); // MYEB1!F<row>, Female aged 0
      expect(a.F[a.F.length - 1][0]).toBe(p.female0in2025); // MYEB1!T<row>
    }
  });

  const held = (() => {
    const inputs = JSON.parse(fs.readFileSync("data/model/INPUTS.json", "utf8")) as { stores?: Record<string, { default?: string }> };
    const root = (inputs.stores?.ukd?.default ?? "~/ukdemographics/data").replace(/^~/, process.env.HOME ?? "");
    const file = `${root}/raw/ons_mye_uk/myebtablesuk20112025.xlsx`;
    return fs.existsSync(file) ? file : null;
  })();
  it.skipIf(!held)("re-reads the pinned cells from the held workbook", () => {
    const XLSX = createRequire(import.meta.url)("xlsx");
    const wb = XLSX.readFile(held!, { sheets: ["MYEB1", "MYEB3"] });
    const v = (sheet: string, cell: string) => wb.Sheets[sheet][cell]?.v;
    expect(v("MYEB3", "D2")).toBe("population_2011");
    expect(v("MYEB3", "FB2")).toBe("population_2025");
    expect(v("MYEB1", "F2")).toBe("population_2011");
    expect(v("MYEB1", "T2")).toBe("population_2025");
    for (const p of PINNED) {
      expect(v("MYEB3", `A${p.myeb3Row}`)).toBe(p.code);
      expect(v("MYEB3", `D${p.myeb3Row}`)).toBe(p.pop2011);
      expect(v("MYEB3", `FB${p.myeb3Row}`)).toBe(p.pop2025);
      expect(v("MYEB1", `A${p.myeb1Row}`)).toBe(p.code);
      expect(v("MYEB1", `D${p.myeb1Row}`)).toBe("Female");
      expect(v("MYEB1", `E${p.myeb1Row}`)).toBe(0);
      expect(v("MYEB1", `F${p.myeb1Row}`)).toBe(p.female0in2011);
      expect(v("MYEB1", `T${p.myeb1Row}`)).toBe(p.female0in2025);
    }
  }, 120_000);

  it("works out the change, bands and median from the single years", () => {
    for (const code of UK_COUNCIL_CODES) {
      const f = councilFigures(code);
      const a = uk.areas[code];
      expect(f.base.population).toBe(a.totals[0]);
      expect(f.latest.population).toBe(a.totals[a.totals.length - 1]);
      expect(f.change).toBe(a.totals[a.totals.length - 1] - a.totals[0]);
      expect(f.changePct).toBe(Math.round((f.change / a.totals[0]) * 1000) / 10);
      const last = a.M.length - 1;
      const both = a.M[last].map((m, i) => m + a.F[last][i]);
      expect(f.latest.bands["0-17"]).toBe(sum(both.slice(0, 18)));
      expect(f.latest.bands["18-64"]).toBe(sum(both.slice(18, 65)));
      expect(f.latest.bands["65+"]).toBe(sum(both.slice(65)));
      expect(f.latest.medianAge).toBe(medianAge(both));
      expect(f.latest).toEqual(summarise(pyramidFor(code)!, PYRAMID_LATEST_YEAR));
      expect(f.base).toEqual(summarise(pyramidFor(code)!, PYRAMID_BASE_YEAR));
    }
  });

  it("finds every Scottish total a whole number of tens, and says so only for Scotland", () => {
    for (const code of UK_COUNCIL_CODES) expect(totalsInTens(code), code).toBe(code.startsWith("S"));
  });
});

describe("Scottish and Northern Irish councils: the words", () => {
  it("leads title, headline and lead sentence with the mid-2025 figure and its source", () => {
    const g = ukCouncil("S12000049");
    expect(headlineFigure(g)).toBe("654,330 at mid-2025");
    expect(councilTitle(g)).toBe("Glasgow City population: 654,330 at mid-2025, age since 2011 | UK Demographics");
    expect(leadSentence(g)).toContain(UK_COUNCIL_TOTAL_SOURCE_LINE);
    expect(UK_COUNCIL_TOTAL_SOURCE_LINE).toBe("ONS, Population estimates, detailed time series 2011 to 2025, United Kingdom, table MYEB3, published 1 October 2026");
    expect(UK_COUNCIL_PYRAMID_SOURCE.table).toBe("MYEB1");
    for (const c of ukCouncils()) {
      // Within 85 characters with the suffix for every council: the plain forms of
      // plainTitleForms() in area-headline.ts take a long name below the limit.
      expect(councilTitle(c).length, c.name).toBeLessThanOrEqual(AREA_TITLE_MAX);
      expect(councilTitle(c).startsWith(`${c.name} population: `)).toBe(true);
      expect(councilTitle(c) + leadSentence(c)).not.toMatch(DASHES);
    }
  });

  it("gives Armagh City, Banbridge and Craigavon, the longest name, a title within 85 characters", () => {
    const a = ukCouncil("N09000002");
    expect(councilTitle(a)).toBe("Armagh City, Banbridge and Craigavon population: 223,044, mid-2025 | UK Demographics");
    expect(councilTitle(a).length).toBe(84);
  });

  it("keeps a title within 85 characters for every one of the 361 councils, whatever its figure", () => {
    const councils = allCouncils();
    expect(councils.length).toBe(361);
    for (const c of councils) {
      // The widest figure a council could have, seven digits; the name is never cut.
      const t = fitTitle(plainTitleForms(c.name, 9_999_999, 2025));
      expect(t.length, c.name).toBeLessThanOrEqual(AREA_TITLE_MAX);
      expect(t.startsWith(`${c.name} population`), c.name).toBe(true);
    }
  });

  it("answers the 2026 question without a figure of its own", () => {
    const q = ukPopulationQuestion("Belfast", 351927, { latestYear: 2025, sourceWords: "ONS, table MYEB3", nextStated: "summer 2027", published: "1 October 2026" }, 2026);
    expect(q.heading).toBe("What is the population of Belfast in 2026?");
    expect(q.sentences.join(" ")).toMatch(/has not published an estimate of the population of Belfast for 2026/);
    expect(q.sentences.join(" ")).toMatch(/351,927 residents/);
    expect(q.sentences.join(" ")).toMatch(/scheduled for summer 2027/);
    expect(q.sentences.join(" ")).toMatch(/does not make an estimate of its own for 2026/);
    expect(q.sentences.join(" ")).not.toMatch(DASHES);
    expect(() => ukPopulationQuestion("Belfast", 1, { latestYear: 2025, sourceWords: "", nextStated: null, published: "" }, 2025)).toThrow();
  });

  it("draws the yearly chart with text of 13 units and one column a year", () => {
    const pic = seriesPicture(ukCouncil("N09000003").series);
    expect(SERIES_GEOMETRY.text).toBeGreaterThanOrEqual(13);
    expect(pic.bars).toHaveLength(uk.years.length);
  });
});

describe("Scottish and Northern Irish councils: the CSV", () => {
  it("gives a source and a locator on every row", () => {
    for (const code of UK_COUNCIL_CODES) {
      // The Northern Irish districts' census rows, from NISRA, are held by tests/ni-census-ethnic-group.test.ts.
      const rows = ukCouncilCsvRows(code).filter((r) => !String(r.measure).startsWith("census_"));
      for (const r of rows) {
        expect(Object.keys(r)).toEqual([...UK_COUNCIL_CSV_COLUMNS]);
        // A projected share, and the mix it starts from, are this site's own (Scottish councils, from release 8.2).
        if (r.source_id === "ukd-uk-projections") {
          expect(code).toMatch(/^S12/);
          expect(String(r.source_locator)).toMatch(/range=none;level=none$|an estimate and not a count$/);
          continue;
        }
        expect(r.source_id).toMatch(/^ons-myeb[13]-uk$/);
        expect(String(r.source_locator)).toMatch(/^sheet=MYEB[13];row/);
      }
      expect(rows.filter((r) => r.measure === "population_estimate").map((r) => r.value)).toEqual(uk.areas[code].totals);
      expect(rows.filter((r) => r.measure === "population_by_age")).toHaveLength(Object.keys(BAND_LABELS).length * 2);
    }
  });

  it("labels the median age as worked out by this site, not published by ONS", () => {
    const rows = ukCouncilCsvRows("S12000049").filter((r) => r.measure === "median_age");
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r.category).toMatch(/worked out by UK Demographics/);
      expect(r.source_locator).toMatch(/worked out, not published by ONS/);
    }
    expect(rows[1].value).toBe(councilFigures("S12000049").latest.medianAge.toFixed(1));
  });

  it("pins Glasgow's MYEB3 row in the locator", () => {
    const row = ukCouncilCsvRows("S12000049").find((r) => r.period === "mid-2025" && r.measure === "population_estimate")!;
    expect(row.value).toBe(654330);
    expect(row.source_locator).toBe("sheet=MYEB3;row=324;column=population_2025");
  });
});
