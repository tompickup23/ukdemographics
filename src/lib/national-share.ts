import rawProjections from "../data/live/ethnic-projections.json";
import { crossingPhrase, firstBelowHalf } from "./crossing";
import { figureFor, totalFor } from "./projection-horizon";
import { plausibleThrough } from "./projection-plausibility";
import { listOf } from "./stopped-years";
import type { ProjectionFiles, ProjectionYear, Role } from "./uk-projection-types";
import { LIVE_FILES, figureHeading, projectedYears, yearLabel } from "./uk-projections";

/**
 * Population-weighted White British share across a set of areas, on two rules.
 *
 * Each year divides by the population of the areas that year covers, which sounds
 * obvious and was not what the homepage did: 2061 accumulated a numerator over the
 * areas the model reaches that far and divided it by the population of all 318,
 * counting the rest as areas with no White British residents.
 *
 * And a year counts for an area only where that year is publishable for it. Where
 * a residual Census group runs away past a quarter of the population at several
 * times its 2021 share, the place page withholds the year, and an aggregate that
 * swallows what the page refuses to print is running a second rule in public.
 *
 * wb2051on2061Geo carries 2051 recomputed over exactly the areas publishable to
 * 2061, because a 2051 share over one set of areas against a 2061 share over a
 * smaller set is not a decade of change.
 *
 * The areas the current model cannot produce are exactly those carrying a 2051
 * projection and no 2061 one: the v8 pipeline runs an area to 2061 or not at all.
 * They are derived here rather than listed, so a disclosure built on nLegacy cannot
 * go stale the way a typed-in count does.
 *
 * Every share is weighted by the 2021 Census population (current.total_population)
 * throughout, for consistency between years.
 *
 * The homepage calls this, and tests/majority-counts.test.ts checks the prose in
 * the findings and the methodology page against it, so a page and a sentence
 * quoting the same figure cannot drift apart.
 */
export interface NationalWhiteBritishAggregate {
  pop: number;
  wb2011: number;
  wb2021: number;
  wb2051: number;
  wb2061: number;
  wb2051on2061Geo: number;
  wb2051Current: number;
  nCurrent: number;
  nLegacy: number;
  legacyPopPct: number;
  n2051: number;
  n2061: number;
}

export function nationalWhiteBritishAggregate(
  areaCodes: Iterable<string>,
  areas: Record<string, any> = (rawProjections as any).areas
): NationalWhiteBritishAggregate {
  let totalPop = 0, pop2051 = 0, pop2061 = 0, popCurrent = 0, legacyPop = 0;
  let wb2011 = 0, wb2021 = 0, wb2051 = 0, wb2061 = 0, wb2051on2061Geo = 0, wb2051Current = 0;
  let n2051 = 0, n2061 = 0, nLegacy = 0;
  for (const code of areaCodes) {
    const a = areas[code];
    const pop = a?.current?.total_population ?? 0;
    if (!pop) continue;
    totalPop += pop;
    wb2011 += (a?.baseline?.groups?.white_british ?? 0) * pop;
    wb2021 += ((a?.current?.census_groups ?? a?.current?.groups)?.white_british ?? 0) * pop;

    const through = plausibleThrough(a);
    const p51 = through != null && through >= 2051 ? a?.projections?.["2051"]?.white_british : null;
    const p61 = through != null && through >= 2061 ? a?.projections?.["2061"]?.white_british : null;
    if (p51 != null) {
      wb2051 += p51 * pop; pop2051 += pop; n2051++;
      if (a?.projections?.["2061"] == null) { legacyPop += pop; nLegacy++; }
      else { wb2051Current += p51 * pop; popCurrent += pop; }
    }
    if (p61 != null) {
      wb2061 += p61 * pop; pop2061 += pop; n2061++;
      if (p51 != null) wb2051on2061Geo += p51 * pop;
    }
  }
  return {
    pop: totalPop,
    wb2011: totalPop > 0 ? wb2011 / totalPop : 0,
    wb2021: totalPop > 0 ? wb2021 / totalPop : 0,
    wb2051: pop2051 > 0 ? wb2051 / pop2051 : 0,
    wb2061: pop2061 > 0 ? wb2061 / pop2061 : 0,
    wb2051on2061Geo: pop2061 > 0 ? wb2051on2061Geo / pop2061 : 0,
    wb2051Current: popCurrent > 0 ? wb2051Current / popCurrent : 0,
    nCurrent: n2051 - nLegacy,
    nLegacy,
    legacyPopPct: pop2051 > 0 ? (legacyPop / pop2051) * 100 : 0,
    n2051,
    n2061,
  };
}

// ---------- From the UK release (docs/model/UK_RELEASE_CONTRACT.md, section 2.5) ----------

