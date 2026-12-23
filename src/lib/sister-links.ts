/**
 * Links from a constituency page to the same constituency on UK Elections and
 * UK Places. Every address comes from src/data/live/sister-links.json, written
 * by scripts/build/build-sister-links.mjs, and every one of those was in the
 * target site's own sitemap on the snapshot date. Nothing here builds an
 * address: a page links only what the file holds.
 *
 * Ported from UK Elections' src/lib/sisterLinks.ts (origin/main, read
 * 10 December 2026).
 */
import rawLinks from "../data/live/sister-links.json";

export type SisterSite = "ukelections" | "ukplaces";

export interface SisterLink {
  site: SisterSite;
  siteName: string;
  url: string;
  label: string;
}

interface LinksFile {
  snapshot_accessed_on: string;
  snapshot_max_age_days: number;
  constituencies: Record<string, { code: string } & Partial<Record<SisterSite, string | null>>>;
  /** UK Elections council page by council code, for the place pages. */
  councils: Record<string, string>;
  unmatched: Array<{ slug: string; code: string; name: string; site: SisterSite; reason: string }>;
}

const linksFile = rawLinks as unknown as LinksFile;
export const loadSisterLinks = (): LinksFile => linksFile;

export const SISTER_SITE_NAMES: Record<SisterSite, string> = {
  ukelections: "UK Elections",
  ukplaces: "UK Places",
};

/** The only hosts this module may ever link to. */
export const SISTER_HOSTS: Record<SisterSite, string> = {
  ukelections: "ukelections.co.uk",
  ukplaces: "ukplaces.co.uk",
};

/** Fixed wording. tests/sister-links.test.ts pins it. */
export const sisterHeading = (name: string) => `${name} on other UK data sites`;
export const SISTER_NOTE = "Separate sites, each with its own sources and update dates.";
export const sisterLabel = (site: SisterSite, name: string) =>
  site === "ukelections" ? `The ${name} seat on UK Elections` : `The ${name} constituency on UK Places`;

/** Whole days from the snapshot's access date to `today` (ISO date). */
export function snapshotAgeDays(today = new Date().toISOString().slice(0, 10)): number {
  return Math.floor((Date.parse(today) - Date.parse(linksFile.snapshot_accessed_on)) / 86_400_000);
}

let warned = false;
/**
 * Past the age limit the pages render no sister links at all, rather than
 * links nobody has re-checked, and the build warns once. The unit tests fail
 * at the same limit, which is what should prompt the refresh; the build is
 * deliberately not stopped by it.
 */
export function snapshotUsable(today?: string): boolean {
  const age = snapshotAgeDays(today);
  if (age > linksFile.snapshot_max_age_days) {
    if (!warned) {
      console.warn(
        `[sister-links] snapshot of ${linksFile.snapshot_accessed_on} is ${age} days old (limit ${linksFile.snapshot_max_age_days}); links to UK Elections and UK Places withheld. Run scripts/fetch/fetch-sister-snapshots.mjs then scripts/build/build-sister-links.mjs.`,
      );
      warned = true;
    }
    return false;
  }
  return true;
}

/** The UK Elections page for a council, or null where the snapshot holds none. */
export function councilElectionsUrl(code: string, today?: string): string | null {
  if (!snapshotUsable(today)) return null;
  const url = linksFile.councils[code];
  if (!url) return null;
  if (new URL(url).hostname !== SISTER_HOSTS.ukelections) throw new Error(`sister link ${url} is not on ${SISTER_HOSTS.ukelections}`);
  return url;
}

export function constituencySisterLinks(slug: string, name: string, today?: string): SisterLink[] {
  if (!snapshotUsable(today)) return [];
  const row = linksFile.constituencies[slug];
  if (!row) return [];
  const out: SisterLink[] = [];
  for (const site of ["ukelections", "ukplaces"] as const) {
    const url = row[site];
    if (!url) continue;
    if (new URL(url).hostname !== SISTER_HOSTS[site]) throw new Error(`sister link ${url} is not on ${SISTER_HOSTS[site]}`);
    out.push({ site, siteName: SISTER_SITE_NAMES[site], url, label: sisterLabel(site, name) });
  }
  return out;
}
