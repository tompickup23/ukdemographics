/**
 * Speculation rules for both layouts (estate kit idea I060, vendored at
 * src/vendor/estate-kit/base/speculation.mjs). Same-site links are fetched
 * when the reader holds the pointer over them or presses on them, so the next
 * page is often already there on the click.
 *
 * Prefetch only, never prerender: a prefetched document runs none of its
 * scripts, so the Cloudflare beacon (AnalyticsBeacon.astro) cannot count a
 * page nobody opened.
 *
 * The kit already skips addresses ending in a file extension it lists (.csv,
 * .xml, .json, .png, .txt and others) and links marked download, external,
 * nofollow or target=_blank. SPECULATION_EXCLUDE names the site's own download
 * and machine routes on top of that, so a later route that drops its extension
 * is still skipped. Every pattern is a same-site path, so a link to another
 * site never matches the include.
 */
import { speculationRules } from "../vendor/estate-kit/base/speculation.mjs";

export const SPECULATION_MODE = "prefetch" as const;
export const SPECULATION_EAGERNESS = "moderate" as const;
export const SPECULATION_EXCLUDE = [
  "/data/*.csv",
  "/media/*",
  "/og/*",
  "/feed.xml",
  "/sitemap*",
  "/robots.txt",
  "/llms.txt",
  "/search-index.json",
  "/area-finder.json",
  "/place-boundaries.json",
];

/**
 * The kit's pattern for "has a query string", and the one that means it.
 * As a URL pattern, "/*\?*" is pathname "/*" with search "*", and "*" also
 * matches an empty search, so it matches every same-site address and the
 * kit's not-clause turns the whole rule off. "/*\?(.+)" needs at least one
 * character after the "?". Checked with URLPattern in Chrome on 10 December 2026
 * (tests/speculation.test.ts holds the expected matches).
 */
export const KIT_QUERY_PATTERN = "/*\\?*";
export const QUERY_PATTERN = "/*\\?(.+)";

/** The rules both layouts emit: the kit's, with the query pattern corrected. */
export function siteSpeculationRules() {
  const rules = speculationRules({ mode: SPECULATION_MODE, eagerness: SPECULATION_EAGERNESS, exclude: SPECULATION_EXCLUDE });
  for (const rule of rules.prefetch) {
    for (const part of rule.where.and) {
      const not = (part as { not?: { href_matches?: string | string[] } }).not;
      if (Array.isArray(not?.href_matches)) not.href_matches = not.href_matches.map((p) => (p === KIT_QUERY_PATTERN ? QUERY_PATTERN : p));
    }
  }
  return rules;
}
