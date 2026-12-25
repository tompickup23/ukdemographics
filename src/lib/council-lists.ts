/**
 * The council list pages: every council in England and Wales on one page for one
 * neutral measure, with a distribution chart, a table and a CSV (register row R632).
 *
 * Order (register row R631, the owner's decision of 25 December 2026): every list opens A
 * to Z by name. On the four lists from the ONS mid-year estimates (population, population
 * change, density, median age) the reader can put the councils in order of that measure
 * instead; SORTABLE_LISTS is the whole of that permission. No list by ethnic group or
 * religion and not the life expectancy list may be added to it. No position is numbered.
 * tests/council-lists.test.ts pins the four and tests/area-order.test.ts the comparison.
 *
 * Councils, their regions and the region order come from the area registry
 * (src/lib/areas/); every figure is read from the ONS files as published:
 * population and change from src/data/live/population-estimates.json (table MYE4), the
 * parts of the latest year's change from src/data/live/population-change.json (table
 * MYEB3), density and median age from src/data/live/ons-mye5-density.json (tables MYE5
 * and MYE6). The only worked figures are the changes and their percentages, and the
 * page and the CSV give both inputs beside them. The fifth list, life expectancy, reads
 * src/data/live/life-expectancy.json (ONS, Life expectancy for local areas of the UK,
 * table 1) through src/lib/life-expectancy.ts and works out nothing.
 */
import rawEstimates from "../data/live/population-estimates.json";
import rawDensity from "../data/live/ons-mye5-density.json";
import { ENGLAND, ENGLAND_AND_WALES, WALES, getGroup, groupsOfType, siteMembersOf } from "./areas/registry";
import { canReport } from "./areas/dataset-coverage";
import { CHANGE_SOURCE_LINE, changeFor, changeOnsName, changePath, partsBetween } from "./population-change";
import { buildPlacePath, buildPublicPlaceRegionSlug, getPublicPlaceAreas, registryPlaceOf } from "./site";
import { withArticle } from "./place-comparisons";
import { formatPlaceCount } from "./coverage";
import {
  LE_CSV_SOURCE,
  LE_DEFINITION_SENTENCE,
  LE_EXCLUDED,
  LE_EXCLUDED_NOTE,
  LE_PERIOD,
  LE_PROVISIONAL_SENTENCE,
  LE_QUOTES,
  LE_RELEASED_ISO,
  LE_SOURCE,
  LE_SOURCE_LINE,
  LE_SOURCE_URL,
  LE_YEARS,
  countryLifeExpectancy,
  interval,
  lifeExpectancyFor,
  locator,
  regionLifeExpectancy,
  years,
  type Age,
  type LeArea,
  type Sex
} from "./life-expectancy";
import {
  CHANGE_LIST_CSV,
  CHANGE_LIST_PATH,
  DENSITY_LIST_CSV,
  DENSITY_LIST_PATH,
  LIFE_EXPECTANCY_LIST_CSV,
  LIFE_EXPECTANCY_LIST_PATH,
  MEDIAN_AGE_LIST_CSV,
  MEDIAN_AGE_LIST_PATH,
  POPULATION_LIST_CSV,
  POPULATION_LIST_PATH
} from "./council-list-paths";

export * from "./council-list-paths";

// ---------------------------------------------------------------------------
// The files, typed for what this module reads.

