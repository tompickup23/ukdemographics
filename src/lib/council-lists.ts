/**
 * The council list pages: every council in England and Wales on one page for one
 * neutral measure, with a distribution chart, a table and a CSV (register row R632).
 *
 * Working decision on register row R631, taken by the manager session on 14 December
 * 2026 for this draft and the owner's to change at merge: councils are listed A to Z by
 * name, with a region filter and a name filter; nothing orders them by a value and the
 * page offers no sort. tests/area-order.test.ts holds the first part.
 *
 * Councils, their regions and the region order come from the area registry
 * (src/lib/areas/); every figure is read from the ONS files as published:
 * population and change from src/data/live/population-estimates.json (table MYE4), the
 * parts of the latest year's change from src/data/live/population-change.json (table
 * MYEB3), density and median age from src/data/live/ons-mye5-density.json (tables MYE5
 * and MYE6). The only worked figures are the changes and their percentages, and the
 * page and the CSV give both inputs beside them.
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
  CHANGE_LIST_CSV,
  CHANGE_LIST_PATH,
  DENSITY_LIST_CSV,
  DENSITY_LIST_PATH,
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

export type ListKey = "population" | "change" | "density" | "medianAge";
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
  note: string;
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
}

const EW = "England and Wales";
const countsIntro = `The chart counts how many councils fall in each range; the table lists all ${formatPlaceCount("councils")} A to Z by name.`;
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
    lead: `This page gives the estimated number of people usually living in each council area in England and Wales on 30 June ${LIST_YEAR}, from table MYE4 of ${EDITION} (${PUBLISHER}), published ${PUBLISHED_DAY}. ${countsIntro}`,
    nationalSentence: `${EW}: ${fmt(ew)} people at ${MID(LIST_YEAR)} (England ${fmt(populationOf(ENGLAND))}, Wales ${fmt(populationOf(WALES))}), from ONS's own rows in table MYE4.`,
    source: MYE4,
    columns: [`Population, ${MID(LIST_YEAR)}`],
    cells: (code) => [{ text: fmt(populationOf(code)) }],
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
    section: null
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
    lead: `This page gives how many more or fewer people lived in each council area in England and Wales at ${MID(LIST_YEAR)} than a year before and than at ${MID(LIST_BASE_YEAR)}, worked from the estimates in table MYE4 of ${EDITION} (${PUBLISHER}), published ${PUBLISHED_DAY}. ${countsIntro}`,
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
    section: { label: "Population change", href: "/population-change/" }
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
    lead: `This page gives the number of usual residents per square kilometre of land in each council area in England and Wales at ${MID(LIST_YEAR)}, from table MYE5 of ${EDITION} (${PUBLISHER}), published ${PUBLISHED_DAY}. ${countsIntro}`,
    nationalSentence: `${EW}: ${fmt(ew.densityPerSqKm)} people per square kilometre at ${MID(LIST_YEAR)} (England ${fmt(densityOf(ENGLAND))}, Wales ${fmt(densityOf(WALES))}), from ONS's own rows in table MYE5.`,
    source: MYE5,
    columns: ["People per sq km", "Land area, sq km", `Population, ${MID(LIST_YEAR)}`],
    cells: (code) => [
      { text: fmt(densityOf(code)) },
      { text: landAreaOf(code).toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) },
      { text: fmt(den(code).population) }
    ],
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
    section: null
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
    lead: `This page gives the median age of the people usually living in each council area in England and Wales at ${MID(LIST_YEAR)}: half are younger and half older. It is from table MYE6 of ${EDITION} (${PUBLISHER}), published ${PUBLISHED_DAY}. ${countsIntro}`,
    nationalSentence: `${EW}: a median age of ${ew.medianAge.toFixed(1)} at ${MID(LIST_YEAR)} (England ${medianAgeOf(ENGLAND).toFixed(1)}, Wales ${medianAgeOf(WALES).toFixed(1)}), from ONS's own rows in table MYE6.`,
    source: MYE6,
    columns: [`Median age, ${MID(LIST_YEAR)}, years`],
    cells: (code) => [{ text: medianAgeOf(code).toFixed(1) }],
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
    section: { label: "Population pyramids", href: "/population-pyramids/" }
  };
})();

export const LISTS: Record<ListKey, ListSpec> = { population, change, density: densityList, medianAge };
export const LIST_KEYS = Object.keys(LISTS) as ListKey[];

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
  };
  return LIST_KEYS.map((key) => ({ key, href: `${LISTS[key].path}${query}`, text: text[key] }));
}
