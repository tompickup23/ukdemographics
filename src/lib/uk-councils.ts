/**
 * The 32 Scottish and 11 Northern Irish councils (the UK observed layer, stage 2,
 * December 2026). Each has a short page at /places/<slug>/ and a pyramid at
 * /places/<slug>/population-pyramid/, from ONS's UK edition of the mid-year estimates
 * (age-pyramids-uk.json, built by scripts/build/build-uk-observed.mjs).
 *
 * What these pages hold, and only that: the population at 30 June of every year from
 * mid-2011 (table MYEB3), and population by sex and single year of age (table MYEB1),
 * from which the age bands and the median age are worked out. The build refuses to write
 * the file unless every council's MYEB1 total equals its MYEB3 population in every year,
 * and every country's councils add up to ONS's own country row in MYEB4.
 *
 * Since 31 December 2026 each page also has its nation's own census count by ethnic group:
 * NISRA's for 2021 in Northern Ireland, National Records of Scotland's for 2022 in Scotland
 * (src/lib/council-ethnic-group.ts). No other Census topic: the site's other Census tables
 * cover England and Wales only. With the UK release on, each Scottish page also has a
 * projection by ethnic group (src/lib/nation-projections.ts); no district of Northern Ireland has one. No births, deaths and migration: for Scotland ONS's published
 * parts do not add up to the change in population (the refusal in
 * population-change-uk.json, kept by the owner on 12 December 2026), and for Northern
 * Ireland's councils this page set does not add them.
 *
 * Every figure is read from the data; nothing is typed. tests/uk-councils.test.ts
 * re-reads every figure from the file and pins cells of the workbook.
 */
import {
  OPEN_AGE,
  PYRAMID_BASE_YEAR,
  PYRAMID_LATEST_YEAR,
  UK_COUNCIL_CODES,
  UK_PYRAMID_NEXT_STATED,
  UK_PYRAMID_PUBLISHED_DAY,
  UK_PYRAMID_PUBLISHED_ISO,
  UK_PYRAMID_SOURCE_DATA,
  pyramidFor,
  pyramidPath,
  summarise,
  ukCouncilName,
  ukCouncilTotals,
  ukPyramidPath,
  type YearSummary
} from "./age-pyramid";
import { NORTHERN_IRELAND, SCOTLAND, getCouncil } from "./areas/registry";
import { canReport } from "./areas/dataset-coverage";
import { slugifyAreaName } from "./site";
import { fitTitle, plainTitleForms } from "./area-headline";
import { councilEthnicCsvRows } from "./council-ethnic-group";
import { councilProjectionCsvRows } from "./nation-projections";
import rawUk from "../data/live/age-pyramids-uk.json";

export const UK_COUNCILS_DATASET = "age-pyramids-uk";

export interface Producer {
  /** "National Records of Scotland". */
  name: string;
  /** In running text: "National Records of Scotland", "the Northern Ireland Statistics and Research Agency". */
  prose: string;
  short: string;
  url: string;
  urlLabel: string;
}

export const PRODUCERS: Record<string, Producer> = {
  [SCOTLAND]: {
    name: "National Records of Scotland",
    prose: "National Records of Scotland",
    short: "NRS",
    url: "https://www.nrscotland.gov.uk/",
    urlLabel: "National Records of Scotland",
  },
  [NORTHERN_IRELAND]: {
    name: "Northern Ireland Statistics and Research Agency",
    prose: "the Northern Ireland Statistics and Research Agency",
    short: "NISRA",
    url: "https://www.nisra.gov.uk/statistics/population/mid-year-population-estimates",
    urlLabel: "NISRA mid-year population estimates",
  },
};

/** What a council is called in each country, for the eyebrow and the lists. */
const KIND_WORDS: Record<string, string> = {
  [SCOTLAND]: "council area",
  [NORTHERN_IRELAND]: "local government district",
};

