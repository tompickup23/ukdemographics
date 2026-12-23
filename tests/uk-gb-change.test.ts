/**
 * Population change for the United Kingdom and Great Britain, from ONS's table MYEB5 of the
 * UK detailed time series, release MYE25UK (src/lib/publisher-change.ts, publisher "ons",
 * built by readOnsMyeb5() in scripts/build/build-uk-components.mjs).
 *
 * The rule since 23 December 2026: an account is published only where the gap between its
 * parts and the change in population is 0 or within the publisher's rounding, here 100,
 * because Scotland's migration figures in MYEB5 are whole hundreds. The gap is shown as its
 * own line. These tests check the committed file as the build did, pin the three gap years,
 * check the two rows against ONS's country rows the site already holds, and, where the
 * workbook is held (not in CI), re-read every figure from it by its cell.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

import {
  GAP_KEY,
  GAP_LABEL,
  PUB_CSV_COLUMNS,
  flowsFor,
  ledgerRows,
  partsFor,
  pubChangeFor,
  pubChecks,
  pubCsvRows,
  pubSpanSentences,
  pubYearParts,
  pubYearSentences,
  roundingGaps
} from "../src/lib/publisher-change";
import { topicTitle } from "../src/lib/area-headline";
import { canReport } from "../src/lib/areas/dataset-coverage";
import { publisherChangePaths } from "../src/lib/site";
import { DASHES } from "../src/lib/map";

const UK = "K02000001";
const GB = "K03000001";
const EW = "K04000001";
const SCOTLAND = "S92000003";
const NI = "N92000002";

const raw = JSON.parse(fs.readFileSync("src/data/live/population-change-publishers.json", "utf8"));
const ukObserved = JSON.parse(fs.readFileSync("src/data/live/age-pyramids-uk.json", "utf8"));
const ukChange = JSON.parse(fs.readFileSync("src/data/live/population-change-uk.json", "utf8"));
const YEARS: number[] = raw.toMidYears;
const sum = (a: number[]) => a.reduce((t, v) => t + v, 0);

// The gaps, read from the workbook on 23 December 2026: population_<to> minus
// (population_<to - 1> + births - deaths + internal_net + international_net + other_change).
const GAPS = [{ to: 2012, gap: 100 }, { to: 2017, gap: -100 }, { to: 2020, gap: -100 }];

describe("UK and Great Britain population change: coverage", () => {
  it("holds the UK and Great Britain from ONS, at their own addresses, in the sitemap", () => {
    for (const code of [UK, GB]) {
      expect(raw.areas[code].publisher).toBe("ons");
      expect(raw.areas[code].kind).toBe("country");
      // ONS's own row, not a sum: the file holds Northern Ireland's councils only, so the
      // coverage rule still refuses to build a UK or Great Britain figure from councils.
      expect(canReport("population-change-publishers", code).ok).toBe(false);
    }
    expect(pubChangeFor(UK).path).toBe("/places/united-kingdom/population-change/");
    expect(pubChangeFor(GB).path).toBe("/places/great-britain/population-change/");
    expect(pubChangeFor(UK).csvPath).toBe("/data/population-change/united-kingdom.csv");
    expect(pubChangeFor(GB).csvPath).toBe("/data/population-change/great-britain.csv");
    for (const code of [UK, GB]) expect(publisherChangePaths()).toContain(pubChangeFor(code).path);
    expect(pubChangeFor(UK).prose).toBe("the United Kingdom");
    expect(pubChangeFor(GB).prose).toBe("Great Britain");
  });

  it("is ONS's table MYEB5, release MYE25UK, the same edition as the pyramids", () => {
    const s = raw.publishers.ons.source;
    expect(s.publisher).toBe("Office for National Statistics");
    expect(s.sheet).toBe("MYEB5");
    expect(s.fileName).toBe("myebtablesuk20112025.xlsx");
    expect(s.fileSha256).toBe(ukObserved.source.fileSha256);
    expect(s.release).toBe("Release number: MYE25UK");
    expect(s.published).toBe("1 October 2026");
    expect(s.rounding).toBe(100);
    expect(s.corrected).toBeUndefined();
    expect(YEARS[0]).toBe(2012);
    expect(YEARS.at(-1)).toBe(2025);
  });
});

describe("UK and Great Britain population change: the rule", () => {
  it.each([UK, GB])("%s: the parts give the change in every year but three, which miss it by 100", (code) => {
    const v = raw.areas[code].values;
    const gap: number[] = raw.areas[code].gap;
    expect(gap).toHaveLength(YEARS.length);
    YEARS.forEach((to, i) => {
      const parts = v.start[i] + v.births[i] - v.deaths[i] + v.internalNet[i] + v.internationalNet[i] + v.other[i];
      expect(v.end[i] - parts, `${code} to mid-${to}`).toBe(gap[i]);
      expect(Math.abs(gap[i])).toBeLessThanOrEqual(raw.publishers.ons.source.rounding);
      expect(v.natural[i]).toBe(v.births[i] - v.deaths[i]);
      expect(v.internationalNet[i]).toBe(v.internationalIn[i] - v.internationalOut[i]);
      if (i > 0) expect(v.start[i]).toBe(v.end[i - 1]);
    });
    expect(roundingGaps(pubChangeFor(code))).toEqual(GAPS);
    // The library's own check: every year's parts and gap give the change.
    for (const to of YEARS) {
      const p = partsFor(pubChangeFor(code), to);
      expect(p.natural + sum(p.flows.map((f) => f.net)) + p.other + p.gap).toBe(p.change);
    }
  });

  it("records the gaps the build accepted, and no account it refused", () => {
    const c = pubChecks("ons");
    expect(c.accountFailures).toBe(0);
    expect(c.gaps.map((g) => [g.code, g.to, g.gap])).toEqual([UK, GB].flatMap((code) => GAPS.map((g) => [code, g.to, g.gap])));
    expect(c.unionCells).toBe(254);
    expect(c.unionFailures).toBe(0);
    expect(c.populations).toBe(56);
    // NISRA's accounts are exact, and carry no gap.
    expect(pubChecks("nisra").gaps).toEqual([]);
    expect(raw.areas[NI].gap).toBeUndefined();
  });

  it("is the same gap the old rule refused, and Scotland's: the rows for England and Wales and Northern Ireland are exact", () => {
    for (const code of [UK, GB, SCOTLAND]) {
      const refused = ukChange.refused[code].failures
        .filter((f: { problems: string[] }) => f.problems.some((x) => x.startsWith("the parts give")))
        .map((f: { year: number }) => f.year);
      expect(refused).toEqual(GAPS.map((g) => g.to));
    }
    expect(Object.keys(ukChange.countries)).toEqual(expect.arrayContaining([EW, NI]));
  });
});

describe("UK and Great Britain population change: against ONS's own rows", () => {
  it.each([UK, GB])("%s: every start and end population equals the pyramid page's", (code) => {
    const v = raw.areas[code].values;
    const totals: number[] = ukObserved.countries[code].totals;
    YEARS.forEach((to, i) => {
      expect(v.start[i]).toBe(totals[ukObserved.years.indexOf(to - 1)]);
      expect(v.end[i]).toBe(totals[ukObserved.years.indexOf(to)]);
    });
  });

  it("the UK's populations are England and Wales, Scotland and Northern Ireland together, every year", () => {
    const t = (code: string) => ukObserved.countries[code].totals as number[];
    t(UK).forEach((v, i) => expect(v).toBe(t(EW)[i] + t(SCOTLAND)[i] + t(NI)[i]));
    t(GB).forEach((v, i) => expect(v).toBe(t(EW)[i] + t(SCOTLAND)[i]));
  });

  it("the UK less Great Britain is ONS's Northern Ireland row, in every part, every year", () => {
    const uk = raw.areas[UK].values;
    const gb = raw.areas[GB].values;
    const ni = ukChange.countries[NI];
    YEARS.forEach((to, i) => {
      expect(uk.births[i] - gb.births[i], `births ${to}`).toBe(ni.births[i]);
      expect(uk.deaths[i] - gb.deaths[i], `deaths ${to}`).toBe(ni.deaths[i]);
      expect(uk.internalNet[i] - gb.internalNet[i], `internal ${to}`).toBe(ni.internalIn[i] - ni.internalOut[i]);
      expect(uk.internationalIn[i] - gb.internationalIn[i], `international in ${to}`).toBe(ni.internationalIn[i]);
      expect(uk.internationalOut[i] - gb.internationalOut[i], `international out ${to}`).toBe(ni.internationalOut[i]);
      expect(uk.other[i] - gb.other[i], `other ${to}`).toBe(ni.other[i]);
    });
  });

  it("Great Britain less England and Wales leaves Scotland's migration in whole hundreds", () => {
    const gb = raw.areas[GB].values;
    const ew = ukChange.countries[EW];
    YEARS.forEach((to, i) => {
      const internal = gb.internalNet[i] - (ew.internalIn[i] - ew.internalOut[i]);
      const intIn = gb.internationalIn[i] - ew.internationalIn[i];
      const intOut = gb.internationalOut[i] - ew.internationalOut[i];
      for (const v of [internal, intIn, intOut]) expect(Math.abs(v % 100), `Scotland ${to}`).toBe(0);
    });
  });
});

describe("UK and Great Britain population change: words and download", () => {
  it("gives ONS's internal migration as a net figure only, and the UK's is not zero", () => {
    for (const code of [UK, GB]) {
      const c = pubChangeFor(code);
      expect(flowsFor(c).map((f) => [f.in, f.out, f.net])).toEqual([[null, null, "internalNet"], ["internationalIn", "internationalOut", "internationalNet"]]);
      expect(pubYearSentences(c).join(" ")).toMatch(/ONS gives internal migration only as a net figure/);
    }
    expect(raw.areas[UK].values.internalNet.some((v: number) => v !== 0)).toBe(true);
  });

  it("states its sentences from the data, with no dashes, and the UK with its article", () => {
    for (const code of [UK, GB]) {
      const c = pubChangeFor(code);
      const text = [...pubYearSentences(c), ...pubSpanSentences(c)].join(" ");
      expect(text).not.toMatch(DASHES);
      expect(text).not.toMatch(/of United Kingdom/);
    }
    const uk = pubChangeFor(UK);
    const last = pubYearParts(uk).at(-1)!;
    expect(pubYearSentences(uk)[0]).toBe(
      `Between mid-2024 and mid-2025 the population of the United Kingdom rose by ${last.change.toLocaleString("en-GB")}, from ${last.start.toLocaleString("en-GB")} to ${last.end.toLocaleString("en-GB")}, ONS estimates.`
    );
    // The span adds up only with the difference left by rounding, so it names it.
    expect(pubSpanSentences(uk)[1]).toMatch(/the difference left by rounding took away 100\.$/);
  });

  it("puts the difference left by rounding in the ledger only in a year that has one", () => {
    const c = pubChangeFor(UK);
    expect(ledgerRows(c, partsFor(c, 2012)).map((r) => r.label)).toContain(GAP_LABEL);
    expect(ledgerRows(c, partsFor(c, 2025)).map((r) => r.label)).not.toContain(GAP_LABEL);
  });

  it("gives every figure in the CSV with its cell, and the gap as a row of its own in three years", () => {
    for (const code of [UK, GB]) {
      const c = pubChangeFor(code);
      const rows = pubCsvRows(c);
      expect(Object.keys(rows[0])).toEqual([...PUB_CSV_COLUMNS]);
      expect(rows).toHaveLength(raw.publishers.ons.categories.length * YEARS.length + GAPS.length);
      const gapRows = rows.filter((r) => r.category === GAP_KEY);
      expect(gapRows.map((r) => [r.to_mid_year, r.value])).toEqual(GAPS.map((g) => [g.to, g.gap]));
      for (const r of gapRows) expect(r.source_locator).toMatch(/^worked out by UK Demographics: .*; not a figure ONS publishes$/);
      for (const r of rows.filter((x) => x.category !== GAP_KEY)) expect(r.source_locator).toMatch(/^file=myebtablesuk20112025\.xlsx;sheet=MYEB5;row=\d+;cell=[A-Z]+\d+$/);
      expect(rows.map((r) => String(r.value)).join(" ")).not.toMatch(DASHES);
    }
  });

  it("keeps both titles within 85 characters", () => {
    for (const code of [UK, GB]) {
      const c = pubChangeFor(code);
      const title = topicTitle(c.name, "population change", "births, deaths and migration", `${YEARS[0] - 1} to ${YEARS.at(-1)}`);
      expect(title.length).toBeLessThanOrEqual(85);
      expect(title).toMatch(new RegExp(`^${c.name} population change`));
    }
  });
});

// The workbook is held outside git, so not in CI.
const held = (() => {
  const inputs = JSON.parse(fs.readFileSync("data/model/INPUTS.json", "utf8")) as { stores?: Record<string, { default?: string }> };
  const root = (inputs.stores?.ukd?.default ?? "~/ukdemographics/data").replace(/^~/, process.env.HOME ?? "");
  const file = `${root}/raw/ons_mye_uk/myebtablesuk20112025.xlsx`;
  return fs.existsSync(file) ? file : null;
})();

describe.skipIf(!held)("UK and Great Britain population change: the held workbook", () => {
  const XLSX = createRequire(import.meta.url)("xlsx");
  const wb = held ? XLSX.readFile(held, { sheets: ["Notes", "MYEB5"] }) : null;
  const v = (sheet: string, cell: string) => wb.Sheets[sheet][cell]?.v;

  it("holds the pinned cells, read on 23 December 2026", () => {
    // MYEB5 row 2 is the header, row 3 the United Kingdom, row 4 Great Britain.
    expect(v("MYEB5", "A3")).toBe(UK);
    expect(v("MYEB5", "A4")).toBe(GB);
    expect([v("MYEB5", "C2"), v("MYEB5", "D2"), v("MYEB5", "I2"), v("MYEB5", "M2"), v("MYEB5", "N2")]).toEqual(["population_2011", "births_2012", "internal_net_2012", "other_change_2012", "population_2012"]);
    expect([v("MYEB5", "C3"), v("MYEB5", "D3"), v("MYEB5", "E3"), v("MYEB5", "I3"), v("MYEB5", "L3"), v("MYEB5", "M3"), v("MYEB5", "N3")]).toEqual([63285145, 813191, 562108, -18, 171041, 3192, 63710543]);
    expect([v("MYEB5", "C4"), v("MYEB5", "D4"), v("MYEB5", "I4"), v("MYEB5", "M4"), v("MYEB5", "N4")]).toEqual([61470827, 787867, 1739, 3467, 61885940]);
    expect([v("MYEB5", "G3"), v("MYEB5", "H3"), v("MYEB5", "G4"), v("MYEB5", "H4")]).toEqual(["NO DATA", "NO DATA", "NO DATA", "NO DATA"]);
    // 63,285,145 + 813,191 - 562,108 - 18 + 171,041 + 3,192 = 63,710,443, which is 100 short of 63,710,543.
    expect(63285145 + 813191 - 562108 - 18 + 171041 + 3192).toBe(63710543 - 100);
  });

  it("re-reads every figure on both pages from its cell", () => {
    let n = 0;
    for (const code of [UK, GB]) {
      const a = raw.areas[code];
      for (const [k, series] of Object.entries(a.values) as Array<[string, number[]]>) {
        series.forEach((value, i) => {
          const cell: string = a.cells[k][i];
          const col = cell.replace(/\d+$/, "");
          const to = YEARS[i];
          expect(v("MYEB5", `A${a.rows[k][i]}`)).toBe(code);
          expect(cell).toBe(`${col}${a.rows[k][i]}`);
          const stem = raw.publishers.ons.categories.find((c: { key: string }) => c.key === k).label;
          expect(v("MYEB5", `${col}2`)).toBe(`${stem}_${k === "start" ? to - 1 : to}`);
          expect(v("MYEB5", cell), `${code} ${cell}`).toBe(value);
          n++;
        });
      }
    }
    expect(n).toBe(2 * 10 * 14);
  });

  it("finds every published cell of the UK row the sum of the three countries', and of Great Britain's the sum of two", () => {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets.MYEB5, { header: 1, defval: null }) as unknown[][];
    const header = rows[1] as string[];
    const row = (code: string) => rows.find((r) => r[0] === code)! as Array<number | string>;
    let n = 0;
    for (let c = 2; c < header.length; c++) {
      if (!header[c] || row(UK)[c] === "NO DATA") continue;
      expect(row(UK)[c], header[c]).toBe((row(EW)[c] as number) + (row(SCOTLAND)[c] as number) + (row(NI)[c] as number));
      expect(row(GB)[c], header[c]).toBe((row(EW)[c] as number) + (row(SCOTLAND)[c] as number));
      n += 2;
    }
    expect(n).toBe(254);
  });

  it("quotes notes 12 and 13 from their cells, word for word", () => {
    const notes = raw.publishers.ons.source.quotedNotes;
    expect(notes.countryNotSum.cell).toBe("B15");
    expect(notes.internalMigration.cell).toBe("B16");
    expect(v("Notes", "A15")).toBe(12);
    expect(v("Notes", "A16")).toBe(13);
    const clean = (s: string) => s.replace(/\s+/g, " ").trim();
    expect(notes.countryNotSum.text).toBe(clean(v("Notes", "B15")));
    expect(notes.internalMigration.text).toBe(clean(v("Notes", "B16")));
    expect(notes.countryNotSum.text).toMatch(/primarily due to rounding/);
  });
});
