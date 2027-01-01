import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { FIXTURES, MARKER, SCOTTISH, makeFixture } from "./fixtures/uk-projections/make.mjs";
import { GREAT_BRITAIN, NORTHERN_IRELAND, SCOTLAND, UNITED_KINGDOM } from "../src/lib/areas/registry";
import {
  GROUP_ORDER, NI_ROMA_COUNT, NI_ROMA_PLACEMENT, NO_RANGE_FOR_TOTAL, NO_RANGE_IN_NORTHERN_IRELAND, NO_RANGE_IN_SCOTLAND, ROLES, SCOTTISH_PAST_MISSES,
  councilProjection, councilProjectionCsvRows, coverageSentences, filledSentences, groupPanels, nationCsvRows,
  nationProjectionPath, nationProjections, nationView, noRangeSentences, projectionSourceRows, SCOTTISH_ARAB_COUNTS, SCOTTISH_CLOSE_FIGURES, scottishCouncilsShown, scottishOtherGrowth, shownWords,
} from "../src/lib/nation-projections";
import { niEvidence, scotlandEvidence } from "../src/components/methodology/uk-evidence";
import { UK_PROJECTION_PAGE_PATHS } from "../src/lib/site";
import { buildSearchIndex } from "../src/lib/site-search";
import type { ProjectionFiles } from "../src/lib/uk-projection-types";
import { LIVE_FILES, projectedYears } from "../src/lib/uk-projections";

// The projection pages of the UK and its nations, and the section on a Scottish council's
// page (docs/model/UK_RELEASE_CONTRACT.md, section 7, "Session 5"). Every fixture's figures
// are invented: these check what is shown and said, never a value.

const fixture = (name: string) => makeFixture(name) as unknown as ProjectionFiles;
const files = Object.fromEntries(FIXTURES.map((f) => [f, fixture(f)])) as Record<string, ProjectionFiles>;
const awaiting = { ...LIVE_FILES, uk: { ...LIVE_FILES.uk, status: "awaiting" as const } };
const CODES = [UNITED_KINGDOM, GREAT_BRITAIN, NORTHERN_IRELAND, SCOTLAND];
const DASH = /[\u2013\u2014]|\s-\s/;

describe("with the switch off", () => {
  it("has no page, no section, no search entry and no download row", () => {
    expect(nationProjections(awaiting)).toEqual([]);
    expect(nationProjectionPath(UNITED_KINGDOM, awaiting)).toBeNull();
    expect(councilProjection(SCOTTISH.both, awaiting)).toBeNull();
    expect(councilProjectionCsvRows(SCOTTISH.both, awaiting)).toEqual([]);
    expect(projectionSourceRows(awaiting)).toEqual([]);
    const index = buildSearchIndex([], awaiting);
    expect(index.types).not.toHaveProperty("uk-projection");
    expect(index.sources).not.toHaveProperty("uk-projection");
    expect(index.entries.some((e) => e.path.includes("population-projection"))).toBe(false);
  });
});

