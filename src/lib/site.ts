import { publicCounties, countyPath } from "./counties";
import { getAllPcons, getNiPconEntries } from "./pcon-data";
import rawUkPyramids from "../data/live/age-pyramids-uk.json";
import rawPublisherChange from "../data/live/population-change-publishers.json";
import { countyCouncilOf, getCouncil, getGroup } from "./areas/registry";
import { formatPlaceCount } from "./coverage";
import { schemaAlternateNames, placeSameAs, plainPlaceName } from "./place-names";
import { citationSubjectOf } from "./citations";
import { DATASET_HUB_PATHS } from "./dataset-hub-paths";
import { COUNCIL_LIST_PATHS } from "./council-list-paths";
import { GROUPED_INDEX_PATHS, groupedAreas } from "./grouped-areas";
import { figureFor } from "./projection-horizon";
import { LIVE_FILES, ukReleaseOn } from "./uk-projections";

export const SITE_NAME = "UK Demographics";
export const SITE_URL = "https://ukdemographics.co.uk";
export const DEFAULT_DESCRIPTION =
  `Population data for every community. Ethnic projections, school demand, housing pressure, and demographic change across ${formatPlaceCount()}. Every figure sourced from ONS, Census, and DfE data.`;
export const DEFAULT_SOCIAL_IMAGE_PATH = "/og-card.png";

export type StructuredDataNode = Record<string, unknown>;

/**
 * The site's Organization node, used by BaseLayout. alternateName holds
 * the spellings other documents use for the site; subjectOf lists reports by other
 * bodies that cite it (src/data/lookups/citations.json). No sameAs: the site is
 * anonymous, and a machine-readable link to a personal account would undo that.
 */
export function organizationNode(siteOrigin: URL | string = SITE_URL): StructuredDataNode {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    alternateName: ["ukdemographics.co.uk", "UKDemographics"],
    description: "An independent demographic research project publishing population, Census and projection figures for local authorities and constituencies, each with its published source.",
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      url: new URL("/favicon.svg", siteOrigin).toString()
    },
    subjectOf: citationSubjectOf(SITE_URL)
  };
}

/** The release diary and its feed. The entries are in src/lib/releases.ts. */
export const RELEASES_PATH = "/releases/";
export const FEED_PATH = "/feed.xml";
export const FEED_TITLE = `${SITE_NAME} releases`;

export interface ReleaseEntry {
  date: string;
  title: string;
  summary: string;
  sourceUrl: string;
}

export interface DemographicAreaSummary {
  areaCode: string;
  areaName: string;
  regionName: string;
  countryName: string;
  population?: number;
  wbiPct2021?: number;
  /** The published 2041 share. Absent where the year is stopped (src/lib/projection-horizon.ts). */
  wbiPct2041?: number;
  diversityIndex2021?: number;
  diversityIndex2041?: number;
}

const INDEXABLE_STATIC_PATHS = [
  "/",
  "/about/",
  "/accessibility/",
  "/compare/",
  "/constituencies/",
  "/data/",
  "/findings/",
  "/glossary/",
  "/housing/",
  "/methodology/",
  "/migration/",
  "/migration/arrivals-and-departures/",
  "/migration/by-region/",
  "/migration/fiscal-estimates/",
  "/migration/money-sent-abroad/",
  "/migration/national-insurance-registrations/",
  "/migration/state-pension-paid-abroad/",
  "/national/",
  "/maps/",
  "/places/",
  "/places/counties/",
  "/pressure/",
  "/privacy/",
  "/regional/",
  "/releases/",
  "/schools/",
  "/sources/",
  "/terms/",
  "/your-area/"
] as const;

