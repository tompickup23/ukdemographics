/**
 * The model figures the methodology page quotes, read from the files that hold them
 * rather than typed into the page: the out-of-sample back-test
 * (out-of-sample-validation.json), the School Census check (school-validation.json) and
 * the projection file's `methodology`, `modelVersion` and, from v8.1, `rangesMeta`.
 *
 * Two editions:
 *
 * - The default build reads the live files through static imports, so the page it
 *   builds is the v8.0 page.
 * - MODEL_V81=1 builds the v8.1 page. Off by default: astro.config.mjs writes the flag into the code as
 *   __MODEL_V81__, so with it off the v8.1 component is dropped as dead code.
 *   MODEL_V81_CANDIDATE names a candidate folder (the output of `npm run model:v81`,
 *   for example data/model/v81): the projections come from `<folder>/live/`, the
 *   published back-test from `<folder>/out-of-sample-validation.json`, which
 *   scripts/model/publish_out_of_sample.mjs writes there by default. Without it the
 *   live files are read, which is what the publishing run does after `--publish`.
 *
 * A flag-on build stops when the files are not v8.1 files: a model version that is
 * not 8.1, a back-test without the v8.1 breakdowns, or ranges metadata that breaks the
 * contract in src/lib/projection-ranges.ts. Candidate figures are scratch until the
 * publishing run, so nothing here reaches the default build.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import liveOos from "../data/live/out-of-sample-validation.json";
import liveSchool from "../data/live/school-validation.json";
import liveProjections from "../data/live/ethnic-projections.json";
import { validateRangesMeta, type RangesMeta } from "./projection-ranges";
import { CENTRAL, alternativesMoves, validateScenariosFile, type AlternativeMoves, type ProjectionsFile, type ScenarioDef, type ScenariosFile } from "./projection-scenarios";

export const EVIDENCE_GROUPS = ["white_british", "white_other", "asian", "black", "mixed", "other"] as const;
export type EvidenceGroup = (typeof EVIDENCE_GROUPS)[number];

export const GROUP_LABELS: Record<EvidenceGroup, string> = {
  white_british: "White British",
  white_other: "White Other",
  asian: "Asian",
  black: "Black",
  mixed: "Mixed",
  other: "Other",
};

export interface GroupError {
  n: number;
  mae: number;
  bias: number;
  rmse: number;
  overPredict?: number;
  underPredict?: number;
  p10?: number;
  median?: number;
  p90?: number;
}

export type GroupSummary = Record<EvidenceGroup, GroupError>;

export interface BacktestArea {
  code: string;
  areaName: string;
  type?: string;
  predicted: Record<EvidenceGroup, number>;
  actual: Record<EvidenceGroup, number>;
  error: Record<EvidenceGroup, number>;
}

export interface OutOfSample {
  areasScored: number;
  settings: { CCR_CEILING: number; CCR_FLOOR?: number; MIN_BASE?: number; USE_SHRINKAGE?: boolean; SHRINK_K: number };
  design: string;
  summary: GroupSummary;
  areas: BacktestArea[];
}

/** The breakdowns scripts/model/publish_out_of_sample.mjs adds for v8.1. */
export interface PublishedBacktest extends OutOfSample {
  edition: string;
  coverage: {
    countries: string[];
    byCountry: Record<string, number>;
    successorsSummed: string[];
    estimatedActual: string[];
  };
  capMode: string;
  capControl: string;
  /** Authority types in the order publish_out_of_sample.mjs fixes, never by value. */
  types: string[];
  byType: Record<string, { n: number } & GroupSummary>;
  london: { n: number } & GroupSummary;
  outsideLondon: { n: number } & GroupSummary;
  dissimilarity: Record<EvidenceGroup, { actual: number; projected: number; difference: number }>;
  /** The v8.0 band's noise rule rerun on the back-test, when the run was made. */
  bandCheck?: {
    simulations: number;
    seed: number;
    capMode: string;
    all: { n: number; inside80: number; inside95: number; medianWidth80: number; medianWidth95: number };
    byType?: Record<string, { n: number; inside80: number; inside95: number }>;
  } | null;
  source: { script: string; from: string; sha256: string; options?: unknown };
}

