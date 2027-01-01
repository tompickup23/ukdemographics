import rawProjections from "../data/live/ethnic-projections.json";
import { decadePhrase, firstBelowHalf } from "./crossing";
import { figureFor, totalFor } from "./projection-horizon";
import { plausibleThrough } from "./projection-plausibility";
import { listOf, ruleWords } from "./stopped-years";
import { GROUP_LABELS } from "./two-figures";
import type { ProjectionFiles, ProjectionYear, Role, Shares } from "./uk-projection-types";
import { LIVE_FILES, SIX_GROUPS, figureHeading, projectedYears, totalRecord, totalYears, yearLabel } from "./uk-projections";

const ROLES: readonly Role[] = ["published", "second"];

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

/** The totals a page gives White British for, in the order it gives them: England and Wales, England, Wales. */
export const SHARE_TOTALS = [ENGLAND_AND_WALES, "E92000001", "W92000004"] as const;

/**
 * How a council counts in the national share.
 *
 *   projected   by its projected population in that year. This is the total in
 *               uk-projections.json, read and never worked out again here.
 *   census2021  by its population at the 2021 Census, in every year, as the home page did
 *               before the UK release. No file holds it, so it is worked out here from the
 *               same figures, with the same rule for a stopped one. It has no further year.
 */
export type ShareWeighting = "projected" | "census2021";

/** What the home page uses, as /national/ does: the owner's decision of 1 January 2027 (contract, section 13.1). */
export const HOME_SHARE_WEIGHTING: ShareWeighting = "projected";

export interface NationalShare {
  /** White British, per cent of the councils in it. */
  share: number;
  /** All six groups, per cent. */
  groups: Shares;
  /** Councils in the figure, and how many of them stand on their second figure. */
  councils: number;
  filled: number;
  /** Codes with neither figure left, which go in on their second. Only ever in the further year. */
  neither: string[];
  /** True when every council is in it. Only then does it carry the area's name. */
  complete: boolean;
}

/** White British and White Other together: everyone recorded in a White group. */
export const allWhite = (s: NationalShare): number => s.groups.white_british! + s.groups.white_other!;

/**
 * The White British share of England and Wales, or of one of them, in one year on one of the
 * two figures. Every council counts in every year: where a council's published figure is
 * stopped its second one stands in and is counted in `filled`. Null while the release
 * switch is off.
 */
export function nationalWhiteBritishShare(role: Role, year: ProjectionYear, weighting: ShareWeighting, files: ProjectionFiles = LIVE_FILES, code: string = ENGLAND_AND_WALES): NationalShare | null {
  const total = totalFor(code, role, year, files);
  if (!total) return null;
  if (weighting === "projected") {
    return { share: total.groups.white_british!, groups: total.groups, councils: total.areasShown, filled: total.filledFromSecond.length, neither: total.neitherFigure ?? [], complete: total.complete };
  }
  if (code !== ENGLAND_AND_WALES) throw new Error("the share weighted by 2021 population is for England and Wales");
  let people = 0, councils = 0, filled = 0;
  const sums: Shares = {}, areas = Object.entries(files.published.areas);
  for (const [council, area] of areas) {
    const own = figureFor(council, role, year, files);
    const used = own ?? (role === "published" ? figureFor(council, "second", year, files) : null);
    if (!used) continue;
    councils++;
    if (!own) filled++;
    people += area.current.total_population;
    for (const g of SIX_GROUPS) sums[g] = (sums[g] ?? 0) + used[g]! * area.current.total_population;
  }
  if (!councils) return null;
  const groups = Object.fromEntries(SIX_GROUPS.map((g) => [g, sums[g]! / people])) as Shares;
  return { share: groups.white_british!, groups, councils, filled, neither: [], complete: councils === areas.length };
}

export interface NationalShareRow { year: ProjectionYear; label: string; published: NationalShare; second: NationalShare }

/** Every year this total holds, both figures: the projected years and, for these three totals, the further year. Empty while the switch is off. */
export function nationalShareRows(weighting: ShareWeighting, files: ProjectionFiles = LIVE_FILES, code: string = ENGLAND_AND_WALES): NationalShareRow[] {
  return (weighting === "projected" ? totalYears(code, files) : projectedYears(files)).flatMap((year) => {
    const published = nationalWhiteBritishShare("published", year, weighting, files, code), second = nationalWhiteBritishShare("second", year, weighting, files, code);
    return published && second ? [{ year, label: yearLabel(year, files), published, second }] : [];
  });
}

/** Approved wording (contract, sections 2.5 and 2.6). The built-site gate knows these sentences as written. */
export const NO_TEST_REACHES = "No test reaches this year. These are two ways of carrying the last decade forward. They are not a highest and a lowest, and the outcome can fall outside both.";
export const NO_RANGE_FOR_TOTAL = "No range is given for this total. The ranges on council pages are for one council at a time, and there is none for Scotland or Northern Ireland.";
/** The words of the further year, as approved (docs/model/UK_HORIZON_AMENDMENT_2071.md, section 3). */
export const fiftyYearsWords = (year: ProjectionYear) =>
  `This takes the change seen between 2011 and 2021 and repeats it five times. The method has been tested over one ten year step, not five. About half the people it counts in ${year} had not been born at the 2021 Census. It shows where the last decade leads if it carries on. It is not a prediction.`;

