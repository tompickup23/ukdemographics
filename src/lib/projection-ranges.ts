/**
 * Projection ranges from model v8.1 (docs/product/ukd-v81-plan-2026-12-14.md, "Output
 * contract"). Built from the errors of the 2011 to 2021 back-test, for the six broad
 * groups, for 2031 and 2041 only. They replace the `stochastic` and `confidenceBand2051`
 * displays, whose 95 per cent band held the 2021 outcome in about half of areas (R657).
 *
 * Live since model v8.1 was published. The data is read from ethnic-projections.json
 * (`rangesMeta` at the top, `ranges` on each area), written by
 * scripts/model/apply_error_bands.mjs in `npm run model:v81`.
 *
 * The build stops if the data breaks a contract rule: a London borough shown with a
 * stated level would print a claim the back-test does not support.
 *
 * Levels are per year (rangesMeta.yearLevels). The back-test measured one ten-year step,
 * so only 2031 outside London carries a stated level; 2041 is the same rule taken twice
 * as far, an assumption with level null in every stratum. Read a level only through
 * statedLevel(): nothing here prints "80 per cent" beside 2041.
 */
import rawProjections from "../data/live/ethnic-projections.json";
import { buildAbsoluteUrl } from "./site";
import { CSV_FLOOR_MARK } from "./range-floor";
import { plausibleThrough } from "./projection-plausibility";

export const RANGE_GROUPS = ["white_british", "white_other", "asian", "black", "mixed", "other"] as const;
export const RANGE_YEARS = [2031, 2041] as const;
export type RangeGroup = (typeof RANGE_GROUPS)[number];
export type RangeYear = "2031" | "2041";
export type Stratum = "rest" | "london";

export interface RangeBounds {
  low: number;
  high: number;
}

export interface AreaRanges {
  stratum: Stratum;
  years: Partial<Record<RangeYear, Record<RangeGroup, RangeBounds>>>;
}

export interface StratumMeta {
  /** The level at 2031, the year the back-test calibrates. Null for London. See yearLevels. */
  level: number | null;
  areas: number;
  calibratedOn: string;
}

/** The level each stratum states in one year: "back-test" for 2031, "assumption" for 2041. */
export interface YearLevel {
  basis: "back-test" | "assumption";
  strata: { rest: { level: number | null }; london: { level: null } };
}

export interface RangesMeta {
  method: string;
  groups: RangeGroup[];
  years: number[];
  strata: { rest: StratumMeta; london: StratumMeta };
  yearLevels: Record<RangeYear, YearLevel>;
  horizonRule: string;
  shelfLife: string;
  /** Why the Other group is scaled on the back-test decade only. One sentence. */
  otherGroupNote: string;
  source: unknown;
}

/** The level a stratum states for a year, or null where it states none (London, and 2041 everywhere). */
export function statedLevel(meta: RangesMeta, stratum: Stratum, year: RangeYear | number): number | null {
  return meta.yearLevels?.[String(year) as RangeYear]?.strata?.[stratum]?.level ?? null;
}

export interface RangesFile {
  rangesMeta?: RangesMeta;
  areas: Record<string, { ranges?: AreaRanges }>;
}

type Central = Record<string, Partial<Record<RangeGroup, number>>>;

const projections = rawProjections as unknown as {
  modelVersion: string;
  areas: Record<string, { areaName: string; projections?: Central; ranges?: AreaRanges }>;
};

/** London boroughs carry the London stratum, everything else the rest. E09 is the London borough code. */
export const expectedStratum = (code: string): Stratum => (code.startsWith("E09") ? "london" : "rest");