export interface SchoolCheck {
  source: string;
  edition: string | null;
  areas: number;
  mae: number;
  byGroup: Record<EvidenceGroup, { mae: number; rmse?: number }>;
  /** The group with the largest age-specific error. */
  worstGroup: EvidenceGroup;
}

export interface ProjectionsHead {
  modelVersion: string;
  methodology: string;
  rangesMeta?: RangesMeta;
  areas: Record<string, unknown>;
}

// ---------------------------------------------------------------- formatting

/** Two decimal places, as the page prints errors: 1.561 -> "1.56". */
export const fix2 = (n: number): string => n.toFixed(2);

/** Signed, two places, with the hyphen-minus the page has always used: 0.047 -> "+0.05". */
export const signed2 = (n: number): string => {
  const s = n.toFixed(2);
  return s.startsWith("-") ? s : `+${s}`;
};

/** "8.0-out-of-sample-calibrated" -> "v8.0"; "8.1" -> "v8.1". */
export function versionLabel(modelVersion: string): string {
  const head = String(modelVersion).split("-")[0].trim();
  if (!/^\d+\.\d+$/.test(head)) throw new Error(`model version "${modelVersion}" has no number to print`);
  return `v${head}`;
}

/** The six-group table: label and printed MAE, bias and RMSE, in the fixed group order. */
export function errorRows(summary: GroupSummary) {
  return EVIDENCE_GROUPS.map((g) => {
    const s = summary[g];
    if (!s) throw new Error(`back-test summary has no ${g}`);
    return { group: g, label: GROUP_LABELS[g], n: s.n, mae: fix2(s.mae), bias: signed2(s.bias), rmse: fix2(s.rmse) };
  });
}

/** The ratio settings the back-test used, printed as the page prints them. */
export function guardrails(oos: OutOfSample) {
  const { CCR_CEILING, SHRINK_K } = oos.settings;
  if (typeof CCR_CEILING !== "number" || typeof SHRINK_K !== "number") throw new Error("back-test settings lack the ceiling or K");
  return {
    ceiling: fix2(CCR_CEILING),
    shrinkK: String(SHRINK_K),
    wbiMae: fix2(oos.summary.white_british.mae),
    wbiBias: signed2(oos.summary.white_british.bias),
    areas: oos.areasScored,
  };
}

function schoolEdition(recorded: string | undefined, source: string): string | null {
  const fromSource = source.match(/\b(\d{4}\/\d{2})\b/)?.[1] ?? null;
  if (recorded === undefined) return fromSource;
  if (!/^\d{4}\/\d{2}$/.test(recorded)) throw new Error(`school-validation.json edition "${recorded}" is not of the form 2025/26`);
  if (fromSource && fromSource !== recorded) throw new Error(`school-validation.json says edition ${recorded} but its source names ${fromSource}`);
  return recorded;
}

/** The School Census check, from school-validation.json's age-specific comparison. */
export function schoolCheck(raw: unknown): SchoolCheck {
  const s = raw as {
    source?: string;
    /** Written by validate_schools.mjs from the School Census file's own time_period (December 2026 on). */
    edition?: string;
    validationStats?: {
      areaCount: number;
      ageSpecificMAE: number;
      byGroupAgeSpecific: Record<EvidenceGroup, { mae: number; rmse?: number }>;
    };
  };
  const v = s.validationStats;
  if (!v || typeof v.areaCount !== "number" || typeof v.ageSpecificMAE !== "number") throw new Error("school-validation.json has no age-specific statistics");
  const byGroup = v.byGroupAgeSpecific;
  for (const g of EVIDENCE_GROUPS) if (typeof byGroup?.[g]?.mae !== "number") throw new Error(`school-validation.json has no ${g} error`);
  const worstGroup = EVIDENCE_GROUPS.reduce((a, b) => (byGroup[b].mae > byGroup[a].mae ? b : a));
  const source = String(s.source ?? "");
  return {
    source,
    // The edition the file records, which validate_schools.mjs reads from the School
    // Census data; files written before it recorded one (the live v8.0 file) carry the
    // edition only in their source line, so fall back to that.
    edition: schoolEdition(s.edition, source),
    areas: v.areaCount,
    mae: v.ageSpecificMAE,
    byGroup,
    worstGroup,
  };
}

/**
 * The simulation settings the v8.0 methodology string states: "1000 simulations" and
 * "CCR σ=0.02". Null when the string does not state them (a v8.1 run without the
 * stochastic step).
 */
