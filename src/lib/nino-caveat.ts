/**
 * The caveat for National Insurance number (NINo) registration totals, on the national,
 * compare and place pages.
 *
 * Every NINo total on the site is a sum of Stat-Xplore cells by nationality (and quarter).
 * DWP applies random error to each cell for disclosure control, so the sum is not DWP's
 * own total: for the UK in 2025 it is 569,659 against the 610,000 DWP publishes.
 * Audit: Reports repo, Website_Audits/ukd_nino_live_check_2026-12-02.md.
 *
 * The DWP figure below is typed from the bulletin and checked against it on 3 December
 * 2026: "for the year ending (YE) December 2025 there were 610,000 NINo registrations
 * from non-UK adult overseas nationals" (section 1, Main stories). The perturbation
 * wording is from DWP's methodology note, section "Disclosure control": "Introduced
 * random error (perturbation) is used in Stat-Xplore and the statistical bulletin".
 *
 * The site figure is read from nino-historical.json, not typed, so it cannot drift from
 * what the national page draws. tests/nino-caveat.test.ts fails when the latest year in
 * that file stops matching the bulletin year, so a data refresh forces this file to move.
 */
import ninoHistorical from "../data/live/nino-historical.json";
import ninoDemographic from "../data/live/nino-demographic-profile.json";

export const DWP_NINO_BULLETIN = {
  title: "National Insurance numbers allocated to adult overseas nationals to December 2025",
  section: "section 1",
  published: "26 February 2026",
  url: "https://www.gov.uk/government/statistics/national-insurance-numbers-allocated-to-adult-overseas-nationals-to-december-2025/national-insurance-numbers-allocated-to-adult-overseas-nationals-to-december-2025",
  year: 2025,
  ukTotal: 610_000,
} as const;

export const DWP_NINO_METHODOLOGY = {
  title: "NINo allocations to adult overseas nationals entering the UK: background information and methodology",
  section: "Disclosure control",
  url: "https://www.gov.uk/government/publications/nino-allocations-to-adult-overseas-nationals-entering-the-uk-background-information/nino-allocations-to-adult-overseas-nationals-entering-the-uk-background-information-and-methodology",
} as const;

const nh = ninoHistorical as { years: number[]; national: { totalByYear: number[] } };

/** The site's UK figure for the bulletin year: the sum of every geography and nationality cell. */
export function siteUkNinoTotal(year: number = DWP_NINO_BULLETIN.year): number | null {
  const i = nh.years.indexOf(year);
  return i >= 0 ? nh.national.totalByYear[i] ?? null : null;
}

/** Latest year in the held series. */
export const NINO_LATEST_YEAR: number = nh.years[nh.years.length - 1];

const fmt = (n: number) => n.toLocaleString("en-GB");

/**
 * The caveat as plain text, for pages that write it into a note. `subject` names what
 * is summed on that page ("Each yearly total here", "Each council's NINo total").
 * Links are added by the page; this text names both documents so it reads without them.
 */
export function ninoCaveatText(subject: string): string {
  const site = siteUkNinoTotal();
  const b = DWP_NINO_BULLETIN;
  return (
    `${subject} is a sum of DWP's Stat-Xplore counts by nationality, which DWP alters with random error to protect confidentiality (DWP methodology note, ${DWP_NINO_METHODOLOGY.section}), ` +
    `so it is not DWP's own total: summed the same way, the UK had ${site == null ? "no figure" : fmt(site)} registrations in ${b.year}, ` +
    `against the ${fmt(b.ukTotal)} DWP gives in ${b.title} (${b.section}, published ${b.published}).`
  );
}

/** A phrase the caveat always contains, for the tests that look for it in built pages. */
export const NINO_CAVEAT_MARKER = "so it is not DWP's own total";

/**
 * DWP's own description of why two Stat-Xplore tables of the same registrations give
 * different sums. The GOV.UK methodology note (section "Disclosure control", updated
 * 27 February 2025) says perturbation is used and sends readers to this Stat-Xplore
 * page "For further detail on perturbation methodology". Quoted from the page's raw
 * text, fetched 12 December 2026 (sha256 of the HTML recorded in the PR body).
 */
export const DWP_STATXPLORE_CONFIDENTIALITY = {
  title: "Data Confidentiality",
  publisher: "DWP Stat-Xplore",
  url: "https://stat-xplore.dwp.gov.uk/webapi/metadata/Data%20Confidentiality.html?dbid=NINO",
  accessed: "12 December 2026",
  quote:
    "The effect of the introduced random error is minimised if the statistic required is found direct from a tabulation rather than from aggregating more finely classified data.",
} as const;

/** UK sum of the age and sex table for the bulletin year, read from the file the place pages draw. */
export function siteUkNinoDemographicTotal(): number | null {
  return (ninoDemographic as { national?: { rollingYearTotal?: number } }).national?.rollingYearTotal ?? null;
}

/**
 * The caveat for the age and sex table on place pages: the same point as
 * ninoCaveatText, with the UK sum that table gives, not the nationality table's.
 */
export function ninoDemographicCaveatText(subject: string): string {
  const site = siteUkNinoDemographicTotal();
  const b = DWP_NINO_BULLETIN;
  return (
    `${subject} is a sum of DWP's Stat-Xplore counts by age and sex, which DWP alters with random error to protect confidentiality (DWP methodology note, ${DWP_NINO_METHODOLOGY.section}), ` +
    `so it is not DWP's own total: summed the same way, the UK had ${site == null ? "no figure" : fmt(site)} registrations in ${b.year}, ` +
    `against the ${fmt(b.ukTotal)} DWP gives in ${b.title} (${b.section}, published ${b.published}).`
  );
}

/**
 * One sentence for a place page that shows two counts of the same year's
 * registrations, from the table by nationality and the table by age and sex.
 * `where` names the section holding the nationality count ("under New arrivals").
 */
export function ninoTwoCountsText(areaName: string, nationalityTotal: number, ageSexTotal: number, where: string): string {
  const q = DWP_STATXPLORE_CONFIDENTIALITY;
  return (
    `The ${fmt(ageSexTotal)} here and the ${fmt(nationalityTotal)} ${where} count the same ${DWP_NINO_BULLETIN.year} registrations in ${areaName} from two DWP tables, ` +
    `one by age and sex and one by nationality, which splits them into far more cells; DWP says the effect of its random error ` +
    `"${q.quote.replace(/^The effect of the introduced random error /, "").replace(/\.$/, "")}" (${q.publisher}, ${q.title}).`
  );
}

/** A phrase the two counts sentence always contains. */
export const NINO_TWO_COUNTS_MARKER = "from two DWP tables";
