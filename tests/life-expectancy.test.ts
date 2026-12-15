import fs from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

import {
  LE_DEFINITION_SENTENCE,
  LE_EXCLUDED,
  LE_PERIOD,
  LE_RELEASED_ISO,
  LE_SOURCE,
  LE_SOURCE_LINE,
  comparatorsFor,
  lifeExpectancyCouncilCodes,
  lifeExpectancyExclusion,
  lifeExpectancyFor,
  locator
} from "../src/lib/life-expectancy";
import { LISTS, LIST_COUNCILS } from "../src/lib/council-lists";
import { PLACE_COUNT, UK_ONLY_COUNCIL_COUNT } from "../src/lib/coverage";
import { ENGLAND_AND_WALES, NORTHERN_IRELAND, SCOTLAND, siteMembersOf } from "../src/lib/areas/registry";
import { getIndexableSitePaths } from "../src/lib/site";
import { buildSearchIndex, indexedPaths } from "../src/lib/site-search";
import { DESCRIPTION_MAX, fitDescription } from "../src/lib/meta-description";
import { DASHES, LOADED_WORDS, RANKING_WORDS } from "../src/lib/map";

// The data file is read again here with fs, not through the module under test.
const file = JSON.parse(fs.readFileSync("src/data/live/life-expectancy.json", "utf8"));
type Est = { le: number; lci: number; uci: number; row: number };
type Area = { name: string; male: Record<string, Est>; female: Record<string, Est> };
const every = (group: Record<string, Area>) =>
  Object.entries(group).flatMap(([code, a]) =>
    (["male", "female"] as const).flatMap((sex) => (["birth", "at65"] as const).map((age) => ({ code, name: a.name, sex, age, e: a[sex][age] }))));
const all = [...every(file.councils), ...every(file.regions), ...every(file.countries)];

// Cells of lifeexpectancylocalareasuk.xlsx (ONS, Life expectancy for local areas of the UK,
// between 2001 to 2003 and 2023 to 2025 (provisional) edition, released 10 December 2026),
// sheet "1", columns N (LE), O (LCI) and P (UCI), read from the workbook on 15 December 2026.
// Four of the at-birth figures are also stated in ONS's bulletin of the same day (Main
// points): Hart males 83.6, Richmond upon Thames females 87.2, Blackpool males 74.2 and
// Glasgow City females 79.1.
const PINNED: Array<{ code: string; name: string; sex: "male" | "female"; age: "birth" | "at65"; row: number; le: number; lci: number; uci: number }> = [
  { code: "E06000009", name: "Blackpool", sex: "male", age: "birth", row: 382250, le: 74.2, lci: 73.6, uci: 74.8 },
  { code: "E06000009", name: "Blackpool", sex: "female", age: "birth", row: 382270, le: 79.3, lci: 78.7, uci: 79.9 },
  { code: "E07000089", name: "Hart", sex: "male", age: "birth", row: 386370, le: 83.6, lci: 82.9, uci: 84.2 },
  { code: "E09000027", name: "Richmond upon Thames", sex: "female", age: "birth", row: 393430, le: 87.2, lci: 86.7, uci: 87.6 },
  { code: "W06000015", name: "Cardiff", sex: "male", age: "at65", row: 398624, le: 18.6, lci: 18.3, uci: 18.8 },
  { code: "S12000049", name: "Glasgow City", sex: "female", age: "birth", row: 397990, le: 79.1, lci: 78.8, uci: 79.3 },
  { code: "N09000003", name: "Belfast", sex: "male", age: "birth", row: 395810, le: 76.5, lci: 76.1, uci: 76.9 },
  { code: "E92000001", name: "England", sex: "male", age: "birth", row: 395650, le: 79.7, lci: 79.7, uci: 79.7 },
  { code: "E12000002", name: "North West", sex: "female", age: "birth", row: 0, le: 82.2, lci: 82.1, uci: 82.3 }
];

