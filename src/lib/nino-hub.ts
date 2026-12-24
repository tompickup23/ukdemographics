/**
 * Data for the National Insurance number registrations hub
 * (/migration/national-insurance-registrations/), from two committed files:
 *
 *   src/data/live/nino-totals.json: the UK, Abroad, Unknown and 361 councils, each period
 *     one DWP Stat-Xplore cell (built by scripts/transform/transform_nino_totals.py);
 *   src/data/live/nino-uk-by-nationality.json: the UK by nationality with no geography,
 *     each nationality and period one cell.
 *
 * Nothing here sums DWP's counts into a figure the page shows. The two worked figures
 * are the gaps the files themselves record in `checks` (councils plus Abroad plus
 * Unknown less the UK cell, and the nationalities less the UK cell), and each share of
 * the UK total, which the page labels as worked out by the site.
 *
 * Councils are listed A to Z by the name the site shows (tests/area-order.test.ts).
 * Nationalities are not areas: the short table orders them by count, as DWP's bulletin
 * does, and the full list is A to Z.
 */
import rawTotals from "../data/live/nino-totals.json";
import rawNationality from "../data/live/nino-uk-by-nationality.json";
import rawProjections from "../data/live/ethnic-projections.json";
import { canonicalAreaCode } from "./area-codes";
import { slugifyAreaName } from "./site";
import { UK_COUNCIL_CODES, ukCouncilName } from "./age-pyramid";
import { DWP_STATXPLORE_CONFIDENTIALITY } from "./nino-caveat";

export { NINO_HUB_PATH, NINO_CSV_PATH, NINO_NATIONALITY_CSV_PATH } from "./dataset-hub-paths";

interface Period { key: string; label: string }
interface TotalsArea { areaName?: string; totalByYear: number[]; yearEnding: Record<string, number> }
interface TotalsFile {
  source: { publisher: string; title: string; table: string; url: string; edition: string; retrieved: string };
  method: string;
  years: number[];
  yearEnding: Period[];
  uk: { totalByYear: number[]; yearEnding: Record<string, number> };
  abroad: TotalsArea & { label: string };
  unknown: TotalsArea & { label: string };
  checks: { rowSumTolerance: number; note: string; periods: Array<{ period: number | string; uk: number; councils: number; abroad: number; unknown: number; rowsLessUk: number }> };
  areas: Record<string, TotalsArea>;
}
interface NationalityFile {
  source: { publisher: string; title: string; table: string; url: string; edition: string; retrieved: string };
  method: string;
  caveat: string;
  publisherNotes: Record<string, string>;
  periods: Array<{ kind: "calendar" | "yearEnding"; key: string; label: string }>;
  checks: Array<{ period: string; uk: number; nationalitiesSum: number; sumLessUk: number }>;
  nationalities: Array<{ nationality: string; code: string; counts: Record<string, number> }>;
}

const totals = rawTotals as unknown as TotalsFile;
const byNationality = rawNationality as unknown as NationalityFile;

const nf = new Intl.NumberFormat("en-GB");
export const fmt = (n: number) => nf.format(n);
const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// ---------------------------------------------------------------------------
// Sources.

/** DWP's own name for the Stat-Xplore database. */
export const NINO_DATABASE = "National Insurance Number Allocations to Adult Overseas Nationals";

const line = (s: TotalsFile["source"]) =>
  `${s.publisher}, Stat-Xplore, ${NINO_DATABASE}, ${s.table} (edition ${s.edition}, retrieved ${longDate(s.retrieved)})`;

/** The short form for table captions; the full line is under the chart and in the notes. */
export const NINO_SHORT_SOURCE = `${totals.source.publisher}, Stat-Xplore, ${NINO_DATABASE}, edition ${totals.source.edition}`;
export const NINO_TOTALS_SOURCE = { ...totals.source, line: line(totals.source), retrievedLong: longDate(totals.source.retrieved) };
export const NINO_NATIONALITY_SOURCE = { ...byNationality.source, line: line(byNationality.source), retrievedLong: longDate(byNationality.source.retrieved) };

/** DWP's notes as the nationality file quotes them, and the Stat-Xplore confidentiality sentence. */
export const NINO_PUBLISHER_NOTES = byNationality.publisherNotes;
export const NINO_CONFIDENTIALITY = DWP_STATXPLORE_CONFIDENTIALITY;
/** The site's description of what a registration counts, held in the data file. */
export const NINO_CAVEAT = byNationality.caveat;
export const NINO_TOTALS_METHOD = totals.method;
export const NINO_NATIONALITY_METHOD = byNationality.method;

// ---------------------------------------------------------------------------
// The UK by period.

