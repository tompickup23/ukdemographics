/**
 * The shapes of the two UK projection files. Types only: nothing imports this yet and
 * it changes no page. The rules behind each field are in docs/model/UK_RELEASE_CONTRACT.md,
 * section 2; change that note and this file together.
 */

export type ProjectionYear = "2031" | "2041" | "2051" | "2061";
export type SixGroup = "white_british" | "white_other" | "asian" | "black" | "mixed" | "other";
export type FiveGroup = "white" | "asian" | "black" | "mixed" | "other";
/** all_other holds the groups with under 1,000 people at the latest census, in one line. */
export type GroupKey = SixGroup | FiveGroup | "all_other";
/** Per cent of the population, to two decimal places. */
export type Shares = Partial<Record<GroupKey, number>>;
/** People. */
export type Counts = Partial<Record<GroupKey, number>>;

/** How a year is described on every surface. */
export type YearBasis = "tested" | "carried-on" | "illustration";
/** same-rate: each group keeps growing at the same rate. same-number: it keeps adding the same number of people. */
export type GrowthRule = "same-rate" | "same-number";
/** published is the site's figure; second is shown beside it. The rule is named apart from the role. */
export type Role = "published" | "second";

/** Why a year is not shown. limit is null for the 25 per cent rule, which has no limit from the censuses. */
export interface StopReason {
  year: number;
  group: GroupKey;
  test: "quarter" | "counted-growth";
  multiple: number;
  limit: number | null;
}

/** One forecast for one area. Shares are kept for a withheld year, as ethnic-projections.json does; readers must not show them. */
export interface Forecast {
  projections: Record<ProjectionYear, Shares>;
  /** Years this forecast may not be shown. Always present, empty when none. */
  withheldYears: number[];
  /** Present only when withheldYears is not empty. */
  withheldBecause?: { firstYear: number; groups: GroupKey[]; reasons: StopReason[] };
}

export interface CountedBase {
  /** The year of the census or of the base. */
  year: number;
  /** "census" is a count. "model-base" is the mix the model starts from and is labelled so. */
  basis: "census" | "model-base";
  source: string;
  total_population: number;
  groups: Shares;
  groups_absolute: Counts;
}

export interface AreaRanges {
  stratum: "scotland";
  /** Never a number: Scotland's ranges carry no level. */
  level: null;
  years: Partial<Record<"2031" | "2041", Partial<Record<GroupKey, { low: number; high: number }>>>>;
}

/** A Scottish council, or Northern Ireland as one area. */
export interface UkAreaRecord {
  areaName: string;
  nation: "S92000003" | "N92000002";
  level: "council" | "nation";
  scheme: "six" | "five";
  /** Latest census as published by NRS or NISRA. */
  census: CountedBase;
  /** Mid-2021 mix the model starts from. For Northern Ireland it is the census. */
  base2021: CountedBase;
  /** Groups folded into all_other, and the sentence shown. Empty and absent when none. */
  noFigure: GroupKey[];
  noFigureBecause?: string;
  published: Forecast;
  ranges?: AreaRanges;
  /** Shown wherever these groups' figures are shown. */
  notes: { groups: GroupKey[]; text: string }[];
}

export interface TotalYear {
  groups: Shares;
  /** True only when every area has a figure. Only then may the total carry the area's name. */
  complete: boolean;
  areasShown: number;
  areasInTotal: number;
  /** Share of the total's projected population living in the areas shown. 100 when complete. */
  populationShownPct: number;
  /** Published total only: codes whose published figure was stopped and whose second figure stands in. */
  filledFromSecond: string[];
}

export interface TotalRecord {
  name: string;
  scheme: "six" | "five";
  /** ONS projection, people, mid-2024 to mid-2061, by year. Always present: it depends on no model result. */
  population: { source: string; years: Record<string, number> };
  /** null when the outcome allows no figure by group for this area. */
  published: { years: Partial<Record<ProjectionYear, TotalYear>> } | null;
  second: { years: Partial<Record<ProjectionYear, TotalYear>> } | null;
  /** The sentence shown when published is null. */
  noneBecause?: string;
}

/** shown: figures and ranges as allowed. central-only: figures, no range. none: no projected figure. */
export type NationStatus = "shown" | "central-only" | "none";

export interface NationOutcome {
  status: NationStatus;
  backTest: { result: "pass" | "pass-without-ranges" | "fail"; record: string; recordSha256: string; note: string };
  areasTested: number;
}

/** src/data/live/uk-projections.json */
export interface UkProjectionsFile {
  schema: "ukd-uk-projections/1";
  /** awaiting: every reader behaves as if the file were not there. */
  status: "awaiting" | "published";
  modelVersion: string | null;
  lastUpdated: string | null;
  yearBasis: Record<ProjectionYear, YearBasis>;
  rules: Record<Role, GrowthRule>;
  nations: Partial<Record<"E92000001" | "W92000004" | "S92000003" | "N92000002", NationOutcome>>;
  areas: Record<string, UkAreaRecord>;
  totals: Record<string, TotalRecord>;
  /**
   * Projected population of every area with a figure, people, for working the totals out
   * again in a test. Not for display: council figures are the model's control totals.
   */
  weights: Record<string, Record<ProjectionYear, number>>;
}

/** src/data/live/projections-second.json: the second figure for every area that has one. */
export interface SecondProjectionsFile {
  schema: "ukd-projections-second/1";
  /** dropped: areas is empty in every nation and no surface shows a second figure. */
  status: "awaiting" | "published" | "dropped";
  droppedBecause?: string;
  modelVersion: string | null;
  lastUpdated: string | null;
  rule: GrowthRule;
  areas: Record<string, Forecast & { areaName: string }>;
}
