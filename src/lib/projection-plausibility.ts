/**
 * Withhold projection years where the model has diverged rather than projected.
 *
 * The Hamilton-Perry cohort change ratios compound with no envelope on any
 * individual ethnic group, and the ratio clamp permits a group to quintuple in a
 * single ten-year step, which is 625x over four steps. On a thin 2021 base that
 * is enough to carry a residual Census category to a plurality: Enfield's "Other"
 * group is projected from 12.1% in 2021 to 67% by 2051 and 82% by 2061. Ninety
 * two area-years across the dataset are in that state.
 *
 * Those are arithmetic outputs, not demographic forecasts, and they were live on
 * both this site and the sister site.
 *
 * This picks no winner between modelling approaches and changes no figure. Like
 * consistentBand for the confidence intervals, it withholds what is incoherent
 * and lets everything else through. Divergence compounds, so once a year is
 * diverged every later year is too, and the horizon is truncated rather than
 * holed: an area whose 2031 and 2041 are sound keeps them and loses only 2051
 * and 2061.
 *
 * When the model is reconciled these years return on their own, with no copy to
 * revisit.
 *
 * From release 8.2 (docs/model/UK_RELEASE_CONTRACT.md, section 3) the release run decides
 * what stops, by this rule and by a limit on growth, and writes it into the file. Once the
 * switch in uk-projections.json is on, the readers below answer from each area's own
 * withheldYears. While it is off, or for an area that carries no flag, they work this rule
 * out as they always have. yearHasDiverged and withheldYearsFor always work it out: the
 * scripts that write the flag call withheldYearsFor, so it cannot read the flag.
 */
// The extension is for the scripts that load this module with plain Node.
import { projectedYears, ukReleaseOn } from "./uk-projections.ts";

/**
 * Every group except White British is tested. The first version of this guard
 * only checked the residual categories ("other", "mixed") on the reasoning that
 * a residual cannot credibly become the plurality. That was too narrow: the
 * divergence signature is a group multiplying several-fold off a modest base to
 * reach an implausible share, and that is not special to residual categories.
 * White Other does it too, and harder in places. Barnsley is projected from 4.3%
 * White Other in 2021 to 45.3% by 2061, which is a factor of ten; Boston goes
 * 20.1% to 62.9%. Those were being published while Enfield's "Other" was caught.
 *
 * The Barnsley figure above came from a duplicate record filed under a second
 * ONS code, which carried a superseded model run and was removed on 29 August
 * 2026. Barnsley's live record projects White Other from 4.3% to 13.6% by 2061
 * and no longer truncates. The reasoning stands; the example no longer resolves
 * against the data. See src/lib/area-codes.ts.
 *
 * White British is excluded because it is the base group and starts near the top
 * in most areas, so the multiple test is meaningless for it, and it is falling
 * rather than compounding upward everywhere the model runs.
 */
const CHECKED_GROUPS = [
  "other",
  "mixed",
  "white_other",
  "asian",
  "black",
] as const;

/** Share at which a group stops being plausible as a projection. */
export const RUNAWAY_CEILING_PCT = 25;

/** And the multiple of its own 2021 base that marks it as runaway rather than growth. */
export const RUNAWAY_MULTIPLE = 3;

/** The projected years, from the data (projectedYears in uk-projections.ts). */
export const PROJECTION_YEARS: readonly number[] = projectedYears().map(Number);

/** The projected years an area holds, first to last: its own, so a later year in the file is tested like any other. */
const yearsOf = (proj: Record<string, unknown>): number[] =>
  Object.keys(proj).map(Number).filter((y) => y > 2021 && proj[String(y)]).sort((a, b) => a - b);

type Groups = Record<string, number | undefined>;

export function yearHasDiverged(
  projected: Groups | null | undefined,
  base2021: Groups | null | undefined
): boolean {
  if (!projected) return false;
  for (const group of CHECKED_GROUPS) {
    const now = base2021?.[group] ?? 0;
    const then = projected[group];
    if (then == null) continue;
    if (then >= RUNAWAY_CEILING_PCT && (now === 0 || then >= now * RUNAWAY_MULTIPLE)) {
      return true;
    }
  }
  return false;
}

type Area = {
  projections?: Record<string, Groups>;
  current?: { groups?: Groups };
  /** The file's own flag: the years this area may not show. */
  withheldYears?: readonly number[];
} | null | undefined;

/**
 * The last projected year that can be published for this area, or null when even
 * the first projected year is withheld. Areas with nothing withheld return their
 * final available year, which is the overwhelming majority.
 */
export function plausibleThrough(area: Area): number | null {
  return plausibleThroughBy(area, ukReleaseOn());
}

/**
 * The same, told whether to read the area's own flag (`readFlag`) or to work the rule out.
 * An area with no flag is always worked out. projection-horizon.ts calls this with the
 * switch of the files it was given.
 */
export function plausibleThroughBy(area: Area, readFlag: boolean): number | null {
  const withheld = readFlag ? area?.withheldYears : undefined;
  if (!withheld) return throughByRule(area);
  const proj = area?.projections ?? {};
  const first = Math.min(...withheld);
  return yearsOf(proj).filter((y) => y < first).at(-1) ?? null;
}

function throughByRule(area: Area): number | null {
  const proj = area?.projections;
  if (!proj) return null;
  const base = area?.current?.groups;

  let last: number | null = null;
  for (const year of yearsOf(proj)) {
    const row = proj[String(year)];
    if (yearHasDiverged(row, base)) return last;
    last = year;
  }
  return last;
}

/** True when at least one projected year had to be withheld. */
export function isTruncated(area: Area): boolean {
  const proj = area?.projections;
  if (!proj) return false;
  const available = yearsOf(proj);
  if (available.length === 0) return false;
  const through = plausibleThrough(area);
  return through === null || through < available[available.length - 1];
}

/** Filter a year-keyed series down to the years this area can publish. */
export function publishableYears(
  area: Area,
  years: readonly number[]
): number[] {
  const through = plausibleThrough(area);
  if (through === null) return [];
  return years.filter((y) => y <= through);
}

/** Guard a single projected value: the number, or null if its year is withheld. */
export function publishableValue(
  area: Area,
  year: number,
  value: number | null | undefined
): number | null {
  if (value == null) return null;
  const through = plausibleThrough(area);
  return through !== null && year <= through ? value : null;
}

/** The six-group keys the rule tests, in the order it tests them. */
export const WITHHOLDING_CHECKED_GROUPS: readonly string[] = CHECKED_GROUPS;

/**
 * Which projected years this area withholds, and the groups that tripped the
 * rule in the first of them. Always worked out from the shares, never read from the flag:
 * scripts/model/annotate_withheld_years.mjs writes the flag of ethnic-projections.json with
 * it. Until release 8.2 the pages answer from the same rule through plausibleThrough, and
 * tests/projection-withheld.test.ts fails if the file and this function disagree.
 */
export function withheldYearsFor(area: Area): {
  years: number[];
  firstYear: number | null;
  groups: string[];
} {
  const proj = area?.projections;
  if (!proj) return { years: [], firstYear: null, groups: [] };
  const through = throughByRule(area);
  const years = yearsOf(proj).filter((y) => through === null || y > through);
  if (years.length === 0) return { years: [], firstYear: null, groups: [] };
  const firstYear = years[0];
  const row = proj[String(firstYear)];
  const base = area?.current?.groups;
  const groups = CHECKED_GROUPS.filter((g) => yearHasDiverged({ [g]: row?.[g] }, { [g]: base?.[g] }));
  return { years, firstYear, groups };
}