export const NINO_YEARS: number[] = totals.years;
export const NINO_YEAR_ENDING: Period[] = totals.yearEnding;
export const NINO_FIRST_YEAR = NINO_YEARS[0];
export const NINO_LAST_YEAR = NINO_YEARS[NINO_YEARS.length - 1];
export const NINO_LATEST_PERIOD: Period = NINO_YEAR_ENDING[NINO_YEAR_ENDING.length - 1];

export interface UkPeriodRow {
  key: string;
  label: string;
  kind: "calendar" | "yearEnding";
  uk: number;
  abroad: number;
  unknown: number;
  /** Councils plus Abroad plus Unknown, less the UK cell, as the file's checks give it. */
  rowsLessUk: number;
}

const checkFor = (key: string) => {
  const c = totals.checks.periods.find((p) => String(p.period) === key);
  if (!c) throw new Error(`nino-totals.json: no check for ${key}`);
  return c;
};

export function ukPeriodRows(): UkPeriodRow[] {
  const calendar = NINO_YEARS.map((y, i) => ({
    key: String(y), label: String(y), kind: "calendar" as const,
    uk: totals.uk.totalByYear[i], abroad: totals.abroad.totalByYear[i], unknown: totals.unknown.totalByYear[i],
    rowsLessUk: checkFor(String(y)).rowsLessUk,
  }));
  const ye = NINO_YEAR_ENDING.map((p) => ({
    key: p.key, label: p.label, kind: "yearEnding" as const,
    uk: totals.uk.yearEnding[p.key], abroad: totals.abroad.yearEnding[p.key], unknown: totals.unknown.yearEnding[p.key],
    rowsLessUk: checkFor(p.key).rowsLessUk,
  }));
  return [...calendar, ...ye];
}

export const ukCalendarRows = () => ukPeriodRows().filter((r) => r.kind === "calendar");
export const ukYearEndingRows = () => ukPeriodRows().filter((r) => r.kind === "yearEnding");
export const ukTotal = (key: string): number => {
  const r = ukPeriodRows().find((p) => p.key === key);
  if (!r) throw new Error(`no UK total for ${key}`);
  return r.uk;
};

// ---------------------------------------------------------------------------
// Councils: every council in the file, under the name and address the site uses.

const projectionAreas = (rawProjections as unknown as { areas: Record<string, { areaName: string }> }).areas;
const ukOnly = new Set<string>(UK_COUNCIL_CODES);

export interface NinoCouncilRow {
  /** The code the site uses (Barnsley and Sheffield are re-keyed from DWP's codes). */
  code: string;
  /** The code in nino-totals.json. */
  fileCode: string;
  name: string;
  /** DWP's name for the area, as the file holds it. */
  dwpName: string;
  href: string;
  country: "England" | "Wales" | "Scotland" | "Northern Ireland";
  /** Calendar years in NINO_YEARS order, then the year ending periods. */
  byYear: number[];
  yearEnding: Record<string, number>;
}

const countryOf = (code: string): NinoCouncilRow["country"] =>
  code.startsWith("W") ? "Wales" : code.startsWith("S") ? "Scotland" : code.startsWith("N") ? "Northern Ireland" : "England";

