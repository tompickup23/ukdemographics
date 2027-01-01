/**
 * What the methodology page says about the UK release (docs/model/UK_RELEASE_CONTRACT.md),
 * read from the files that hold it.
 *
 * Every Scottish and Northern Irish score comes from the two scored records in docs/model,
 * never from a note. The counts of small groups come from Scotland's base record, and the
 * growth limits from the module the model run uses. The few figures that no committed data
 * file holds are in TYPED below, each with the note it is in; tests/methodology-uk.test.ts
 * reads those notes and fails if a figure here differs.
 *
 * Nothing here is shown until the release: the switch is ukReleaseOn() in src/lib/uk-projections.ts.
 */
import scotlandRecord from "../../../docs/model/scotland-back-test-2026-12-31.json";
import niRecord from "../../../docs/model/ni-back-test-2026-12-31.json";
import scotlandBase from "../../../docs/model/scotland-base-record.json";
import { LIMITS, SPAN, STARTS, TODAY, YEARS } from "../../../scripts/model/lib/horizon-design.mjs";
import { FLOOR } from "../../../scripts/model/lib/figure-floor.mjs";
import { fiftyYearsWords } from "../../lib/national-share";
import { figureFor, totalFor } from "../../lib/projection-horizon";
import type { ProjectionFiles, ProjectionYear } from "../../lib/uk-projection-types";
import { LIVE_FILES, projectedYears, yearLabel } from "../../lib/uk-projections";

// -------------------------------------------------------------------- groups

const LABEL: Record<string, string> = {
  white: "White", white_british: "White British", white_other: "White Other", asian: "Asian", black: "Black", mixed: "Mixed", other: "Other",
};
const SIX = ["white_british", "white_other", "asian", "black", "mixed", "other"] as const;
const FIVE = ["white", "asian", "black", "mixed", "other"] as const;

const two = (n: number) => n.toFixed(2);
const signed = (n: number) => (n > 0 ? `+${two(n)}` : two(n));
const whole = (n: number) => Math.round(n).toLocaleString("en-GB");
const need = (ok: boolean, what: string) => { if (!ok) throw new Error(`UK methodology: ${what}`); };
const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

// ------------------------------------------------------------------ Scotland

interface Test { value: number; limit: number; pass: boolean }
interface ScotVersion {
  miss: number; lean: number; noChange: number; inside: string[];
  people: { actual: number; predicted: number; net: number; netPct: number };
  test1: Test; test2: Test; test3: Test; test4: Test;
}
interface ScotGroup { versions: { corrected: ScotVersion; plain: ScotVersion }; tests: Record<"test1" | "test2" | "test3" | "test4", boolean>; needed: number }
interface ScotScore { councils: number; scoredOn: string; outcome: string; groups: Record<string, ScotGroup> }
const TESTS = ["test1", "test2", "test3", "test4"] as const;

export interface ScotRow {
  group: string; label: string;
  /** Average absolute miss over the councils, points of a council's population. */
  miss: string; missLimit: string;
  /** Average signed miss, points. The test reads it without its sign. */
  lean: string; leanLimit: string;
  /** Average miss from repeating the 2011 share, points. */
  noChange: string;
  /** Councils whose 2021 share fell inside the England and Wales range. */
  inside: number; needed: number;
  tests: boolean[];
  /** People, all councils added up: projected less the 2021 mix. */
  net: string; netPct: string; tooFew: boolean;
  /** The share was projected too low in every council. */
  lowEverywhere: boolean;
}

function scotRows(score: ScotScore, version: "corrected" | "plain"): ScotRow[] {
  return SIX.map((group) => {
    const v = score.groups[group].versions[version];
    return {
      group, label: LABEL[group],
      miss: two(v.miss), missLimit: two(v.test1.limit),
      lean: signed(v.lean), leanLimit: two(v.test2.limit),
      noChange: two(v.noChange),
      inside: v.test4.value, needed: v.test4.limit,
      tests: TESTS.map((t) => v[t].pass),
      net: whole(Math.abs(v.people.net)), netPct: Math.abs(v.people.netPct).toFixed(1), tooFew: v.people.net < 0,
      lowEverywhere: v.lean < 0 && Math.abs(v.miss + v.lean) < 1e-9,
    };
  });
}

