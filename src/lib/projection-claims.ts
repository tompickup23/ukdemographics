/**
 * Derivation rules for the projection figures ledger
 * (src/data/lookups/projection-claims.json).
 *
 * Every figure typed by hand into published copy that comes from the projection model
 * is declared in the ledger with one of the rules below and its parameters. The rules
 * are pure: each takes the model outputs as arguments and reads no file, so the same
 * rule runs on the live data (tests/projection-claims.test.ts) and on a candidate run
 * (scripts/check/projection-claims-report.mjs), and the publishing run gets a list of
 * the sentences whose figure moves.
 *
 * Where the site already has a rule for something (which projected years an area may
 * publish, the decade a share crosses half, the national weighted share), the rule here
 * calls it, so the ledger cannot apply a different rule from the page.
 */
import { plausibleThrough, yearHasDiverged } from "./projection-plausibility";
import { crossingDecade } from "./crossing";
import { nationalWhiteBritishAggregate, type NationalWhiteBritishAggregate } from "./national-share";

/** The model outputs a rule can read. Only `projections` is required. */
export interface ModelOutputs {
  /** src/data/live/ethnic-projections.json */
  projections: { areas: Record<string, any>; methodology?: string; [key: string]: unknown };
  /** src/data/live/out-of-sample-validation.json (model step 7.1) */
  outOfSample?: any;
  /** src/data/live/school-validation.json (model step 2.1) */
  schoolValidation?: any;
}

export type Derivation = { rule: string } & Record<string, unknown>;

export type ClaimStatus = "current" | "historical" | "unreproduced";

export interface Claim {
  id: string;
  file: string;
  quote: string;
  printed: string;
  value: number;
  of: string;
  source: "ethnic-projections" | "out-of-sample-validation" | "school-validation";
  derivation: Derivation | null;
  decimals: number;
  tolerance: number;
  compare?: "round" | "below" | "above";
  status: ClaimStatus;
  occurrences?: number;
  note?: string;
  got?: number | null;
  /** The page computes this figure at build time from the file named here; the quote is its template text. */
  readAtBuild?: string;
}

const PROJECTION_YEARS = [2031, 2041, 2051, 2061] as const;

/** Read a path in an object. A segment "a|b" takes the first of a or b that is present. */
export function readPath(root: any, path: Array<string | number>): number | null {
  let node = root;
  for (const seg of path) {
    if (node == null) return null;
    if (typeof seg === "string" && seg.includes("|")) {
      const hit = seg.split("|").find((s) => node[s] != null);
      node = hit == null ? undefined : node[hit];
    } else {
      node = node[seg as any];
    }
  }
  return typeof node === "number" && Number.isFinite(node) ? node : null;
}

function area(m: ModelOutputs, code: unknown): any {
  const a = m.projections.areas[String(code)];
  if (!a) throw new Error(`no area ${String(code)} in the projection file`);
  return a;
}

/** A projected value, or null where the area's plausibility horizon withholds the year. */
function publishable(a: any, year: number, group: string): number | null {
  const v = a?.projections?.[String(year)]?.[group];
  if (v == null) return null;
  const through = plausibleThrough(a);
  return through != null && year <= through ? v : null;
}

const wb2021 = (a: any): number | null => readPath(a, ["current", "census_groups|groups", "white_british"]);

/** Areas the current model run produces: those that carry a 2061 projection. */
const isCurrentModel = (a: any) => a?.projections?.["2061"] != null;

/** Areas with 20-group detail in 2021 and 2051, a current-model run and a publishable 2051. */
/**
 * One group's share from a 20-group detail record. The forward model writes a group
 * only when its count is above zero (toDetail in scripts/model/run_hp_single_year.mjs),
 * so a group missing from a record that exists is a share of 0, not an unknown.
 * Merthyr Tydfil's and Torridge's Arab share in the v8.1 candidate is the first case.
 */
const detailShare = (detail: Record<string, number> | undefined, group: string): number => {
  if (!detail || typeof detail !== "object") throw new Error(`no detail record for ${group}`);
  const v = detail[group];
  return typeof v === "number" ? v : 0;
};

const detailSet = (m: ModelOutputs) =>
  Object.values(m.projections.areas).filter(
    (a: any) =>
      a.current?.groups_detail &&
      a.projections_detail?.["2051"] &&
      isCurrentModel(a) &&
      (plausibleThrough(a) ?? 0) >= 2051,
  );

function belowHalf(m: ModelOutputs, year: number, group: string, threshold: number) {
  const codes: string[] = [];
  let covered = 0;
  for (const [code, a] of Object.entries(m.projections.areas)) {
    const v = publishable(a, year, group);
    if (v == null) continue;
    covered++;
    if (v < threshold) codes.push(code);
  }
  return { codes, covered };
}