const DASHES = /[–—]| - /;
const twoPlaces = (v: number) => Math.abs(Math.round(v * 100) / 100 - v) < 1e-9;
const isPct = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Every way the top-level `rangesMeta` breaks the contract. Empty when it keeps it. */
export function validateRangesMeta(meta: unknown): string[] {
  const errs: string[] = [];
  const m = meta as Partial<RangesMeta> | null | undefined;
  if (!m || typeof m !== "object") return ["rangesMeta is missing"];
  if (typeof m.method !== "string" || !m.method) errs.push("rangesMeta.method is missing");
  const groups = Array.isArray(m.groups) ? m.groups : [];
  if (groups.length !== RANGE_GROUPS.length || RANGE_GROUPS.some((g) => !groups.includes(g)))
    errs.push(`rangesMeta.groups must be the six groups ${RANGE_GROUPS.join(", ")}`);
  const years = Array.isArray(m.years) ? m.years : [];
  if (years.length !== 2 || years[0] !== 2031 || years[1] !== 2041) errs.push("rangesMeta.years must be [2031, 2041]");
  const rest = m.strata?.rest;
  const london = m.strata?.london;
  if (!rest || !isPct(rest.level) || rest.level <= 0 || rest.level >= 100) errs.push("rangesMeta.strata.rest.level must be a level between 0 and 100");
  if (!london || london.level !== null) errs.push("rangesMeta.strata.london.level must be null: no level is stated for London");
  for (const [name, s] of [["rest", rest], ["london", london]] as const) {
    if (s && !(Number.isInteger(s.areas) && s.areas > 0)) errs.push(`rangesMeta.strata.${name}.areas must be a count of areas`);
    if (s && (typeof s.calibratedOn !== "string" || !s.calibratedOn)) errs.push(`rangesMeta.strata.${name}.calibratedOn is missing`);
  }
  const yl = m.yearLevels;
  if (!yl || typeof yl !== "object") errs.push("rangesMeta.yearLevels is missing");
  else {
    const keys = Object.keys(yl);
    if (keys.length !== 2 || !keys.includes("2031") || !keys.includes("2041")) errs.push("rangesMeta.yearLevels must hold 2031 and 2041");
    const y31 = yl["2031"];
    const y41 = yl["2041"];
    if (y31 && (y31.basis !== "back-test" || y31.strata?.rest?.level !== rest?.level))
      errs.push("rangesMeta.yearLevels.2031 must be the back-test year, with the rest level of strata.rest");
    if (y41 && (y41.basis !== "assumption" || y41.strata?.rest?.level !== null))
      errs.push("rangesMeta.yearLevels.2041 must be an assumption with level null: the back-test does not measure 2041");
    for (const y of [y31, y41]) if (y && y.strata?.london?.level !== null) errs.push("rangesMeta.yearLevels: London's level must be null in every year");
  }
  for (const key of ["horizonRule", "shelfLife", "otherGroupNote"] as const) {
    const text = m[key];
    if (typeof text !== "string" || !text.trim()) errs.push(`rangesMeta.${key} is missing`);
    else if (DASHES.test(text)) errs.push(`rangesMeta.${key} carries a dash`);
  }
  if (m.source == null) errs.push("rangesMeta.source is missing");
  return errs;
}

/**
 * Every way one area's `ranges` breaks the contract, against that area's central
 * projection: only 2031 and 2041, the six groups, two decimal places, 0 to 100,
 * low <= central <= high, no range where there is no central figure, and the
 * stratum that matches the area code.
 */
