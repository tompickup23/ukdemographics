/**
 * The three projection files, the switch of the UK release, and the checks on their shape
 * (docs/model/UK_RELEASE_CONTRACT.md, section 2).
 *
 *   ethnic-projections.json    the published figure for the 318 councils of England and Wales
 *   projections-second.json    the second figure for every area
 *   uk-projections.json        Scotland's councils, Northern Ireland, every total, the switch
 *
 * The switch is uk-projections.json's own `status`. While it says "awaiting", every reader
 * does what it did before the release and nothing here changes a page.
 *
 * What a page may show for a year is answered by projection-horizon.ts, not here.
 *
 * Imports carry their extension and JSON its type because scripts under scripts/model load
 * this module through projection-plausibility.ts with plain Node. A build with
 * UKD_UK_FIXTURE=<name> swaps the three files for invented ones (astro.config.mjs).
 *
 * coverage.ts must not import this file: pages that import coverage.ts would be re-dated.
 */
import rawPublished from "../data/live/ethnic-projections.json" with { type: "json" };
import rawSecond from "../data/live/projections-second.json" with { type: "json" };
import rawUk from "../data/live/uk-projections.json" with { type: "json" };
import type {
  Forecast,
  GroupKey,
  GrowthRule,
  ProjectionFiles,
  ProjectionYear,
  Role,
  Shares,
  TotalRecord,
  TotalYear,
  UkAreaRecord,
  YearBasis,
} from "./uk-projection-types.ts";

export const SIX_GROUPS = ["white_british", "white_other", "asian", "black", "mixed", "other"] as const;
export const FIVE_GROUPS = ["white", "asian", "black", "mixed", "other"] as const;

/** The live files, or a fixture's in a build that sets UKD_UK_FIXTURE. */
export const LIVE_FILES = { published: rawPublished, second: rawSecond, uk: rawUk } as unknown as ProjectionFiles;

/** True once the UK release is published. */
export const ukReleaseOn = (files: ProjectionFiles = LIVE_FILES): boolean => files.uk.status === "published";

/** The projected years, first to last: the keys of yearBasis. The one list; nothing types the years out. */
export const projectedYears = (files: ProjectionFiles = LIVE_FILES): ProjectionYear[] => (Object.keys(files.uk.yearBasis) as ProjectionYear[]).sort((a, b) => Number(a) - Number(b));

/** The basis of each year, the same in every nation (section 1.2): one tested step, one carried on, illustrations after. */
const basisOf = (position: number): YearBasis => (position === 0 ? "tested" : position === 1 ? "carried-on" : "illustration");
const YEAR_LABELS: Readonly<Record<YearBasis, string>> = { tested: "Tested step", "carried-on": "Carried on", illustration: "Illustration", "fifty-years": "Illustration, fifty years on" };
/** "Tested step", "Carried on", "Illustration", or "Illustration, fifty years on" for the further year of three totals. */
export function yearLabel(year: ProjectionYear, files: ProjectionFiles = LIVE_FILES): string {
  const basis = files.uk.yearBasis[year] ?? files.uk.furtherTotals?.yearBasis[year];
  if (!basis) throw new Error(`${year} is not a projected year in uk-projections.json`);
  return YEAR_LABELS[basis];
}

/**
 * Scotland's Mixed and Other groups are carried forward in a way no test in Scotland covers
 * (contract, section 13.2), so neither may be called a tested step wherever Scotland is part
 * of the figure: its councils, Scotland, Great Britain and the United Kingdom.
 */
export const NOT_TESTED_IN_SCOTLAND = "Not tested in Scotland";
const HOLDS_SCOTLAND: readonly string[] = ["S92000003", "K02000001", "K03000001"];
const UNTESTED_GROUPS: readonly GroupKey[] = ["mixed", "other"];
/** True for Mixed, Other, and a line of several groups that holds either, in a figure for Scotland or with Scotland in it. */
export function notTestedInScotland(code: string, group: GroupKey, files: ProjectionFiles = LIVE_FILES): boolean {
  const record = ukAreaRecord(code, files) ?? totalRecord(code, files);
  if (!record || !(HOLDS_SCOTLAND.includes(code) || ("nation" in record && record.nation === "S92000003"))) return false;
  return group === "all_other" ? (record.noFigure ?? []).some((g) => UNTESTED_GROUPS.includes(g)) : UNTESTED_GROUPS.includes(group);
}
/** The label of one group's figure in one year: the year's own, or that it was not tested in Scotland. */
export function groupYearLabel(code: string, group: GroupKey, year: ProjectionYear, files: ProjectionFiles = LIVE_FILES): string {
  const label = yearLabel(year, files);
  if (!notTestedInScotland(code, group, files)) return label;
  return files.uk.yearBasis[year] === "tested" ? NOT_TESTED_IN_SCOTLAND : `${label}, ${NOT_TESTED_IN_SCOTLAND.replace(/^N/, "n")}`;
}