/** First year a series crosses a threshold, as the pair of years either side of it. */
function seriesCrossing(
  points: Array<[number, number | null]>,
  threshold: number,
  direction: "below" | "atOrAbove",
): { from: number; to: number } | "already" | null {
  const crossed = (v: number) => (direction === "below" ? v < threshold : v >= threshold);
  if (points.length === 0 || points[0][1] == null) return null;
  if (crossed(points[0][1])) return "already";
  let prev = points[0][0];
  for (const [year, v] of points.slice(1)) {
    if (v == null) return null;
    if (crossed(v)) return { from: prev, to: year };
    prev = year;
  }
  return null;
}

const end = (d: { from: number; to: number } | "already" | null, which: unknown) =>
  d && d !== "already" ? (which === "from" ? d.from : d.to) : null;

/** Point estimate against its own 80% stochastic band, 2031 to 2051, as the integrity guard reads it. */
function bandMisses(m: ModelOutputs) {
  let pairs = 0;
  const misses: number[] = [];
  for (const a of Object.values(m.projections.areas) as any[]) {
    for (const year of ["2031", "2041", "2051"]) {
      const point = a.projections?.[year]?.white_british;
      const band = a.stochastic?.[year]?.wbi;
      if (point == null || !band) continue;
      pairs++;
      if (point < band.p10 || point > band.p90) {
        misses.push(Math.min(Math.abs(point - band.p10), Math.abs(point - band.p90)));
      }
    }
  }
  return { pairs, misses };
}

type Rule = (m: ModelOutputs, d: Derivation) => number | null;