export function validateAreaRanges(code: string, ranges: unknown, central: Central | undefined): string[] {
  const errs: string[] = [];
  const r = ranges as Partial<AreaRanges> | null | undefined;
  if (!r || typeof r !== "object") return [`${code}: ranges is not an object`];
  if (r.stratum !== "rest" && r.stratum !== "london") errs.push(`${code}: stratum must be "rest" or "london"`);
  else if (r.stratum !== expectedStratum(code)) errs.push(`${code}: stratum is "${r.stratum}", expected "${expectedStratum(code)}"`);
  const years = r.years && typeof r.years === "object" ? Object.keys(r.years) : [];
  if (years.length === 0) errs.push(`${code}: no years`);
  for (const year of years) {
    if (year !== "2031" && year !== "2041") {
      errs.push(`${code}: ${year} is not 2031 or 2041`);
      continue;
    }
    const groups = (r.years as Record<string, Record<string, RangeBounds>>)[year] ?? {};
    const keys = Object.keys(groups);
    if (keys.length !== RANGE_GROUPS.length || RANGE_GROUPS.some((g) => !keys.includes(g)))
      errs.push(`${code} ${year}: must hold the six groups and no others`);
    for (const g of RANGE_GROUPS) {
      const b = groups[g];
      if (!b) continue;
      const c = central?.[year]?.[g];
      if (!isPct(c)) {
        errs.push(`${code} ${year} ${g}: a range with no central projection`);
        continue;
      }
      for (const side of ["low", "high"] as const) {
        const v = b[side];
        if (!isPct(v)) errs.push(`${code} ${year} ${g}: ${side} is not a number`);
        else {
          if (!twoPlaces(v)) errs.push(`${code} ${year} ${g}: ${side} ${v} is not to two decimal places`);
          if (v < 0 || v > 100) errs.push(`${code} ${year} ${g}: ${side} ${v} is outside 0 to 100`);
        }
      }
      if (isPct(b.low) && isPct(b.high) && !(b.low <= c && c <= b.high))
        errs.push(`${code} ${year} ${g}: low ${b.low}, central ${c}, high ${b.high} are out of order`);
    }
  }
  return errs;
}

/** Every contract error across a whole file, checked against the central projections. */
export function validateRangesFile(file: RangesFile, central: Record<string, Central | undefined>): string[] {
  const errs = validateRangesMeta(file.rangesMeta);
  for (const [code, area] of Object.entries(file.areas ?? {})) {
    if (area?.ranges === undefined) continue;
    if (!(code in central)) {
      errs.push(`${code}: not an area of ethnic-projections.json`);
      continue;
    }
    errs.push(...validateAreaRanges(code, area.ranges, central[code]));
  }
  return errs;
}

let cached: { meta: RangesMeta; areas: Record<string, AreaRanges> } | undefined;

/**
 * The checked ranges from a projection file (by default ethnic-projections.json). Throws,
 * and so stops the build, when the data is missing or breaks a contract rule.
 */
export function checkedRanges(file: RangesFile, from = "src/data/live/ethnic-projections.json"): { meta: RangesMeta; areas: Record<string, AreaRanges> } {
  const central = Object.fromEntries(Object.entries(projections.areas).map(([code, a]) => [code, a.projections]));
  const errs = validateRangesFile(file, central);
  if (errs.length) throw new Error(`${from} breaks the ranges contract:\n${errs.slice(0, 20).join("\n")}`);
  const areas: Record<string, AreaRanges> = {};
  for (const [code, a] of Object.entries(file.areas)) if (a?.ranges) areas[code] = a.ranges;
  return { meta: file.rangesMeta as RangesMeta, areas };
}

/**
 * The ranges a reader may show: without any year whose published figure is stopped, and
 * without an area that has no year left. The file keeps the range of a stopped year, as it
 * keeps the shares.
 */
export function withoutStoppedYears(areas: Record<string, AreaRanges>, lastYear: (code: string) => number | null): Record<string, AreaRanges> {
  return Object.fromEntries(Object.entries(areas).flatMap(([code, r]) => {
    const last = lastYear(code) ?? 0;
    const kept = Object.entries(r.years).filter(([year]) => Number(year) <= last);
    if (kept.length === Object.keys(r.years).length) return [[code, r]];
    return kept.length ? [[code, { ...r, years: Object.fromEntries(kept) }]] : [];
  }));
}

/** The checked ranges of the published projection file, without the years it stops. */
export function projectionRanges(): { meta: RangesMeta; areas: Record<string, AreaRanges> } {
  if (!cached) {
    const { meta, areas } = checkedRanges(projections as unknown as RangesFile);
    cached = { meta, areas: withoutStoppedYears(areas, (code) => plausibleThrough(projections.areas[code])) };
  }
  return cached;
}