export interface UkCouncil {
  code: string;
  /** ONS's name in MYEB1, also the registry's and the name the page uses. */
  name: string;
  slug: string;
  path: string;
  pyramidPath: string;
  csvPath: string;
  countryCode: string;
  country: "Scotland" | "Northern Ireland";
  kindWords: string;
  producer: Producer;
  countryPyramidPath: string;
  /** Population at 30 June of each year, table MYEB3. */
  series: Array<{ year: number; population: number }>;
}

export function ukCouncil(code: string): UkCouncil {
  const name = ukCouncilName(code);
  if (!name) throw new Error(`${code}: not a Scottish or Northern Irish council`);
  const reg = getCouncil(code);
  if (!reg) throw new Error(`${code}: not in the area registry`);
  if (reg.name !== name) throw new Error(`${code}: MYEB1 calls it "${name}", the registry "${reg.name}"`);
  if (reg.country !== SCOTLAND && reg.country !== NORTHERN_IRELAND) throw new Error(`${code}: registry country ${reg.country}`);
  const ok = canReport(UK_COUNCILS_DATASET, code);
  if (!ok.ok) throw new Error(`${code}: ${ok.reason}`);
  const p = pyramidFor(code)!;
  const totals = ukCouncilTotals(code);
  const slug = slugifyAreaName(name);
  return {
    code,
    name,
    slug,
    path: `/places/${slug}/`,
    pyramidPath: pyramidPath(name),
    csvPath: `/data/places/${slug}.csv`,
    countryCode: reg.country,
    country: reg.country === SCOTLAND ? "Scotland" : "Northern Ireland",
    kindWords: KIND_WORDS[reg.country],
    producer: PRODUCERS[reg.country],
    countryPyramidPath: ukPyramidPath(reg.country),
    series: p.years.map((year, i) => ({ year, population: totals[i] })),
  };
}

/** Every council, Scotland's then Northern Ireland's, each A to Z: the order of the lists. */
export function ukCouncils(): UkCouncil[] {
  const all = UK_COUNCIL_CODES.map(ukCouncil);
  const byName = (a: UkCouncil, b: UkCouncil) => a.name.localeCompare(b.name);
  return [...all.filter((c) => c.countryCode === SCOTLAND).sort(byName), ...all.filter((c) => c.countryCode === NORTHERN_IRELAND).sort(byName)];
}

/** The two countries, in the order the lists give them, with their councils A to Z. */
export function ukCouncilsByCountry(): Array<{ country: "Scotland" | "Northern Ireland"; code: string; kindWords: string; councils: UkCouncil[] }> {
  return [SCOTLAND, NORTHERN_IRELAND].map((code) => {
    const councils = ukCouncils().filter((c) => c.countryCode === code);
    return { country: councils[0].country, code, kindWords: KIND_WORDS[code], councils };
  });
}

/** "ONS, Population estimates, detailed time series 2011 to 2025, United Kingdom, table MYEB3, published 1 October 2026". */
export const UK_COUNCIL_TOTAL_SOURCE_LINE = `ONS, Population estimates, detailed time series ${PYRAMID_BASE_YEAR} to ${PYRAMID_LATEST_YEAR}, United Kingdom, table MYEB3${UK_PYRAMID_PUBLISHED_DAY ? `, published ${UK_PYRAMID_PUBLISHED_DAY}` : ""}`;
export const UK_COUNCIL_TOTAL_SOURCE_ID = "ons-myeb3-uk";
export const UK_COUNCIL_PUBLISHED_DAY = UK_PYRAMID_PUBLISHED_DAY;
export const UK_COUNCIL_PUBLISHED_ISO = UK_PYRAMID_PUBLISHED_ISO;
export const UK_COUNCIL_NEXT_STATED = UK_PYRAMID_NEXT_STATED;
export const UK_COUNCIL_LANDING = UK_PYRAMID_SOURCE_DATA.landing;
export const UK_COUNCIL_CONSISTENT_WITH = UK_PYRAMID_SOURCE_DATA.consistentWith;

const count = (n: number) => n.toLocaleString("en-GB");

export interface CouncilFigures {
  latest: YearSummary;
  base: YearSummary;
  /** Change in residents from mid-2011 to the latest year. */
  change: number;
  /** The same change as a percentage of mid-2011, to one decimal place. */
  changePct: number;
}