export function simulationSettings(methodology: string): { simulations: number; sigma: string } | null {
  const sims = methodology.match(/\((\d+) simulations/);
  const sigma = methodology.match(/σ=(\d+(?:\.\d+)?)/);
  if (!sims || !sigma) return null;
  return { simulations: Number(sims[1]), sigma: sigma[1] };
}

// ---------------------------------------------------------- methodology parts

/**
 * The sentences of a methodology string composed by scripts/model/lib/hp-methodology.mjs,
 * by what they describe. The composer writes each part with a fixed opening, so the
 * string is cut at those openings rather than at full stops (the source titles hold
 * full stops of their own). A part the run did not write is absent.
 */
export const METHODOLOGY_OPENINGS: Array<[string, RegExp]> = [
  ["base2021", /Census 2021 base from /],
  ["estimated", /The bases of \d+ authorities are estimates/],
  ["base2011", /Census 2011 base from DC2101EW/],
  ["successors", /\d+ authorities whose code changed after 2011/],
  ["dimensions", /91 age groups x 20 ethnic groups/],
  ["control", /Control totals: /],
  ["byYear", /By year: /],
  ["extension", /After mid-2047 /],
  ["sources", /Sources: /],
  ["cap", /Cap mode (?:age-sex|total): /],
  ["ratios", /Cohort change ratios /],
  ["brexit", /(?:Brexit adjustment to White Other|No Brexit adjustment)/],
  ["school", /(?:School Census calibration|No School Census calibration)/],
  ["stochastic", /Monte Carlo stochastic projection \(/],
];

export type MethodologyParts = Partial<Record<string, string>> & { intro: string };

export function methodologyParts(text: string): MethodologyParts {
  const found: Array<{ key: string; at: number }> = [];
  let from = 0;
  for (const [key, re] of METHODOLOGY_OPENINGS) {
    const m = re.exec(text.slice(from));
    if (!m) continue;
    const at = from + m.index;
    found.push({ key, at });
    from = at + m[0].length;
  }
  const parts: MethodologyParts = { intro: text.slice(0, found[0]?.at ?? text.length).trim() };
  found.forEach((f, i) => {
    parts[f.key] = text.slice(f.at, found[i + 1]?.at ?? text.length).trim();
  });
  return parts;
}

// ------------------------------------------------------------------ editions

/** The default edition: the live files, through static imports. */
export function liveEvidence() {
  const oos = liveOos as unknown as OutOfSample;
  const projections = liveProjections as unknown as ProjectionsHead;
  return {
    oos,
    rows: errorRows(oos.summary),
    guardrails: guardrails(oos),
    school: schoolCheck(liveSchool),
    version: versionLabel(projections.modelVersion),
    simulation: simulationSettings(projections.methodology),
  };
}

/** MODEL_V81=1 builds the v8.1 page. Off by default. */
export const modelV81Enabled = (): boolean => process.env.MODEL_V81 === "1";

/** The candidate folder named by MODEL_V81_CANDIDATE, or null for the live files. */
export const modelV81Folder = (): string | null => {
  const dir = process.env.MODEL_V81_CANDIDATE;
  return dir ? resolve(dir) : null;
};

const readJson = (file: string) => {
  if (!existsSync(file)) throw new Error(`MODEL_V81=1: ${file} is missing`);
  return JSON.parse(readFileSync(file, "utf8"));
};

/** Every way a published back-test lacks what the v8.1 page reads. Empty when it is complete. */
export function validatePublishedBacktest(b: unknown): string[] {
  const p = b as Partial<PublishedBacktest> | null;
  const errs: string[] = [];
  if (!p || typeof p !== "object") return ["back-test is not an object"];
  if (!Array.isArray(p.areas) || p.areas.length === 0) errs.push("no areas");
  if (p.areasScored !== p.areas?.length) errs.push("areasScored does not match the area rows");
  for (const key of ["summary", "london", "outsideLondon", "byType", "coverage", "dissimilarity"] as const)
    if (!p[key] || typeof p[key] !== "object") errs.push(`${key} is missing: run scripts/model/publish_out_of_sample.mjs`);
  if (!Array.isArray(p.types) || p.types.some((t) => !p.byType?.[t])) errs.push("types does not match byType");
  if (p.london && p.outsideLondon && p.areasScored !== p.london.n + p.outsideLondon.n) errs.push("London and outside London do not add up to the areas scored");
  for (const g of EVIDENCE_GROUPS) {
    for (const key of ["summary", "london", "outsideLondon"] as const) {
      const s = (p[key] as GroupSummary | undefined)?.[g];
      if (p[key] && (typeof s?.mae !== "number" || typeof s?.bias !== "number")) errs.push(`${key}.${g} is missing`);
    }
  }
  return errs;
}

export interface V81Evidence {
  folder: string | null;
  projections: ProjectionsHead;
  version: string;
  parts: MethodologyParts;
  counts: { all: number; england: number; wales: number };
  backtest: PublishedBacktest;
  school: SchoolCheck;
  rangesMeta: RangesMeta;
  /** How far each same-model alternative moves the central White British share, across councils. */
  alternatives: { scenarios: ScenarioDef[]; moves: AlternativeMoves[] };
}

let cached: V81Evidence | null | undefined;

/**
 * The v8.1 evidence, or null with the flag off. Throws, and so stops the build, when
 * the flag is on and a file is missing or is not a v8.1 file.
 */
export function v81Evidence(): V81Evidence | null {
  if (!modelV81Enabled()) return null;
  if (cached !== undefined) return cached;
  const folder = modelV81Folder();
  const live = resolve("src/data/live");
  const projections = readJson(folder ? join(folder, "live", "ethnic-projections.json") : join(live, "ethnic-projections.json")) as ProjectionsHead;
  if (!String(projections.modelVersion).startsWith("8.1")) throw new Error(`MODEL_V81=1: the projection file is model ${projections.modelVersion}, not 8.1`);
  const backtest = readJson(folder ? join(folder, "out-of-sample-validation.json") : join(live, "out-of-sample-validation.json")) as PublishedBacktest;
  const errs = validatePublishedBacktest(backtest);
  if (errs.length) throw new Error(`MODEL_V81=1: the published back-test is not a v8.1 file:\n${errs.join("\n")}`);
  const school = schoolCheck(readJson(folder ? join(folder, "live", "school-validation.json") : join(live, "school-validation.json")));

  // Ranges metadata: from the projection file, which the publishing run writes, or from
  // the stand-in PROJECTION_RANGES_DATA names (src/lib/projection-ranges.ts) until then.
  let rangesMeta = projections.rangesMeta;
  if (!rangesMeta && process.env.PROJECTION_RANGES_DATA) rangesMeta = readJson(resolve(process.env.PROJECTION_RANGES_DATA)).rangesMeta;
  const metaErrs = validateRangesMeta(rangesMeta);
  if (metaErrs.length) throw new Error(`MODEL_V81=1: ranges metadata breaks the contract:\n${metaErrs.join("\n")}`);

  // The alternatives from the same run (the scenarios step), checked against the central
  // projection they must equal exactly before any figure is drawn from them.
  const scenarios = readJson(folder ? join(folder, "live", "projection-scenarios.json") : join(live, "projection-scenarios.json")) as ScenariosFile;
  const scenarioErrs = validateScenariosFile(scenarios, projections as unknown as ProjectionsFile);
  if (scenarioErrs.length) throw new Error(`MODEL_V81=1: projection-scenarios.json does not match the projection:\n${scenarioErrs.slice(0, 10).join("\n")}`);

  const codes = Object.keys(projections.areas ?? {});
  cached = {
    folder,
    projections,
    version: versionLabel(projections.modelVersion),
    parts: methodologyParts(projections.methodology),
    counts: { all: codes.length, england: codes.filter((c) => c.startsWith("E")).length, wales: codes.filter((c) => c.startsWith("W")).length },
    backtest,
    school,
    rangesMeta: rangesMeta as RangesMeta,
    alternatives: {
      scenarios: scenarios.scenarios.filter((s) => s.id !== CENTRAL),
      moves: alternativesMoves(scenarios, projections as unknown as ProjectionsFile),
    },
  };
  return cached;
}

/** Clears the cache so a test can change the environment. */
export function resetV81Evidence(): void {
  cached = undefined;
}

declare global {
  /**
   * Written in at build time by astro.config.mjs from MODEL_V81, so a build with the
   * flag off drops the v8.1 methodology component as dead code.
   */
  const __MODEL_V81__: boolean;
}