interface EstimateArea {
  name: string;
  population: number;
  series: Record<string, number>;
  locators: { population: string };
}
const estimates = rawEstimates as unknown as {
  source: { title: string; published: string; sourceUrl: string; referenceDate: string };
  latestYear: number;
  countries: Record<string, EstimateArea>;
  areas: Record<string, EstimateArea>;
};
interface DensityArea {
  name: string;
  areaSqKm: number;
  densityPerSqKm: number;
  medianAge: number;
  population: number;
  locators: { density: string; medianAge: string };
}
const density = rawDensity as unknown as {
  source: { title: string; published: string; sourceUrl: string; referenceDate: string; tables: { MYE5: string; MYE6: string } };
  countries: Record<string, DensityArea>;
  areas: Record<string, DensityArea>;
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dayOf = (text: string) => /(\d{1,2} [A-Z][a-z]+ \d{4})/.exec(text)?.[1] ?? null;
const isoOf = (day: string | null): string => {
  const m = day ? /^(\d{1,2}) ([A-Z][a-z]+) (\d{4})$/.exec(day) : null;
  const month = m ? MONTHS.indexOf(m[2]) : -1;
  if (!m || month < 0) throw new Error(`council-lists: cannot read a publication date from "${day}"`);
  return `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
};

/** The latest mid-year the files hold, read from the files. */
export const LIST_YEAR: number = estimates.latestYear;
if (density.source.referenceDate !== estimates.source.referenceDate) {
  throw new Error("council-lists: the density file and the estimates file describe different mid-years");
}
/** The first year of the MYE4 series. */
export const LIST_BASE_YEAR: number = Math.min(...Object.keys(estimates.countries[ENGLAND_AND_WALES].series).map(Number));
const PREV_YEAR = LIST_YEAR - 1;
const MID = (y: number) => `mid-${y}`;

export const PUBLISHED_DAY: string = (() => {
  const a = dayOf(estimates.source.published);
  const b = dayOf(density.source.published);
  if (!a || a !== b) throw new Error(`council-lists: publication dates differ (${a}, ${b})`);
  return a;
})();
export const PUBLISHED_ISO = isoOf(PUBLISHED_DAY);
const PUBLISHER = "Office for National Statistics";
const EDITION = estimates.source.title;
export const SOURCE_URL = estimates.source.sourceUrl;

/** "ONS, Mid-Year Population Estimates, England and Wales, June 2025, table MYE4, published 29 July 2026". */
const sourceFor = (table: string) => `ONS, ${EDITION}, ${table}, published ${PUBLISHED_DAY}`;
const csvSourceFor = (table: string) => `${PUBLISHER}, ${EDITION}, ${table} (published ${PUBLISHED_DAY})`;

// ---------------------------------------------------------------------------
// Councils: from the area registry, A to Z by the name their place page uses.

export interface ListCouncil {
  code: string;
  name: string;
  /** The council's place page. */
  href: string;
  region: string;
  /** The council's population change page. */
  changeHref: string;
}

const placeByCode = new Map(getPublicPlaceAreas().map((a) => [a.areaCode, a]));

export const LIST_COUNCILS: ListCouncil[] = siteMembersOf(ENGLAND_AND_WALES)
  .map((code) => {
    const place = placeByCode.get(code);
    if (!place) throw new Error(`council-lists: ${code} is a council in England and Wales with no place page`);
    for (const dataset of ["population-estimates", "ons-mye5-density", "population-change"]) {
      const ok = canReport(dataset, code);
      if (!ok.ok) throw new Error(`council-lists: ${dataset} cannot report ${code}: ${ok.reason}`);
    }
    const onsName = changeOnsName(code);
    if (!onsName) throw new Error(`council-lists: ${code} has no row in population-change.json`);
    return { code, name: place.areaName, href: buildPlacePath(place), region: registryPlaceOf(code).regionName, changeHref: changePath(onsName) };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

/** The filter's regions: the English regions in ONS code order, then Wales. */
export const LIST_REGIONS: string[] = [
  ...groupsOfType("region").filter((g) => g.code.startsWith("E12")).map((g) => g.name),
  getGroup(WALES)!.name
];

export interface ListRegionOption {
  /** The name the filter shows and the table's region column holds. */
  name: string;
  /** The region page's slug, for example "north-west": what ?region= is set to. */
  slug: string;
  /** The ONS code, for example "E12000002" or "W92000004", which ?region= also accepts. */
  code: string;
}

/**
 * The filter's options with the two other forms ?region= accepts. The list page's script
 * reads ?region= on load and sets the filter only when the value is one of these names,
 * slugs or codes; anything else is ignored and every council is shown.
 */
export const LIST_REGION_OPTIONS: ListRegionOption[] = [
  ...groupsOfType("region").filter((g) => g.code.startsWith("E12")),
  getGroup(WALES)!
].map((g) => ({ name: g.name, slug: buildPublicPlaceRegionSlug(g.name), code: g.code }));

// ---------------------------------------------------------------------------
// Figures.

const nf = new Intl.NumberFormat("en-GB");
export const fmt = (n: number) => nf.format(n);
/** "+1,234", "−56", "0": a true minus sign. */
export const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : "0");
/** A percentage to one decimal place, worked from the two counts. */
export const pct = (change: number, from: number): number => Math.round((change / from) * 1000) / 10;
export const signedPct = (p: number) => (p > 0 ? `+${p.toFixed(1)}%` : p < 0 ? `−${Math.abs(p).toFixed(1)}%` : "0.0%");

const est = (code: string): EstimateArea => {
  const a = code === ENGLAND_AND_WALES || code === ENGLAND || code === WALES ? estimates.countries[code] : estimates.areas[code];
  if (!a) throw new Error(`council-lists: population-estimates.json has no row for ${code}`);
  return a;
};
const den = (code: string): DensityArea => {
  const a = code === ENGLAND_AND_WALES || code === ENGLAND || code === WALES ? density.countries[code] : density.areas[code];
  if (!a) throw new Error(`council-lists: ons-mye5-density.json has no row for ${code}`);
  return a;
};
const at = (code: string, year: number): number => {
  const v = est(code).series[String(year)];
  if (typeof v !== "number") throw new Error(`council-lists: no mid-${year} figure for ${code}`);
  return v;
};

export interface ChangeFigures {
  base: number;
  prev: number;
  now: number;
  year: number;
  yearPct: number;
  span: number;
  spanPct: number;
}
export function changeFigures(code: string): ChangeFigures {
  const base = at(code, LIST_BASE_YEAR), prev = at(code, PREV_YEAR), now = at(code, LIST_YEAR);
  return { base, prev, now, year: now - prev, yearPct: pct(now - prev, prev), span: now - base, spanPct: pct(now - base, base) };
}

export const populationOf = (code: string) => est(code).population;
export const densityOf = (code: string) => den(code).densityPerSqKm;
export const landAreaOf = (code: string) => den(code).areaSqKm;
export const medianAgeOf = (code: string) => den(code).medianAge;

// ---------------------------------------------------------------------------
// One description per page.

export type ListKey = "population" | "change" | "density" | "medianAge" | "lifeExpectancy";
export interface Cell { text: string; sub?: string }
export interface ChartSpec {
  title: string;
  values: number[];
  step: number;
  min?: number;
  axisLabel: string;
  unit: string;
  /** England and Wales on the same scale, where it is: not for population, whose national figure is off any council scale. */
  marker?: { at: number; label: string };
  /** Several markers, where ONS gives no England and Wales figure but gives each country's. */
  markers?: Array<{ at: number; label: string }>;
  note: string;
}
/** The only lists a reader may put in order of their measure (R631). */
export const SORTABLE_LISTS: readonly ListKey[] = ["population", "change", "density", "medianAge"];

/** One measure a reader can order a list by. */
export interface SortMeasure {
  /** The value ?order= takes before "-high" or "-low", and the row attribute's name. */
  key: string;
  /** The words in the Order control. */
  label: string;
  /** The column of the table, from 0 after the region, that shows the measure. */
  column: number;
  /** The figure as the table shows it, so councils shown with the same figure tie and stay A to Z. */
  value: (code: string) => number;
}
export interface ListSpec {
  key: ListKey;
  path: string;
  csvPath: string;
  /** The h1 and the breadcrumb. */
  heading: string;
  /** The page title, before " | UK Demographics". */
  title: string;
  /** Sentences for the meta description, in order; fitDescription keeps what fits. */
  descriptionParts: Array<string | string[]>;
  eyebrow: string;
  /** The one-paragraph lead: what is counted, the ONS table and its publication date. */
  lead: string;
  /** The England and Wales figure, from ONS's own row. */
  nationalSentence: string;
  source: string;
  columns: string[];
  cells: (code: string) => Cell[];
  chart: ChartSpec;
  notes: string[];
  csvColumns: string[];
  csvRows: () => Array<Record<string, string | number>>;
  datasetName: string;
  variableMeasured: string[];
  /** Hub pages this list belongs beside, for the breadcrumb: null for a list with no hub. */
  section: { label: string; href: string } | null;
  /** The release the list reads: "mye" for the four ONS mid-year estimate lists. */
  family: "mye" | "life-expectancy";
  /** Words naming the release, for /data/ and llms.txt: "from the ONS mid-year estimates". */
  fromWords: string;
  /** The release date of the edition, day and ISO. */
  publishedDay: string;
  publishedIso: string;
  /** The ONS page the source line links to. */
  sourceUrl: string;
  /** Schema.org temporalCoverage. */
  temporal: string;
  /** The measure in a few words, for the /places/ line of lists. */
  linkName: string;
  /** The measures the reader can order the list by: only for a list in SORTABLE_LISTS. */
  sorts?: SortMeasure[];
  /** Further charts drawn after the first, for a list with more than one measure. */
  extraCharts?: ChartSpec[];
}

const MYE_RELEASE = (temporal: string) => ({
  family: "mye" as const,
  fromWords: "from the ONS mid-year estimates",
  publishedDay: PUBLISHED_DAY,
  publishedIso: PUBLISHED_ISO,
  sourceUrl: SOURCE_URL,
  temporal
});

const EW = "England and Wales";
const countsIntro = `The chart counts how many councils fall in each range; the table lists all ${formatPlaceCount("councils")} A to Z by name.`;
const sortableIntro = (by: string) => `${countsIntro.slice(0, -1)}, and the Order control puts them in order of ${by} instead.`;
const csvBase = (c: ListCouncil) => ({ area_code: c.code, area_name: c.name, region: c.region });
const ewBase = () => ({ area_code: ENGLAND_AND_WALES, area_name: EW, region: "" });
const myeLocator = (code: string) => est(code).locators.population.replace(/^v1:xlsx:/, "");

const MYE4 = sourceFor("table MYE4");
const MYE5 = sourceFor("table MYE5");
const MYE6 = sourceFor("table MYE6");

const population: ListSpec = (() => {
  const ew = populationOf(ENGLAND_AND_WALES);
  return {
    key: "population",
    path: POPULATION_LIST_PATH,
    csvPath: POPULATION_LIST_CSV,
    heading: `Population by local authority, ${MID(LIST_YEAR)}`,
    title: `Population by local authority, ${MID(LIST_YEAR)}: every council in England and Wales`,
    descriptionParts: [
      `The estimated population of every council in England and Wales at ${MID(LIST_YEAR)}, A to Z with its region.`,
      [`From ONS table MYE4, published ${PUBLISHED_DAY}, with a CSV.`, "From ONS table MYE4, with a CSV."]
    ],
    eyebrow: `ONS mid-year estimates, ${MID(LIST_YEAR)}`,
    lead: `This page gives the estimated number of people usually living in each council area in England and Wales on 30 June ${LIST_YEAR}, from table MYE4 of ${EDITION} (${PUBLISHER}), published ${PUBLISHED_DAY}. ${sortableIntro("population")}`,
    nationalSentence: `${EW}: ${fmt(ew)} people at ${MID(LIST_YEAR)} (England ${fmt(populationOf(ENGLAND))}, Wales ${fmt(populationOf(WALES))}), from ONS's own rows in table MYE4.`,
    source: MYE4,
    columns: [`Population, ${MID(LIST_YEAR)}`],
    cells: (code) => [{ text: fmt(populationOf(code)) }],
    sorts: [{ key: "population", label: "Population", column: 0, value: populationOf }],
    chart: {
      title: `Councils by population, ${MID(LIST_YEAR)}`,
      values: LIST_COUNCILS.map((c) => populationOf(c.code) / 1000),
      step: 50,
      min: 0,
      axisLabel: `Population at ${MID(LIST_YEAR)}, thousands`,
      unit: " thousand",
      note: "Each bar counts councils and names none."
    },
    notes: [
      "Each figure is ONS's estimate of usual residents at 30 June, unrounded as ONS publishes it. ONS says the estimates should not be taken to be accurate to the level of detail provided.",
      `Council areas are on the April 2024 boundaries the workbook uses. ${EW} is ONS's own row, not a sum made here.`
    ],
    csvColumns: ["area_code", "area_name", "region", "population", "period", "source", "source_locator", "source_date"],
    csvRows: () => {
      const row = (base: Record<string, string>, code: string) => ({
        ...base, population: populationOf(code), period: MID(LIST_YEAR), source: csvSourceFor("table MYE4"), source_locator: myeLocator(code), source_date: PUBLISHED_ISO
      });
      return [row(ewBase(), ENGLAND_AND_WALES), ...LIST_COUNCILS.map((c) => row(csvBase(c), c.code))];
    },
    datasetName: `Population by local authority, England and Wales, ${MID(LIST_YEAR)}`,
    variableMeasured: [`Estimated usual resident population at ${MID(LIST_YEAR)}`],
    section: null,
    ...MYE_RELEASE(`${LIST_YEAR}-06-30`),
    linkName: `population, ${MID(LIST_YEAR)}`
  };
})();

