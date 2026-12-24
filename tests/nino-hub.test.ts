/**
 * The National Insurance number registrations hub (/migration/national-insurance-registrations/)
 * and its two CSVs. Every figure is checked against the two data files, read again here
 * with fs rather than through the module under test.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import {
  NATIONALITY_PERIOD,
  NATIONALITY_THRESHOLD,
  NINO_CSV_COLUMNS,
  NINO_NATIONALITY_CSV_COLUMNS,
  NINO_NATIONALITY_SOURCE,
  NINO_PUBLISHER_NOTES,
  NINO_TOTALS_SOURCE,
  UNKNOWN_NATIONALITY,
  councilRows,
  nationalitiesOverThreshold,
  nationalityCheck,
  nationalityCsvRows,
  nationalityRows,
  ninoAnswer,
  ninoCsvRows,
  ukPeriodRows,
} from "../src/lib/nino-hub";
import { NINO_HUB_PATH } from "../src/lib/dataset-hub-paths";
import { DWP_NINO_BULLETIN, DWP_NINO_BULLETIN_DECEMBER } from "../src/lib/nino-caveat";
import { MIGRATION_PAGES } from "../src/lib/migration-section";
import { OBSERVED_COUNCIL_COUNT } from "../src/lib/coverage";
import { getIndexableSitePaths } from "../src/lib/site";
import { DASHES, LOADED_WORDS, RANKING_WORDS } from "../src/lib/map";

const read = (p: string) => JSON.parse(fs.readFileSync(p, "utf8"));
const totals = read("src/data/live/nino-totals.json");
const nat = read("src/data/live/nino-uk-by-nationality.json");
const aliases: Record<string, string> = read("src/data/lookups/area-code-aliases.json").aliases;
const PAGE = "src/pages/migration/national-insurance-registrations.astro";
const markup = fs.readFileSync(PAGE, "utf8").split(/^---$/m).slice(2).join("---").replace(/<style>[\s\S]*<\/style>/, "");

const ukCell = (key: string): number => {
  const i = totals.years.indexOf(Number(key));
  return i >= 0 ? totals.uk.totalByYear[i] : totals.uk.yearEnding[key];
};

describe("the page and its place on the site", () => {
  it("is indexable and in the migration section", () => {
    expect(getIndexableSitePaths()).toContain(NINO_HUB_PATH);
    expect(MIGRATION_PAGES.map((p) => p.path)).toContain(NINO_HUB_PATH);
  });

  it("lists every council in the file, A to Z, each linked to a page the site builds", () => {
    const rows = councilRows();
    expect(rows.length).toBe(Object.keys(totals.areas).length);
    expect(rows.length).toBe(OBSERVED_COUNCIL_COUNT);
    const names = rows.map((r) => r.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    const paths = new Set(getIndexableSitePaths());
    for (const r of rows) expect(paths.has(r.href), r.href).toBe(true);
  });

  it("orders no area by a value", () => {
    expect(fs.readFileSync(PAGE, "utf8")).not.toMatch(/\.(sort|toSorted)\s*\(/);
  });
});

describe("every figure is the data file's", () => {
  it("UK, Abroad and Unknown for every period, and the gap the file records", () => {
    const rows = ukPeriodRows();
    expect(rows.length).toBe(totals.years.length + totals.yearEnding.length);
    for (const r of rows) {
      const i = totals.years.indexOf(Number(r.key));
      const pick = (o: any) => (r.kind === "calendar" ? o.totalByYear[i] : o.yearEnding[r.key]);
      expect(r.uk, r.key).toBe(pick(totals.uk));
      expect(r.abroad, r.key).toBe(pick(totals.abroad));
      expect(r.unknown, r.key).toBe(pick(totals.unknown));
      const check = totals.checks.periods.find((p: any) => String(p.period) === r.key);
      expect(r.rowsLessUk).toBe(check.rowsLessUk);
      // The recorded gap is what the file's own cells give.
      let councils = 0;
      for (const a of Object.values<any>(totals.areas)) councils += r.kind === "calendar" ? a.totalByYear[i] : a.yearEnding[r.key];
      expect(councils + r.abroad + r.unknown - r.uk, r.key).toBe(check.rowsLessUk);
      expect(Math.abs(check.rowsLessUk)).toBeLessThanOrEqual(totals.checks.rowSumTolerance);
    }
  });

  it("every council, every period", () => {
    for (const r of councilRows()) {
      const a = totals.areas[r.fileCode];
      expect(aliases[r.fileCode] ?? r.fileCode).toBe(r.code);
      expect(r.byYear).toEqual(a.totalByYear);
      expect(r.yearEnding).toEqual(a.yearEnding);
    }
  });

  it("every nationality, every period, with each share worked from the two counts", () => {
    for (const p of nat.periods) {
      const rows = nationalityRows(p.key);
      expect(rows.length).toBe(nat.nationalities.length);
      for (const r of rows) {
        const n = nat.nationalities.find((x: any) => x.nationality === r.nationality);
        expect(r.count).toBe(n.counts[p.key]);
        expect(r.sharePct).toBe(Math.round((n.counts[p.key] / ukCell(p.key)) * 1000) / 10);
      }
      const check = nationalityCheck(p.key);
      const sum = nat.nationalities.reduce((s: number, x: any) => s + x.counts[p.key], 0);
      expect(check.nationalitiesSum).toBe(sum);
      expect(check.uk).toBe(ukCell(p.key));
      expect(check.sumLessUk).toBe(sum - ukCell(p.key));
    }
  });

  it("the short nationality table is every nationality over the threshold, by count, without DWP's unknown category", () => {
    const key = NATIONALITY_PERIOD.key;
    const over = nationalitiesOverThreshold();
    const expected = nat.nationalities.filter((x: any) => x.nationality !== UNKNOWN_NATIONALITY && x.counts[key] >= NATIONALITY_THRESHOLD);
    expect(over.length).toBe(expected.length);
    expect(over.length).toBeGreaterThan(5);
    for (let i = 1; i < over.length; i++) expect(over[i - 1].count).toBeGreaterThanOrEqual(over[i].count);
    expect(nat.nationalities.some((x: any) => x.nationality === UNKNOWN_NATIONALITY)).toBe(true);
  });

  it("the UK totals round to DWP's bulletins", () => {
    for (const b of [DWP_NINO_BULLETIN, DWP_NINO_BULLETIN_DECEMBER]) {
      for (const [k, v] of Object.entries(b.ukTotals)) expect(Math.round(ukCell(k) / 10_000) * 10_000, k).toBe(v);
    }
  });

  it("DWP's notes on the page are the ones the file quotes", () => {
    expect(NINO_PUBLISHER_NOTES.III).toBe(nat.publisherNotes.III);
    expect(NINO_PUBLISHER_NOTES.III).toMatch(/1st July 2021 to 16th August 2022/);
    expect(markup).toContain("{NINO_PUBLISHER_NOTES.III}");
    expect(markup).toContain("{NINO_CAVEAT}");
    expect(markup).toContain("{NINO_CONFIDENTIALITY.quote}");
  });
});

describe("the CSVs", () => {
  it("carry source and date on every row and hold every figure once", () => {
    const rows = ninoCsvRows();
    // The UK, every council, Abroad and Unknown, each for every period.
    expect(rows.length).toBe((Object.keys(totals.areas).length + 3) * (totals.years.length + totals.yearEnding.length));
    for (const row of rows) {
      for (const c of NINO_CSV_COLUMNS) expect(row[c], c).not.toBeUndefined();
      expect(row.source).toBe(NINO_TOTALS_SOURCE.line);
      expect(row.source_date).toBe(totals.source.retrieved);
    }
    const uk = rows.filter((r) => r.area_name === "United Kingdom");
    for (const r of uk) {
      const key = r.period_kind === "calendar year" ? String(r.period) : totals.yearEnding.find((p: any) => p.label === r.period).key;
      expect(r.registrations).toBe(ukCell(key));
    }
    for (const r of rows.filter((x) => x.area_code && x.area_name !== "United Kingdom")) {
      const fileCode = Object.keys(totals.areas).find((c) => (aliases[c] ?? c) === r.area_code)!;
      const a = totals.areas[fileCode];
      const v = r.period_kind === "calendar year" ? a.totalByYear[totals.years.indexOf(Number(r.period))] : a.yearEnding[totals.yearEnding.find((p: any) => p.label === r.period).key];
      expect(r.registrations).toBe(v);
    }
  });

  it("nationality CSV: every nationality, every period", () => {
    const rows = nationalityCsvRows();
    expect(rows.length).toBe(nat.nationalities.length * nat.periods.length);
    for (const row of rows) {
      for (const c of NINO_NATIONALITY_CSV_COLUMNS) expect(row[c], c).not.toBeUndefined();
      expect(row.source).toBe(NINO_NATIONALITY_SOURCE.line);
      expect(row.source_date).toBe(nat.source.retrieved);
      const p = nat.periods.find((x: any) => x.label === row.period);
      const n = nat.nationalities.find((x: any) => x.nationality === row.nationality);
      expect(row.registrations).toBe(n.counts[p.key]);
      expect(row.uk_registrations).toBe(ukCell(p.key));
    }
  });
});

describe("the words", () => {
  const numbersIn = (s: string) => [...s.matchAll(/\d[\d,]*/g)].map((m) => m[0].replace(/,/g, ""));

  it("answer in two sentences whose numbers are all in the data", () => {
    const answer = ninoAnswer();
    expect(answer).toHaveLength(2);
    const allowed = new Set<string>([
      String(totals.years[0]), String(totals.years.at(-1)), String(ukCell(totals.yearEnding.at(-1).key)), String(ukCell(String(totals.years.at(-1)))),
      "2026", "23", "24",
    ]);
    for (const n of numbersIn(answer.join(" "))) expect(allowed.has(n), `${n} in ${answer.join(" ")}`).toBe(true);
  });

  it("put no dash or loaded word anywhere people read, and no ranking word in the answer or sources", () => {
    const texts = [...ninoAnswer(), NINO_TOTALS_SOURCE.line, NINO_NATIONALITY_SOURCE.line, markup];
    // The chart's words are its title (the caller's), axis title and aria label; the built pages are swept by scripts/check/published-dashes.mjs.
    for (const t of texts) {
      expect(DASHES.test(t), t.slice(0, 120)).toBe(false);
      expect(LOADED_WORDS.test(t), t.slice(0, 120)).toBe(false);
    }
    for (const t of [...ninoAnswer(), NINO_TOTALS_SOURCE.line, NINO_NATIONALITY_SOURCE.line, markup]) expect(RANKING_WORDS.test(t), t.slice(0, 200)).toBe(false);
  });
});