export interface RangeWording {
  /** Short name for the legend and the table rows. */
  label: string;
  /** What the range is, in one or two sentences, printed beside the chart. */
  sentence: string;
}

/**
 * The label and the sentence for a stratum. "rest" states the level the back-test
 * supports; "london" states none and says why. Neither prints a figure the metadata
 * does not hold, and the London wording never names a level.
 */
export function rangeWording(stratum: Stratum, meta: RangesMeta): RangeWording {
  if (stratum === "london") {
    const n = meta.strata.london.areas;
    return {
      label: "Range, no stated level",
      sentence:
        `The whisker at 2031 shows how far this method missed when it projected 2021 from 2011 in the ${n} London boroughs. ` +
        "It missed London by more than the rest of England and Wales, and on so few boroughs the back-test cannot support a stated chance that the outcome falls inside the range, so this page gives none. " +
        "The whisker at 2041 is the same rule taken twice as far. " +
        "No range is drawn after 2041."
    };
  }
  const level = statedLevel(meta, "rest", 2031);
  return {
    label: "Range",
    sentence:
      "The whisker at 2031 shows how far this method missed when it projected 2021 from 2011: " +
      `ranges built the same way held the Census 2021 figure in ${level} per cent of areas in England and Wales outside London. ` +
      "The whisker at 2041 is the same rule taken twice as far, an assumption with no stated level. " +
      "No range is drawn after 2041."
  };
}

export interface PlaceRange {
  stratum: Stratum;
  wording: RangeWording;
  horizonRule: string;
  /** Low and high by year and group, for the years the place page shows. */
  points: Array<{ year: number; group: RangeGroup; low: number; high: number }>;
}

/**
 * The range for one area, ready for the place page, or null when the area has none. Years past `horizon` (the last year the page shows) are dropped.
 */
export function placeRange(code: string, horizon: number | null): PlaceRange | null {
  const all = projectionRanges();
  const r = all.areas[code];
  if (!r) return null;
  const points = RANGE_YEARS.filter((y) => horizon !== null && y <= horizon).flatMap((y) => {
    const groups = r.years[String(y) as RangeYear];
    return groups ? RANGE_GROUPS.map((g) => ({ year: y, group: g, low: groups[g].low, high: groups[g].high })) : [];
  });
  if (points.length === 0) return null;
  return { stratum: r.stratum, wording: rangeWording(r.stratum, all.meta), horizonRule: all.meta.horizonRule, points };
}

/** The CSV source row for the ranges, written to sources.csv and /data/. */
export function projectionRangesSource(meta: RangesMeta) {
  const rest = meta.strata.rest;
  const london = meta.strata.london;
  return {
    id: "ukd-projection-ranges",
    publisher: "UK Demographics",
    title: `Ethnic group projections, model ${projections.modelVersion.split("-")[0]}`,
    table: "ranges",
    edition: "",
    url: buildAbsoluteUrl("/methodology/#uncertainty"),
    file: "ethnic-projections.json",
    sha256: "",
    note:
      `Projected share of residents in each of six groups for 2031 and 2041, with a low and a high from the errors of a back-test that projected 2021 from 2011 (${meta.method}). ` +
      `Outside London the 2031 range held the Census 2021 figure in ${statedLevel(meta, "rest", 2031)} per cent of areas (calibrated on ${rest.calibratedOn}). ` +
      "The 2041 range is the same rule taken twice as far, an assumption with no stated level. " +
      `London boroughs carry a range calibrated on the ${london.areas} ${london.calibratedOn} with no stated level in either year: the back-test missed London by more and cannot support one. ` +
      `Where low is 0 and source_locator carries ${CSV_FLOOR_MARK}, the range as worked out went below zero and is cut at 0: read it as up to the high figure. ` +
      "The 2051 and 2061 rows give the central share only, as the place page does: no range is published past 2041, so low and high are empty and source_locator carries range=none. A council whose page withholds 2051 or 2061 has no row for that year. " +
      "Modelled figures, not observed ones."
  };
}