const change: ListSpec = (() => {
  const ew = changeFigures(ENGLAND_AND_WALES);
  return {
    key: "change",
    path: CHANGE_LIST_PATH,
    csvPath: CHANGE_LIST_CSV,
    heading: `Population change by local authority, ${MID(PREV_YEAR)} to ${MID(LIST_YEAR)} and since ${MID(LIST_BASE_YEAR)}`,
    title: `Population change by local authority, ${MID(PREV_YEAR)} to ${MID(LIST_YEAR)}: every council in England and Wales`,
    descriptionParts: [
      `How the population of every council in England and Wales changed from ${MID(PREV_YEAR)} to ${MID(LIST_YEAR)} and since ${MID(LIST_BASE_YEAR)}, in people and per cent.`,
      [`From ONS table MYE4, with a CSV.`, "From ONS table MYE4."]
    ],
    eyebrow: `ONS mid-year estimates, ${MID(LIST_BASE_YEAR)} to ${MID(LIST_YEAR)}`,
    lead: `This page gives how many more or fewer people lived in each council area in England and Wales at ${MID(LIST_YEAR)} than a year before and than at ${MID(LIST_BASE_YEAR)}, worked from the estimates in table MYE4 of ${EDITION} (${PUBLISHER}), published ${PUBLISHED_DAY}. ${sortableIntro("percentage change")}`,
    nationalSentence: `${EW}: ${fmt(ew.now)} people at ${MID(LIST_YEAR)}, ${signed(ew.year)} (${signedPct(ew.yearPct)}) on ${MID(PREV_YEAR)} and ${signed(ew.span)} (${signedPct(ew.spanPct)}) on ${MID(LIST_BASE_YEAR)}, from ONS's own ${EW} row in table MYE4.`,
    source: MYE4,
    columns: [`Population, ${MID(LIST_YEAR)}`, `Change from ${MID(PREV_YEAR)}`, `Change from ${MID(LIST_BASE_YEAR)}`],
    cells: (code) => {
      const f = changeFigures(code);
      return [
        { text: fmt(f.now) },
        { text: signedPct(f.yearPct), sub: `${signed(f.year)} from ${fmt(f.prev)}` },
        { text: signedPct(f.spanPct), sub: `${signed(f.span)} from ${fmt(f.base)}` }
      ];
    },
    sorts: [
      { key: "year", label: `Change from ${MID(PREV_YEAR)}, %`, column: 1, value: (code) => changeFigures(code).yearPct },
      { key: "span", label: `Change from ${MID(LIST_BASE_YEAR)}, %`, column: 2, value: (code) => changeFigures(code).spanPct }
    ],
    chart: {
      title: `Councils by change in population, ${MID(PREV_YEAR)} to ${MID(LIST_YEAR)}`,
      values: LIST_COUNCILS.map((c) => changeFigures(c.code).yearPct),
      step: 0.5,
      axisLabel: `Change in population, ${MID(PREV_YEAR)} to ${MID(LIST_YEAR)}, %`,
      unit: "%",
      marker: { at: ew.yearPct, label: EW },
      note: `Each change is the ${MID(LIST_YEAR)} estimate less the ${MID(PREV_YEAR)} estimate, as a share of the ${MID(PREV_YEAR)} estimate, both from MYE4. Each bar counts councils and names none.`
    },
    notes: [
      `Each change is worked here from two ONS estimates, both shown in the table: the later less the earlier, and as a share of the earlier, to one decimal place. ONS does not publish the change as a figure of its own.`,
      `The ${MID(LIST_BASE_YEAR)} to ${MID(PREV_YEAR)} estimates are the series in the same workbook, including the revisions ONS published with it on ${PUBLISHED_DAY}, so they may differ from figures published before then.`,
      `Births, deaths, moves within the UK and international migration for the latest year are in the CSV, from ${CHANGE_SOURCE_LINE}, and on each council's population change page, linked under its name.`
    ],
    csvColumns: [
      "area_code", "area_name", "region",
      `population_mid_${LIST_BASE_YEAR}`, `population_mid_${PREV_YEAR}`, `population_mid_${LIST_YEAR}`,
      `change_mid_${PREV_YEAR}_to_mid_${LIST_YEAR}`, `change_mid_${PREV_YEAR}_to_mid_${LIST_YEAR}_pct`,
      `change_mid_${LIST_BASE_YEAR}_to_mid_${LIST_YEAR}`, `change_mid_${LIST_BASE_YEAR}_to_mid_${LIST_YEAR}_pct`,
      "births", "deaths", "moves_within_uk_net", "international_migration_net", "other_changes", "parts_period",
      "source", "parts_source", "source_date"
    ],
    csvRows: () => {
      const row = (base: Record<string, string>, code: string) => {
        const f = changeFigures(code);
        const c = changeFor(code);
        if (!c) throw new Error(`council-lists: population-change.json has no row for ${code}`);
        const p = partsBetween(c, PREV_YEAR, LIST_YEAR);
        if (p.end !== f.now || p.start !== f.prev) throw new Error(`council-lists: MYEB3 and MYE4 differ for ${code}`);
        return {
          ...base,
          [`population_mid_${LIST_BASE_YEAR}`]: f.base, [`population_mid_${PREV_YEAR}`]: f.prev, [`population_mid_${LIST_YEAR}`]: f.now,
          [`change_mid_${PREV_YEAR}_to_mid_${LIST_YEAR}`]: f.year, [`change_mid_${PREV_YEAR}_to_mid_${LIST_YEAR}_pct`]: f.yearPct,
          [`change_mid_${LIST_BASE_YEAR}_to_mid_${LIST_YEAR}`]: f.span, [`change_mid_${LIST_BASE_YEAR}_to_mid_${LIST_YEAR}_pct`]: f.spanPct,
          births: p.births, deaths: p.deaths, moves_within_uk_net: p.internalNet, international_migration_net: p.internationalNet, other_changes: p.other,
          parts_period: `${MID(PREV_YEAR)} to ${MID(LIST_YEAR)}`,
          source: csvSourceFor("table MYE4"), parts_source: csvSourceFor("table MYEB3"), source_date: PUBLISHED_ISO
        };
      };
      return [row(ewBase(), ENGLAND_AND_WALES), ...LIST_COUNCILS.map((c) => row(csvBase(c), c.code))];
    },
    datasetName: `Population change by local authority, England and Wales, ${MID(LIST_BASE_YEAR)} to ${MID(LIST_YEAR)}`,
    variableMeasured: [
      `Estimated usual resident population at ${MID(LIST_BASE_YEAR)}, ${MID(PREV_YEAR)} and ${MID(LIST_YEAR)}`,
      `Change in population, ${MID(PREV_YEAR)} to ${MID(LIST_YEAR)}, number and per cent`,
      `Change in population, ${MID(LIST_BASE_YEAR)} to ${MID(LIST_YEAR)}, number and per cent`,
      `Births, deaths, net moves within the UK and net international migration, ${MID(PREV_YEAR)} to ${MID(LIST_YEAR)}`
    ],
    section: { label: "Population change", href: "/population-change/" },
    ...MYE_RELEASE(`${LIST_BASE_YEAR}-06-30/${LIST_YEAR}-06-30`),
    linkName: `change in population, ${MID(PREV_YEAR)} to ${MID(LIST_YEAR)}`
  };
})();

