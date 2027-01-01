/**
 * What TwoFigures.astro says and shows, year by year: the published figure and the second
 * figure side by side (docs/model/UK_RELEASE_CONTRACT.md, sections 2.6 and 3).
 *
 * The words are the approved ones of docs/model/UK_HORIZON_DESIGN.md, section 1. Which year
 * and which figure is shown comes in as `yearsShown` from projection-horizon.ts and is not
 * worked out here. The gap between the two figures is never named, shaded or halved.
 */
import { FLOOR_NOTE, lowAtFloor, rangeLowCell } from "./range-floor";
import type { Shown } from "./projection-horizon";
import type { GroupKey, ProjectionFiles, ProjectionYear, Role, Shares, StopReason } from "./uk-projection-types";
import { FIVE_GROUPS, LIVE_FILES, NOT_TESTED_IN_SCOTLAND, SIX_GROUPS, figureHeading, notTestedInScotland, projectedYears, yearLabel } from "./uk-projections";

/** One figure: its shares by year and, where it stops, why. A Forecast is one; so is a total's years as shares. */
export interface Figure {
  projections: Partial<Record<ProjectionYear, Shares>>;
  withheldBecause?: { firstYear: number; groups: GroupKey[]; reasons?: Pick<StopReason, "year" | "test" | "group">[] } | null;
}

/** Low and high by year and group. Only England and Wales councils have any, and only for the published figure. */
export type FigureRanges = Partial<Record<ProjectionYear, Partial<Record<GroupKey, { low: number; high: number }>>>>;

export interface TwoFiguresProps {
  published: Figure | null;
  second: Figure | null;
  ranges?: FigureRanges | null;
  scheme: "six" | "five";
  notes?: { groups: GroupKey[]; text: string }[];
  yearsShown: Record<ProjectionYear, Shown>;
  /** The area's code, where Scotland is part of the figure: its Mixed and Other rows say they were not tested there. */
  code?: string;
}

export const GROUP_LABELS: Readonly<Record<GroupKey, string>> = {
  white_british: "White British",
  white_other: "White Other",
  white: "White",
  asian: "Asian",
  black: "Black",
  mixed: "Mixed",
  other: "Other",
  all_other: "All other groups"
};

/** Beside both figures in every year no test reaches. */
export const NO_TEST_SENTENCE =
  "No test reaches this year. These are two ways of carrying the last decade forward. They are not a highest and a lowest, and the outcome can fall outside both.";
const ONE_STEP_SENTENCE = "One step of ten years, the length of step that was tested.";
const NOT_BEST = "The one that is shown is not a best estimate.";

const ROLES: readonly Role[] = ["published", "second"];
const has = (shown: Shown, role: Role) => shown === "both" || shown === (role === "published" ? "published only" : "second only");

/** "2031", "2031 and 2041", "2031, 2041 and 2051". */
export const listOf = (items: readonly (string | number)[]): string =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const leadOf = (role: Role, files: ProjectionFiles) =>
  files.uk.rules[role] === "same-rate" ? "At the same rate" : "Adding the same number of people";

/**
 * Why a figure stops, in the words of the design. The reasons of the first stopped year
 * decide it: a forecast stops there for every group and every later year.
 */
export function stopSentence(role: Role, because: Figure["withheldBecause"], files: ProjectionFiles = LIVE_FILES): string {
  if (!because) throw new Error("a figure that is not shown has no reason in the files");
  const first = (because.reasons ?? []).filter((r) => r.year === because.firstYear);
  const grew = [...new Set(first.filter((r) => r.test === "counted-growth").map((r) => r.group))];
  const lead = leadOf(role, files), out: string[] = [];
  if (grew.length) {
    const names = listOf(grew.map((g) => GROUP_LABELS[g]));
    out.push(`${lead}, the ${names} ${grew.length > 1 ? "groups" : "group"} would grow faster than ${grew.length > 1 ? "they" : "it"} did in any council in England and Wales over twenty years, from a similar starting share.`);
  }
  if (!first.length || first.some((r) => r.test === "quarter"))
    out.push(`${lead}, one group would pass a quarter of the population at three times its 2021 share or more.`);
  return out.join(" ");
}

export interface YearBlock {
  year: ProjectionYear;
  /** "Tested step", "Carried on" or "Illustration". */
  label: string;
  shown: Shown;
  /** The figures shown, in order: the published one first. */
  roles: Role[];
  hasRange: boolean;
  /** `basis` is "Not tested in Scotland" on the rows that were not, and empty on every other. */
  rows: { group: GroupKey; label: string; basis: string; published: string; range: string; second: string }[];
  /** What the year rests on, and why a figure is not shown. */
  words: string[];
}

export interface TwoFiguresView {
  headings: Record<Role, string>;
  blocks: YearBlock[];
  /** Notes on groups that have a figure here. */
  notes: string[];
  floorNote: string | null;
}