function slugifyRegionName(regionName: string): string {
  return regionName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export function slugifyAreaName(areaName: string): string {
  return areaName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export function buildPlacePath(area: { areaCode: string; areaName: string }): string {
  return `/places/${slugifyAreaName(area.areaName)}/`;
}

export function normalisePageTitle(title: string): string {
  return /uk\s*demographics/i.test(title) ? title : `${title} | ${SITE_NAME}`;
}

export function buildAbsoluteUrl(pathname: string): string {
  const normalizedPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return new URL(normalizedPath, SITE_URL).toString();
}

export function buildPublicPlaceRegionSlug(regionName: string): string {
  return slugifyRegionName(regionName);
}

export function buildPublicPlaceRegionPath(regionName: string): string {
  return `/places/regions/${buildPublicPlaceRegionSlug(regionName)}/`;
}

/**
 * A council's region and country, from the area registry (src/lib/areas/registry.ts).
 * A Welsh council has no region, so its country stands in for one, as the place pages
 * and the region list have always shown it. A council the registry does not hold, or one
 * with neither a region nor a country, stops the build: there is no default to fall back on.
 */
export function registryPlaceOf(areaCode: string): { regionName: string; countryName: string } {
  const council = getCouncil(areaCode);
  if (!council) throw new Error(`site: ${areaCode} has a profile but is not a council in the area registry`);
  const country = getGroup(council.country);
  if (!country) throw new Error(`site: ${areaCode} names country ${council.country}, which the area registry does not hold`);
  const region = council.region ? getGroup(council.region) : null;
  if (council.region && !region) throw new Error(`site: ${areaCode} names region ${council.region}, which the area registry does not hold`);
  return { regionName: region?.name ?? country.name, countryName: country.name };
}

/**
 * The county council area a district sits in, from the area registry; null for a council
 * that is not in one (unitaries, metropolitan boroughs, London boroughs, Welsh councils).
 * Metropolitan counties and Inner and Outer London are held in the same registry field
 * but are not county council areas, so they do not count here.
 */
export function registryCountyOf(areaCode: string): { countyCode: string; countyName: string } | null {
  const council = getCouncil(areaCode);
  if (!council) throw new Error(`site: ${areaCode} is not a council in the area registry`);
  return countyCouncilOf(areaCode);
}

/**
 * Return all areas from the ethnic projections dataset.
 * Unlike asylumstats (which filters by asylum support thresholds),
 * UK Demographics publishes every local authority with projection data. Region and
 * country come from the area registry (registryPlaceOf above).
 */
export function getPublicPlaceAreas(): DemographicAreaSummary[] {
  // Read through uk-projections.ts, not imported here: pages import this module, and a data
  // file it imported itself would date every one of them (static-page-sources.ts).
  const raw = LIVE_FILES.published;
  const areas: DemographicAreaSummary[] = [];

  // ethnic-projections.json has areas as object keyed by area code (e.g. "E08000025")
  if (raw.areas && typeof raw.areas === "object" && !Array.isArray(raw.areas)) {
    for (const [areaCode, areaData] of Object.entries(raw.areas)) {
      const data = areaData as Record<string, any>;
      const place = registryPlaceOf(areaCode);
      areas.push({
        areaCode,
        areaName: data.areaName ?? areaCode,
        regionName: place.regionName,
        countryName: place.countryName,
        population: data.current?.total_population,
        wbiPct2021: (data.current?.census_groups ?? data.current?.groups)?.white_british,
        wbiPct2041: figureFor(areaCode, "published", "2041")?.white_british,
        diversityIndex2021: data.diversityIndex?.entropy,
        diversityIndex2041: undefined,
      });
    }
  }

  return areas;
}

let projectionYearsCache: Record<string, number> | null = null;

/**
 * The last year ethnic-projections.json projects for an area, read from the file (the
 * Dataset node's temporalCoverage ends there). Null when the area has no projection.
 */
export function lastProjectedYear(areaCode: string): number | null {
  if (!projectionYearsCache) {
    const raw = LIVE_FILES.published;
    projectionYearsCache = {};
    for (const [code, a] of Object.entries(raw.areas ?? {})) {
      const years = Object.keys((a as { projections?: Record<string, unknown> }).projections ?? {}).map(Number).filter(Number.isFinite);
      if (years.length) projectionYearsCache[code] = Math.max(...years);
    }
  }
  return projectionYearsCache[areaCode] ?? null;
}

export function getPublicPlaceRegions(): Array<{ regionName: string; countryName: string; publicPlaceCount: number }> {
  const regionMap = new Map<string, { regionName: string; countryName: string; publicPlaceCount: number }>();

  for (const area of getPublicPlaceAreas()) {
    const existing =
      regionMap.get(area.regionName) ??
      {
        regionName: area.regionName,
        countryName: area.countryName,
        publicPlaceCount: 0
      };

    existing.publicPlaceCount += 1;
    regionMap.set(area.regionName, existing);
  }

  return [...regionMap.values()].sort((left, right) => left.regionName.localeCompare(right.regionName));
}

export function getIndexableSitePaths(): string[] {
  const paths = new Set<string>(INDEXABLE_STATIC_PATHS);
  // Each county council area and region also has a population change page: its
  // councils added together (src/lib/change-areas.ts builds the same addresses).
  for (const county of publicCounties) {
    paths.add(countyPath(county.name));
    paths.add(`${countyPath(county.name)}population-change/`);
  }

  for (const region of getPublicPlaceRegions()) {
    paths.add(buildPublicPlaceRegionPath(region.regionName));
    paths.add(`${buildPublicPlaceRegionPath(region.regionName)}population-change/`);
  }

  for (const area of getPublicPlaceAreas()) {
    paths.add(buildPlacePath(area));
  }

  // Combined authorities, ceremonial counties, metropolitan counties and police force
  // areas: an index for each kind and a population change page for each area that no
  // other page covers (src/lib/grouped-areas.ts).
  for (const p of GROUPED_INDEX_PATHS) paths.add(p);
  for (const area of groupedAreas()) paths.add(area.path);

  // Constituency pages are generated by src/pages/constituencies/[slug].astro.
  // They were absent from the sitemap until 20 Aug 2026, which left 632 of the
  // site's 999 pages advertised nowhere and reachable only by crawl.
  for (const pcon of getAllPcons()) {
    paths.add(`/constituencies/${pcon.slug}/`);
  }
  // Northern Ireland's 18, from [seat].astro since 23 December 2026.
  for (const pcon of getNiPconEntries()) {
    paths.add(`/constituencies/${pcon.slug}/`);
  }

  for (const hub of DATASET_HUB_PATHS) paths.add(hub); // Dataset hubs (src/lib/dataset-hub-paths.ts).
  for (const list of COUNCIL_LIST_PATHS) paths.add(list); // Council lists, one measure each (src/lib/council-list-paths.ts).
  // Age pyramids: the hub and one page per council, on the place page's slug
  // (src/lib/age-pyramid.ts builds the same addresses from the same names).
  paths.add("/population-pyramids/");
  paths.add("/population-pyramids/how-to-read/"); // How to read a population pyramid (R956).
  // Components of population change (R628): the hub and one page per council, same slugs.
  paths.add("/population-change/");
  for (const area of getPublicPlaceAreas()) {
    paths.add(`${buildPlacePath(area)}population-pyramid/`);
    paths.add(`${buildPlacePath(area)}population-change/`);
  }
  // The UK observed layer, stage 1: pyramids for the United Kingdom, Great Britain,
  // Northern Ireland and Scotland (ukPyramidPath in src/lib/age-pyramid.ts builds the same
  // addresses; tests/uk-observed-pages.test.ts holds the two equal).
  for (const path of UK_PYRAMID_PAGE_PATHS) paths.add(path);
  // The UK observed layer, stage 2: a short page and a pyramid for each Scottish and
  // Northern Irish council (src/lib/uk-councils.ts builds the same addresses).
  for (const path of ukCouncilPagePaths()) paths.add(path);
  // Population change from the publishers of Northern Ireland (and later Scotland), for the
  // country and its councils (src/lib/publisher-change.ts builds the same addresses).
  for (const path of publisherChangePaths()) paths.add(path);
  // The UK release: a projection page for the UK, Great Britain, Scotland and Northern
  // Ireland, listed only once the release is on (the switch in uk-projections.json).
  if (ukReleaseOn()) for (const path of UK_PROJECTION_PAGE_PATHS) paths.add(path);

  return [...paths].sort((a, b) => a.localeCompare(b));
}

/** The short page and the pyramid of each Scottish and Northern Irish council, in ONS code order. */
export function ukCouncilPagePaths(): string[] {
  const areas = (rawUkPyramids as unknown as { areas: Record<string, { name: string }> }).areas;
  return Object.keys(areas)
    .sort()
    .flatMap((code) => {
      const slug = slugifyAreaName(areas[code].name);
      return [`/places/${slug}/`, `/places/${slug}/population-pyramid/`];
    });
}

/** The population change page of each area with its own publisher's components, in code order. */
export function publisherChangePaths(): string[] {
  const areas = (rawPublisherChange as unknown as { areas: Record<string, { name: string }> }).areas;
  return Object.keys(areas)
    .sort()
    .map((code) => `/places/${slugifyAreaName(areas[code].name)}/population-change/`);
}

/** The pages of the UK observed layer, stage 1, in ONS code order. */
export const UK_PYRAMID_PAGE_PATHS = [
  "/places/united-kingdom/population-pyramid/",
  "/places/great-britain/population-pyramid/",
  "/places/northern-ireland/population-pyramid/",
  "/places/scotland/population-pyramid/"
] as const;

/** The projection pages of the UK release, in ONS code order. */
export const UK_PROJECTION_PAGE_PATHS = [
  "/places/united-kingdom/population-projection/",
  "/places/great-britain/population-projection/",
  "/places/northern-ireland/population-projection/",
  "/places/scotland/population-projection/"
] as const;

/** The licence the site's data is published under (/terms/ and /data/ say the same). */
export const DATA_LICENCE_URL = "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/";

interface PlaceStructuredDataOptions {
  canonicalUrl: string;
  description: string;
  socialImageUrl: string;
  /** The date the profile's data was last revised, read from the data files. */
  snapshotDate: string;
  /** The place's CSV under /data/places/, where the site builds one. */
  csv?: { path: string; dateModified: string | null } | null;
  /** The projection model version, as the projection file states it. */
  modelVersion?: string | null;
}

export function buildPlaceStructuredData(
  area: DemographicAreaSummary,
  options: PlaceStructuredDataOptions
): StructuredDataNode[] {
  const areaId = `${options.canonicalUrl}#area`;
  const datasetId = `${options.canonicalUrl}#dataset`;
  // Plain name first ("Bristol"), with the ONS name, the Wikidata label and others as
  // alternateName and the Wikidata item for the area code as sameAs (R360 and search
  // action 14, place-names.ts).
  const name = plainPlaceName(area.areaCode, area.areaName);
  const alternates = schemaAlternateNames(area.areaCode);
  const sameAs = placeSameAs(area.areaCode);
  const county = registryCountyOf(area.areaCode);

  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {name: "Home", item: SITE_URL},
        {name: "Places", item: buildAbsoluteUrl("/places/")},
        {name: area.regionName, item: buildAbsoluteUrl(buildPublicPlaceRegionPath(area.regionName))},
        ...(county ? [{name: county.countyName, item: buildAbsoluteUrl(countyPath(county.countyName))}] : []),
        {name, item: options.canonicalUrl}
      ].map((item,index)=>({"@type":"ListItem",position:index+1,...item}))
    },
    {
      "@context": "https://schema.org",
      "@type": "AdministrativeArea",
      "@id": areaId,
      name,
      ...(alternates.length ? { alternateName: alternates } : {}),
      identifier: area.areaCode,
      ...(sameAs.length ? { sameAs } : {}),
      address: {
        "@type": "PostalAddress",
        addressRegion: area.regionName,
        addressCountry: area.countryName
      },
      containedInPlace: [
        {
          "@type": "AdministrativeArea",
          name: area.regionName
        },
        {
          "@type": "Country",
          name: area.countryName
        }
      ],
      subjectOf: {
        "@id": datasetId
      }
    },
    {
      "@context": "https://schema.org",
      "@type": "Dataset",
      "@id": datasetId,
      name: `${name} demographic profile`,
      description: options.description,
      url: options.canonicalUrl,
      identifier: area.areaCode,
      isAccessibleForFree: true,
      license: DATA_LICENCE_URL,
      dateModified: options.snapshotDate,
      ...(options.modelVersion ? { version: options.modelVersion } : {}),
      includedInDataCatalog: {
        "@type": "DataCatalog",
        name: "UK Demographics data downloads",
        url: buildAbsoluteUrl("/data/")
      },
      ...(options.csv ? {
        distribution: [{
          "@type": "DataDownload",
          name: `${name}: population estimates and Census ethnic group counts`,
          encodingFormat: "text/csv",
          contentUrl: buildAbsoluteUrl(options.csv.path),
          license: DATA_LICENCE_URL,
          ...(options.csv.dateModified ? { dateModified: options.csv.dateModified } : {})
        }]
      } : {}),
      ...(lastProjectedYear(area.areaCode) != null ? { temporalCoverage: `2021/${lastProjectedYear(area.areaCode)}` } : {}),
      measurementTechnique: [
        "ONS Census 2021 observations",
        "Hamilton-Perry cohort change ratio projection model"
      ],
      spatialCoverage: {
        "@id": areaId
      },
      citation: [
        {
          "@type": "CreativeWork",
          name: "ONS Census 2021",
          url: "https://www.ons.gov.uk/census"
        },
        {
          "@type": "WebPage",
          name: "UK Demographics methodology and limitations",
          url: buildAbsoluteUrl("/methodology/")
        }
      ],
      creator: {
        "@id": `${SITE_URL}/#organization`
      },
      publisher: {
        "@id": `${SITE_URL}/#organization`
      },
      keywords: [
        "population projections",
        "ethnic composition",
        "demographic change",
        "Census 2021",
        name
      ],
      variableMeasured: [
        "Ethnic composition",
        "Population projections",
        "Diversity index",
        "Migration patterns"
      ]
    }
  ];
}

