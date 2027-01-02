/**
 * The shapes of the UK projection files. Types only. src/lib/uk-projections.ts reads and
 * checks the files, and src/lib/projection-horizon.ts says what a year may show. The rules behind each field are in docs/model/UK_RELEASE_CONTRACT.md,
 * section 2; change that note and this file together.
 */

/**
 * A projected year, as the files key it. Any year: the list is the files' own (yearBasis,
 * read by projectedYears() in uk-projections.ts), so a later year needs no change here.
 */
export type ProjectionYear = `${number}`;
export type SixGroup = "white_british" | "white_other" | "asian" | "black" | "mixed" | "other";
export type FiveGroup = "white" | "asian" | "black" | "mixed" | "other";
/** all_other holds, in one line, the groups that have no figure of their own. A record's noFigure names them. */
export type GroupKey = SixGroup | FiveGroup | "all_other";
/** Per cent of the population, to two decimal places. */
export type Shares = Partial<Record<GroupKey, number>>;
/** People. */
export type Counts = Partial<Record<GroupKey, number>>;

/** How a year is described on every surface. */
/** fifty-years is the one further year of furtherTotals, and never a year of yearBasis. */
export type YearBasis = "tested" | "carried-on" | "illustration" | "fifty-years";
/** same-rate: each group keeps growing at the same rate. same-number: it keeps adding the same number of people. */
export type GrowthRule = "same-rate" | "same-number";
/** published is the site's figure; second is shown beside it. The rule is named apart from the role. */
export type Role = "published" | "second";

/** Why a year is not shown. limit is null for the 25 per cent rule, which has no limit from the censuses. */
export interface StopReason {
  year: number;
  group: GroupKey;
  test: "quarter" | "counted-growth";
  /** To four decimals, as it is compared. Always a finite number. No page prints it. */
  multiple: number;
  limit: number | null;
}

/** One forecast for one area. Shares are kept for a withheld year, as ethnic-projections.json does; readers must not show them. */
export interface Forecast {
  projections: Record<ProjectionYear, Shares>;
  /** Years this forecast may not be shown. Always present, empty when none. */
  withheldYears: number[];
  /** Present only when withheldYears is not empty. groups are those stopped in firstYear; reasons cover every year. */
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

/** A Scottish council, or Northern Ireland as one area. It has no ranges, and no key for any. */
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
  /**
   * Only in the year of furtherTotals, and always there: codes with neither figure left, which
   * go in on their second figure. complete is then still true, and the page says how many there are.
   * In the published total each is in filledFromSecond too.
   */
  neitherFigure?: string[];
}

export interface TotalRecord {
  name: string;
  scheme: "six" | "five";
  /** ONS projection, people, for every year from mid-2024 to the last year this total holds. Always present: it depends on no model result. */
  population: { source: string; years: Record<string, number> };
  /** null for Northern Ireland only: its figures are its own area record. */
  published: { years: Partial<Record<ProjectionYear, TotalYear>> } | null;
  second: { years: Partial<Record<ProjectionYear, TotalYear>> } | null;
  /** The sentence shown when published is null. */
  noneBecause?: string;
  /** Groups folded into all_other in this total, and the sentence shown. Absent when none. */
  noFigure?: GroupKey[];
  noFigureBecause?: string;
  /** Shown wherever these groups' figures are shown. Absent when none. */
  notes?: { groups: GroupKey[]; text: string }[];
}

/** shown: figures and ranges as allowed. central-only: figures, no range. */
export type NationStatus = "shown" | "central-only";

export interface NationOutcome {
  status: NationStatus;
  /** benchmark: England and Wales, whose councils the limits of the back-test were made from. */
  backTest: { result: "pass" | "pass-without-ranges" | "benchmark"; record: string; recordSha256: string; note: string };
  areasTested: number;
}

/** src/data/live/uk-projections.json */
export interface UkProjectionsFile {
  schema: "ukd-uk-projections/1";
  /** Only on an invented fixture. The publish script refuses it. */
  fixture?: string;
  /** The switch. awaiting: every reader behaves as if the file were not there. */
  status: "awaiting" | "published";
  modelVersion: string | null;
  lastUpdated: string | null;
  /** Its keys are the list of projected years, for all three files. */
  yearBasis: Record<ProjectionYear, YearBasis>;
  /**
   * One step past the last projected year, for the totals it names and nothing else (contract,
   * section 13.5). It is kept out of yearBasis, so projectedYears() and every page that reads it end where they
   * did. Absent when no total has one.
   */
  furtherTotals?: { yearBasis: Record<ProjectionYear, "fifty-years">; codes: string[] };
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
  fixture?: string;
  /** The same as uk-projections.json's. */
  status: "awaiting" | "published";
  modelVersion: string | null;
  lastUpdated: string | null;
  rule: GrowthRule;
  areas: Record<string, Forecast & { areaName: string }>;
}

/** What the UK readers use of a council in ethnic-projections.json. src/lib/ethnic-projections.ts has the whole record. */
export interface PublishedAreaRecord {
  areaName: string;
  current: { year: number; total_population: number; groups: Shares; groups_absolute: Counts };
  projections: Record<ProjectionYear, Shares>;
  withheldYears?: number[];
  /** reasons is written from release 8.2. */
  withheldBecause?: { firstYear: number; groups: GroupKey[]; reasons?: StopReason[] };
  /** Both state the published 2051 White British share and are null where 2051 is withheld: read them through statedIn2051() in projection-horizon.ts. */
  headlineStat?: { value: string; trend: string } | null;
  modelSpread2051?: { hamiltonPerry?: number; cohortComponent?: number; spreadPp?: number } | null;
}

/** src/data/live/ethnic-projections.json: the 318 councils of England and Wales, published figure. */
export interface PublishedProjectionsFile {
  fixture?: string;
  modelVersion: string;
  lastUpdated: string;
  /** Written from release 8.2. */
  yearBasis?: Record<ProjectionYear, YearBasis>;
  areas: Record<string, PublishedAreaRecord>;
}

/** The three files together. Readers default to the live ones and tests pass a fixture. */
export interface ProjectionFiles {
  published: PublishedProjectionsFile;
  second: SecondProjectionsFile;
  uk: UkProjectionsFile;
}
