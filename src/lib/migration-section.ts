/**
 * The migration section in one place: the list of its pages (read by the sibling links in
 * MigrationNav.astro), its breadcrumb and the BreadcrumbList node every page in it carries,
 * and the small helpers its Dataset nodes share. A new migration page is added to
 * MIGRATION_PAGES once and every page then links to it.
 */
import { SITE_URL, buildAbsoluteUrl, type StructuredDataNode } from "./site";

export interface MigrationPage {
  path: string;
  /** The link text, short enough to sit in a list of seven. */
  label: string;
}

/** The section's own name in breadcrumbs (the header menu calls it the same). */
export const MIGRATION_SECTION = { label: "Migration", href: "/migration/" } as const;

/** Every page in the section, hub first, then in the order the hub introduces them. */
export const MIGRATION_PAGES: readonly MigrationPage[] = [
  { path: "/migration/", label: "Net migration" },
  { path: "/migration/arrivals-and-departures/", label: "Arrivals and departures" },
  { path: "/migration/by-region/", label: "Moves in and out by region" },
  { path: "/migration/national-insurance-registrations/", label: "National Insurance numbers to overseas nationals" },
  { path: "/migration/births-by-mothers-country-of-birth/", label: "Births by mother's country of birth" },
  { path: "/migration/money-sent-abroad/", label: "Money sent abroad" },
  { path: "/migration/state-pension-paid-abroad/", label: "State Pension paid abroad" },
  { path: "/migration/fiscal-estimates/", label: "What immigration costs or contributes" }
];

/** The Breadcrumbs.astro items for a page in the section ("Home" is added by the component). */
export function migrationCrumbs(path: string, label: string): { label: string; href?: string }[] {
  if (path === MIGRATION_SECTION.href) return [{ label: MIGRATION_SECTION.label }];
  return [{ label: MIGRATION_SECTION.label, href: MIGRATION_SECTION.href }, { label }];
}

/** The BreadcrumbList node that matches migrationCrumbs. */
export function migrationBreadcrumbNode(path: string, label: string): StructuredDataNode {
  const items = [
    { name: "Home", item: buildAbsoluteUrl("/") },
    ...(path === MIGRATION_SECTION.href ? [] : [{ name: MIGRATION_SECTION.label, item: buildAbsoluteUrl(MIGRATION_SECTION.href) }]),
    { name: path === MIGRATION_SECTION.href ? MIGRATION_SECTION.label : label, item: buildAbsoluteUrl(path) }
  ];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, ...it }))
  };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * ONS period labels such as "YE Jun 12", "YE Jun 26 P" or "YE Dec 24 R" as the first and
 * last month they cover, "2011-07" and "2012-06". Returns null for a label in another form.
 */
export function yearEndingMonths(label: string): { start: string; end: string } | null {
  const m = /^YE\s+([A-Z][a-z]{2})\s+(\d{2})\b/.exec(label.trim());
  if (!m) return null;
  const month = MONTHS.indexOf(m[1]) + 1;
  if (month === 0) return null;
  const endYear = 2000 + Number(m[2]);
  const startMonth = (month % 12) + 1;
  const startYear = month === 12 ? endYear : endYear - 1;
  const pad = (n: number) => String(n).padStart(2, "0");
  return { start: `${startYear}-${pad(startMonth)}`, end: `${endYear}-${pad(month)}` };
}

/** "1995/96" as April 1995 to March 1996 (UK financial year). */
export function financialYearMonths(fy: string): { start: string; end: string } {
  const start = Number(fy.slice(0, 4));
  return { start: `${start}-04`, end: `${start + 1}-03` };
}

/** "1972/73" as July 1972 to June 1973 (a July to June fiscal year). */
export function julyJuneYearMonths(fy: string): { start: string; end: string } {
  const start = Number(fy.slice(0, 4));
  return { start: `${start}-07`, end: `${start + 1}-06` };
}

/** The earliest start and latest end of several spans, as an ISO 8601 interval. */
export function spanInterval(spans: { start: string; end: string }[]): string {
  const starts = spans.map((s) => s.start).sort();
  const ends = spans.map((s) => s.end).sort();
  return `${starts[0]}/${ends[ends.length - 1]}`;
}

/** A source the page reads, as a CreativeWork naming its own publisher. */
export function sourceWork(publisher: string, name: string, url: string, datePublished?: string): StructuredDataNode {
  return {
    "@type": "CreativeWork",
    name,
    url,
    publisher: { "@type": "Organization", name: publisher },
    ...(datePublished ? { datePublished } : {})
  };
}

/** The fields every migration Dataset node shares: this site as creator and publisher. */
export function siteDatasetFields(path: string) {
  return {
    url: buildAbsoluteUrl(path),
    isAccessibleForFree: true,
    includedInDataCatalog: { "@type": "DataCatalog", name: "UK Demographics data downloads", url: buildAbsoluteUrl("/data/") },
    creator: { "@id": `${SITE_URL}/#organization` },
    publisher: { "@id": `${SITE_URL}/#organization` }
  };
}
