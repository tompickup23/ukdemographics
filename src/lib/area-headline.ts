/**
 * The mid-year population an area page leads with: regions, Wales, county council areas,
 * combined authorities and ceremonial counties, and their population change pages. The
 * same pattern as a place page's title and lead ("<name> population: <n> at mid-2025").
 *
 * Where population-estimates.json holds ONS's own published row for the area (Wales, the
 * 21 county council areas and the six metropolitan counties, table MYE4), that row is the
 * figure and the page says so. Otherwise the figure is the sum of ONS's estimates for the
 * area's whole councils (the nine English regions, combined authorities, ceremonial
 * counties and police force areas), and the page says
 * that instead. Where both exist they must agree exactly, or this throws: mid-year
 * estimates are built up from councils, so a difference would mean the wrong councils.
 * No figure here is the site's own (R634).
 */
import rawMye from "../data/live/population-estimates.json";
import { MYE_LATEST_YEAR, MYE_PUBLISHED, coveredSeries } from "./population-headline";

interface MyeRow { name: string; population: number; series?: Record<string, number> }
const mye = rawMye as unknown as {
  countries: Record<string, MyeRow>;
  counties: Record<string, MyeRow>;
  metropolitanCounties: Record<string, MyeRow>;
};

export type HeadlineBasis = "ons-row" | "sum";

export interface AreaHeadline {
  year: number;
  population: number;
  basis: HeadlineBasis;
  /** How many whole councils the area holds. */
  councils: number;
  /** "ONS's own published figure for Wales" or "the sum of ONS's estimates for its 39 councils". */
  basisWords: string;
  /** "table MYE4, published 29 July 2026". */
  sourceWords: string;
}

const SOURCE_WORDS = `table MYE4${MYE_PUBLISHED ? `, published ${MYE_PUBLISHED}` : ""}`;

/** ONS's own mid-year row for the area, if population-estimates.json holds one. */
export function onsRowFor(code: string): number | null {
  const row = mye.countries[code] ?? mye.counties[code] ?? mye.metropolitanCounties[code];
  if (!row) return null;
  const v = row.series?.[String(MYE_LATEST_YEAR)] ?? row.population;
  return typeof v === "number" ? v : null;
}

/**
 * The headline for an area, given its code and its whole councils. `memberWord` names the
 * councils in the sum sentence ("councils", "districts").
 */
export function areaHeadline(code: string, members: string[], name: string, memberWord = "councils"): AreaHeadline {
  const sum = coveredSeries(members).latest.population;
  const row = onsRowFor(code);
  if (row != null && row !== sum) {
    throw new Error(`${code}: ONS's mid-${MYE_LATEST_YEAR} row (${row}) differs from the sum of its ${members.length} councils (${sum})`);
  }
  const basis: HeadlineBasis = row != null ? "ons-row" : "sum";
  return {
    year: MYE_LATEST_YEAR,
    population: sum,
    basis,
    councils: members.length,
    basisWords: basis === "ons-row"
      ? `ONS's own published figure for ${name}`
      : `the sum of ONS's estimates for its ${members.length} ${memberWord}`,
    sourceWords: SOURCE_WORDS,
  };
}

/** "Wales population: 3,175,181 at mid-2025". */
export function headlineFigure(name: string, h: AreaHeadline): string {
  return `${name} population: ${h.population.toLocaleString("en-GB")} at mid-${h.year}`;
}

/**
 * The first sentence of the page: "Wales population: 3,175,181 at mid-2025, ONS's own
 * published figure for Wales (table MYE4, published 29 July 2026)."
 */
export function headlineSentence(name: string, h: AreaHeadline): string {
  return `${headlineFigure(name, h)}, ${h.basisWords} (${h.sourceWords}).`;
}

/** Titles keep to this many characters with the site suffix, so a search result shows them whole. */
export const AREA_TITLE_MAX = 85;
const SUFFIX = " | UK Demographics";

/**
 * The forms a title falls back to, in order, when the fuller ones are too long:
 * the plain "<name> population: <n> at mid-<year>", then "<name> population: <n>,
 * mid-<year>", then "<name> population" with no figure. Every area title goes through
 * this list, so a name of any length gets the longest form that fits.
 */
export function plainTitleForms(name: string, population: number, year: number): string[] {
  const n = population.toLocaleString("en-GB");
  return [`${name} population: ${n} at mid-${year}`, `${name} population: ${n}, mid-${year}`, `${name} population`];
}

/** The first form that keeps the title within AREA_TITLE_MAX with the suffix, or the last form. */
export function fitTitle(forms: string[]): string {
  for (const f of forms) {
    if (`${f}${SUFFIX}`.length <= AREA_TITLE_MAX) return `${f}${SUFFIX}`;
  }
  return `${forms[forms.length - 1]}${SUFFIX}`;
}

/**
 * The title of a page about one topic for one area, such as a population pyramid
 * ("<name> population pyramid: age and sex, 2011 to 2025") or a population change page.
 * A long name drops the span first, then the detail, keeping the span, then both:
 * "<name> <topic>: <detail>", "<name> <topic>, <span>", "<name> <topic>". A title that
 * fits in full is unchanged.
 */
export function topicTitle(name: string, topic: string, detail: string, span: string): string {
  return fitTitle([
    `${name} ${topic}: ${detail}, ${span}`,
    `${name} ${topic}: ${detail}`,
    `${name} ${topic}, ${span}`,
    `${name} ${topic}`,
  ]);
}

/**
 * The <title>: the headline figure, then the first of `tails` that keeps the whole title
 * within AREA_TITLE_MAX, or the figure alone, or the plain forms of plainTitleForms().
 */
export function areaTitle(name: string, h: AreaHeadline, tails: string[], figure = headlineFigure(name, h)): string {
  // A long name with a longer lead ("... population change: ...") falls back to the plain
  // "<name> population: <n> at mid-<year>", the shortest form of the pattern with the
  // figure in words, and then to the shorter forms.
  return fitTitle([...tails.map((t) => `${figure}, ${t}`), figure, ...plainTitleForms(name, h.population, h.year)]);
}
