/**
 * Addresses of the dataset hubs (search plan of 2 December 2026, action 5):
 * one page each for births by mother's country of birth and tenure by ethnic group,
 * every council on one page. The third proposed hub, National Insurance number
 * registrations, was held back because its council totals were sums of perturbed
 * nationality cells and fell short of DWP's own (610,000 published for 2025 against
 * 569,659). Since 23 December 2026 each total is one Stat-Xplore cell
 * (src/data/live/nino-totals.json), so that reason no longer holds, and the hub was built on
 * 24 December 2026 (src/lib/nino-hub.ts). It is dated in the sitemap by its own sources
 * (src/lib/static-page-sources.ts), not by DATASET_HUB_FILES, so it does not re-date the two others.
 *
 * This module imports nothing, so src/lib/site.ts and the sitemap can read it
 * without the import cycle that src/lib/coverage.ts describes.
 */
export const BIRTHS_HUB_PATH = "/migration/births-by-mothers-country-of-birth/";
export const TENURE_HUB_PATH = "/housing/tenure-by-ethnic-group/";

export const BIRTHS_CSV_PATH = "/data/births-by-mothers-country-of-birth.csv";
export const TENURE_CSV_PATH = "/data/tenure-by-ethnic-group.csv";

export const NINO_HUB_PATH = "/migration/national-insurance-registrations/";
export const NINO_CSV_PATH = "/data/national-insurance-registrations.csv";
export const NINO_NATIONALITY_CSV_PATH = "/data/national-insurance-registrations-by-nationality.csv";

export const DATASET_HUB_PATHS = [BIRTHS_HUB_PATH, TENURE_HUB_PATH] as const;

/** The files whose last commit dates the hubs in the sitemap, beside the data editions. */
export const DATASET_HUB_FILES = [
  "src/lib/dataset-hubs.ts",
  "src/pages/migration/births-by-mothers-country-of-birth.astro",
  "src/pages/housing/tenure-by-ethnic-group.astro",
  "src/data/live/births-by-mother-cob.json",
  "src/data/live/census-tenure-ethnic.json",
];
