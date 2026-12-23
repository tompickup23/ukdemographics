/**
 * How NINo registration totals are counted, in words for the national, compare and place
 * pages, and the DWP figures they are checked against.
 *
 * Until 23 December 2026 every NINo total on the site was a sum of Stat-Xplore cells by
 * nationality (and quarter). DWP applies random error to each cell, and the sums fell
 * short of DWP's own totals: the UK in 2025 read 569,659 against DWP's 610,000 (audit:
 * Reports repo, Website_Audits/ukd_nino_live_check_2026-12-02.md). Since then each total
 * is one Stat-Xplore cell for the area and the period (src/data/live/nino-totals.json,
 * built by scripts/transform/transform_nino_totals.py). The counts by nationality, and by
 * age band and sex, are still cells of finer tables, so they need not add up to it.
 *
 * The DWP figures below are typed from the bulletins and checked against them on
 * 23 December 2026, from the HTML of each release (section 1, Main stories):
 *   to December 2025, published 26 February 2026: "for the year ending (YE) December
 *   2025 there were 610,000 NINo registrations from non-UK adult overseas nationals.
 *   This compares to 680,000 registrations for the YE December 2024";
 *   to March 2026, published 21 May 2026: "for the year ending (YE) March 2026 there were
 *   560,000 NINo registrations ... This compares to 640,000 registrations for the YE
 *   March 2025".
 * tests/nino-totals.test.ts holds the site's UK cells to these, rounded as DWP rounds.
 */
import ninoTotals from "../data/live/nino-totals.json";

export interface DwpBulletin {
  title: string;
  section: string;
  published: string;
  url: string;
  /** DWP's rounded UK totals the bulletin states, by the period the site keys them on. */
  ukTotals: Record<string, number>;
}

/** The newest release: the figures to March 2026. */
export const DWP_NINO_BULLETIN: DwpBulletin = {
  title: "National Insurance numbers allocated to adult overseas nationals to March 2026",
  section: "section 1",
  published: "21 May 2026",
  url: "https://www.gov.uk/government/statistics/national-insurance-numbers-allocated-to-adult-overseas-nationals-to-march-2026/national-insurance-numbers-allocated-to-adult-overseas-nationals-to-march-2026",
  ukTotals: { "2026-03": 560_000, "2025-03": 640_000 },
};

/** The last release to state calendar year totals: the figures to December 2025. */
export const DWP_NINO_BULLETIN_DECEMBER: DwpBulletin = {
  title: "National Insurance numbers allocated to adult overseas nationals to December 2025",
  section: "section 1",
  published: "26 February 2026",
  url: "https://www.gov.uk/government/statistics/national-insurance-numbers-allocated-to-adult-overseas-nationals-to-december-2025/national-insurance-numbers-allocated-to-adult-overseas-nationals-to-december-2025",
  ukTotals: { "2025": 610_000, "2024": 680_000 },
};

export const DWP_NINO_METHODOLOGY = {
  title: "NINo allocations to adult overseas nationals entering the UK: background information and methodology",
  section: "Disclosure control",
  url: "https://www.gov.uk/government/publications/nino-allocations-to-adult-overseas-nationals-entering-the-uk-background-information/nino-allocations-to-adult-overseas-nationals-entering-the-uk-background-information-and-methodology",
} as const;

/**
 * DWP's own description of why two Stat-Xplore tables of the same registrations give
 * different sums. The GOV.UK methodology note (section "Disclosure control", updated
 * 27 February 2025) says perturbation is used and sends readers to this Stat-Xplore
 * page "For further detail on perturbation methodology". Quoted from the page's raw
 * text, fetched 12 December 2026.
 */
export const DWP_STATXPLORE_CONFIDENTIALITY = {
  title: "Data Confidentiality",
  publisher: "DWP Stat-Xplore",
  url: "https://stat-xplore.dwp.gov.uk/webapi/metadata/Data%20Confidentiality.html?dbid=NINO",
  accessed: "12 December 2026",
  quote:
    "The effect of the introduced random error is minimised if the statistic required is found direct from a tabulation rather than from aggregating more finely classified data.",
} as const;

interface TotalsFile {
  source: { retrieved: string; edition: string };
  years: number[];
  yearEnding: Array<{ key: string; label: string }>;
  uk: { totalByYear: number[]; yearEnding: Record<string, number> };
}
const totals = ninoTotals as unknown as TotalsFile;

/** Latest calendar year in the held series. */
export const NINO_LATEST_YEAR: number = totals.years[totals.years.length - 1];
/** The newest year ending period held, such as { key: "2026-03", label: "year ending March 2026" }. */
export const NINO_LATEST_PERIOD = totals.yearEnding[totals.yearEnding.length - 1];

/** The site's UK total for a calendar year: one Stat-Xplore cell. */
export function siteUkNinoTotal(year: number = NINO_LATEST_YEAR): number | null {
  const i = totals.years.indexOf(year);
  return i >= 0 ? totals.uk.totalByYear[i] ?? null : null;
}

/** The site's UK total for a year ending period, keyed "2026-03". */
export function siteUkNinoPeriodTotal(key: string = NINO_LATEST_PERIOD.key): number | null {
  return totals.uk.yearEnding[key] ?? null;
}

const fmt = (n: number) => n.toLocaleString("en-GB");

/**
 * The note for a page that shows calendar year totals. `subject` names what is counted
 * on that page ("Each yearly total here", "Each council total").
 */
export function ninoTotalsText(subject: string): string {
  const y = NINO_LATEST_YEAR;
  const site = siteUkNinoTotal(y);
  const b = DWP_NINO_BULLETIN_DECEMBER;
  const dwp = b.ukTotals[String(y)];
  return (
    `${subject} is one DWP Stat-Xplore count for the area and the year, not a sum of smaller counts. ` +
    `Counted the same way, the UK had ${site == null ? "no figure" : fmt(site)} registrations in ${y}` +
    (dwp ? `. DWP's bulletin, ${b.title} (${b.section}, published ${b.published}), gives ${fmt(dwp)}, rounded.` : ".")
  );
}

/**
 * The note for a page that shows the newest year ending period (the place page's New
 * arrivals section and the compare page).
 */
export function ninoPeriodTotalsText(subject: string): string {
  const p = NINO_LATEST_PERIOD;
  const site = siteUkNinoPeriodTotal(p.key);
  const b = DWP_NINO_BULLETIN;
  const dwp = b.ukTotals[p.key];
  return (
    `${subject} is one DWP Stat-Xplore count for the area and the ${p.label}, not a sum of smaller counts. ` +
    `Counted the same way, the UK had ${site == null ? "no figure" : fmt(site)} registrations in the ${p.label}` +
    (dwp ? `. DWP's bulletin, ${b.title} (${b.section}, published ${b.published}), gives ${fmt(dwp)}, rounded.` : ".")
  );
}

/** A phrase every totals note contains, for the tests that look for it in built pages. */
export const NINO_TOTALS_MARKER = "one DWP Stat-Xplore count for the area";

/**
 * The sentence for a breakdown shown beside a total: counts by nationality, or by age
 * band and sex. `breakdown` names it ("by nationality", "by age band and sex").
 */
export function ninoBreakdownText(breakdown: string): string {
  return (
    `The counts ${breakdown} come from a finer DWP table, and DWP alters every count with random error to protect confidentiality ` +
    `(DWP methodology note, ${DWP_NINO_METHODOLOGY.section}), so they need not add up to the total; each share is a count over the total.`
  );
}

/** A phrase every breakdown sentence contains. */
export const NINO_BREAKDOWN_MARKER = "so they need not add up to the total";