interface ConstituencyStructuredDataOptions {
  canonicalUrl: string;
  description: string;
  snapshotDate: string | null;
  generalElectionYear: number | null;
  /** True when the page carries the ONS estimate for the seat itself. */
  officialPopulation?: boolean;
  /** The page's CSV (search plan action 8): only figures the page shows, with source and date columns. */
  csv?: { path: string; dateModified: string | null };
}

/**
 * Constituency pages get the same shape as places: a breadcrumb, the area and a
 * Dataset whose description is the page's meta description.
 */
export function buildConstituencyStructuredData(
  pcon: { code: string; name: string; country: string },
  options: ConstituencyStructuredDataOptions
): StructuredDataNode[] {
  const areaId = `${options.canonicalUrl}#area`;
  const datasetId = `${options.canonicalUrl}#dataset`;
  const ge = options.generalElectionYear;

  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Constituencies", item: buildAbsoluteUrl("/constituencies/") },
        { "@type": "ListItem", position: 3, name: pcon.name, item: options.canonicalUrl }
      ]
    },
    {
      "@context": "https://schema.org",
      "@type": "AdministrativeArea",
      "@id": areaId,
      name: `${pcon.name} (UK Parliament constituency)`,
      identifier: pcon.code,
      containedInPlace: { "@type": "Country", name: pcon.country },
      subjectOf: { "@id": datasetId }
    },
    {
      "@context": "https://schema.org",
      "@type": "Dataset",
      "@id": datasetId,
      name: `${pcon.name} constituency profile`,
      description: options.description,
      url: options.canonicalUrl,
      isAccessibleForFree: true,
      ...(options.snapshotDate ? { dateModified: options.snapshotDate } : {}),
      measurementTechnique: [
        ge != null ? `UK Parliament general election results, ${ge}` : "UK Parliament general election results",
        "DWP Stat-Xplore Personal Independence Payment claimant counts",
        options.officialPopulation
          ? "ONS small area population estimates for parliamentary constituencies (Nomis dataset PESTOA2021)"
          : "Local authority Census 2021 profiles aggregated by postcode share and population"
      ],
      spatialCoverage: { "@id": areaId },
      citation: [
        { "@type": "WebPage", name: "UK Parliament Members API", url: "https://members-api.parliament.uk/" },
        { "@type": "WebPage", name: "DWP Stat-Xplore", url: "https://stat-xplore.dwp.gov.uk/" },
        options.officialPopulation
          ? { "@type": "Dataset", name: "ONS Population estimates, small area (PESTOA2021)", url: "https://www.nomisweb.co.uk/datasets/pestoa2021" }
          : { "@type": "CreativeWork", name: "ONS Census 2021", url: "https://www.ons.gov.uk/census" },
        { "@type": "WebPage", name: "UK Demographics methodology and limitations", url: buildAbsoluteUrl("/methodology/") }
      ],
      creator: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@id": `${SITE_URL}/#organization` },
      keywords: ["constituency profile", "general election result", "PIP claimants", "demographics", pcon.name],
      variableMeasured: [
        "Sitting MP",
        "General election vote shares",
        "PIP claimants",
        ...(options.officialPopulation
          ? ["Population by age and sex (ONS mid-year estimate)"]
          : ["Ethnic composition (estimated from council figures)", "Country of birth (estimated from council figures)"])
      ],
      ...(options.csv ? {
        distribution: [{
          "@type": "DataDownload",
          name: options.officialPopulation
            ? `${pcon.name}: general election result, PIP claimants, ONS population and age, and local authority postcode shares`
            : `${pcon.name}: general election result, PIP claimants and local authority postcode shares`,
          encodingFormat: "text/csv",
          contentUrl: buildAbsoluteUrl(options.csv.path),
          license: DATA_LICENCE_URL,
          ...(options.csv.dateModified ? { dateModified: options.csv.dateModified } : {})
        }]
      } : {})
    }
  ];
}