export const ENGLAND_AND_WALES = "K04000001";

/**
 * How a council counts in the national share.
 *
 *   projected   by its projected population in that year. This is the total in
 *               uk-projections.json, read and never worked out again here.
 *   census2021  by its population at the 2021 Census, in every year, as the home page has
 *               always done. No file holds it, so it is worked out here from the same
 *               figures, with the same rule for a stopped one.
 */
export type ShareWeighting = "projected" | "census2021";

/**
 * What the home page uses. The owner has not yet decided between the two (contract, section
 * 8, question 2): "projected" is recommended, and is what /national/ shows. This is the one
 * line to change.
 */
export const HOME_SHARE_WEIGHTING: ShareWeighting = "census2021";

export interface NationalShare {
  /** White British, per cent of the councils in it. */
  share: number;
  /** Councils in the figure, and how many of them stand on their second figure. */
  councils: number;
  filled: number;
  /** True when every council is in it. Only then is it "England and Wales". */
  complete: boolean;
}

/**
 * The White British share of England and Wales in one projected year, on one of the two
 * figures. All 318 councils count in every year: where a council's published figure is
 * stopped its second one stands in and is counted in `filled`. Null while the release
 * switch is off.
 */
export function nationalWhiteBritishShare(role: Role, year: ProjectionYear, weighting: ShareWeighting, files: ProjectionFiles = LIVE_FILES): NationalShare | null {
  const total = totalFor(ENGLAND_AND_WALES, role, year, files);
  if (!total) return null;
  if (weighting === "projected") {
    return { share: total.groups.white_british!, councils: total.areasShown, filled: total.filledFromSecond.length, complete: total.complete };
  }
  let people = 0, whiteBritish = 0, councils = 0, filled = 0;
  const areas = Object.entries(files.published.areas);
  for (const [code, area] of areas) {
    const own = figureFor(code, role, year, files);
    const used = own ?? (role === "published" ? figureFor(code, "second", year, files) : null);
    if (!used) continue;
    councils++;
    if (!own) filled++;
    people += area.current.total_population;
    whiteBritish += used.white_british! * area.current.total_population;
  }
  return councils ? { share: whiteBritish / people, councils, filled, complete: councils === areas.length } : null;
}

export interface NationalShareRow { year: ProjectionYear; label: string; published: NationalShare; second: NationalShare }

/** Every projected year, both figures. Empty while the switch is off. */
export function nationalShareRows(weighting: ShareWeighting, files: ProjectionFiles = LIVE_FILES): NationalShareRow[] {
  return projectedYears(files).flatMap((year) => {
    const published = nationalWhiteBritishShare("published", year, weighting, files), second = nationalWhiteBritishShare("second", year, weighting, files);
    return published && second ? [{ year, label: yearLabel(year, files), published, second }] : [];
  });
}

/** Approved wording (contract, sections 2.5 and 2.6). The built-site gate knows these sentences as written. */
export const NO_TEST_REACHES = "No test reaches this year. These are two ways of carrying the last decade forward. They are not a highest and a lowest, and the outcome can fall outside both.";
export const NO_RANGE_FOR_TOTAL = "No range is given for this total. The ranges on council pages are for one council at a time, and there is none for Scotland or Northern Ireland.";

const councilsIn = (n: number) => (n === 0 ? "none" : `${n} ${n === 1 ? "council" : "councils"}`);

/** The sentences that go with the national share, wherever it is shown. `now` is the 2021 Census share. */
export function nationalShareWords(rows: NationalShareRow[], weighting: ShareWeighting, now: number, files: ProjectionFiles = LIVE_FILES) {
  const last = rows.at(-1)!;
  const crossing = (role: Role) => crossingPhrase(firstBelowHalf(now, rows.map((r) => [Number(r.year), r[role].share] as const)), Number(last.year));
  return {
    /** What is in the figure. */
    coverage: `Every projected year covers ${rows.every((r) => r.published.complete) ? `all ${last.published.councils} councils` : listOf(rows.map((r) => `${r.published.councils} councils in ${r.year}`))}. Where a council's published figure is stopped, its second figure goes in: ${listOf(rows.map((r) => `${councilsIn(r.published.filled)} in ${r.year}`))}.`,
    weighting: weighting === "projected"
      ? "Each council counts by its projected population in that year."
      : "Each council counts by its population at the 2021 Census, in every year.",
    /** The decade each figure falls below half: always two model years, never one year. */
    crossing: `${figureHeading("published", files)}, the White British share of ${rows.every((r) => r.published.complete && r.second.complete) ? "England and Wales" : "the areas shown in England and Wales"} ${crossing("published")}. ${figureHeading("second", files)}, it ${crossing("second")}.`,
  };
}