/** The only totals that may hold a further year: England and Wales, England, and Wales (contract, section 13.5). */
const FURTHER_CODES: readonly string[] = ["K04000001", "E92000001", "W92000004"];
/** The years a total holds: the projected years and, for the three totals that have one, the further year. */
export function totalYears(code: string, files: ProjectionFiles = LIVE_FILES): ProjectionYear[] {
  const further = files.uk.furtherTotals;
  return [...projectedYears(files), ...(further?.codes.includes(code) ? (Object.keys(further.yearBasis) as ProjectionYear[]) : [])];
}

const RULE_HEADINGS: Readonly<Record<GrowthRule, string>> = {
  "same-rate": "If each group keeps growing at the same rate",
  "same-number": "If each group keeps adding the same number of people",
};
/** The heading of a figure, from the rule the file names for its role: no reader assumes which rule is published. */
export const figureHeading = (role: Role, files: ProjectionFiles = LIVE_FILES): string => RULE_HEADINGS[files.uk.rules[role]];

/** Scotland's council or Northern Ireland; null for any other code, and while the switch is off. */
export function ukAreaRecord(code: string, files: ProjectionFiles = LIVE_FILES): UkAreaRecord | null {
  return ukReleaseOn(files) && Object.hasOwn(files.uk.areas, code) ? files.uk.areas[code] : null;
}

/** The record of a total; null for a code with none, and while the switch is off. */
export function totalRecord(code: string, files: ProjectionFiles = LIVE_FILES): TotalRecord | null {
  return ukReleaseOn(files) && Object.hasOwn(files.uk.totals, code) ? files.uk.totals[code] : null;
}

/**
 * What a total may be called in one year. It carries its area's name only when every area in
 * it has a figure; otherwise it is "the areas shown", with how many of how many.
 */
export function totalName(record: TotalRecord, year: TotalYear): string {
  return year.complete ? record.name : `The ${year.areasShown} of ${year.areasInTotal} areas shown in ${record.name}`;
}

/** Councils with a projection of their own, by nation. Northern Ireland is one area and has none. */
export function projectedCouncilCounts(files: ProjectionFiles = LIVE_FILES): { englandAndWales: number; scotland: number; all: number } {
  const englandAndWales = Object.keys(files.published.areas).length;
  const scotland = ukReleaseOn(files) ? Object.values(files.uk.areas).filter((a) => a.level === "council").length : 0;
  return { englandAndWales, scotland, all: englandAndWales + scotland };
}

/** "318 councils": the number is always read from the files. */
export const formatProjectedCouncilCount = (noun = "councils", files: ProjectionFiles = LIVE_FILES): string => `${projectedCouncilCounts(files).all} ${noun}`;

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function shareErrors(at: string, shares: Shares | undefined, allowed: readonly GroupKey[]): string[] {
  if (!shares) return [`${at}: no shares`];
  const keys = Object.keys(shares) as GroupKey[], errs: string[] = [];
  if (keys.length !== allowed.length || allowed.some((g) => !keys.includes(g))) errs.push(`${at}: holds ${keys.join(", ")}, expected ${allowed.join(", ")}`);
  const values = Object.values(shares);
  if (values.some((v) => !isNumber(v) || v < 0 || v > 100)) errs.push(`${at}: a share is outside 0 to 100`);
  else if (Math.abs(values.reduce((t, v) => t + v, 0) - 100) > 0.03 + 1e-9) errs.push(`${at}: shares do not add up to 100`);
  return errs;
}

/** The groups a record holds once those with no figure are in one line. */
function groupsOf(scheme: "six" | "five", none: readonly GroupKey[] = []): GroupKey[] {
  const kept: GroupKey[] = (scheme === "six" ? SIX_GROUPS : FIVE_GROUPS).filter((g) => !none.includes(g));
  return none.length ? [...kept, "all_other"] : kept;
}