interface ReleaseCollectionStructuredDataOptions {
  canonicalUrl: string;
  description: string;
  socialImageUrl: string;
}

export function buildReleaseCollectionStructuredData(
  releases: ReleaseEntry[],
  options: ReleaseCollectionStructuredDataOptions
): StructuredDataNode[] {
  const listId = `${options.canonicalUrl}#release-list`;

  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: SITE_URL
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Releases",
          item: options.canonicalUrl
        }
      ]
    },
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "UK Demographics release diary",
      description: options.description,
      url: options.canonicalUrl,
      mainEntity: {
        "@id": listId
      },
      about: [
        "UK population projections",
        "ethnic composition data",
        "demographic research releases"
      ]
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      "@id": listId,
      name: "Release diary entries",
      numberOfItems: releases.length,
      itemListOrder: "https://schema.org/ItemListOrderDescending",
      itemListElement: releases.map((release, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "CreativeWork",
          name: release.title,
          description: release.summary,
          url: release.sourceUrl,
          datePublished: release.date
        }
      }))
    }
  ];
}

export interface HubItem {
  name: string;
  path: string;
}

interface HubStructuredDataOptions {
  canonicalUrl: string;
  name: string;
  description: string;
  /** Breadcrumb trail after Home, ending with this page. */
  trail: Array<{ name: string; path: string }>;
  items: HubItem[];
  order?: "ascending" | "descending" | "unordered";
}

/**
 * Hub pages (the places, constituencies, counties, region and findings
 * indexes): a breadcrumb, the CollectionPage and an ItemList of every page
 * the hub links to, in the order the hub lists them.
 */
export function buildHubStructuredData(options: HubStructuredDataOptions): StructuredDataNode[] {
  const listId = `${options.canonicalUrl}#list`;
  const order = options.order ?? "ascending";
  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [{ name: "Home", path: "/" }, ...options.trail].map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        item: buildAbsoluteUrl(item.path)
      }))
    },
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: options.name,
      description: options.description,
      url: options.canonicalUrl,
      isPartOf: { "@id": `${SITE_URL}/#website` },
      mainEntity: { "@id": listId }
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      "@id": listId,
      name: options.name,
      numberOfItems: options.items.length,
      itemListOrder: order === "descending" ? "https://schema.org/ItemListOrderDescending"
        : order === "unordered" ? "https://schema.org/ItemListUnordered"
        : "https://schema.org/ItemListOrderAscending",
      itemListElement: options.items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        url: buildAbsoluteUrl(item.path)
      }))
    }
  ];
}