describe.each(FIXTURES)("on the %s fixture", (name) => {
  const f = files[name], years = projectedYears(f);

  it("has the four pages site.ts lists", () => {
    expect(nationProjections(f).map((n) => n.path)).toEqual([...UK_PROJECTION_PAGE_PATHS]);
  });

  it("finds each of them in the search by projection, forecast and the last year", () => {
    const entries = buildSearchIndex([], f).entries.filter((e) => e.type === "uk-projection");
    expect(entries.map((e) => e.path).sort()).toEqual([...UK_PROJECTION_PAGE_PATHS].sort());
    for (const e of entries) for (const word of ["projection", "forecast", years.at(-1)!]) expect(e.words!.split(" ")).toContain(word);
  });

  it("gives White British for Scotland only", () => {
    for (const code of CODES) {
      const v = nationView(code, f);
      for (const role of ROLES) for (const y of v.years) {
        const shares = v.figures[role][y]?.shares ?? {};
        expect("white_british" in shares, `${code} ${role} ${y}`).toBe(code === SCOTLAND && v.figures[role][y] !== undefined);
      }
    }
  });

  it("calls a total by its area's name only when every area has a figure", () => {
    for (const code of CODES) {
      const v = nationView(code, f);
      const figures = ROLES.flatMap((role) => v.years.flatMap((y) => v.figures[role][y] ?? []));
      expect(figures.length).toBeGreaterThan(0);
      for (const x of figures) {
        if (x.complete) expect(x.name).toBe(v.name);
        else expect(x.name).toBe(`The ${x.areasShown} of ${x.areasInTotal} areas shown in ${v.name}`);
      }
      const said = coverageSentences(v, f);
      expect(said.length > 0).toBe(figures.some((x) => !x.complete));
      if (said.length) expect(said.join(" ")).toContain("the areas shown");
    }
  });

  it("writes a CSV row for every year of ONS's total and for every share shown, and no range", () => {
    for (const code of CODES) {
      const v = nationView(code, f), rows = nationCsvRows(code, f);
      expect(rows.filter((r) => r.measure === "population_projection")).toHaveLength(v.population.series.length);
      const shares = rows.filter((r) => r.measure !== "population_projection");
      expect(shares).toHaveLength(ROLES.flatMap((role) => v.years.map((y) => Object.keys(v.figures[role][y]?.shares ?? {}).length)).reduce((a, b) => a + b, 0));
      for (const r of shares) {
        expect(r.source_locator).toContain("range=none;level=none");
        expect(r.rule).toBe(String(r.measure).endsWith("same_number") ? "same-number" : "same-rate");
        expect(r.year_label).not.toBe("");
        expect(r.area_code === "").toBe(String(r.area_name).includes("areas shown"));
      }
    }
  });

  it("has a section for each of Scotland's councils and none for a Northern Irish district", () => {
    const councils = scottishCouncilsShown(f);
    expect(councils).toHaveLength(Object.values(f.uk.areas).filter((a) => a.level === "council").length);
    expect(councils.map((c) => c.name)).toEqual(councils.map((c) => c.name).sort((a, b) => a.localeCompare(b)));
    for (const c of councils) expect(councilProjection(c.code, f)).not.toBeNull();
    expect(councilProjection("N09000003", f)).toBeNull();
    expect(councilProjection(NORTHERN_IRELAND, f)).toBeNull();
  });

  it("writes no row for a stopped figure", () => {
    for (const code of Object.values(SCOTTISH)) {
      const p = councilProjection(code, f)!, rows = councilProjectionCsvRows(code, f);
      for (const role of ROLES) for (const y of years) {
        const mine = rows.filter((r) => r.period === `${y} projection` && r.measure.endsWith("same_number") === (role === "second"));
        expect(mine.length > 0, `${code} ${role} ${y}`).toBe(p.figures[role][y] !== undefined);
      }
    }
  });

  it("draws a panel for each group given and ends each line where its figure stops", () => {
    for (const code of Object.values(SCOTTISH)) {
      const p = councilProjection(code, f)!;
      for (const panel of groupPanels(p.figures, { year: 2021, shares: p.record.base2021.groups }, f)) {
        expect(GROUP_ORDER).toContain(panel.group);
        for (const l of panel.lines) expect(l.points.map((x) => String(x.year))).toEqual(years.filter((y) => p.figures[l.role][y]));
      }
    }
  });

  it("writes plain sentences, with no dash as punctuation", () => {
    for (const code of CODES) {
      const v = nationView(code, f);
      for (const s of [...coverageSentences(v, f), ...(filledSentences(v, f) ?? []), ...noRangeSentences(code)]) expect(s.replaceAll(MARKER, "")).not.toMatch(DASH);
    }
  });
});

describe("where the growth of Scotland's Other group comes from", () => {
  const f = files.complete, last = projectedYears(f).at(-1)!;
  /** Scotland's Other share in the last year set by hand, on each figure. */
  const withOther = (first: number, second: number, complete = true) => {
    const g = structuredClone(f), t = g.uk.totals[SCOTLAND];
    for (const [role, v] of [["published", first], ["second", second]] as const) Object.assign(t[role]!.years[last]!, { complete, groups: { ...t[role]!.years[last]!.groups, other: v } });
    return g;
  };
  it("gives the counts of the held tables: the council rows for 2022, and the proposal's table for both years", () => {
    const c = JSON.parse(fs.readFileSync("src/data/live/scotland-census-ethnic-group.json", "utf8"));
    const at = c.categories.findIndex((x: { label: string }) => x.label === "Other ethnic groups: Arab, Arab Scottish or Arab British");
    const councils = Object.values(c.areas) as Array<{ counts: number[] }>;
    expect(councils).toHaveLength(32);
    expect(councils.reduce((n, a) => n + a.counts[at], 0)).toBe(SCOTTISH_ARAB_COUNTS[2022]);
    expect(fs.readFileSync("docs/model/SCOTLAND_FORECAST_PROPOSAL.md", "utf8")).toContain("| Arab | no category | 9,366 | 22,311 | 2.38 |");
    expect(scottishOtherGrowth(f)).toContain("counted 9,366 Arab people in Scotland in 2011 and 22,311 in 2022");
  });
  it("reads Scotland's two shares from the files, and says it grows much less only where it does", () => {
    expect(scottishOtherGrowth(withOther(4.18, 2.21))).toContain(`the Other group grows much less: it is 2.2 per cent of Scotland's residents in ${last}, against 4.2 per cent on the first.`);
    for (const g of [withOther(4.18, 3.9), withOther(4.18, 2.21, false)]) expect(scottishOtherGrowth(g)).not.toContain("much less");
  });
  it("gives no cause, is not worded as a range, and does not clash with the line on close figures", () => {
    const s = scottishOtherGrowth(withOther(4.18, 2.21));
    expect(s).not.toMatch(/\b(?:because|due to|range|between|highest|lowest|at least|at most|asylum|refugee|students?)\b/i);
    expect(s).not.toMatch(DASH);
    expect(SCOTTISH_CLOSE_FIGURES).toContain("Other group apart from Arab");
  });
  it("is the one wording every surface uses", () => {
    for (const p of ["src/components/ScottishProjection.astro", "src/components/NationProjectionPage.astro", "src/components/methodology/UkRelease.astro"]) {
      const page = fs.readFileSync(p, "utf8");
      expect(page, p).toContain("{scottishOtherGrowth()}");
      expect(page, p).not.toMatch(/9,366|22,311/);
    }
    expect(projectionSourceRows(f).find((r) => r.id === "ukd-uk-projections")!.note).toContain(scottishOtherGrowth(f));
  });
});