const densityList: ListSpec = (() => {
  const ew = den(ENGLAND_AND_WALES);
  return {
    key: "density",
    path: DENSITY_LIST_PATH,
    csvPath: DENSITY_LIST_CSV,
    heading: `Population density by local authority, ${MID(LIST_YEAR)}`,
    title: `Population density by local authority, ${MID(LIST_YEAR)}: people per square kilometre`,
    descriptionParts: [
      `People per square kilometre of land in every council in England and Wales at ${MID(LIST_YEAR)}, A to Z with its region and land area.`,
      [`From ONS table MYE5, with a CSV.`, "From ONS table MYE5."]
    ],
    eyebrow: `ONS mid-year estimates, ${MID(LIST_YEAR)}`,
    lead: `This page gives the number of usual residents per square kilometre of land in each council area in England and Wales at ${MID(LIST_YEAR)}, from table MYE5 of ${EDITION} (${PUBLISHER}), published ${PUBLISHED_DAY}. ${sortableIntro("density")}`,
    nationalSentence: `${EW}: ${fmt(ew.densityPerSqKm)} people per square kilometre at ${MID(LIST_YEAR)} (England ${fmt(densityOf(ENGLAND))}, Wales ${fmt(densityOf(WALES))}), from ONS's own rows in table MYE5.`,
    source: MYE5,
    columns: ["People per sq km", "Land area, sq km", `Population, ${MID(LIST_YEAR)}`],
    cells: (code) => [
      { text: fmt(densityOf(code)) },
      { text: landAreaOf(code).toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) },
      { text: fmt(den(code).population) }
    ],
    sorts: [{ key: "density", label: "People per sq km", column: 0, value: densityOf }],
    chart: {
      title: `Councils by people per square kilometre, ${MID(LIST_YEAR)}`,
      values: LIST_COUNCILS.map((c) => densityOf(c.code) / 1000),
      step: 1,
      min: 0,
      axisLabel: "People per square kilometre, thousands",
      unit: " thousand",
      marker: { at: ew.densityPerSqKm / 1000, label: EW },
      note: `${LIST_COUNCILS.filter((c) => densityOf(c.code) < 1000).length} of the ${LIST_COUNCILS.length} councils have fewer than 1,000 people per square kilometre and sit in the first bar. Each bar counts councils and names none.`
    },
    notes: [
      `Density is ONS's figure, rounded by ONS to a whole number: ${density.source.tables.MYE5}. ONS says the figures are rounded for display but worked on unrounded data.`,
      "Land area excludes inland water and comes from the Standard Area Measurements as at January 2025, which ONS uses in MYE5. It is shown here to one decimal place; the CSV gives it as published.",
      `The population column is the ${MID(LIST_YEAR)} estimate MYE5 divides by the land area, which equals table MYE4.`
    ],
    csvColumns: ["area_code", "area_name", "region", "people_per_sq_km", "land_area_sq_km", "population", "period", "source", "source_locator", "source_date"],
    csvRows: () => {
      const row = (base: Record<string, string>, code: string) => ({
        ...base, people_per_sq_km: densityOf(code), land_area_sq_km: landAreaOf(code), population: den(code).population, period: MID(LIST_YEAR),
        source: csvSourceFor("table MYE5"), source_locator: den(code).locators.density.replace(/^v1:xlsx:/, ""), source_date: PUBLISHED_ISO
      });
      return [row(ewBase(), ENGLAND_AND_WALES), ...LIST_COUNCILS.map((c) => row(csvBase(c), c.code))];
    },
    datasetName: `Population density by local authority, England and Wales, ${MID(LIST_YEAR)}`,
    variableMeasured: ["Usual residents per square kilometre of land", "Land area in square kilometres", `Estimated usual resident population at ${MID(LIST_YEAR)}`],
    section: null,
    ...MYE_RELEASE(`${LIST_YEAR}-06-30`),
    linkName: `people per square kilometre, ${MID(LIST_YEAR)}`
  };
})();