function forecastErrors(at: string, f: Pick<Forecast, "projections" | "withheldYears" | "withheldBecause"> | undefined, groups: readonly GroupKey[], years: readonly ProjectionYear[]): string[] {
  if (!f) return [`${at}: no forecast`];
  const errs = years.flatMap((y) => shareErrors(`${at} ${y}`, f.projections?.[y], groups));
  for (const y of Object.keys(f.projections ?? {})) if (!years.includes(y as ProjectionYear)) errs.push(`${at} ${y}: a year yearBasis does not name`);
  if (!Array.isArray(f.withheldYears)) return [...errs, `${at}: withheldYears is missing`];
  const first = f.withheldYears[0], why = f.withheldBecause;
  const expected = first === undefined ? [] : years.map(Number).filter((y) => y >= first);
  if (String(f.withheldYears) !== String(expected)) errs.push(`${at}: a stopped year must take every later year with it`);
  if (first === undefined) return why ? [...errs, `${at}: a reason with no stopped year`] : errs;
  if (!why || why.firstYear !== first || !why.groups?.length || !why.reasons?.length) return [...errs, `${at}: a stopped year with no reason`];
  const firstReasons = why.reasons.filter((r) => r.year === first);
  if (firstReasons.length === 0 || why.reasons.some((r) => r.year < first)) errs.push(`${at}: the reasons do not start at ${first}`);
  if (String([...why.groups].sort()) !== String([...new Set(firstReasons.map((r) => r.group))].sort())) errs.push(`${at}: groups must be those stopped in ${first}`);
  for (const r of why.reasons) {
    if (!isNumber(r.multiple) || Math.abs(Math.round(r.multiple * 1e4) / 1e4 - r.multiple) > 1e-9) errs.push(`${at}: a multiple is not a number to four decimals`);
    if ((r.test === "quarter") !== (r.limit === null)) errs.push(`${at}: the test and the limit disagree`);
  }
  return errs;
}

const hasRange = (record: object): boolean => "ranges" in record;

/**
 * Every way the three files break the contract's shape. Empty when they keep it, and for
 * files that are awaiting, provided they hold nothing. Council sets are checked against the
 * area registry by tests/uk-projections.test.ts; the stops by tests/projection-horizon.test.ts.
 */
