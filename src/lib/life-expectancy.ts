/**
 * Life expectancy by council (src/data/live/life-expectancy.json, built by
 * scripts/build/build-life-expectancy.mjs from ONS, Life expectancy for local areas of
 * the UK, table 1).
 *
 * Period life expectancy at birth and at 65 for males and females, with ONS's 95%
 * confidence limits, for every council ONS publishes, the English regions, the four
 * countries and the United Kingdom. Every figure is ONS's own, as rounded in the
 * workbook: nothing here averages or sums councils into a larger area, and there is no
 * England and Wales figure because ONS publishes none in this table.
 *
 * Nothing here orders councils by a value.
 */
import raw from "../data/live/life-expectancy.json";
import { ENGLAND, NORTHERN_IRELAND, SCOTLAND, UNITED_KINGDOM, WALES, allCouncils, getCouncil, getGroup } from "./areas/registry";
import { LIFE_EXPECTANCY_LIST_PATH } from "./council-list-paths";

export type Sex = "male" | "female";
export type Age = "birth" | "at65";

export interface Estimate {
  le: number;
  lci: number;
  uci: number;
  /** The row of table 1 the figure is in; columns are source.columns. */
  row: number;
}
export interface LeArea {
  name: string;
  areaType: string;
  country: string;
  /** ONS's code where it differs from the code this site keys the council by. */
  onsCode?: string;
  male: Record<Age, Estimate>;
  female: Record<Age, Estimate>;
}
interface LeFile {
  source: {
    publisher: string;
    title: string;
    dataset: string;
    edition: string;
    released: string;
    table: string;
    sheet: string;
    landing: string;
    sourceUrl: string;
    fileName: string;
    sha256: string;
    columns: { LE: string; LCI: string; UCI: string };
  };
  period: string;
  quotes: Record<string, string>;
  /** Councils ONS leaves out, by the name ONS's note gives: the file holds no code for them. */
  excluded: Array<{ name: string; note: number }>;
  councils: Record<string, LeArea>;
  regions: Record<string, LeArea>;
  countries: Record<string, LeArea>;
}

const data = raw as unknown as LeFile;

export const LE_SOURCE = data.source;
export const LE_PERIOD = data.period;
export const LE_QUOTES = data.quotes;
/** The councils ONS leaves out, with their codes from the area registry. */
export const LE_EXCLUDED: Array<{ code: string; name: string }> = data.excluded.map((e) => {
  const council = allCouncils().find((c) => c.name === e.name);
  if (!council) throw new Error(`life-expectancy: ${e.name} is not a council in the area registry`);
  return { code: council.siteCode ?? council.code, name: e.name };
});
export const LE_SOURCE_URL = data.source.sourceUrl;
export const LE_LANDING = data.source.landing;
export { LIFE_EXPECTANCY_LIST_PATH };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "2026-12-10", from the release date the workbook's cover sheet states. */
export const LE_RELEASED_ISO: string = (() => {
  const m = /^(\d{1,2}) ([A-Z][a-z]+) (\d{4})$/.exec(data.source.released);
  const month = m ? MONTHS.indexOf(m[2]) : -1;
  if (!m || month < 0) throw new Error(`life-expectancy: cannot read the release date "${data.source.released}"`);
  return `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
})();
/** The first and last calendar years of the period, for example [2023, 2025]. */
export const LE_YEARS: [number, number] = (() => {
  const m = /^(\d{4}) to (\d{4})$/.exec(data.period);
  if (!m) throw new Error(`life-expectancy: cannot read the period "${data.period}"`);
  return [Number(m[1]), Number(m[2])];
})();

/** Whether ONS calls the edition provisional, read from the edition name. */
export const LE_PROVISIONAL = /provisional/i.test(data.source.edition);

/** "ONS, Life expectancy for local areas of the UK, between 2001 to 2003 and 2023 to 2025 (provisional) edition, table 1, released 10 December 2026". */
export const LE_SOURCE_LINE = `ONS, ${data.source.dataset}, ${data.source.edition} edition, table ${data.source.sheet}, released ${data.source.released}`;
/** The same, for a CSV: the publisher in full. */
export const LE_CSV_SOURCE = `${data.source.publisher}, ${data.source.dataset}, ${data.source.edition} edition, table ${data.source.sheet} (released ${data.source.released})`;

/** One sentence on what period life expectancy is, quoting ONS's definition from the workbook's cover sheet. */
export const LE_DEFINITION_SENTENCE = `These are period life expectancies: in ONS's words, “${data.quotes.definition}”, so they are not a forecast of how long anyone alive now will live.`;

/** ONS's own sentence on the edition, from the workbook's cover sheet, where it is provisional. */
export const LE_PROVISIONAL_SENTENCE: string | null = LE_PROVISIONAL
  ? `ONS calls this edition provisional and says the final dataset will be published in January 2027.`
  : null;

export const lifeExpectancyFor = (code: string): LeArea | null => data.councils[code] ?? null;
export const regionLifeExpectancy = (code: string): LeArea | null => data.regions[code] ?? null;
export const countryLifeExpectancy = (code: string): LeArea | null => data.countries[code] ?? null;
export const lifeExpectancyCouncilCodes = (): string[] => Object.keys(data.councils);
export const lifeExpectancyExclusion = (code: string) => LE_EXCLUDED.find((e) => e.code === code) ?? null;
/** ONS's sentence naming the councils it leaves out, from the workbook's notes. */
export const LE_EXCLUDED_NOTE = data.quotes.excluded;

/** "79.7", one decimal place as ONS rounds it. */
export const years = (n: number) => n.toFixed(1);
/** "79.1 to 80.3" */
export const interval = (e: Estimate) => `${years(e.lci)} to ${years(e.uci)}`;
/** "1!N382250:P382250": sheet, columns and row of one figure with its limits. */
export const locator = (e: Estimate) => `${data.source.sheet}!${data.source.columns.LE}${e.row}:${data.source.columns.UCI}${e.row}`;

export interface Comparator {
  code: string;
  name: string;
  area: LeArea;
}

/**
 * The areas a council's figures are set beside, as ONS gives them: its English region and
 * England, or the country for Wales, Scotland and Northern Ireland, then the United Kingdom
 * for Scotland and Northern Ireland. ONS says its country rows are for comparison within
 * the dataset only (LE_QUOTES.countryComparison).
 */
export function comparatorsFor(code: string): Comparator[] {
  const council = getCouncil(code);
  if (!council) throw new Error(`life-expectancy: ${code} is not a council in the area registry`);
  const out: Comparator[] = [];
  const add = (c: string) => {
    const area = data.regions[c] ?? data.countries[c];
    if (!area) throw new Error(`life-expectancy: ONS gives no figure for ${c}`);
    out.push({ code: c, name: getGroup(c)?.name ?? area.name, area });
  };
  if (council.country === ENGLAND) {
    if (council.region) add(council.region);
    add(ENGLAND);
  } else if (council.country === WALES) {
    add(WALES);
  } else if (council.country === SCOTLAND || council.country === NORTHERN_IRELAND) {
    add(council.country);
    add(UNITED_KINGDOM);
  }
  return out;
}

export const SEX_LABEL: Record<Sex, string> = { male: "Males", female: "Females" };
export const AGE_LABEL: Record<Age, string> = { birth: "at birth", at65: "at 65" };