const councilsIn = (n: number) => (n === 0 ? "none" : `${n} ${n === 1 ? "council" : "councils"}`);
const NEAR_HALF = 1;

/**
 * How White British people stand against half, on both figures and always both (the same
 * paper, section 4). The unit is the decade between two projected years. Within a point of
 * half in a projected year it is "about half in that year" and no decade. Of a figure that
 * has not crossed it says where it is in the last year, and never when it might.
 */
export function crossingStatement(rows: NationalShareRow[], now: number, area: string, files: ProjectionFiles = LIVE_FILES): string {
  const last = rows.at(-1)!, whole = (role: Role) => `${last[role].share.toFixed(0)} per cent`;
  if (ROLES.every((role) => last[role].share > 200 / 3)) {
    return `White British people are still more than two thirds of the population of ${area} in ${last.year} on both figures: ${whole("published")} ${ruleWords("published", files)}, and ${whole("second")} ${ruleWords("second", files)}.`;
  }
  const says = (role: Role) => {
    const of = role === "published" ? ` of the population of ${area}` : "";
    const crossed = firstBelowHalf(now, rows.map((r) => [Number(r.year), r[role].share] as const));
    if (crossed === "already") return `were already fewer than half${of} at the 2021 Census`;
    const near = rows.find((r) => Math.abs(r[role].share - 50) <= NEAR_HALF && (!crossed || Number(r.year) >= crossed.from));
    if (near) return `are about half${of} in ${near.year}`;
    return crossed ? `become fewer than half${of} ${decadePhrase(crossed)}` : `are still more than half${of} in ${last.year}, at ${whole(role)}`;
  };
  return `${figureHeading("published", files)}, White British people ${says("published")}. ${figureHeading("second", files)}, they ${says("second")}. Nobody can yet say which is closer.`;
}

/** The same two figures for everyone recorded as White, and where White British stands among the six groups: always given with the crossing. */
export function allWhiteStatement(rows: NationalShareRow[], nowAllWhite: number, files: ProjectionFiles = LIVE_FILES): string {
  const last = rows.at(-1)!;
  const next = (role: Role) => SIX_GROUPS.filter((g) => g !== "white_british").map((g) => ({ g, v: last[role].groups[g]! })).sort((a, b) => b.v - a.v)[0];
  const largest = ROLES.every((role) => last[role].share >= 2 * next(role).v);
  return `All White groups together were ${nowAllWhite.toFixed(1)} per cent at the 2021 Census, and in ${last.year} are ${allWhite(last.published).toFixed(1)} per cent ${ruleWords("published", files)} and ${allWhite(last.second).toFixed(1)} per cent ${ruleWords("second", files)}.${
    largest ? ` White British would still be much the largest of the six groups in ${last.year}: ${last.published.share.toFixed(1)} per cent on the first of those, with ${GROUP_LABELS[next("published").g]} next at ${next("published").v.toFixed(1)}.` : ""}`;
}

/** The sentences that go with the national share, wherever it is shown. `now` holds the 2021 Census shares. */
export function nationalShareWords(rows: NationalShareRow[], weighting: ShareWeighting, now: { whiteBritish: number; allWhite: number }, files: ProjectionFiles = LIVE_FILES, code: string = ENGLAND_AND_WALES) {
  const last = rows.at(-1)!, name = totalRecord(code, files)!.name;
  const neither = [...new Set(rows.flatMap((r) => r.published.neither))].map((c) => files.published.areas[c].areaName).sort((a, b) => a.localeCompare(b));
  const further = Object.hasOwn(files.uk.yearBasis, last.year) ? null : last.year;
  return {
    /** What is in the figure. */
    coverage: `Every projected year covers ${rows.every((r) => r.published.complete) ? `all ${last.published.councils} councils` : listOf(rows.map((r) => `${r.published.councils} councils in ${r.year}`))}. Where a council's published figure is stopped, its second figure goes in: ${listOf(rows.map((r) => `${councilsIn(r.published.filled)} in ${r.year}`))}.${
      neither.length ? ` ${neither.length === 1 ? "One council has" : `${neither.length} councils have`} neither figure left in ${last.year}, and ${neither.length === 1 ? "goes" : "go"} into both totals with the second: ${listOf(neither)}.` : ""}`,
    weighting: weighting === "projected"
      ? "Each council counts by its projected population in that year."
      : "Each council counts by its population at the 2021 Census, in every year.",
    crossing: crossingStatement(rows, now.whiteBritish, rows.every((r) => r.published.complete && r.second.complete) ? name : `the areas shown in ${name}`, files),
    allWhite: allWhiteStatement(rows, now.allWhite, files),
    /** What the further year is, where the total has one. */
    further: further && { year: further, label: yearLabel(further, files), words: fiftyYearsWords(further) },
  };
}
