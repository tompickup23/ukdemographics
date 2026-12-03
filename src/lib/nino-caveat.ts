/**
 * The caveat for National Insurance number (NINo) registration totals outside place pages.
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
