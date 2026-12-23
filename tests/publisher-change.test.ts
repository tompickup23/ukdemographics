/**
 * Population change from each country's own publisher (src/lib/publisher-change.ts,
 * src/data/live/population-change-publishers.json): Northern Ireland and its 11 local
 * government districts, from NISRA's "Mid-2025 population estimates: components of
 * population change", sheet Flat, as corrected on 17 December 2026.
 *
 * The committed file is checked again here as the build checked it: every account adds up,
 * every start and end population equals ONS's UK workbook, and the districts sum to the
 * Northern Ireland row. A few cells are pinned by sheet and cell, and every figure is
 * re-read from the workbook by its sheet and row where the workbook is held (not in CI).
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

import {
  NOT_HELD,
  PUB_CSV_COLUMNS,
  flowsFor,
  grossNetGaps,
  partsFor,
  pubChangeCodes,
  pubChangeCouncilCodes,
  pubChangeCountryCodes,
  pubChangeFor,
  pubChecks,
  pubCsvRows,
  pubSpanSentences,
  pubYearParts,
  pubYearSentences,
  renderPubYearSvg,
  renderPubYearsSvg
} from "../src/lib/publisher-change";
import { CHART_WIDTH, changeCodes, changeOnsName, textEdges } from "../src/lib/population-change";
import { ukCouncilTotals, UK_COUNCIL_CODES } from "../src/lib/age-pyramid";
import { publisherChangePaths, slugifyAreaName } from "../src/lib/site";
import { canReport } from "../src/lib/areas/dataset-coverage";
import { DASHES } from "../src/lib/map";

const raw = JSON.parse(fs.readFileSync("src/data/live/population-change-publishers.json", "utf8"));
const ukObserved = JSON.parse(fs.readFileSync("src/data/live/age-pyramids-uk.json", "utf8"));
const NI = "N92000002";
// NISRA's areas; the United Kingdom and Great Britain (ONS) have tests/uk-gb-change.test.ts.
const nisraCodes = () => pubChangeCodes().filter((c) => raw.areas[c].publisher === "nisra");

describe("publisher population change: coverage", () => {
  it("holds Northern Ireland and its 11 districts from NISRA, the UK and Great Britain from ONS, and no Scottish figure", () => {
    expect(pubChangeCountryCodes()).toEqual(["K02000001", "K03000001", NI]);
    expect(pubChangeCodes().filter((c) => raw.areas[c].publisher === "ons")).toEqual(["K02000001", "K03000001"]);
    const ni = UK_COUNCIL_CODES.filter((c) => c.startsWith("N09"));
    expect(pubChangeCouncilCodes()).toEqual(ni);
    expect(ni).toHaveLength(11);
    for (const code of nisraCodes()) expect(code).toMatch(/^N(09|92)/);
    expect(Object.keys(NOT_HELD)).toEqual(["S92000003"]);
    for (const code of pubChangeCouncilCodes()) expect(canReport("population-change-publishers", code).ok).toBe(true);
  });

  it("gives each area an address no England and Wales change page takes, and the sitemap the same addresses", () => {
    const ew = new Set(changeCodes().map((c) => slugifyAreaName(changeOnsName(c)!)));
    for (const code of pubChangeCodes()) expect(ew.has(pubChangeFor(code).slug)).toBe(false);
    expect(pubChangeCodes().map((c) => pubChangeFor(c).path).sort()).toEqual([...publisherChangePaths()].sort());
    expect(pubChangeFor(NI).path).toBe("/places/northern-ireland/population-change/");
    expect(pubChangeFor("N09000003").path).toBe("/places/belfast/population-change/");
    expect(pubChangeFor("N09000003").csvPath).toBe("/data/population-change/belfast.csv");
  });
});

describe("publisher population change: the build's checks, again", () => {
  const p = raw.publishers.nisra;

  it("(a) every account adds up in every year, with NISRA's own other changes", () => {
    let n = 0;
    for (const code of nisraCodes()) {
      const v = raw.areas[code].values;
      v.start.forEach((start: number, i: number) => {
        const sum = start + p.account.add.reduce((t: number, k: string) => t + v[k][i], 0) - p.account.subtract.reduce((t: number, k: string) => t + v[k][i], 0);
        expect(sum, `${code} year ${i}`).toBe(v.end[i]);
        expect(v.natural[i]).toBe(v.births[i] - v.deaths[i]);
        expect(v.totalNet[i]).toBe(v.internalNet[i] + v.ukNet[i] + v.worldNet[i]);
        expect(v.migrationAndOther[i]).toBe(v.totalNet[i] + v.other[i]);
        if (i > 0) expect(start).toBe(v.end[i - 1]);
        n++;
      });
    }
    expect(n).toBe(12 * 14);
    expect(pubChecks("nisra").accounts).toBe(168);
    expect(pubChecks("nisra").accountFailures).toBe(0);
  });

  it("(b) every start and end population equals ONS's UK workbook", () => {
    let n = 0;
    for (const code of nisraCodes()) {
      const totals = code === NI ? ukObserved.countries[code].totals : ukCouncilTotals(code);
      const v = raw.areas[code].values;
      raw.toMidYears.forEach((to: number, i: number) => {
        const yi = ukObserved.years.indexOf(to);
        expect(v.start[i]).toBe(totals[yi - 1]);
        expect(v.end[i]).toBe(totals[yi]);
        n += 2;
      });
    }
    expect(n).toBe(336);
    expect(pubChecks("nisra").populationFailures).toBe(0);
  });

  it("(c) the districts sum to NISRA's Northern Ireland row except where moves between districts count", () => {
    const keys = p.categories.map((c: { key: string }) => c.key);
    const notSummed = new Set(p.notSummed);
    let summed = 0;
    let differ = 0;
    for (const k of keys) {
      raw.toMidYears.forEach((_: number, i: number) => {
        const s = pubChangeCouncilCodes().reduce((t, code) => t + raw.areas[code].values[k][i], 0);
        if (notSummed.has(k)) {
          if (s !== raw.areas[NI].values[k][i]) differ++;
        } else {
          expect(s, `${k} ${i}`).toBe(raw.areas[NI].values[k][i]);
          summed++;
        }
      });
    }
    expect(summed).toBe(210);
    expect(differ).toBe(56);
    expect([...notSummed]).toEqual(["internalIn", "internalOut", "totalIn", "totalOut"]);
    for (const k of ["internalIn", "internalOut", "internalNet"]) expect(raw.areas[NI].values[k].every((v: number) => v === 0)).toBe(true);
  });

  it("records the three years where NISRA's net is not its moves in minus out, all moves within Northern Ireland", () => {
    expect(pubChecks("nisra").grossNet.map((g) => [g.name, g.to, g.inMinusOut, g.net])).toEqual([
      ["Belfast", 2020, -195, -196],
      ["Fermanagh and Omagh", 2017, -297, -298],
      ["Fermanagh and Omagh", 2020, -310, -309]
    ]);
    expect(grossNetGaps(pubChangeFor("N09000006"))).toHaveLength(2);
    const year = partsFor(pubChangeFor("N09000006"), 2017);
    expect(year.flows[0].net).toBe(-298);
    expect(year.flows[0].publishedNet).toBe(true);
  });
});

describe("publisher population change: pinned cells", () => {
  // Sheet Flat of MYE25-COC_NI_LGD_REVISED.xlsx: column G holds the value of each row.
  const PINNED = [
    { code: NI, key: "end", to: 2025, row: 457, value: 1928446 },
    { code: NI, key: "births", to: 2012, row: 193, value: 25324 },
    { code: "N09000003", key: "start", to: 2012, row: 1560, value: 333895 },
    { code: "N09000006", key: "internalIn", to: 2017, row: 3027, value: 2569 },
    { code: "N09000006", key: "internalOut", to: 2017, row: 3028, value: 2866 },
    { code: "N09000006", key: "internalNet", to: 2017, row: 3029, value: -298 }
  ];

  it("holds the pinned figures with their rows", () => {
    for (const p of PINNED) {
      const i = raw.toMidYears.indexOf(p.to);
      expect(raw.areas[p.code].values[p.key][i]).toBe(p.value);
      expect(raw.areas[p.code].rows[p.key][i]).toBe(p.row);
    }
  });

  const held = (() => {
    const inputs = JSON.parse(fs.readFileSync("data/model/INPUTS.json", "utf8")) as { stores?: Record<string, { default?: string }> };
    const root = (inputs.stores?.ukd?.default ?? "~/ukdemographics/data").replace(/^~/, process.env.HOME ?? "");
    const file = `${root}/raw/nisra_components/${raw.publishers.nisra.source.fileName}`;
    return fs.existsSync(file) ? file : null;
  })();

  it.skipIf(!held)("re-reads the pinned cells and every figure from the held workbook", () => {
    const XLSX = createRequire(import.meta.url)("xlsx");
    const wb = XLSX.readFile(held!, { sheets: ["Flat"] });
    const v = (cell: string) => wb.Sheets.Flat[cell]?.v;
    expect(v("A1")).toBe("area");
    expect(v("G1")).toBe("MYE");
    for (const p of PINNED) {
      expect(v(`B${p.row}`)).toBe(p.code);
      expect(v(`D${p.row}`)).toBe(`${p.to - 1}/${p.to}`);
      expect(v(`G${p.row}`)).toBe(p.value);
    }
    const labels = Object.fromEntries(raw.publishers.nisra.categories.map((c: { key: string; label: string }) => [c.key, c.label]));
    let n = 0;
    for (const code of nisraCodes()) {
      const a = raw.areas[code];
      for (const [k, series] of Object.entries(a.values) as Array<[string, number[]]>) {
        series.forEach((value, i) => {
          const row = a.rows[k][i];
          const to = raw.toMidYears[i];
          expect(v(`B${row}`)).toBe(code);
          expect(v(`D${row}`)).toBe(`${to - 1}/${to}`);
          expect(v(`E${row}`)).toBe(labels[k]);
          expect(v(`G${row}`)).toBe(value);
          n++;
        });
      }
    }
    expect(n).toBe(12 * 19 * 14);
  });
});

describe("publisher population change: words, charts and download", () => {
  it("says every number from the data, with no dashes", () => {
    for (const code of pubChangeCodes()) {
      const c = pubChangeFor(code);
      const text = [...pubYearSentences(c), ...pubSpanSentences(c)].join(" ");
      expect(text).not.toMatch(DASHES);
      expect(text).toContain(c.name);
    }
    const belfast = pubYearSentences(pubChangeFor("N09000003"));
    expect(belfast[0]).toBe("Between mid-2024 and mid-2025 the population of Belfast fell by 463, from 352,390 to 351,927, NISRA estimates.");
    expect(pubSpanSentences(pubChangeFor("N09000003"))[1]).toMatch(/moves to and from the rest of the world added [\d,]+ and other changes added [\d,]+\.$/);
  });

  it("shows no moves within Northern Ireland for Northern Ireland itself", () => {
    expect(flowsFor(pubChangeFor(NI)).map((f) => f.net)).toEqual(["ukNet", "worldNet"]);
    expect(flowsFor(pubChangeFor("N09000003")).map((f) => f.net)).toEqual(["internalNet", "ukNet", "worldNet"]);
    expect(pubYearSentences(pubChangeFor(NI)).join(" ")).not.toMatch(/elsewhere in Northern Ireland/);
  });

  it("keeps every chart label inside the picture", () => {
    for (const code of pubChangeCodes()) {
      const c = pubChangeFor(code);
      for (const d of [renderPubYearSvg(c), renderPubYearsSvg(c)]) {
        for (const t of d.texts) {
          const [l, r] = textEdges(t);
          expect(l, `${code} ${t.text}`).toBeGreaterThanOrEqual(0);
          expect(r, `${code} ${t.text}`).toBeLessThanOrEqual(CHART_WIDTH);
          expect(t.text).not.toMatch(DASHES);
        }
        expect(d.svg).not.toMatch(DASHES);
      }
    }
  });

  it("gives every figure in the CSV with its sheet and row", () => {
    const c = pubChangeFor("N09000003");
    const rows = pubCsvRows(c);
    expect(rows).toHaveLength(19 * 14);
    expect(Object.keys(rows[0])).toEqual([...PUB_CSV_COLUMNS]);
    for (const r of rows) expect(r.source_locator).toMatch(/^file=MYE25-COC_NI_LGD_REVISED\.xlsx;sheet=Flat;row=\d+$/);
    expect(rows[0]).toMatchObject({ category: "start", publisher_category: "Starting population", value: 333895, from_mid_year: 2011, to_mid_year: 2012 });
    expect(pubYearParts(c)).toHaveLength(14);
  });
});
