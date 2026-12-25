/**
 * Addresses of the council list pages: every council in England and Wales on one
 * page for one measure (register row R632), A to Z by name with a region filter. The four
 * from the ONS mid-year estimates can also be put in order of their measure (R631, 25
 * December 2026; SORTABLE_LISTS in council-lists.ts). Life expectancy cannot.
 *
 * This module imports nothing, so src/lib/site.ts, the sitemap and the search index
 * can read it without the import cycle that src/lib/coverage.ts describes.
 */
export const POPULATION_LIST_PATH = "/population/by-council/";
export const CHANGE_LIST_PATH = "/population-change/by-council/";
export const DENSITY_LIST_PATH = "/population-density/by-council/";
export const MEDIAN_AGE_LIST_PATH = "/median-age/by-council/";
export const LIFE_EXPECTANCY_LIST_PATH = "/life-expectancy/by-council/";

export const POPULATION_LIST_CSV = "/data/population-by-council.csv";
export const CHANGE_LIST_CSV = "/data/population-change-by-council.csv";
export const DENSITY_LIST_CSV = "/data/population-density-by-council.csv";
export const MEDIAN_AGE_LIST_CSV = "/data/median-age-by-council.csv";
export const LIFE_EXPECTANCY_LIST_CSV = "/data/life-expectancy-by-council.csv";

export const COUNCIL_LIST_PATHS = [POPULATION_LIST_PATH, CHANGE_LIST_PATH, DENSITY_LIST_PATH, MEDIAN_AGE_LIST_PATH, LIFE_EXPECTANCY_LIST_PATH] as const;
export const COUNCIL_LIST_CSVS = [POPULATION_LIST_CSV, CHANGE_LIST_CSV, DENSITY_LIST_CSV, MEDIAN_AGE_LIST_CSV, LIFE_EXPECTANCY_LIST_CSV] as const;

/** The files whose last commit dates the list pages in the sitemap, beside the ONS edition. */
export const COUNCIL_LIST_FILES = [
  "src/lib/council-lists.ts",
  "src/components/CouncilListPage.astro",
  "src/components/DistributionChart.astro",
  "src/pages/population/by-council.astro",
  "src/pages/population-change/by-council.astro",
  "src/pages/population-density/by-council.astro",
  "src/pages/median-age/by-council.astro",
  "src/pages/life-expectancy/by-council.astro",
  "src/data/live/population-estimates.json",
  "src/data/live/population-change.json",
  "src/data/live/ons-mye5-density.json",
  "src/data/live/life-expectancy.json",
];