describe("what a page says", () => {
  it("gives the reason for no range on every nation page", () => {
    expect(noRangeSentences(UNITED_KINGDOM)).toEqual([NO_RANGE_FOR_TOTAL]);
    expect(noRangeSentences(SCOTLAND)).toEqual([NO_RANGE_FOR_TOTAL, SCOTTISH_PAST_MISSES, NO_RANGE_IN_SCOTLAND]);
    expect(noRangeSentences(NORTHERN_IRELAND)).toEqual([NO_RANGE_IN_NORTHERN_IRELAND]);
  });

  it("puts what a council shows in a few words", () => {
    const f = files.incomplete;
    expect(shownWords(SCOTTISH.both, f)).toBe("both figures in every year");
    expect(shownWords(SCOTTISH.secondOnly, f)).toBe("both figures in 2031, one figure from 2041");
    expect(shownWords(SCOTTISH.stopped, f)).toBe("both figures in 2031, no figure from 2041");
  });

  it("names Northern Ireland where its second figure stands in for its published one", () => {
    const said = filledSentences(nationView(UNITED_KINGDOM, files.complete), files.complete)!.join(" ");
    expect(said).toContain("Northern Ireland is one of them in 2041, 2051 and 2061.");
    expect(filledSentences(nationView(NORTHERN_IRELAND, files.complete), files.complete)).toBeNull();
  });

  // The words on the two back-tests in NationProjectionPage.astro rest on these scores.
  it("matches the scored records", () => {
    const scotland = scotlandEvidence();
    expect(scotland.rows.filter((r) => !r.tests.slice(0, 3).every(Boolean))).toEqual([]);
    expect(scotland.rows.filter((r) => !r.tests[3]).map((r) => r.label)).toEqual(["Mixed"]);
    const ni = niEvidence();
    for (const g of ["black", "other"]) {
      const r = ni.rows.find((x) => x.group === g)!, missed = 1 - Number(r.projected) / Number(r.census);
      expect(missed, g).toBeGreaterThan(0.45);
      expect(missed, g).toBeLessThan(0.55);
    }
  });

  it("has one page file for the four addresses, which builds none with the switch off", () => {
    // A file at a fixed address is built whatever getStaticPaths returns.
    for (const slug of ["united-kingdom", "great-britain", "scotland", "northern-ireland"]) expect(fs.existsSync(`src/pages/places/${slug}/population-projection.astro`)).toBe(false);
    expect(fs.readFileSync("src/pages/places/[nation]/population-projection.astro", "utf8")).toContain("nationProjections()");
  });
});

describe("Roma in Northern Ireland", () => {
  const ni = JSON.parse(fs.readFileSync("src/data/live/ni-census-ethnic-group.json", "utf8"));
  const count = (label: string) => ni.northernIreland.counts[ni.categories.findIndex((c: { label: string }) => c.label === label)];
  it("is NISRA's own count, and is in Other where a release holds Northern Ireland", () => {
    expect(ni.sources.northernIreland.table).toBe("C21005NI");
    expect(count("Roma")).toBe(NI_ROMA_COUNT);
    if (LIVE_FILES.uk.status !== "published") return;
    const { groups_absolute } = LIVE_FILES.uk.areas[NORTHERN_IRELAND].census;
    expect(groups_absolute.other).toBe(count("Roma") + count("Arab") + count("Other ethnicities"));
    expect(groups_absolute.white).toBe(count("White") + count("Irish Traveller"));
  });
  it("is said in sources.csv", () => {
    const f = files[FIXTURES[0]];
    expect(projectionSourceRows(f).find((r) => r.id === "ukd-uk-projections")!.note).toContain(NI_ROMA_PLACEMENT);
  });
});