const medianAge: ListSpec = (() => {
  const ew = den(ENGLAND_AND_WALES);
  return {
    key: "medianAge",
    path: MEDIAN_AGE_LIST_PATH,
    csvPath: MEDIAN_AGE_LIST_CSV,
    heading: `Median age by local authority, ${MID(LIST_YEAR)}`,
    title: `Median age by local authority, ${MID(LIST_YEAR)}: every council in England and Wales`,
    descriptionParts: [
      `The median age of the population of every council in England and Wales at ${MID(LIST_YEAR)}, A to Z with its region.`,
      [`From ONS table MYE6, published ${PUBLISHED_DAY}, with a CSV.`, "From ONS table MYE6, with a CSV."]
    ],
    eyebrow: `ONS mid-year estimates, ${MID(LIST_YEAR)}`,
    lead: `This page gives the median age of the people usually living in each council area in England and Wales at ${MID(LIST_YEAR)}: half are younger and half older. It is from table MYE6 of ${EDITION} (${PUBLISHER}), published ${PUBLISHED_DAY}. ${sortableIntro("median age")}`,
    nationalSentence: `${EW}: a median age of ${ew.medianAge.toFixed(1)} at ${MID(LIST_YEAR)} (England ${medianAgeOf(ENGLAND).toFixed(1)}, Wales ${medianAgeOf(WALES).toFixed(1)}), from ONS's own rows in table MYE6.`,
    source: MYE6,
    columns: [`Median age, ${MID(LIST_YEAR)}, years`],
    cells: (code) => [{ text: medianAgeOf(code).toFixed(1) }],
    sorts: [{ key: "median-age", label: "Median age", column: 0, value: medianAgeOf }],
    chart: {
      title: `Councils by median age, ${MID(LIST_YEAR)}`,
      values: LIST_COUNCILS.map((c) => medianAgeOf(c.code)),
      step: 1,
      axisLabel: "Median age, years",
      unit: "",
      marker: { at: ew.medianAge, label: EW },
      note: "Each bar counts councils and names none."
    },
    notes: [
      `Median age is ONS's figure, to one decimal place: ${density.source.tables.MYE6}.`,
      `${EW} is ONS's own row: a median cannot be worked from council medians.`
    ],
    csvColumns: ["area_code", "area_name", "region", "median_age", "period", "source", "source_locator", "source_date"],
    csvRows: () => {
      const row = (base: Record<string, string>, code: string) => ({
        ...base, median_age: medianAgeOf(code), period: MID(LIST_YEAR), source: csvSourceFor("table MYE6"),
        source_locator: den(code).locators.medianAge.replace(/^v1:xlsx:/, ""), source_date: PUBLISHED_ISO
      });
      return [row(ewBase(), ENGLAND_AND_WALES), ...LIST_COUNCILS.map((c) => row(csvBase(c), c.code))];
    },
    datasetName: `Median age by local authority, England and Wales, ${MID(LIST_YEAR)}`,
    variableMeasured: [`Median age at ${MID(LIST_YEAR)}, years`],
    section: { label: "Population pyramids", href: "/population-pyramids/" },
    ...MYE_RELEASE(`${LIST_YEAR}-06-30`),
    linkName: `median age, ${MID(LIST_YEAR)}`
  };
})();

