/**
 * "What is the population of <place> in <year>?" on each place page.
 *
 * Search Console (15 November to 12 December 2026) shows the largest unserved pool of
 * queries is "<place> population" with the current year in it. ONS has not published,
 * and never publishes during the year itself, an estimate for the current year: a
 * mid-year estimate for 30 June of one year comes out in the summer of the next. So the
 * honest answer is a pointer to the latest official estimate, with ONS's own words on
 * when the next one is due. The site makes no figure of its own for the current year
 * (register row R634): every number here is ONS's, read from population-estimates.json
 * through population-headline.ts, and every date is ONS's, read from
 * release-calendar.json.
 *
 * ANSWER_YEAR is the one place the current year comes from. It is fixed when the site is
 * built, so a build on or after 1 January moves every heading with no edit; a reproducible
 * build can pin it with SOURCE_DATE_EPOCH (seconds), the usual build convention.
 */
import { MYE_LATEST_YEAR, MYE_PUBLISHED } from "./population-headline";
import { NOT_ANNOUNCED, formatDay, nextUpdateText, seriesDates } from "./section-dates";

function buildYear(): number {
  const epoch = Number(process.env.SOURCE_DATE_EPOCH);
  const at = Number.isFinite(epoch) && epoch > 0 ? new Date(epoch * 1000) : new Date();
  return at.getUTCFullYear();
}

/** The calendar year the question asks about: the year the site was built. */
export const ANSWER_YEAR: number = buildYear();

export interface PopulationQuestion {
  heading: string;
  /** The answer, sentence by sentence, in reading order. */
  sentences: string[];
}

/**
 * The question and its answer for one council. `population` is the council's mid-year
 * figure for MYE_LATEST_YEAR, the number the page's lead already shows.
 */
export function populationQuestion(name: string, population: number, year = ANSWER_YEAR): PopulationQuestion {
  if (!(year > MYE_LATEST_YEAR)) {
    // A built year at or before the held estimate would make "no estimate yet" untrue.
    throw new Error(`populationQuestion: asked about ${year}, but population-estimates.json already holds mid-${MYE_LATEST_YEAR}`);
  }
  const s = seriesDates("ons-mye");
  if (!s.label.includes(`mid-${MYE_LATEST_YEAR}`)) {
    throw new Error(`release-calendar.json "ons-mye" is "${s.label}", but population-estimates.json holds mid-${MYE_LATEST_YEAR}`);
  }
  const nextYear = MYE_LATEST_YEAR + 1;
  const published = MYE_PUBLISHED ? `, published ${MYE_PUBLISHED}` : "";
  const sentences = [
    `ONS has not published an estimate of the population of ${name} for ${year}, nor for any other council.`,
    `The latest official figure is the mid-${MYE_LATEST_YEAR} estimate: ${population.toLocaleString("en-GB")} residents (ONS, table MYE4${published}).`,
  ];
  // The same rule as every "next update" line (R503): ONS's words are given only where the
  // calendar row carries the schedule's URL and the date it was read.
  if (s.next?.quote && nextUpdateText(s) !== NOT_ANNOUNCED) {
    const quote = s.next.quote.replace(/^The /, "the ").replace(/\.$/, "");
    sentences.push(`The next is the mid-${nextYear} estimate. ONS has not given a date for it: its mid-${MYE_LATEST_YEAR} workbook says only that “${quote}” (read ${formatDay(s.next.accessed)}).`);
  } else {
    sentences.push(`The next is the mid-${nextYear} estimate. ONS has not announced when it will be published.`);
  }
  sentences.push(`This site does not make an estimate of its own for ${year}.`);
  return { heading: `What is the population of ${name} in ${year}?`, sentences };
}

/**
 * The same question for a Scottish or Northern Irish council (src/lib/uk-councils.ts),
 * whose latest figure is ONS's UK edition, table MYEB3, not table MYE4. The next edition
 * is given in the workbook's own words, from its cover sheet (the held file, checked by
 * sha256), or said to be unannounced. No figure here is the site's own.
 */
export function ukPopulationQuestion(
  name: string,
  population: number,
  opts: { latestYear: number; sourceWords: string; nextStated: string | null; published: string },
  year = ANSWER_YEAR
): PopulationQuestion {
  if (!(year > opts.latestYear)) {
    throw new Error(`ukPopulationQuestion: asked about ${year}, but the UK edition already holds mid-${opts.latestYear}`);
  }
  const nextYear = opts.latestYear + 1;
  const sentences = [
    `ONS has not published an estimate of the population of ${name} for ${year}, nor for any other council.`,
    `The latest official figure is the mid-${opts.latestYear} estimate: ${population.toLocaleString("en-GB")} residents (${opts.sourceWords}).`,
    opts.nextStated
      ? `The next is the mid-${nextYear} estimate. ONS has not given a date for it: its UK workbook${opts.published ? `, published ${opts.published},` : ""} says only that the next publication is scheduled for ${opts.nextStated}.`
      : `The next is the mid-${nextYear} estimate. ONS has not announced when it will be published.`,
    `This site does not make an estimate of its own for ${year}.`,
  ];
  return { heading: `What is the population of ${name} in ${year}?`, sentences };
}