describe("the source", () => {
  it("is the ONS edition released 10 December 2026, for 2023 to 2025, read from the workbook", () => {
    expect(LE_SOURCE.publisher).toBe("Office for National Statistics");
    expect(LE_SOURCE.title).toBe("Life expectancy for local areas of the United Kingdom: between 2001 to 2003 and 2023 to 2025");
    expect(LE_SOURCE.released).toBe("10 December 2026");
    expect(LE_RELEASED_ISO).toBe("2026-12-10");
    expect(LE_PERIOD).toBe("2023 to 2025");
    expect(LE_SOURCE.edition).toBe("between 2001 to 2003 and 2023 to 2025 (provisional)");
    expect(LE_SOURCE.columns).toEqual({ LE: "N", LCI: "O", UCI: "P" });
    const inputs = JSON.parse(fs.readFileSync("data/model/INPUTS.json", "utf8"));
    const input = inputs.inputs.find((i: { id: string }) => i.id === "ons_life_expectancy_local_areas_2023_2025");
    expect(input.sha256).toBe(LE_SOURCE.sha256);
    expect(input.sourceUrl).toBe(LE_SOURCE.sourceUrl);
    const manifest = JSON.parse(fs.readFileSync("data/raw/manifests/ons_life_expectancy.json", "utf8"));
    expect(manifest.current.fileSha256).toBe(LE_SOURCE.sha256);
    expect(manifest.current.sourceUrl).toBe(LE_SOURCE.sourceUrl);
    expect(manifest.attempts.at(-1).attempted_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("names publisher, dataset, edition, table and release date in the source line", () => {
    expect(LE_SOURCE_LINE).toBe("ONS, Life expectancy for local areas of the UK, between 2001 to 2003 and 2023 to 2025 (provisional) edition, table 1, released 10 December 2026");
  });

  it("quotes ONS's definition of period life expectancy from the cover sheet, in one sentence", () => {
    expect(file.quotes.periodBased).toBe(
      "The life expectancy estimates in this dataset are period based. They represent the average number of additional years a person would live if they experienced the area's age-specific mortality rates throughout the rest of their life."
    );
    expect(LE_DEFINITION_SENTENCE).toContain(`“${file.quotes.definition}”`);
    expect(LE_DEFINITION_SENTENCE).toMatch(/not a forecast/);
    expect(LE_DEFINITION_SENTENCE.match(/\. /g)).toBeNull();
  });
});

describe("coverage", () => {
  it("holds every UK council but the two ONS excludes, named by ONS's note", () => {
    expect(lifeExpectancyCouncilCodes()).toHaveLength(359);
    expect(PLACE_COUNT).toBe(318);
    expect(UK_ONLY_COUNCIL_COUNT).toBe(43);
    const ew = siteMembersOf(ENGLAND_AND_WALES);
    const held = ew.filter((c) => lifeExpectancyFor(c));
    expect(held).toHaveLength(316);
    expect(LE_EXCLUDED.map((e) => e.name).sort()).toEqual(["City of London", "Isles of Scilly"]);
    expect(ew.filter((c) => !lifeExpectancyFor(c)).sort()).toEqual(LE_EXCLUDED.map((e) => e.code).sort());
    expect(file.quotes.excluded).toBe("Estimates for Isles of Scilly and City of London are excluded because of insufficient population counts.");
    for (const country of [SCOTLAND, NORTHERN_IRELAND]) {
      for (const c of siteMembersOf(country)) expect(lifeExpectancyFor(c), c).not.toBeNull();
    }
    expect(Object.keys(file.regions)).toHaveLength(9);
    expect(Object.keys(file.countries).sort()).toEqual(["E92000001", "K02000001", "N92000002", "S92000003", "W92000004"]);
    // ONS publishes no England and Wales row in this table, and none is made.
    expect(file.countries[ENGLAND_AND_WALES]).toBeUndefined();
  });
});

describe("every figure", () => {
  it("has an interval that holds the estimate, to one decimal place, with a row of table 1", () => {
    expect(all.length).toBe((359 + 9 + 5) * 4);
    for (const { code, sex, age, e } of all) {
      expect(e.lci, `${code} ${sex} ${age}`).toBeLessThanOrEqual(e.le);
      expect(e.uci, `${code} ${sex} ${age}`).toBeGreaterThanOrEqual(e.le);
      for (const v of [e.le, e.lci, e.uci]) expect(Math.round(v * 10) / 10).toBe(v);
      expect(e.row).toBeGreaterThan(9);
    }
    // At birth and at 65 for one area and sex are 14 rows apart in the table.
    for (const group of [file.councils, file.regions, file.countries]) {
      for (const a of Object.values(group) as Area[]) {
        for (const sex of ["male", "female"] as const) expect(a[sex].at65.row - a[sex].birth.row).toBe(14);
      }
    }
    expect(new Set(all.map((x) => x.e.row)).size).toBe(all.length);
  });

  it("matches the pinned cells", () => {
    for (const p of PINNED) {
      const a = file.councils[p.code] ?? file.regions[p.code] ?? file.countries[p.code];
      expect(a.name).toBe(p.name);
      const e = a[p.sex][p.age];
      expect([e.le, e.lci, e.uci]).toEqual([p.le, p.lci, p.uci]);
      if (p.row) expect(e.row).toBe(p.row);
    }
    expect(locator(file.councils.E06000009.male.birth)).toBe("1!N382250:P382250");
  });

  const held = (() => {
    const inputs = JSON.parse(fs.readFileSync("data/model/INPUTS.json", "utf8")) as { stores?: Record<string, { default?: string }> };
    const root = (inputs.stores?.ukd?.default ?? "~/ukdemographics/data").replace(/^~/, process.env.HOME ?? "");
    const f = `${root}/raw/ons_life_expectancy/lifeexpectancylocalareasuk.xlsx`;
    return fs.existsSync(f) ? f : null;
  })();

  // About a minute and 2 GB: the sheet is 283 MB of XML. Runs where the workbook is held.
  it.skipIf(!held)("re-reads every published figure from the held workbook, row by row", () => {
    const XLSX = createRequire(import.meta.url)("xlsx");
    const wb = XLSX.readFile(held, { sheets: ["1"], dense: true });
    const ws = wb.Sheets["1"];
    // Dense sheets hold rows in "!data" in newer xlsx builds and on the sheet itself in older ones.
    const rows = ws["!data"] ?? ws;
    const cell = (ref: string) => {
      const { r, c } = XLSX.utils.decode_cell(ref);
      return rows[r]?.[c]?.v;
    };
    const AGE = { birth: "<1", at65: "65 to 69" } as const;
    const SEX = { male: "Male", female: "Female" } as const;
    const registry = JSON.parse(fs.readFileSync("src/data/lookups/area-registry.json", "utf8"));
    for (const { code, sex, age, e } of all) {
      const r = e.row;
      expect(cell(`A${r}`)).toBe(LE_PERIOD);
      const onsCode = String(cell(`E${r}`));
      const siteCode = registry.councils[onsCode]?.siteCode ?? onsCode;
      expect(siteCode, `row ${r}`).toBe(code);
      expect(cell(`F${r}`)).toBe(SEX[sex]);
      expect(cell(`H${r}`)).toBe(AGE[age]);
      expect([cell(`N${r}`), cell(`O${r}`), cell(`P${r}`)], `row ${r}`).toEqual([e.le, e.lci, e.uci]);
    }
    for (const p of PINNED.filter((x) => x.row)) expect([cell(`N${p.row}`), cell(`O${p.row}`), cell(`P${p.row}`)]).toEqual([p.le, p.lci, p.uci]);
  }, 600_000);
});

describe("comparisons", () => {
  it("set a council beside ONS's own region and country rows, never a sum", () => {
    expect(comparatorsFor("E06000009").map((c) => c.name)).toEqual(["North West", "England"]);
    expect(comparatorsFor("W06000015").map((c) => c.name)).toEqual(["Wales"]);
    expect(comparatorsFor("S12000049").map((c) => c.name)).toEqual(["Scotland", "United Kingdom"]);
    expect(comparatorsFor("N09000003").map((c) => c.name)).toEqual(["Northern Ireland", "United Kingdom"]);
    expect(comparatorsFor("E06000009")[0].area.female.birth.le).toBe(82.2);
    expect(lifeExpectancyExclusion("E06000053")?.name).toBe("Isles of Scilly");
    expect(lifeExpectancyExclusion("E06000009")).toBeNull();
  });
});

describe("the list page", () => {
  const spec = LISTS.lifeExpectancy;

  it("is in the sitemap and the search index, with a CSV", () => {
    expect(getIndexableSitePaths()).toContain("/life-expectancy/by-council/");
    expect(indexedPaths(buildSearchIndex()).has("/life-expectancy/by-council/")).toBe(true);
    expect(fs.existsSync(`src/pages${spec.csvPath}.ts`)).toBe(true);
  });

  it("charts every council with a figure, males and females at birth, from the data file", () => {
    const withFigure = LIST_COUNCILS.filter((c) => file.councils[c.code]);
    expect(withFigure).toHaveLength(316);
    expect(spec.chart.values).toEqual(withFigure.map((c) => file.councils[c.code].male.birth.le));
    expect(spec.extraCharts?.[0].values).toEqual(withFigure.map((c) => file.councils[c.code].female.birth.le));
    expect(spec.chart.markers).toEqual([
      { at: file.countries.E92000001.male.birth.le, label: "England" },
      { at: file.countries.W92000004.male.birth.le, label: "Wales" }
    ]);
  });

  it("lists every council A to Z, with No figure for the two ONS leaves out", () => {
    expect(LIST_COUNCILS).toHaveLength(318);
    for (const c of LIST_COUNCILS) {
      const cells = spec.cells(c.code);
      const a = file.councils[c.code];
      if (!a) {
        expect(cells.map((x) => x.text)).toEqual(["No figure", "No figure", "No figure", "No figure"]);
        continue;
      }
      expect(cells.map((x) => x.text)).toEqual([a.male.birth.le, a.female.birth.le, a.male.at65.le, a.female.at65.le].map((v: number) => v.toFixed(1)));
      expect(cells[0].sub).toBe(`95% interval ${a.male.birth.lci.toFixed(1)} to ${a.male.birth.uci.toFixed(1)}`);
    }
  });

  it("has a CSV with England, Wales, the regions and every council, each row with source, locator and date", () => {
    const rows = spec.csvRows();
    expect(rows).toHaveLength(2 + 9 + 318);
    expect(rows.slice(0, 2).map((r) => r.area_code)).toEqual(["E92000001", "W92000004"]);
    expect(rows.slice(11).map((r) => r.area_code)).toEqual(LIST_COUNCILS.map((c) => c.code));
    for (const r of rows) {
      expect(Object.keys(r).sort()).toEqual([...spec.csvColumns].sort());
      expect(r.source_date).toBe("2026-12-10");
      expect(String(r.source)).toContain("table 1");
      const a = file.councils[r.area_code as string] ?? file.regions[r.area_code as string] ?? file.countries[r.area_code as string];
      if (!a) {
        expect(r.male_at_birth).toBe("");
        expect(r.note).toBe(file.quotes.excluded);
        expect(r.source_locator).toBe("");
        continue;
      }
      expect([r.male_at_birth, r.male_at_birth_lower_95, r.male_at_birth_upper_95]).toEqual([a.male.birth.le, a.male.birth.lci, a.male.birth.uci]);
      expect([r.female_at_65, r.female_at_65_lower_95, r.female_at_65_upper_95]).toEqual([a.female.at65.le, a.female.at65.lci, a.female.at65.uci]);
      expect(r.source_locator).toBe([a.male.birth, a.female.birth, a.male.at65, a.female.at65].map((e: Est) => `1!N${e.row}:P${e.row}`).join("; "));
    }
  });

  it("leads its title and description with the subject, within the limit, with no ranking word", () => {
    expect(spec.title.startsWith("Life expectancy by local authority, 2023 to 2025")).toBe(true);
    const d = fitDescription(spec.descriptionParts);
    expect(d.startsWith("Life expectancy")).toBe(true);
    expect(d.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    const texts = [spec.heading, spec.title, d, spec.lead, spec.nationalSentence, spec.source, ...spec.notes, ...spec.columns, spec.chart.title, spec.chart.note];
    for (const t of texts) {
      expect(DASHES.test(t), t).toBe(false);
      expect(LOADED_WORDS.test(t), t).toBe(false);
      expect(RANKING_WORDS.test(t), t).toBe(false);
    }
  });

  it("the place block names no rank and keeps to the same words", () => {
    const markup = fs.readFileSync("src/components/LifeExpectancy.astro", "utf8").split(/^---$/m).slice(2).join("---").replace(/<style>[\s\S]*<\/style>/, "");
    expect(DASHES.test(markup)).toBe(false);
    expect(RANKING_WORDS.test(markup)).toBe(false);
    expect(LOADED_WORDS.test(markup)).toBe(false);
    expect(markup).toContain("<StatCard");
  });
});