// ---------------------------------------------------------------------------
// Life expectancy: ONS's own figures, at birth and at 65, for males and females.

const LE_COLUMNS: Array<[Sex, Age]> = [["male", "birth"], ["female", "birth"], ["male", "at65"], ["female", "at65"]];
const LE_COLUMN_LABEL: Record<Sex, string> = { male: "Males", female: "Females" };
const LE_AGE_LABEL: Record<Age, string> = { birth: "at birth", at65: "at 65" };
const csvKey = (sex: Sex, age: Age) => `${sex}_${age === "birth" ? "at_birth" : "at_65"}`;

const lifeExpectancy: ListSpec = (() => {
  const eng = countryLifeExpectancy(ENGLAND);
  const wal = countryLifeExpectancy(WALES);
  if (!eng || !wal) throw new Error("council-lists: life-expectancy.json has no England or Wales row");
  const excludedNames = LE_EXCLUDED.map((e) => e.name);
  for (const e of LE_EXCLUDED) {
    if (!LIST_COUNCILS.some((c) => c.code === e.code)) throw new Error(`council-lists: ${e.code} is excluded by ONS but has no place page`);
  }
  for (const c of LIST_COUNCILS) {
    if (!lifeExpectancyFor(c.code) && !LE_EXCLUDED.some((e) => e.code === c.code)) throw new Error(`council-lists: no life expectancy for ${c.code} ${c.name}`);
  }
  const withFigure = LIST_COUNCILS.filter((c) => lifeExpectancyFor(c.code));
  const both = (a: LeArea, age: Age) => `males ${years(a.male[age].le)}, females ${years(a.female[age].le)}`;
  const chartFor = (sex: Sex): ChartSpec => ({
    title: `Councils by life expectancy at birth, ${LE_COLUMN_LABEL[sex].toLowerCase()}, ${LE_PERIOD}`,
    values: withFigure.map((c) => lifeExpectancyFor(c.code)![sex].birth.le),
    step: 1,
    axisLabel: `${LE_COLUMN_LABEL[sex]}, life expectancy at birth, years`,
    unit: " years",
    markers: [
      { at: eng[sex].birth.le, label: "England" },
      { at: wal[sex].birth.le, label: "Wales" }
    ],
    note: `${withFigure.length} councils; ONS gives no figure for ${excludedNames.join(" or ")}. Each bar counts councils and names none.`
  });
  const leRow = (base: Record<string, string>, area: LeArea | null) => {
    const row: Record<string, string | number> = { ...base, period: LE_PERIOD };
    for (const [sex, age] of LE_COLUMNS) {
      const e = area?.[sex][age];
      row[csvKey(sex, age)] = e ? e.le : "";
      row[`${csvKey(sex, age)}_lower_95`] = e ? e.lci : "";
      row[`${csvKey(sex, age)}_upper_95`] = e ? e.uci : "";
    }
    row.note = area ? "" : LE_EXCLUDED_NOTE;
    row.source = LE_CSV_SOURCE;
    row.source_locator = area ? LE_COLUMNS.map(([sex, age]) => locator(area[sex][age])).join("; ") : "";
    row.source_date = LE_RELEASED_ISO;
    return row;
  };
  const englishRegions = groupsOfType("region").filter((g) => g.code.startsWith("E12"));
  return {
    key: "lifeExpectancy",
    path: LIFE_EXPECTANCY_LIST_PATH,
    csvPath: LIFE_EXPECTANCY_LIST_CSV,
    heading: `Life expectancy by local authority, ${LE_PERIOD}`,
    title: `Life expectancy by local authority, ${LE_PERIOD}: every council in England and Wales`,
    descriptionParts: [
      `Life expectancy at birth and at 65 for males and females in every council in England and Wales, ${LE_PERIOD}, A to Z with ONS's 95% intervals.`,
      [`From ONS, released ${LE_SOURCE.released}, with a CSV.`, "From ONS, with a CSV."]
    ],
    eyebrow: `ONS life expectancy for local areas, ${LE_PERIOD}`,
    lead: `This page gives life expectancy at birth and at 65 for males and females in each council area in England and Wales over the three years ${LE_PERIOD}, each with ONS's 95% confidence interval, from table ${LE_SOURCE.sheet} of ${LE_SOURCE.dataset} (${LE_SOURCE.publisher}), ${LE_SOURCE.edition} edition, released ${LE_SOURCE.released}. ${LE_DEFINITION_SENTENCE} ${countsIntro}`,
    nationalSentence: `ONS publishes no England and Wales figure in this table. At birth, England: ${both(eng, "birth")}; Wales: ${both(wal, "birth")}. ONS says its country figures are included only for comparison with the other figures in the table.`,
    source: LE_SOURCE_LINE,
    columns: LE_COLUMNS.map(([sex, age]) => `${LE_COLUMN_LABEL[sex]} ${LE_AGE_LABEL[age]}, years`),
    cells: (code) => {
      const a = lifeExpectancyFor(code);
      return LE_COLUMNS.map(([sex, age]) => a
        ? { text: years(a[sex][age].le), sub: `95% interval ${interval(a[sex][age])}` }
        : { text: "No figure", sub: "ONS leaves it out" });
    },
    chart: chartFor("male"),
    extraCharts: [chartFor("female")],
    notes: [
      `Each figure is ONS's, to one decimal place as ONS publishes it, with the lower and upper limits of its 95% confidence interval. ${LE_QUOTES.basis}`,
      `Life expectancy at 65 is the same measure from age 65: in ONS's definition, the “${LE_QUOTES.defLE.charAt(0).toLowerCase()}${LE_QUOTES.defLE.slice(1).replace(/\.$/, "")}”.`,
      `${LE_EXCLUDED_NOTE} Their rows say so, and the charts count the ${withFigure.length} others.`,
      `${LE_QUOTES.boundaries} The England and Wales figures are ONS's own country rows, which ONS includes for comparison within the table only; nothing here is averaged or summed.`,
      `The 43 councils of Scotland and Northern Ireland are in the same ONS table; their figures are on their own pages, listed on the places page.`,
      ...(LE_PROVISIONAL_SENTENCE ? [LE_PROVISIONAL_SENTENCE] : [])
    ],
    csvColumns: [
      "area_code", "area_name", "region", "period",
      ...LE_COLUMNS.flatMap(([sex, age]) => [csvKey(sex, age), `${csvKey(sex, age)}_lower_95`, `${csvKey(sex, age)}_upper_95`]),
      "note", "source", "source_locator", "source_date"
    ],
    csvRows: () => [
      leRow({ area_code: ENGLAND, area_name: "England", region: "" }, eng),
      leRow({ area_code: WALES, area_name: "Wales", region: "" }, wal),
      ...englishRegions.map((g) => leRow({ area_code: g.code, area_name: g.name, region: "" }, regionLifeExpectancy(g.code))),
      ...LIST_COUNCILS.map((c) => leRow(csvBase(c), lifeExpectancyFor(c.code)))
    ],
    datasetName: `Life expectancy by local authority, England and Wales, ${LE_PERIOD}`,
    variableMeasured: [
      "Period life expectancy at birth, males and females, years, with 95% confidence limits",
      "Period life expectancy at age 65, males and females, years, with 95% confidence limits"
    ],
    section: null,
    family: "life-expectancy",
    fromWords: "from ONS life expectancy for local areas",
    publishedDay: LE_SOURCE.released,
    publishedIso: LE_RELEASED_ISO,
    sourceUrl: LE_SOURCE_URL,
    temporal: `${LE_YEARS[0]}-01-01/${LE_YEARS[1]}-12-31`,
    linkName: `life expectancy, ${LE_PERIOD}`
  };
})();