export const RULES: Record<string, Rule> = {
  /** One field of one area, e.g. projections.2051.white_british. */
  areaValue: (m, d) => readPath(area(m, d.area), d.path as string[]),

  /** One field of one area minus another field of the same area. */
  areaDifference: (m, d) => {
    const a = area(m, d.area);
    const x = readPath(a, d.minuend as string[]);
    const y = readPath(a, d.subtrahend as string[]);
    return x == null || y == null ? null : x - y;
  },

  /** The decade an area's White British share first falls below half, by crossingDecade(). */
  crossingDecade: (m, d) => end(crossingDecade(area(m, d.area)), d.end),

  /** The decade a religion's share first reaches half, from the 2021 Census share on. */
  religionCrossingDecade: (m, d) => {
    const rel = area(m, d.area).religion ?? {};
    const years = Object.keys(rel).map(Number).sort((x, y) => x - y);
    const points = years.map((y) => [y, rel[String(y)]?.[d.religion as string] ?? null] as [number, number | null]);
    return end(seriesCrossing(points, 50, "atOrAbove"), d.end);
  },

  /** Count of areas whose publishable share of a group in a year is below a threshold. */
  countAreasBelow: (m, d) => {
    const { codes } = belowHalf(m, Number(d.year), String(d.group ?? "white_british"), Number(d.threshold ?? 50));
    if (d.filter === "majorityIn2021") {
      return codes.filter((c) => (wb2021(m.projections.areas[c]) ?? 0) >= 50).length;
    }
    if (d.filter === "legacyRun") return codes.filter((c) => !isCurrentModel(m.projections.areas[c])).length;
    return codes.length;
  },

  /** Count of areas below half White British at the 2021 Census. */
  countBelowHalf2021: (m) =>
    Object.values(m.projections.areas).filter((a: any) => (wb2021(a) ?? 100) < 50).length,

  /** Count of areas where a projected year is publishable. */
  countPublishable: (m, d) => belowHalf(m, Number(d.year), "white_british", 50).covered,

  /** Count of areas carrying a projection for a year that the plausibility horizon withholds. */
  countWithheld: (m, d) =>
    Object.values(m.projections.areas).filter((a: any) => {
      const y = Number(d.year);
      return a.projections?.[String(y)]?.white_british != null && !((plausibleThrough(a) ?? 0) >= y);
    }).length,

  /** Count of areas carrying any projection for a year. */
  countAreasWithProjection: (m, d) =>
    Object.values(m.projections.areas).filter((a: any) => a.projections?.[String(d.year)] != null).length,

  /** Count of areas with a 2051 projection and no 2061 one: the earlier run the current code cannot reproduce. */
  countLegacy: (m) =>
    Object.values(m.projections.areas).filter((a: any) => a.projections?.["2051"] != null && !isCurrentModel(a)).length,

  /** Count of areas in the projection file. */
  countAreas: (m) => Object.keys(m.projections.areas).length,

  /** Count of areas with 20-group detail for 2021. */
  countAreasWithDetail: (m) => Object.values(m.projections.areas).filter((a: any) => a.current?.groups_detail).length,

  /** A field of the population-weighted White British aggregate over every area, as the homepage computes it. */
  nationalWhiteBritish: (m, d) => {
    const agg = nationalWhiteBritishAggregate(Object.keys(m.projections.areas), m.projections.areas);
    return agg[d.field as keyof NationalWhiteBritishAggregate] ?? null;
  },

  /** Cohort-component 2051 White British share, weighted by 2021 population over the areas publishable at 2051. */
  weightedCohortComponent2051: (m, d) => {
    let wsum = 0, pop = 0, count = 0;
    for (const a of Object.values(m.projections.areas) as any[]) {
      const cc = a?.modelSpread2051?.cohortComponent;
      const p = a?.current?.total_population ?? 0;
      if (publishable(a, 2051, "white_british") == null || cc == null || !p) continue;
      wsum += cc * p; pop += p; count++;
    }
    if (d.measure === "count") return count;
    const cc = wsum / pop;
    if (d.measure === "gapFromHamiltonPerry") {
      const hp = nationalWhiteBritishAggregate(Object.keys(m.projections.areas), m.projections.areas).wb2051;
      return Number(hp.toFixed(1)) - Number(cc.toFixed(1));
    }
    return cc;
  },

  /** 20-group detail share weighted by 2021 population over the current-model areas publishable at 2051. */
  weightedDetailShare: (m, d) => {
    const set = detailSet(m);
    if (d.measure === "count") return set.length;
    let w = 0, pop = 0;
    for (const a of set as any[]) {
      const p = a.current.total_population;
      const v = detailShare(d.year === 2021 ? a.current.groups_detail : a.projections_detail[String(d.year)], d.group as string);
      w += v * p; pop += p;
    }
    return pop > 0 ? w / pop : null;
  },

  /** Count of current-model areas whose 2051 detail share is a multiple of the 2021 one. */
  countDetailMultiple: (m, d) => {
    // Shares are held to two decimals, so they are compared in hundredths: 0.07 x 3 is
    // exactly 0.21, which floating point would miss.
    const g = d.group as string;
    const k = Number(d.multiple);
    const h = (x: number) => Math.round(x * 100);
    return detailSet(m).filter((a: any) => {
      const now = h(detailShare(a.current.groups_detail, g));
      const then = h(detailShare(a.projections_detail["2051"], g));
      if (d.comparison === ">") return then > now * k;
      if (d.comparison === "==") return then === now * k;
      return then >= now * k;
    }).length;
  },

  /** A field of the out-of-sample validation file. */
  outOfSample: (m, d) => readPath(m.outOfSample, d.path as string[]),

  /** A field of the School Census validation file. */
  schoolValidation: (m, d) => readPath(m.schoolValidation, d.path as string[]),

  /** A number the model writes into the projection file's methodology string. */
  methodologyNumber: (m, d) => {
    const hit = String(m.projections.methodology ?? "").match(new RegExp(String(d.pattern)));
    return hit ? Number(hit[1].replace(/,/g, "")) : null;
  },

  /** Projected year-groups past the runaway test, counted as distinct area-years. */
  runawayAreaYears: (m) => {
    let n = 0;
    for (const a of Object.values(m.projections.areas) as any[]) {
      for (const y of PROJECTION_YEARS) {
        const row = a.projections?.[String(y)];
        if (row && yearHasDiverged(row, a.current?.groups)) n++;
      }
    }
    return n;
  },

  /** Point estimates outside their own 80% band, 2031 to 2051. */
  bandMisses: (m, d) => {
    const { pairs, misses } = bandMisses(m);
    if (d.measure === "pct") return pairs > 0 ? (100 * misses.length) / pairs : null;
    if (d.measure === "under") return misses.filter((x) => x < Number(d.pp)).length;
    return misses.length;
  },
};

/** A path in an object, as readPath, but returning whatever is there, number or not. */
function readRaw(root: any, path: Array<string | number>): unknown {
  let node = root;
  for (const seg of path) {
    if (node == null) return undefined;
    if (typeof seg === "string" && seg.includes("|")) {
      const hit = seg.split("|").find((s) => node[s] != null);
      node = hit == null ? undefined : node[hit];
    } else {
      node = node[seg as any];
    }
  }
  return node;
}

/** Area fields that record the Census rather than a projection, so two runs share them. */
const OBSERVED_FIELDS = new Set(["areaName", "baseline", "current"]);

