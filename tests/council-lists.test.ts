import fs from "node:fs";
import { describe, expect, it } from "vitest";

import {
  COUNCIL_LIST_CSVS,
  COUNCIL_LIST_PATHS,
  LISTS,
  LIST_BASE_YEAR,
  LIST_COUNCILS,
  LIST_KEYS,
  LIST_REGIONS,
  LIST_REGION_OPTIONS,
  LIST_YEAR,
  PUBLISHED_DAY,
  PUBLISHED_ISO,
  SORTABLE_LISTS,
  changeFigures,
  councilListLinks
} from "../src/lib/council-lists";
import { PLACE_COUNT } from "../src/lib/coverage";
import { buildPublicPlaceRegionPath, getIndexableSitePaths, getPublicPlaceRegions } from "../src/lib/site";
import { buildSearchIndex, indexedPaths } from "../src/lib/site-search";
import { fitDescription, DESCRIPTION_MAX } from "../src/lib/meta-description";
import { siteMembersOf } from "../src/lib/areas/registry";
import { DASHES, LOADED_WORDS, RANKING_WORDS } from "../src/lib/map";

// The data files are read again here with fs, not through the module under test, so a
// mistake in its joins or field names shows as a mismatch.
const read = (p: string) => JSON.parse(fs.readFileSync(p, "utf8"));
const est = read("src/data/live/population-estimates.json");
const den = read("src/data/live/ons-mye5-density.json");
const chg = read("src/data/live/population-change.json");
const registry = read("src/data/lookups/area-registry.json");
const EW = "K04000001";

// The four lists from the ONS mid-year estimates; life expectancy has tests of its own
// in tests/life-expectancy.test.ts.
const MYE_KEYS = LIST_KEYS.filter((k) => LISTS[k].family === "mye");

const PAGES = [
  "src/pages/population/by-council.astro",
  "src/pages/population-change/by-council.astro",
  "src/pages/population-density/by-council.astro",
  "src/pages/median-age/by-council.astro",
  "src/pages/life-expectancy/by-council.astro",
];