export const LISTS: Record<ListKey, ListSpec> = { population, change, density: densityList, medianAge, lifeExpectancy };
export const LIST_KEYS = Object.keys(LISTS) as ListKey[];
for (const key of LIST_KEYS) {
  if (Boolean(LISTS[key].sorts?.length) !== SORTABLE_LISTS.includes(key)) throw new Error(`council-lists: ${key} does not match SORTABLE_LISTS`);
}

export interface CouncilListLink {
  key: ListKey;
  href: string;
  /** Says what the reader gets: the measure, every council, A to Z. Never a ranking word. */
  text: string;
}

/**
 * Links to the four lists, for place, region and county pages. With a region name, each
 * link opens its list with the region filter set (?region=<slug>) and its text names the
 * region; the list itself still holds every council, so with no script it shows them all.
 * A region the filter does not offer stops the build.
 */
export function councilListLinks(regionName?: string): CouncilListLink[] {
  let query = "";
  let where = "";
  if (regionName) {
    const option = LIST_REGION_OPTIONS.find((o) => o.name === regionName);
    if (!option) throw new Error(`council-lists: ${regionName} is not a region the lists can be filtered to`);
    query = `?region=${option.slug}`;
    where = ` in ${withArticle(option.name)}`;
  }
  const text: Record<ListKey, string> = {
    population: `Population of every council${where}, A to Z`,
    change: `Change since ${MID(LIST_BASE_YEAR)} for every council${where}, A to Z`,
    density: `People per square kilometre in every council${where}, A to Z`,
    medianAge: `Median age of every council${where}, A to Z`,
    lifeExpectancy: `Life expectancy in every council${where}, A to Z`,
  };
  return LIST_KEYS.map((key) => ({ key, href: `${LISTS[key].path}${query}`, text: text[key] }));
}