export function scotlandEvidence(record: unknown = scotlandRecord) {
  const r = record as { nation: string; scores: { capped: ScotScore; uncapped: ScotScore }; intervalNotes: Record<string, { at1?: number; gap?: number }> };
  const { capped, uncapped } = r.scores;
  need(r.nation === "scotland" && capped.scoredOn === "corrected" && capped.councils === 32, "the Scottish record is not the scored run on the corrected mix");
  const rows = scotRows(capped, "corrected");
  for (const row of rows) need(TESTS.every((t, i) => capped.groups[row.group].tests[t] === row.tests[i]), `the Scottish record disagrees with itself on ${row.label}`);
  // The page says these in words, so the build stops if the record stops bearing them out.
  need(rows.every((x) => x.tests.slice(0, 3).every(Boolean)), "Scotland no longer passes tests 1 to 3 in every group");
  need(rows.filter((x) => !x.tests[3]).map((x) => x.group).join() === "mixed", "Scotland's failure of test 4 is no longer Mixed alone");
  need(SIX.every((g) => TESTS.every((t) => uncapped.groups[g].tests[t] === capped.groups[g].tests[t])), "the Scottish run with no cap gives a different answer");
  const plain = scotRows(capped, "plain");
  need(plain.every((x) => x.tests.slice(0, 3).every(Boolean)), "the plain Scottish mix is outside tests 1 to 3");
  need(plain.filter((x) => !x.tests[3]).length === 2, "the plain Scottish mix no longer falls short in two groups on test 4");
  const by = Object.fromEntries(rows.map((x) => [x.group, x])) as Record<(typeof SIX)[number], ScotRow>;
  need(by.mixed.lowEverywhere && by.other.lowEverywhere, "Mixed and Other are no longer too low in every Scottish council");
  const interval = r.intervalNotes["2011 and 2022, corrected"];
  const counts = (scotlandBase as unknown as { personsByPrintedCategory: Record<string, Record<string, number>>; councilsUnderTheFloorByBroadGroup2022: Record<string, number> });
  const under = counts.councilsUnderTheFloorByBroadGroup2022;
  need(under.white_british === 0, "a Scottish council has fewer White British residents than the floor");
  return {
    councils: capped.councils, rows, by, plain,
    plainShort: list(plain.filter((x) => !x.tests[3]).map((x) => `${x.label} (${x.inside})`)),
    /** How far along the line from the 2011 to the 2022 Census mid-2021 falls, per cent. */
    along: ((interval.at1 as number) * 100).toFixed(1),
    gapYears: (interval.gap as number).toFixed(2),
    mixed2011: whole(counts.personsByPrintedCategory["2011"]["Mixed or multiple ethnic groups"]),
    mixed2022: whole(counts.personsByPrintedCategory["2022"]["Mixed or multiple ethnic group"]),
    underFloor: SIX.filter((g) => under[g] > 0).map((g) => ({ label: LABEL[g], councils: under[g] })),
  };
}

// ---------------------------------------------------------- Northern Ireland

interface NiGroup { error: number; noChange: number; half: number; test1: Test; test2: Test; insideRange: boolean }
interface NiScore { areas: number; groups: Record<string, NiGroup>; outcome: string }
interface NiRun { areas: Array<{ predicted: Record<string, number>; actual: Record<string, number>; start: { share2001: Record<string, number> } }> }

export interface NiRow {
  group: string; label: string;
  /** Shares of the population, per cent. */
  projected: string; census: string;
  /** Points of share. */
  miss: string; limit: string; noChange: string; half: string;
  tests: boolean[]; inside: boolean;
}

export function niEvidence(record: unknown = niRecord) {
  const r = record as { nation: string; scores: { capped: NiScore; uncapped: NiScore }; runs: { capped: NiRun } };
  const { capped, uncapped } = r.scores, area = r.runs.capped.areas[0];
  need(r.nation === "northern-ireland" && capped.areas === 1, "the Northern Irish record is not the scored run on one area");
  const rows: NiRow[] = FIVE.map((group) => {
    const g = capped.groups[group];
    return {
      group, label: LABEL[group],
      projected: two(area.predicted[group]), census: two(area.actual[group]),
      miss: signed(g.error), limit: two(g.test1.limit), noChange: two(g.noChange), half: two(g.half),
      tests: [g.test1.pass, g.test2.pass], inside: g.insideRange,
    };
  });
  need(capped.outcome === "pass" && uncapped.outcome === "pass" && rows.every((x) => x.tests.every(Boolean)), "Northern Ireland no longer passes both tests");
  const outside = rows.filter((x) => !x.inside);
  need(outside.map((x) => x.group).join() === "black", "the group outside its range in Northern Ireland is no longer Black alone");
  const by = Object.fromEntries(rows.map((x) => [x.group, x])) as Record<(typeof FIVE)[number], NiRow>;
  // "about half of the group", for Black and Other.
  for (const g of ["black", "other"] as const) {
    const left = area.predicted[g] / area.actual[g];
    need(left > 0.4 && left < 0.6, `the ${g} group in Northern Ireland was not projected at about half its size`);
  }
  // The growth in Mixed that was counted and is over the limit.
  const from = area.start.share2001.mixed, limit = LIMITS.mixed[0];
  need(from < STARTS[1] && area.actual.mixed / from > limit, "Mixed in Northern Ireland is no longer over the growth limit");
  return { rows, by, outside: outside[0].label, mixed2001: two(from), mixed2021: two(area.actual.mixed), mixedLimit: two(limit) };
}

