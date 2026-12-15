/**
 * The pages the not found page may suggest (estate kit adoption 2, search plan
 * of 2 December 2026). They come from the site's own indexable paths, the list
 * sitemap.xml is built from, each with a title a reader recognises. The
 * vendored kit's suggest.mjs scores them in the browser against the address
 * that was asked for.
 *
 * The per council pyramid and population change pages are left out. Their
 * addresses end in the same words for every council, so a mistyped council
 * name under /places/<name>/population-pyramid/ would tie across all of them;
 * without them the reader is offered the hub for that measure instead, and the
 * council's own page when its name is close.
 */
import { publicCounties, countyPath } from "./counties";
import { getAllPcons } from "./pcon-data";
import { CEREMONIAL_INDEX_PATH, COMBINED_INDEX_PATH, METRO_INDEX_PATH, POLICE_INDEX_PATH, groupedAreas } from "./grouped-areas";
import { buildPlacePath, buildPublicPlaceRegionPath, getIndexableSitePaths, getPublicPlaceAreas, getPublicPlaceRegions } from "./site";

export interface SuggestPage { url: string; title: string }

/** Titles for the fixed pages, as their own headings name them. */
export const STATIC_TITLES: Record<string, string> = {
  "/": "UK Demographics home",
  "/about/": "About",
  "/accessibility/": "Accessibility statement",
  "/compare/": "Compare local authorities",
  "/constituencies/": "UK constituencies",
  "/data/": "Data downloads",
  "/findings/": "Findings",
  "/glossary/": "Glossary",
  "/housing/": "Housing",
  "/methodology/": "Methodology",
  "/migration/": "Net migration",
  "/national/": "National picture",
  "/maps/": "Maps",
  "/places/": "Local authority profiles",
  "/places/counties/": "County profiles",
  "/pressure/": "Service pressure",
  "/privacy/": "Privacy",
  "/regional/": "Regions",
  "/releases/": "Releases",
  "/schools/": "Schools",
  "/sources/": "Sources",
  "/terms/": "Terms",
  "/your-area/": "Your area: postcode lookup",
  "/population-pyramids/": "Population pyramids for every council",
  "/population-change/": "Population change for every council",
};

/** A per council pyramid or change page, which the suggestions leave out. */
export const isPerCouncilChart = (path: string) => /^\/places\/[^/]+\/population-(pyramid|change)\/$/.test(path);

/** A readable title from an address, for a path no lookup names. */
export function titleFromPath(path: string): string {
  const last = path.split("/").filter(Boolean).pop() ?? "";
  const words = last.replace(/-/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "UK Demographics home";
}

/**
 * Pair each indexable path with a title. Pure: the lookups are passed in, so
 * the tests can run it on any list.
 */
export function titlePaths(paths: readonly string[], names: ReadonlyMap<string, string>): SuggestPage[] {
  return paths
    .filter((p) => !isPerCouncilChart(p))
    .map((url) => ({ url, title: names.get(url) ?? STATIC_TITLES[url] ?? titleFromPath(url) }));
}

/** Every page worth suggesting: the site's indexable paths, then the findings the page passes in from its collection. */
export function notFoundPages(findings: readonly SuggestPage[] = []): SuggestPage[] {
  const names = new Map<string, string>();
  for (const a of getPublicPlaceAreas()) names.set(buildPlacePath(a), `${a.areaName} demographics`);
  for (const r of getPublicPlaceRegions()) names.set(buildPublicPlaceRegionPath(r.regionName), `${r.regionName} region`);
  for (const c of publicCounties) names.set(countyPath(c.name), `${c.name} county`);
  for (const p of getAllPcons()) names.set(`/constituencies/${p.slug}/`, `${p.name} constituency`);
  names.set(COMBINED_INDEX_PATH, "Combined authorities");
  names.set(CEREMONIAL_INDEX_PATH, "Ceremonial counties");
  names.set(METRO_INDEX_PATH, "Metropolitan counties");
  names.set(POLICE_INDEX_PATH, "Police force areas");
  for (const g of groupedAreas()) names.set(g.path, `${g.name} ${g.kindWords} population change`);
  return [...titlePaths(getIndexableSitePaths(), names), ...findings];
}