const pct = (v: number | undefined) => (typeof v === "number" ? `${v.toFixed(1)}%` : "");

export function twoFiguresView(props: TwoFiguresProps, files: ProjectionFiles = LIVE_FILES): TwoFiguresView {
  const { scheme, ranges, yearsShown } = props;
  const figures: Record<Role, Figure | null> = { published: props.published, second: props.second };
  const untested = (g: GroupKey) => props.code !== undefined && notTestedInScotland(props.code, g, files);
  const order: GroupKey[] = [...(scheme === "six" ? SIX_GROUPS : FIVE_GROUPS), "all_other"];
  const given = new Set<GroupKey>();
  let floored = false;

  const blocks = projectedYears(files).map((year): YearBlock => {
    const shown = yearsShown[year] ?? "withheld";
    const roles = ROLES.filter((role) => has(shown, role));
    const shares = Object.fromEntries(roles.map((role) => {
      const row = figures[role]?.projections[year];
      if (!row) throw new Error(`${year}: the ${role} figure is to be shown and is not in the file`);
      return [role, row];
    })) as Partial<Record<Role, Shares>>;
    const keys = new Set(roles.flatMap((role) => Object.keys(shares[role]!) as GroupKey[]));
    for (const g of keys) if (!order.includes(g)) throw new Error(`${year}: ${g} is not a group of the ${scheme} group scheme`);
    // A range belongs to the published figure and goes with it.
    const range = shares.published ? ranges?.[year] : undefined;
    const rows = order.filter((g) => keys.has(g)).map((group) => {
      given.add(group);
      const r = range?.[group];
      if (r && lowAtFloor(r.low)) floored = true;
      return {
        group,
        label: GROUP_LABELS[group],
        basis: untested(group) ? NOT_TESTED_IN_SCOTLAND : "",
        published: pct(shares.published?.[group]),
        range: r ? `${rangeLowCell(r.low)} to ${pct(r.high)}` : "",
        second: pct(shares.second?.[group])
      };
    });

    const words: string[] = [];
    if (files.uk.yearBasis[year] === "tested") {
      const not = rows.filter((r) => r.basis).map((r) => r.label);
      words.push(ONE_STEP_SENTENCE, ...(not.length ? [`That does not hold for ${not.join(" and ")}, which ${not.length > 1 ? "were" : "was"} not tested in Scotland.`] : []));
    }
    else if (shown === "both") words.push(NO_TEST_SENTENCE);
    else words.push("No test reaches this year.");
    const missing = ROLES.filter((role) => !has(shown, role));
    const earlier = (role: Role) => { const from = figures[role]?.withheldBecause?.firstYear; return from !== undefined && from < Number(year) ? from : null; };
    for (const role of missing) {
      const from = earlier(role);
      words.push(from === null ? stopSentence(role, figures[role]?.withheldBecause, files)
        : `The figure ${files.uk.rules[role] === "same-rate" ? "at the same rate" : "that adds the same number of people"} stopped at ${from}, for every group, and no later year of it is shown.`);
    }
    if (missing.length === 1) words.push(earlier(missing[0]) === null ? `So that figure is not shown. ${NOT_BEST}` : NOT_BEST);
    if (missing.length === 2) words.push("So neither figure is shown for this year.");
    return { year, label: yearLabel(year, files), shown, roles, hasRange: rows.some((r) => r.range !== ""), rows, words };
  });

  return {
    headings: { published: figureHeading("published", files), second: figureHeading("second", files) },
    blocks,
    notes: (props.notes ?? []).filter((n) => n.groups.some((g) => given.has(g))).map((n) => n.text),
    floorNote: floored ? FLOOR_NOTE : null
  };
}

/** The first decade a figure takes the White British share below half, or null where it does not in the years shown. */
export function crossingOf(startPct: number, shares: readonly { year: number; value: number }[]): { from: number; to: number } | null {
  let from = 2021;
  if (startPct < 50) return null;
  for (const { year, value } of shares) {
    if (value < 50) return { from, to: year };
    from = year;
  }
  return null;
}

/**
 * The words beside a council's range, held to the years its published figure is shown in.
 * projection-ranges.ts writes them for a council with both range years; where 2041 is
 * stopped (Enfield) the sentences on 2041 go. Throws if those sentences have changed.
 */
export function rangeWords(range: { wording: { sentence: string }; horizonRule: string; points: readonly { year: number }[] }): string {
  if (range.points.some((p) => p.year === 2041)) return `${range.wording.sentence} ${range.horizonRule}`;
  const cut = range.wording.sentence
    .replace(/The whisker at 2041 is [^.]*\. /, "")
    .replace("No range is drawn after 2041.", "No range is drawn after 2031, because the figure it goes with is not shown after that year.");
  if (cut.includes("2041") || !cut.includes("after 2031")) throw new Error("the range wording has changed: read it for a council whose 2041 is stopped");
  return cut;
}