export function councilRows(): NinoCouncilRow[] {
  const rows = Object.entries(totals.areas).map(([fileCode, a]) => {
    const code = canonicalAreaCode(fileCode);
    const name = projectionAreas[code]?.areaName ?? (ukOnly.has(code) ? ukCouncilName(code) : null);
    if (!name) throw new Error(`nino-totals.json: ${fileCode} (${a.areaName}) has no page on the site`);
    return {
      code, fileCode, name, dwpName: a.areaName ?? name, href: `/places/${slugifyAreaName(name)}/`, country: countryOf(code),
      byYear: a.totalByYear, yearEnding: a.yearEnding,
    };
  });
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

export const NINO_COUNCIL_COUNT = Object.keys(totals.areas).length;

/** The Abroad and Unknown rows, which DWP gives beside the councils. */
export const ninoOtherRows = () => [totals.abroad, totals.unknown];

// ---------------------------------------------------------------------------
// The UK by nationality.

export const NATIONALITY_PERIODS = byNationality.periods;
/** The period the short table shows: the newest year ending period. */
export const NATIONALITY_PERIOD = byNationality.periods[byNationality.periods.length - 1];
/** DWP's own category for a nationality not known. */
export const UNKNOWN_NATIONALITY = "Other / unknown";
/** The short table lists every nationality with at least this many registrations in the period. */
export const NATIONALITY_THRESHOLD = 5_000;

export interface NationalityRow { nationality: string; code: string; count: number; sharePct: number }

const shareOf = (count: number, total: number) => Math.round((count / total) * 1000) / 10;

export function nationalityRows(key: string = NATIONALITY_PERIOD.key): NationalityRow[] {
  const total = ukTotal(key);
  return byNationality.nationalities
    .map((n) => ({ nationality: n.nationality, code: n.code, count: n.counts[key], sharePct: shareOf(n.counts[key], total) }))
    .sort((a, b) => a.nationality.localeCompare(b.nationality));
}

/** Nationalities at or over the threshold, by count, largest first; DWP's unknown category is kept apart. */
export function nationalitiesOverThreshold(key: string = NATIONALITY_PERIOD.key): NationalityRow[] {
  return nationalityRows(key)
    .filter((r) => r.nationality !== UNKNOWN_NATIONALITY && r.count >= NATIONALITY_THRESHOLD)
    .sort((a, b) => b.count - a.count || a.nationality.localeCompare(b.nationality));
}

export const unknownNationality = (key: string = NATIONALITY_PERIOD.key): NationalityRow =>
  nationalityRows(key).find((r) => r.nationality === UNKNOWN_NATIONALITY)!;

export function nationalityCheck(key: string = NATIONALITY_PERIOD.key) {
  const c = byNationality.checks.find((x) => x.period === key);
  if (!c) throw new Error(`nino-uk-by-nationality.json: no check for ${key}`);
  return c;
}

export const NATIONALITY_COUNT = byNationality.nationalities.length;

// ---------------------------------------------------------------------------
// Words.

export function ninoAnswer(): string[] {
  const p = NINO_LATEST_PERIOD;
  return [
    `This page counts National Insurance numbers registered to adult overseas nationals, the UK in every year from ${NINO_FIRST_YEAR}, by nationality and by council, each figure one count from DWP's Stat-Xplore.`,
    `In the ${p.label} there were ${fmt(ukTotal(p.key))} registrations in the UK, and ${fmt(ukTotal(String(NINO_LAST_YEAR)))} in the calendar year ${NINO_LAST_YEAR} (${NINO_TOTALS_SOURCE.publisher}, Stat-Xplore, ${NINO_DATABASE}, edition ${NINO_TOTALS_SOURCE.edition}, retrieved ${NINO_TOTALS_SOURCE.retrievedLong}).`,
  ];
}

// ---------------------------------------------------------------------------
// CSVs.

export const NINO_CSV_COLUMNS = ["area_code", "area_name", "dwp_area_name", "country", "period", "period_kind", "registrations", "source", "source_date"] as const;

export function ninoCsvRows(): Array<Record<string, string | number>> {
  const src = NINO_TOTALS_SOURCE.line;
  const date = NINO_TOTALS_SOURCE.retrieved;
  const out: Array<Record<string, string | number>> = [];
  const push = (code: string, name: string, dwpName: string, country: string, byYear: number[], ye: Record<string, number>) => {
    NINO_YEARS.forEach((y, i) => out.push({ area_code: code, area_name: name, dwp_area_name: dwpName, country, period: String(y), period_kind: "calendar year", registrations: byYear[i], source: src, source_date: date }));
    for (const p of NINO_YEAR_ENDING) out.push({ area_code: code, area_name: name, dwp_area_name: dwpName, country, period: p.label, period_kind: "year ending March", registrations: ye[p.key], source: src, source_date: date });
  };
  push("K02000001", "United Kingdom", "United Kingdom", "United Kingdom", totals.uk.totalByYear, totals.uk.yearEnding);
  for (const r of councilRows()) push(r.code, r.name, r.dwpName, r.country, r.byYear, r.yearEnding);
  push("", totals.abroad.label, totals.abroad.label, "", totals.abroad.totalByYear, totals.abroad.yearEnding);
  push("", totals.unknown.label, totals.unknown.label, "", totals.unknown.totalByYear, totals.unknown.yearEnding);
  return out;
}

export const NINO_NATIONALITY_CSV_COLUMNS = ["nationality", "dwp_nationality_code", "period", "period_kind", "registrations", "uk_registrations", "share_of_uk_pct", "source", "source_date"] as const;

export function nationalityCsvRows(): Array<Record<string, string | number>> {
  const src = NINO_NATIONALITY_SOURCE.line;
  const date = NINO_NATIONALITY_SOURCE.retrieved;
  const out: Array<Record<string, string | number>> = [];
  for (const p of NATIONALITY_PERIODS) {
    const uk = ukTotal(p.key);
    for (const r of nationalityRows(p.key)) {
      out.push({
        nationality: r.nationality, dwp_nationality_code: r.code, period: p.label,
        period_kind: p.kind === "calendar" ? "calendar year" : "year ending March",
        registrations: r.count, uk_registrations: uk, share_of_uk_pct: r.sharePct, source: src, source_date: date,
      });
    }
  }
  return out;
}