// -------------------------------------------------------- the horizon design

const LIMIT_GROUPS = ["white_other", "asian", "black", "mixed", "other"] as const;
/** The limits read from all five groups together, by group and starting share (UK_HORIZON_DESIGN.md, section 3). */
export const POOLED: Record<(typeof LIMIT_GROUPS)[number], readonly number[]> = { white_other: [10], asian: [], black: [10], mixed: [5, 10], other: [2, 5, 10] };

export const limitStarts = STARTS.map((s: number) => (s === 0 ? "Under 0.5%" : s === 0.5 ? "0.5% or more" : `${s}% or more`));
export const limitRows = LIMIT_GROUPS.map((group) => ({
  label: LABEL[group],
  cells: LIMITS[group].map((limit: number, i: number) => `${two(limit)}${POOLED[group].includes(STARTS[i]) ? "*" : ""}`),
}));
export const quarterRule = TODAY;
export const floorPeople = whole(FLOOR);

/**
 * The years come from the horizon design's YEARS (the base, then each projected year), so
 * a further decade changes the page with no edit here. The label goes by position: the
 * first projected year, the second, and every one after (contract 1.2, design section 1).
 */
export function yearText(all: readonly number[] = YEARS) {
  const [base, tested, carried, ...later] = all;
  need(later.length > 0, "the horizon design has no year after the first two");
  const spans = all.filter((y) => all.includes(y + SPAN)).map((y) => `${y} to ${y + SPAN}`);
  return {
    last: all.at(-1) as number, spans: list(spans),
    labels: [
      { years: String(tested), label: "Tested step", rests: `One ten year step from ${base}. The back-tests measured the published figure over one such step.` },
      { years: String(carried), label: "Carried on", rests: "The tested step taken twice. No test reaches this year." },
      { years: list(later.map(String)), label: "Illustration", rests: "The same decade's pattern taken three times or more. No test reaches these years." },
    ],
  };
}

/**
 * In how many councils of England and Wales the second figure has the smaller White British
 * share of the two in the first projected year, and in how many both are shown. So that no
 * page calls the second figure the slower one without a year.
 */
export function secondSmaller(files: ProjectionFiles = LIVE_FILES) {
  const year = projectedYears(files)[0];
  const pairs = Object.keys(files.published.areas).flatMap((code) => {
    const a = figureFor(code, "published", year, files)?.white_british, b = figureFor(code, "second", year, files)?.white_british;
    return a === undefined || b === undefined ? [] : [b < a];
  });
  return { year, councils: pairs.length, smaller: pairs.filter(Boolean).length };
}

/**
 * The one step past the last projected year, for three totals (contract, section 13.5), with
 * the councils that stand on their second figure in it. Null where the file has none.
 */
export function furtherStep(files: ProjectionFiles = LIVE_FILES) {
  const given = files.uk.furtherTotals;
  if (!given) return null;
  const year = Object.keys(given.yearBasis)[0] as ProjectionYear, total = totalFor("K04000001", "published", year, files);
  if (!total) return null;
  const neither = (total.neitherFigure ?? []).map((c) => files.published.areas[c].areaName).sort();
  return {
    year, label: yearLabel(year, files), rests: fiftyYearsWords(year),
    // "England and Wales, England, and Wales": without the last comma the three read as two.
    names: given.codes.map((c) => files.uk.totals[c].name).join(", ").replace(/, ([^,]*)$/, ", and $1"),
    councils: total.areasInTotal, stopped: total.filledFromSecond.length, neither: list(neither), neitherCount: neither.length,
  };
}

// ------------------------------------------------- figures typed from a note

export const TYPED = {
  /** UK_HORIZON_DESIGN.md, section 2: councils of 318 whose 2021 Census share fell between, above and below the two rules. */
  between: [
    { label: "White British", between: 38, above: 98, below: 182 },
    { label: "White Other", between: 35, above: 246, below: 37 },
    { label: "Asian", between: 43, above: 63, below: 212 },
    { label: "Black", between: 50, above: 174, below: 94 },
    { label: "Mixed", between: 123, above: 22, below: 173 },
    { label: "Other", between: 9, above: 293, below: 16 },
  ],
  /**
   * UK_NATIONAL_TOTALS.md: what holding Wales to ONS does to two ages at mid-2061. Read again
   * from the release run of 1 January 2027, as contract 4.4 asks: the run's own control totals
   * (control_totals_v81.json, meta.yearSources, Wales) state the same two factors.
   */
  walesFactors: { women72: 2.63, women83: 0.56 },
  /** UK_BACKTEST_CRITERIA.md, "Few councils" and "Small groups". */
  smallCouncils: { asian: 4, mixed: 1, white_other: 1 },
  /** SCOTLAND_FORECAST_PROPOSAL.md, "Great Britain and the UK": Scotland's part of the UK's people in each group, per cent. */
  scottishPart: { mixed: 3.4, other: 3.8 },
} as const;