export function projectionFileErrors(files: ProjectionFiles): string[] {
  const { published, second, uk } = files, years = projectedYears(files), errs: string[] = [];
  if (uk.schema !== "ukd-uk-projections/1") errs.push("uk-projections.json: unknown schema");
  if (second.schema !== "ukd-projections-second/1") errs.push("projections-second.json: unknown schema");
  if (uk.status !== second.status) errs.push(`the two files disagree: uk-projections.json is ${uk.status}, projections-second.json is ${second.status}`);
  years.forEach((y, i) => {
    if (uk.yearBasis[y] !== basisOf(i)) errs.push(`uk-projections.json: yearBasis ${y} is not ${basisOf(i)}`);
    if (Number(y) !== 2031 + 10 * i) errs.push(`uk-projections.json: the projected years are not every tenth year from 2031`);
  });
  if (!years.length) errs.push("uk-projections.json: yearBasis names no year");
  if (uk.furtherTotals) {
    const further = Object.entries(uk.furtherTotals.yearBasis ?? {}), codes = uk.furtherTotals.codes ?? [];
    if (further.length !== 1 || Number(further[0][0]) !== Number(years.at(-1)) + 10 || further[0][1] !== "fifty-years") errs.push("uk-projections.json: furtherTotals is one year, ten after the last projected year, on the basis fifty-years");
    if (String([...codes].sort()) !== String([...FURTHER_CODES].sort())) errs.push("uk-projections.json: only England and Wales, England, and Wales have a further year");
  }
  if (uk.rules?.second !== second.rule || uk.rules?.published === uk.rules?.second) errs.push("the rules of the two figures are not named apart");
  if (uk.status === "awaiting") {
    for (const [name, held] of Object.entries({ areas: uk.areas, totals: uk.totals, weights: uk.weights, nations: uk.nations, "a further year": uk.furtherTotals, "second areas": second.areas }))
      if (Object.keys(held ?? {}).length) errs.push(`a file that is awaiting holds ${name}`);
    return errs;
  }
  if (uk.status !== "published") return [...errs, `uk-projections.json: unknown status ${uk.status}`];

  for (const f of [uk, second, published]) if (f.modelVersion !== uk.modelVersion || !f.modelVersion) errs.push("the three files do not name one model version");

  if (JSON.stringify(Object.entries(published.yearBasis ?? {}).sort()) !== JSON.stringify(Object.entries(uk.yearBasis).sort())) errs.push("ethnic-projections.json: yearBasis is not that of uk-projections.json");

  for (const [code, a] of Object.entries(published.areas)) {
    errs.push(...forecastErrors(`${code} published`, a as unknown as Forecast, groupsOf("six"), years));
    errs.push(...forecastErrors(`${code} second`, second.areas[code], groupsOf("six"), years));
  }
  for (const [code, a] of Object.entries(uk.areas)) {
    const groups = groupsOf(a.scheme, a.noFigure);
    if (Object.hasOwn(published.areas, code)) errs.push(`${code}: in both files of published figures`);
    if (hasRange(a) || hasRange(a.published)) errs.push(`${code}: Scotland and Northern Ireland have no range`);
    if (a.noFigure.length === 1) errs.push(`${code}: a line that holds one group is that group under another name`);
    if (a.noFigure.length && !a.noFigureBecause) errs.push(`${code}: groups with no figure and no reason`);
    errs.push(...shareErrors(`${code} census`, a.census?.groups, groups), ...shareErrors(`${code} base2021`, a.base2021?.groups, groups));
    errs.push(...forecastErrors(`${code} published`, a.published, groups, years), ...forecastErrors(`${code} second`, second.areas[code], groups, years));
    const need: GroupKey[] = a.nation === "S92000003" ? ["mixed", "other"] : ["black", "other"], noted = a.notes.flatMap((n) => (n.text ? n.groups : []));
    for (const g of need) if (groups.includes(g) && !noted.includes(g)) errs.push(`${code}: a figure for ${g} with no note`);
  }
  const held = new Set([...Object.keys(published.areas), ...Object.keys(uk.areas)]);
  for (const [code, a] of Object.entries(second.areas)) {
    if (!held.has(code)) errs.push(`${code}: a second figure with no published record`);
    if (hasRange(a)) errs.push(`${code}: a second figure has no range`);
  }
  for (const code of held) for (const y of years) if (!(uk.weights[code]?.[y] > 0)) errs.push(`${code} ${y}: no weight`);
  for (const [code, w] of Object.entries(uk.weights)) for (const y of Object.keys(w)) if (!years.includes(y as ProjectionYear)) errs.push(`${code} ${y}: a weight for a year yearBasis does not name`);
  for (const code of Object.keys(uk.weights)) if (!held.has(code)) errs.push(`${code}: a weight with no record`);

  for (const [code, t] of Object.entries(uk.totals)) {
    if (hasRange(t)) errs.push(`${code}: no total has a range`);
    if ((code === "K02000001" || code === "K03000001") && t.scheme !== "five") errs.push(`${code}: White British is not given for ${t.name}`);
    const mine = totalYears(code, files);
    if (Object.keys(t.population?.years ?? {}).at(-1) !== mine.at(-1)) errs.push(`${code}: the population does not end at ${mine.at(-1)}`);
    if (!t.published || !t.second) {
      if (code !== "N92000002" || t.published || t.second || !t.noneBecause) errs.push(`${code}: a total with no figures`);
      continue;
    }
    for (const role of ["published", "second"] as const) for (const y of Object.keys(t[role]!.years)) if (!mine.includes(y as ProjectionYear)) errs.push(`${code} ${role} ${y}: a year this total may not hold`);
    for (const role of ["published", "second"] as const) for (const y of mine) {
      const at = `${code} ${role} ${y}`, row = t[role]?.years[y];
      if (!row) { errs.push(`${at}: missing`); continue; }
      if (hasRange(row)) errs.push(`${at}: no total has a range`);
      errs.push(...shareErrors(at, row.groups, groupsOf(t.scheme, t.noFigure)));
      if (row.complete !== (row.areasShown === row.areasInTotal)) errs.push(`${at}: complete is wrong`);
      if (role === "second" && row.filledFromSecond.length) errs.push(`${at}: the second total is filled from nothing`);
      const neither = row.neitherFigure;
      if (Array.isArray(neither) === years.includes(y)) errs.push(`${at}: the councils with neither figure are named in the further year and in no other`);
      else if (neither && role === "published" && neither.some((c) => !row.filledFromSecond.includes(c))) errs.push(`${at}: a council with neither figure is not among those on their second`);
      if (neither && !row.complete) errs.push(`${at}: every council is in the further year`);
    }
  }
  return errs;
}

/** Stops the build when the files break the contract, as projection-ranges.ts does for the ranges. */
export function checkProjectionFiles(files: ProjectionFiles = LIVE_FILES): ProjectionFiles {
  const errs = projectionFileErrors(files);
  if (errs.length) throw new Error(`the projection files break docs/model/UK_RELEASE_CONTRACT.md:\n${errs.slice(0, 20).join("\n")}`);
  return files;
}

checkProjectionFiles();