/** The figures a page states, each worked out from ONS's single years of age and checked against MYEB3. */
export function councilFigures(code: string): CouncilFigures {
  const p = pyramidFor(code)!;
  const latest = summarise(p, PYRAMID_LATEST_YEAR);
  const base = summarise(p, PYRAMID_BASE_YEAR);
  const totals = ukCouncilTotals(code);
  if (latest.population !== totals[totals.length - 1] || base.population !== totals[0]) {
    throw new Error(`${code}: MYEB1 and MYEB3 disagree`);
  }
  const change = latest.population - base.population;
  return { latest, base, change, changePct: Math.round((change / base.population) * 1000) / 10 };
}

/** Whether every yearly total in MYEB3 is a whole number of tens: true for every Scottish council, read from the data. */
export const totalsInTens = (code: string): boolean => ukCouncilTotals(code).every((v) => v % 10 === 0);

/** "654,330 at mid-2025": the figure the title, description and lead open with. */
export function headlineFigure(c: UkCouncil): string {
  const latest = c.series[c.series.length - 1];
  return `${count(latest.population)} at mid-${latest.year}`;
}

/**
 * The sentence the page leads with: "Glasgow City population: 654,330 at mid-2025, ONS's
 * estimate of the people who usually live there (ONS, ..., table MYEB3, published 1 October 2026)."
 */
export function leadSentence(c: UkCouncil): string {
  return `${c.name} population: ${headlineFigure(c)}, ONS's estimate of the people who usually live there (${UK_COUNCIL_TOTAL_SOURCE_LINE}).`;
}

/**
 * The title, within the site's 85 characters with the suffix: the fullest form that fits,
 * then the plain forms every area title falls back to (plainTitleForms() in area-headline.ts).
 */
export function councilTitle(c: UkCouncil): string {
  const latest = c.series[c.series.length - 1];
  const head = `${c.name} population: ${headlineFigure(c)}`;
  return fitTitle([`${head}, age and change since 2011`, `${head}, age since 2011`, ...plainTitleForms(c.name, latest.population, latest.year)]);
}

/** Age bands as on the England and Wales place pages: 0 to 17, 18 to 64, 65 and over. */
export const BAND_LABELS: Record<keyof YearSummary["bands"], string> = { "0-17": "0 to 17", "18-64": "18 to 64", "65+": "65 and over" };

/** A band's share of all residents, to one decimal place. */
export const bandShare = (s: YearSummary, band: keyof YearSummary["bands"]): number => Math.round((s.bands[band] / s.population) * 1000) / 10;

/** The open-ended age group, carried for the notes. */
export const OPEN_AGE_GROUP = OPEN_AGE;

// ---------------------------------------------------------------------------
// The population chart: one column for each year, starting from zero, drawn at build
// time. One viewBox, 360 units wide, shown at the width of the column up to 640 px, so
// on a 390 px phone a unit is close to a pixel and 13-unit text is about 13 px.
// ---------------------------------------------------------------------------
export const SERIES_GEOMETRY = { width: 360, height: 230, left: 50, right: 8, top: 24, bottom: 26, text: 13 } as const;

function niceStep(v: number): number {
  const pow = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= v) return m * pow;
  return 10 * pow;
}

/** "650k", "25k", "1.2m": axis labels only; the table gives every figure in full. */
export function axisLabel(v: number): string {
  if (v === 0) return "0";
  if (v >= 1_000_000) return `${+(v / 1_000_000).toFixed(1)}m`;
  return `${+(v / 1_000).toFixed(1)}k`;
}

export interface SeriesPicture {
  bars: Array<{ year: number; population: number; x: number; y: number; width: number; height: number }>;
  ticks: Array<{ value: number; y: number; label: string }>;
  years: Array<{ year: number; x: number }>;
  max: number;
}