/**
 * Fields a model run rewrites from inputs that do not depend on the ethnic projection, so
 * a correct run can leave them exactly as they were. `religion` is projected by
 * project_religion_nativity.mjs from Census 2011 and 2021 religion tables (KS209, TS030)
 * alone; on the v8.1 publishing run of 14 December 2026, stripping the field from every
 * area and rerunning the step reproduced it exactly. `modelSpread2051.cohortComponent` is
 * the second model's 2051 figure (run_projection_v2.mjs), built from its own base, migration
 * rates and the SNPP; the bias correction it reads from model-validation.json is printed
 * and never applied, so the figure does not move with the Hamilton-Perry run either, and it
 * too reproduced exactly when stripped and rerun. Equality is not evidence that either step
 * was skipped.
 */
const INDEPENDENT_FIELDS = ["religion", "modelSpread2051.cohortComponent"];

/**
 * The area fields a rule reads, as paths. Only rules that read a field some later step of
 * a model run writes, or that a run may leave as it found it, are listed; the rest read
 * `projections` and `projections_detail`, which every run rewrites.
 */
export function fieldsRead(d: Derivation): Array<Array<string | number>> {
  switch (d.rule) {
    case "areaValue":
      return [d.path as Array<string | number>];
    case "areaDifference":
      return [d.minuend as Array<string | number>, d.subtrahend as Array<string | number>];
    case "religionCrossingDecade":
      return [["religion"]];
    case "bandMisses":
      return [["stochastic"]];
    case "weightedCohortComponent2051":
      return [["modelSpread2051", "cohortComponent"]];
    default:
      return [];
  }
}

/**
 * Whether a claim reads a field the candidate carried over from the live file instead of
 * writing it. A model run that skips a later step (enrichment of religion and the second
 * model, the stochastic run) leaves those fields as they were, so the claim would read
 * the old run's figure beside the new run's projection and the report would call the
 * sentence unchanged, or changed for the wrong reason. Returns the path when the field
 * is identical in every area the candidate holds it for, otherwise null. Census fields
 * are exempt: they are the same in two runs because the Census is.
 */
export function carriedField(current: ModelOutputs, candidate: ModelOutputs, d: Derivation): string | null {
  for (const p of fieldsRead(d)) {
    if (OBSERVED_FIELDS.has(String(p[0]).split("|")[0])) continue;
    const joined = p.join(".");
    if (INDEPENDENT_FIELDS.some((f) => joined === f || joined.startsWith(`${f}.`))) continue;
    let held = 0;
    let same = 0;
    for (const [code, a] of Object.entries(candidate.projections.areas)) {
      const now = readRaw(a, p);
      if (now === undefined) continue;
      held++;
      const was = readRaw(current.projections.areas[code], p);
      if (was !== undefined && JSON.stringify(was) === JSON.stringify(now)) same++;
    }
    if (held > 0 && same === held) return p.join(".");
  }
  return null;
}

export function derive(m: ModelOutputs, d: Derivation): number | null {
  const rule = RULES[d.rule];
  if (!rule) throw new Error(`unknown rule ${d.rule}`);
  const v = rule(m, d);
  // A rule that meets a field it does not expect must say so, never hand back NaN or
  // Infinity: the candidate report would print it as a moved figure.
  if (v != null && !Number.isFinite(v)) throw new Error(`rule ${d.rule} gave ${v}`);
  // A sentence that states a negative figure as a positive one ("under-projects by 0.87pp").
  return v != null && d.negate === true ? -v : v;
}

/** Half-up rounding, as the prose rounds (12.85 prints as 12.9). */
export function roundHalfUp(x: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(x * f + Math.sign(x) * 1e-9) / f;
}

/** Whether a derived figure supports the printed one, under the claim's comparison. */
export function supports(claim: Pick<Claim, "value" | "tolerance" | "compare">, derived: number | null): boolean {
  if (derived == null) return false;
  if (claim.compare === "below") return derived < claim.value;
  if (claim.compare === "above") return derived > claim.value;
  return Math.abs(derived - claim.value) <= claim.tolerance + 1e-9;
}

/**
 * The text a quote is matched against: markdown bold removed, HTML tags replaced by a
 * space, white space collapsed, and no space left before closing punctuation. In a finding, dated correction notices (blockquotes) are dropped first:
 * they record what was true on their date and are not current claims.
 */
export function searchableText(file: string, raw: string): string {
  const body = file.endsWith(".md")
    ? raw.split("\n").filter((line) => !line.trimStart().startsWith(">")).join("\n")
    : raw;
  return body
    .replace(/\*\*/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&rarr;/g, "→")
    .replace(/\s+/g, " ")
    .replace(/ ([,.;:)])/g, "$1");
}

export function countOccurrences(haystack: string, needle: string): number {
  let n = 0;
  for (let i = haystack.indexOf(needle); i >= 0; i = haystack.indexOf(needle, i + 1)) n++;
  return n;
}