describe("the councils", () => {
  it("are every council in England and Wales in the area registry, one place page each", () => {
    expect(LIST_COUNCILS.length).toBe(PLACE_COUNT);
    const members: string[] = registry.groups[EW].members.map((m: string) => registry.councils[m].siteCode ?? m);
    expect(new Set(LIST_COUNCILS.map((c) => c.code))).toEqual(new Set(members));
    expect(LIST_COUNCILS.map((c) => c.code)).toEqual(expect.arrayContaining(siteMembersOf(EW)));
    const paths = new Set(getIndexableSitePaths());
    for (const c of LIST_COUNCILS) {
      expect(paths.has(c.href), c.href).toBe(true);
      expect(paths.has(c.changeHref), c.changeHref).toBe(true);
    }
  });

  it("are built A to Z by name, with one comparison by value, in the Order control", () => {
    const names = LIST_COUNCILS.map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    for (const p of PAGES) expect(fs.readFileSync(p, "utf8")).not.toMatch(/\.(sort|toSorted)\s*\(/);
    expect(fs.readFileSync("src/components/CouncilListPage.astro", "utf8").match(/\.(sort|toSorted)\s*\(/g)).toHaveLength(1);
    // The only sort in the module is by name.
    const lib = fs.readFileSync("src/lib/council-lists.ts", "utf8");
    expect(lib.match(/\.(sort|toSorted)\s*\(/g)).toHaveLength(1);
    expect(lib).toContain(".sort((a, b) => a.name.localeCompare(b.name))");
  });

  it("carry the registry's region, and the filter lists the English regions in code order then Wales", () => {
    for (const c of LIST_COUNCILS) {
      const council = Object.values(registry.councils).find((x: any) => (x.siteCode ?? x.code) === c.code) as any;
      const expected = council.region ? registry.groups[council.region].name : registry.groups[council.country].name;
      expect(c.region, c.name).toBe(expected);
      expect(LIST_REGIONS).toContain(c.region);
    }
    const regionCodes = Object.values(registry.groups).filter((g: any) => g.type === "region" && g.code.startsWith("E12")).map((g: any) => g.code).sort();
    expect(LIST_REGIONS).toEqual([...regionCodes.map((c: string) => registry.groups[c].name), "Wales"]);
  });
});

describe("every value is the data file's", () => {
  it("population: MYE4 for every council, and the table shows it", () => {
    for (const c of LIST_COUNCILS) {
      const a = est.areas[c.code];
      expect(LISTS.population.cells(c.code)[0].text).toBe(a.population.toLocaleString("en-GB"));
      expect(a.series[String(LIST_YEAR)]).toBe(a.population);
    }
  });

  it("change: both changes and their per cent from the MYE4 series", () => {
    for (const c of LIST_COUNCILS) {
      const s = est.areas[c.code].series;
      const f = changeFigures(c.code);
      expect([f.base, f.prev, f.now]).toEqual([s[String(LIST_BASE_YEAR)], s[String(LIST_YEAR - 1)], s[String(LIST_YEAR)]]);
      expect(f.year).toBe(s[String(LIST_YEAR)] - s[String(LIST_YEAR - 1)]);
      expect(f.span).toBe(s[String(LIST_YEAR)] - s[String(LIST_BASE_YEAR)]);
      expect(Math.abs(f.yearPct - (f.year / f.prev) * 100)).toBeLessThanOrEqual(0.05);
      expect(Math.abs(f.spanPct - (f.span / f.base) * 100)).toBeLessThanOrEqual(0.05);
      const cells = LISTS.change.cells(c.code);
      expect(cells[0].text).toBe(f.now.toLocaleString("en-GB"));
      expect(cells[1].sub).toContain(f.prev.toLocaleString("en-GB"));
      expect(cells[2].sub).toContain(f.base.toLocaleString("en-GB"));
      // The components file (MYEB3) holds the same population series.
      const years: number[] = chg.years;
      expect(chg.areas[c.code].population[years.indexOf(LIST_YEAR)]).toBe(f.now);
      expect(chg.areas[c.code].population[years.indexOf(LIST_YEAR - 1)]).toBe(f.prev);
    }
  });

  it("density and median age: MYE5 and MYE6 for every council", () => {
    for (const c of LIST_COUNCILS) {
      const d = den.areas[c.code];
      const [density, area, pop] = LISTS.density.cells(c.code);
      expect(density.text).toBe(d.densityPerSqKm.toLocaleString("en-GB"));
      expect(area.text).toBe(d.areaSqKm.toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
      expect(pop.text).toBe(est.areas[c.code].population.toLocaleString("en-GB"));
      expect(LISTS.medianAge.cells(c.code)[0].text).toBe(d.medianAge.toFixed(1));
      expect(d.medianAge).toBe(est.areas[c.code].medianAge);
    }
  });

  it("charts count every council once, from the same values as the table", () => {
    expect(MYE_KEYS).toEqual(["population", "change", "density", "medianAge"]);
    for (const k of MYE_KEYS) expect(LISTS[k].chart.values).toHaveLength(LIST_COUNCILS.length);
    expect(LISTS.medianAge.chart.values).toEqual(LIST_COUNCILS.map((c) => den.areas[c.code].medianAge));
    expect(LISTS.density.chart.values).toEqual(LIST_COUNCILS.map((c) => den.areas[c.code].densityPerSqKm / 1000));
  });
});

describe("ordering by a value (R631, 25 December 2026)", () => {
  it("is offered on the four neutral lists and no other", () => {
    expect([...SORTABLE_LISTS]).toEqual(["population", "change", "density", "medianAge"]);
    expect(LIST_KEYS.filter((k) => LISTS[k].sorts?.length)).toEqual([...SORTABLE_LISTS]);
    expect(LISTS.lifeExpectancy.sorts).toBeUndefined();
    expect(LIST_KEYS.flatMap((k) => (LISTS[k].sorts ?? []).map((s) => s.key))).toEqual(["population", "year", "span", "density", "median-age"]);
  });

  it("uses the figure the named column shows, read back from the table's text", () => {
    const number = (t: string) => Number(t.replace(/[,%+]/g, "").replace("\u2212", "-"));
    for (const k of SORTABLE_LISTS) {
      for (const s of LISTS[k].sorts!) {
        for (const c of LIST_COUNCILS) expect(s.value(c.code), `${k} ${s.key} ${c.name}`).toBeCloseTo(number(LISTS[k].cells(c.code)[s.column].text), 10);
        expect(RANKING_WORDS.test(s.label)).toBe(false);
        expect(LISTS[k].columns[s.column]).toBeDefined();
      }
    }
  });
});

describe("England and Wales is ONS's own row", () => {
  const ew = est.countries[EW];
  const fmt = (n: number) => n.toLocaleString("en-GB");

  it("and the council rows add up to it", () => {
    expect(LIST_COUNCILS.reduce((t, c) => t + est.areas[c.code].population, 0)).toBe(ew.population);
    expect(LIST_COUNCILS.reduce((t, c) => t + est.areas[c.code].series[String(LIST_BASE_YEAR)], 0)).toBe(ew.series[String(LIST_BASE_YEAR)]);
    expect(den.countries[EW].population).toBe(ew.population);
  });

  it("in each page's sentence", () => {
    expect(LISTS.population.nationalSentence).toContain(fmt(ew.population));
    expect(LISTS.population.nationalSentence).toContain(fmt(est.countries.E92000001.population));
    expect(LISTS.population.nationalSentence).toContain(fmt(est.countries.W92000004.population));
    const f = changeFigures(EW);
    expect(f.now).toBe(ew.population);
    expect(f.base).toBe(ew.series[String(LIST_BASE_YEAR)]);
    expect(LISTS.change.nationalSentence).toContain(fmt(Math.abs(f.year)));
    expect(LISTS.change.nationalSentence).toContain(fmt(Math.abs(f.span)));
    expect(LISTS.density.nationalSentence).toContain(fmt(den.countries[EW].densityPerSqKm));
    expect(LISTS.medianAge.nationalSentence).toContain(den.countries[EW].medianAge.toFixed(1));
  });
});

describe("the CSVs", () => {
  it("lead with England and Wales, then every council A to Z, with source and date on every row", () => {
    for (const k of MYE_KEYS) {
      const spec = LISTS[k];
      const rows = spec.csvRows();
      expect(rows).toHaveLength(LIST_COUNCILS.length + 1);
      expect(rows[0].area_code).toBe(EW);
      expect(rows.slice(1).map((r) => r.area_code)).toEqual(LIST_COUNCILS.map((c) => c.code));
      expect(spec.csvColumns).toContain("source");
      expect(spec.csvColumns).toContain("source_date");
      for (const r of rows) {
        for (const col of spec.csvColumns) expect(r[col], `${k} ${col}`).not.toBeUndefined();
        expect(Object.keys(r).sort()).toEqual([...spec.csvColumns].sort());
        expect(r.source_date).toBe(PUBLISHED_ISO);
        expect(String(r.source)).toContain(PUBLISHED_DAY);
      }
    }
  });

  it("change: the parts of the latest year are MYEB3's and add up to the MYE4 change", () => {
    const rows = LISTS.change.csvRows();
    const y = chg.years.indexOf(LIST_YEAR - 1);
    for (const r of rows) {
      const a = r.area_code === EW ? chg.englandAndWales : chg.areas[r.area_code];
      expect(r.births).toBe(a.births[y]);
      expect(r.deaths).toBe(a.deaths[y]);
      expect(r.international_migration_net).toBe(a.internationalIn[y] - a.internationalOut[y]);
      const sum = Number(r.births) - Number(r.deaths) + Number(r.moves_within_uk_net) + Number(r.international_migration_net) + Number(r.other_changes);
      expect(sum).toBe(r[`change_mid_${LIST_YEAR - 1}_to_mid_${LIST_YEAR}`]);
    }
  });

  it("density and median age: the published values, unrounded", () => {
    const d = LISTS.density.csvRows();
    const m = LISTS.medianAge.csvRows();
    for (let i = 1; i < d.length; i++) {
      const code = String(d[i].area_code);
      expect(d[i].land_area_sq_km).toBe(den.areas[code].areaSqKm);
      expect(d[i].people_per_sq_km).toBe(den.areas[code].densityPerSqKm);
      expect(m[i].median_age).toBe(den.areas[code].medianAge);
    }
  });
});

describe("the pages", () => {
  it("are in the sitemap and the search index, with a CSV each", () => {
    const paths = new Set(getIndexableSitePaths());
    for (const p of COUNCIL_LIST_PATHS) expect(paths.has(p), p).toBe(true);
    const indexed = indexedPaths(buildSearchIndex());
    for (const p of COUNCIL_LIST_PATHS) expect(indexed.has(p), p).toBe(true);
    expect(LIST_KEYS.map((k) => LISTS[k].csvPath)).toEqual([...COUNCIL_LIST_CSVS]);
    for (const csv of COUNCIL_LIST_CSVS) expect(fs.existsSync(`src/pages${csv}.ts`), csv).toBe(true);
  });

  it("have titles with the data year and descriptions within the limit", () => {
    for (const k of MYE_KEYS) {
      const spec = LISTS[k];
      expect(spec.title).toContain(`mid-${LIST_YEAR}`);
      expect(spec.title).toMatch(/by local authority/);
      const d = fitDescription(spec.descriptionParts);
      expect(d.length, d).toBeLessThanOrEqual(DESCRIPTION_MAX);
      expect(d.length).toBeGreaterThan(100);
    }
  });

  it("name the ONS table and publication date in the lead and source", () => {
    const tables = { population: "MYE4", change: "MYE4", density: "MYE5", medianAge: "MYE6" } as const;
    for (const k of MYE_KEYS) {
      expect(LISTS[k].lead).toContain(`table ${tables[k as keyof typeof tables]}`);
      expect(LISTS[k].lead).toContain(PUBLISHED_DAY);
      expect(LISTS[k].source).toContain(`table ${tables[k as keyof typeof tables]}`);
      expect(LISTS[k].source).toContain(PUBLISHED_DAY);
    }
  });

  it("put no dash, loaded word or ranking word in anything people read", () => {
    const texts: string[] = [];
    for (const k of LIST_KEYS) {
      const s = LISTS[k];
      texts.push(s.heading, s.title, s.lead, s.nationalSentence, s.source, s.chart.title, s.chart.axisLabel, s.chart.note, ...s.notes, ...s.columns);
      for (const c of s.extraCharts ?? []) texts.push(c.title, c.axisLabel, c.note);
      texts.push(...LIST_COUNCILS.slice(0, 5).flatMap((c) => s.cells(c.code).map((x) => `${x.text} ${x.sub ?? ""}`)));
      for (const r of s.csvRows().slice(0, 3)) texts.push(Object.values(r).join(" "));
    }
    for (const t of texts) {
      expect(DASHES.test(t), t).toBe(false);
      expect(LOADED_WORDS.test(t), t).toBe(false);
      expect(RANKING_WORDS.test(t), t).toBe(false);
    }
    const markup = fs.readFileSync("src/components/CouncilListPage.astro", "utf8").split(/^---$/m).slice(2).join("---").replace(/<style>[\s\S]*<\/style>/, "");
    expect(DASHES.test(markup)).toBe(false);
    expect(RANKING_WORDS.test(markup.replace(/<script[\s\S]*<\/script>/, ""))).toBe(false);
  });
});

describe("links to the lists from place, region and county pages", () => {
  it("the region options match the filter and the region pages, so ?region=<slug> opens the right one", () => {
    expect(LIST_REGION_OPTIONS.map((o) => o.name)).toEqual(LIST_REGIONS);
    for (const o of LIST_REGION_OPTIONS) {
      expect(registry.groups[o.code].name).toBe(o.name);
      expect(o.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
    // Every region page (the English regions and Wales) has an option, and its slug is the page's.
    const regionPages = getPublicPlaceRegions().map((r) => r.regionName);
    expect(new Set(regionPages)).toEqual(new Set(LIST_REGIONS));
    for (const o of LIST_REGION_OPTIONS) expect(buildPublicPlaceRegionPath(o.name)).toBe(`/places/regions/${o.slug}/`);
    expect(new Set(LIST_REGION_OPTIONS.map((o) => o.slug)).size).toBe(LIST_REGION_OPTIONS.length);
  });

  it("without a region: one unfiltered link to each list, saying what the reader gets", () => {
    const links = councilListLinks();
    expect(links.map((l) => l.href)).toEqual(LIST_KEYS.map((k) => LISTS[k].path));
    expect(links.map((l) => l.text)).toEqual([
      "Population of every council, A to Z",
      `Change since mid-${LIST_BASE_YEAR} for every council, A to Z`,
      "People per square kilometre in every council, A to Z",
      "Median age of every council, A to Z",
      "Life expectancy in every council, A to Z",
    ]);
  });

  it("with a region: each list opened with the region filter set, and the region named", () => {
    const nw = councilListLinks("North West");
    expect(nw.map((l) => l.href)).toEqual(LIST_KEYS.map((k) => `${LISTS[k].path}?region=north-west`));
    expect(nw[0].text).toBe("Population of every council in the North West, A to Z");
    const wales = councilListLinks("Wales");
    expect(wales.map((l) => l.href)).toEqual(LIST_KEYS.map((k) => `${LISTS[k].path}?region=wales`));
    expect(wales[3].text).toBe("Median age of every council in Wales, A to Z");
    expect(() => councilListLinks("Lancashire")).toThrow(/not a region/);
  });

  it("put no dash, loaded word or ranking word in any link text", () => {
    for (const r of [undefined, ...LIST_REGIONS]) {
      for (const l of councilListLinks(r)) {
        expect(DASHES.test(l.text), l.text).toBe(false);
        expect(LOADED_WORDS.test(l.text), l.text).toBe(false);
        expect(RANKING_WORDS.test(l.text), l.text).toBe(false);
      }
    }
  });

  it("are drawn by the place, region and county templates", () => {
    expect(fs.readFileSync("src/pages/places/[slug].astro", "utf8")).toContain("councilListLinks()");
    expect(fs.readFileSync("src/pages/places/regions/[region].astro", "utf8")).toContain("councilListLinks(regionName)");
    expect(fs.readFileSync("src/pages/places/counties/[county].astro", "utf8")).toContain("councilListLinks()");
  });
});