/** `labelled` names the years to label; without it, every fourth year from the first, and the last. */
export function seriesPicture(series: UkCouncil["series"], labelled?: readonly number[]): SeriesPicture {
  const G = SERIES_GEOMETRY;
  const largest = Math.max(...series.map((s) => s.population));
  const step = niceStep(largest / 4);
  const max = step * Math.ceil(largest / step);
  const plotW = G.width - G.left - G.right;
  const plotH = G.height - G.top - G.bottom;
  const slot = plotW / series.length;
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const bars = series.map((s, i) => {
    const h = (s.population / max) * plotH;
    return { year: s.year, population: s.population, x: r1(G.left + i * slot + slot * 0.15), y: r1(G.top + plotH - h), width: r1(slot * 0.7), height: r1(h) };
  });
  const ticks: SeriesPicture["ticks"] = [];
  for (let v = 0; v <= max + 1e-9; v += step) ticks.push({ value: v, y: r1(G.top + plotH - (v / max) * plotH), label: axisLabel(v) });
  // Year labels every fourth year from the first, and the last: 2011, 2015, 2019, 2023, 2025.
  const first = series[0].year;
  const lastYear = series[series.length - 1].year;
  const years = series
    .map((s, i) => ({ year: s.year, x: r1(G.left + i * slot + slot / 2) }))
    .filter((y) => (labelled ? labelled.includes(y.year) : (y.year - first) % 4 === 0 || y.year === lastYear));
  return { bars, ticks, years, max };
}

// ---------------------------------------------------------------------------
// The download, /data/places/<slug>.csv: the same columns as the England and Wales place
// CSV, a source id on every row (in /data/sources.csv) and where in the workbook the
// figure sits. Age bands and the median age are worked out from MYEB1 and say so.
// ---------------------------------------------------------------------------

const locators = (code: string): { myeb3Row: number; myeb1Rows: [number, number] } => {
  const l = (rawUk as unknown as { areas: Record<string, { locators?: { myeb3Row: number; myeb1Rows: [number, number] } }> }).areas[code]?.locators;
  if (!l) throw new Error(`${code}: age-pyramids-uk.json has no locators; run scripts/build/build-uk-observed.mjs`);
  return l;
};

export const UK_COUNCIL_CSV_COLUMNS = ["area_code", "area_name", "measure", "category", "period", "value", "unit", "source_id", "source_locator"] as const;
export type UkCouncilCsvRow = Record<(typeof UK_COUNCIL_CSV_COLUMNS)[number], string | number>;

export function ukCouncilCsvRows(code: string): UkCouncilCsvRow[] {
  const c = ukCouncil(code);
  const l = locators(code);
  const rows: UkCouncilCsvRow[] = [];
  const push = (measure: string, category: string, period: string, value: number | string, unit: string, source_id: string, source_locator: string) =>
    rows.push({ area_code: code, area_name: c.name, measure, category, period, value, unit, source_id, source_locator });
  for (const s of c.series) {
    push("population_estimate", "all persons", `mid-${s.year}`, s.population, "persons", UK_COUNCIL_TOTAL_SOURCE_ID, `sheet=MYEB3;row=${l.myeb3Row};column=population_${s.year}`);
  }
  const f = councilFigures(code);
  const span = `sheet=MYEB1;rows=${l.myeb1Rows[0]}-${l.myeb1Rows[1]}`;
  for (const s of [f.base, f.latest]) {
    for (const band of Object.keys(BAND_LABELS) as Array<keyof typeof BAND_LABELS>) {
      const [from, to] = band === "65+" ? [65, "90+"] : band.split("-");
      push("population_by_age", `aged ${BAND_LABELS[band]}`, `mid-${s.year}`, s.bands[band], "persons", "ons-myeb1-uk", `${span};column=population_${s.year};sum of ages ${from} to ${to}, both sexes`);
    }
    push("median_age", "all persons, worked out by UK Demographics from single years of age", `mid-${s.year}`, s.medianAge.toFixed(1), "years", "ons-myeb1-uk", `${span};column=population_${s.year};worked out, not published by ONS`);
  }
  for (const r of councilEthnicCsvRows(code)) push(r.measure, r.category, r.period, r.value, "persons", r.source_id, r.source_locator);
  for (const r of councilProjectionCsvRows(code)) push(r.measure, r.category, r.period, r.value, r.unit, r.source_id, r.source_locator);
  return rows;
}
