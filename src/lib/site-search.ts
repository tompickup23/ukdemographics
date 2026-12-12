import { publicCounties, countyPath } from "./counties";
import { getPublicPlaceAreas, getPublicPlaceRegions, buildPublicPlaceRegionPath, slugifyAreaName } from "./site";
import { formatPconCount } from "./coverage";
import { getEthnicProjection } from "./ethnic-projections";

export interface SiteSearchEntry {
  href: string;
  title: string;
  kind: "page" | "region" | "place";
  kicker: string;
  description: string;
  priority: number;
  areaCode?: string;
  areaName?: string;
  regionName?: string;
  population?: number;
  wbiPct2021?: number;
  wbiNow?: number | null;
  wbi2051?: number | null;
  searchText: string;
}

const STATIC_PAGE_ENTRIES: SiteSearchEntry[] = [
  {
    href: "/maps/", title: "Population and census maps", kind: "page", kicker: "Maps",
    description: "Population change since 2011 by year and census ethnic groups with an A to Z table.",
    priority: 117, searchText: "maps timeline population census ethnic groups hex geography"
  },
  {
    href: "/",
    title: "Home",
    kind: "page",
    kicker: "Overview",
    description: "National demographic projections, area search, and key findings.",
    priority: 120,
    searchText: "home overview national projections demographic ethnic composition"
  },
  {
    href: "/places/",
    title: "Places",
    kind: "page",
    kicker: "Area directory",
    description: "Browse all local authorities with demographic projections to 2061.",
    priority: 119,
    searchText: "places areas local authorities directory browse regions"
  },
  {
    href: "/national/",
    title: "National",
    kind: "page",
    kicker: "National outlook",
    description: "England and Wales demographic projections, UK-wide NINo arc, and areas listed A to Z.",
    priority: 116,
    searchText: "national england wales uk projections white british ethnic change nino births"
  },
  {
    href: "/population-pyramids/",
    title: "Population pyramids",
    kind: "page",
    kicker: "Age and sex",
    description: "Population by single year of age and sex for England and Wales and for each council, every year from the ONS mid-year estimates.",
    priority: 114,
    searchText: "population pyramid age sex single year of age median age older younger ageing mid-year estimates myeb1"
  },
  {
    href: "/population-change/",
    title: "Population change",
    kind: "page",
    kicker: "Components of change",
    description: "Births, deaths, moves within the UK and international migration for England and Wales and for each council, every year, adding up to the ONS estimate.",
    priority: 114,
    searchText: "population change components births deaths natural change internal migration international migration growth mid-year estimates myeb3"
  },
  {
    href: "/data/",
    title: "Download the data",
    kind: "page",
    kicker: "Data downloads",
    description: "CSV downloads for each place, for every council on one page and for the UK tables, with sources and file hashes.",
    priority: 113,
    searchText: "data download csv files open data spreadsheet export places pyramids population change sources"
  },
  {
    href: "/migration/",
    title: "Net migration",
    kind: "page",
    kicker: "Migration",
    description: "ONS long-term international migration: net migration by nationality, the revision interval, the revisions tracker, and how ONS, Home Office and DWP figures differ.",
    priority: 113,
    searchText: "net migration immigration emigration ons ltim long-term international migration nationality revisions home office dwp"
  },
  {
    href: "/migration/births-by-mothers-country-of-birth/",
    title: "Births by mother's country of birth",
    kind: "page",
    kicker: "Migration",
    description: "Live births in every local authority in England and Wales, split by whether the mother was born in the UK or outside it, from ONS Table 6a.",
    priority: 110,
    searchText: "births mother country of birth born outside uk non-uk born mothers foreign born ons table 6a local authority"
  },
  {
    href: "/migration/arrivals-and-departures/",
    title: "Arrivals and departures",
    kind: "page",
    kicker: "Migration",
    description: "Who came to live in the UK and who left, by age, sex and broad nationality group, with stay rates and PAYE by route, and Universal Credit by DWP immigration status.",
    priority: 112,
    searchText: "arrivals departures immigration emigration migration flows age sex british eu non-eu visa route paye income tax universal credit migrant journey settlement"
  },
  {
    href: "/migration/by-region/",
    title: "International migration by region",
    kind: "page",
    kicker: "Migration",
    description: "Moves in from outside the UK and moves out of the UK for each region of England, Wales, county council area and council, as counts and for every 1,000 residents.",
    priority: 111,
    searchText: "international migration region county council moves in out emigration immigration per 1000 residents mid-year estimates wales england"
  },
  {
    href: "/migration/money-sent-abroad/",
    title: "Money sent abroad",
    kind: "page",
    kicker: "Migration",
    description: "Money sent from the UK to other countries and received back: the ONS household total, what Pakistan and EU countries record receiving from the UK, and State Pension paid abroad.",
    priority: 110,
    searchText: "remittances money sent abroad personal transfers pakistan state bank eu eurostat romania poland state pension abroad balance of payments pink book"
  },
  {
    href: "/migration/state-pension-paid-abroad/",
    title: "State Pension paid abroad",
    kind: "page",
    kicker: "Migration",
    description: "State Pension DWP paid to people whose address was outside Great Britain or not known, each year: frozen and uprated pensions, and every country of residence in DWP's own order. Money, not a count of people.",
    priority: 110,
    searchText: "state pension abroad overseas frozen pension uprated non frozen pensioners living abroad expat retire abroad dwp expenditure by country australia canada spain"
  },
  {
    href: "/migration/fiscal-estimates/",
    title: "What immigration costs or contributes: UK estimates",
    kind: "page",
    kicker: "Migration",
    description: "Every UK estimate of the net fiscal effect of immigrants for a single year or span, read from the documents, each beside the same study's figure for the UK-born, with OBR scenarios, HMRC tax by nationality and asylum spending kept separate.",
    priority: 110,
    searchText: "fiscal cost contribution immigration immigrants tax spending net fiscal effect dustmann frattini ippr migration watch home office obr hmrc asylum history estimates"
  },
  {
    href: "/compare/",
    title: "Compare",
    kind: "page",
    kicker: "Area comparison",
    description: "Compare demographic projections across multiple areas side-by-side.",
    priority: 111,
    searchText: "compare areas side by side demographic projections"
  },
  {
    href: "/releases/",
    title: "Releases",
    kind: "page",
    kicker: "Update diary",
    description: "Release log tracking data updates and model improvements.",
    priority: 110,
    searchText: "releases update diary freshness chronology"
  },
  {
    href: "/sources/",
    title: "Sources",
    kind: "page",
    kicker: "Source ledger",
    description: "Data sources: Census, ONS, DfE, NHS Digital.",
    priority: 108,
    searchText: "sources ons census dfe nhs data"
  },
  {
    href: "/methodology/",
    title: "Methodology",
    kind: "page",
    kicker: "Model methodology",
    description: "Hamilton-Perry CCR model, validation, limitations.",
    priority: 109,
    searchText: "methodology hamilton perry model validation census ccr"
  },
  {
    href: "/constituencies/",
    title: "Constituencies",
    kind: "page",
    kicker: "Westminster seats",
    description: `Per-constituency demographic and political profile for ${formatPconCount("UK seats")}.`,
    priority: 115,
    searchText: "constituencies westminster parliamentary seats mp ge2024 election"
  },
  {
    href: "/findings/",
    title: "Research",
    kind: "page",
    kicker: "Research findings",
    description: "Research notes on demographic change, ethnic composition, and service demand.",
    priority: 114,
    searchText: "findings research notes investigations demographic change"
  },
  {
    href: "/housing/",
    title: "Housing pressure",
    kind: "page",
    kicker: "Housing demand",
    description: "Social rent change and housing pressure by local authority.",
    priority: 107,
    searchText: "housing pressure social rent demand allocation"
  },
  {
    href: "/schools/",
    title: "Schools",
    kind: "page",
    kicker: "School demand",
    description: "Pupil ethnic composition and school demand by local authority.",
    priority: 107,
    searchText: "schools pupils ethnic composition demand dfe primary secondary"
  },
  {
    href: "/pressure/",
    title: "Demographic change and service exposure",
    kind: "page",
    kicker: "Exposure index",
    description: "Composite exposure score from ethnic change, asylum support, school, language and foreign-born components, with the full formula.",
    priority: 106,
    searchText: "exposure pressure service demand index composite methodology formula asylum eal language"
  },
  {
    href: "/your-area/",
    title: "Your area",
    kind: "page",
    kicker: "Postcode lookup",
    description: "Look up your local authority and constituency from a UK postcode.",
    priority: 113,
    searchText: "your area postcode lookup local authority constituency"
  },
  {
    href: "/glossary/",
    title: "Glossary",
    kind: "page",
    kicker: "Term definitions",
    description: "Definitions of model terms, indicators, and demographic categories.",
    priority: 101,
    searchText: "glossary definitions terms indicators demographic categories"
  },
  {
    href: "/accessibility/",
    title: "Accessibility",
    kind: "page",
    kicker: "Accessibility statement",
    description: "Accessibility statement for the UK Demographics site.",
    priority: 90,
    searchText: "accessibility statement wcag standards"
  },
  {
    href: "/privacy/",
    title: "Privacy Policy",
    kind: "page",
    kicker: "Privacy policy",
    description: "Privacy policy and data handling for the UK Demographics site.",
    priority: 90,
    searchText: "privacy policy data handling gdpr"
  },
  {
    href: "/terms/",
    title: "Terms of Use",
    kind: "page",
    kicker: "Terms of use",
    description: "Terms of use for the UK Demographics site and data.",
    priority: 90,
    searchText: "terms of use legal licence"
  }
];

export function getPublicSearchEntries(): SiteSearchEntry[] {
  const countyEntries: SiteSearchEntry[] = publicCounties.map(c=>({href:countyPath(c.name),title:`${c.name} county council area`,kind:'region',kicker:'County',description:'Population estimates and census ethnic groups, with district maps and source reconciliation.',priority:112,searchText:`${c.name} county population census districts`.toLowerCase()}));
  const placeEntries = getPublicPlaceAreas().map((area) => {
    const ep = getEthnicProjection(area.areaCode);
    const wbiNow = (ep?.current?.census_groups ?? ep?.current?.groups)?.white_british ?? area.wbiPct2021 ?? null;
    const wbi2051 = ep?.projections?.["2051"]?.white_british ?? null;
    return {
      href: `/places/${slugifyAreaName(area.areaName)}/`,
      title: area.areaName,
      kind: "place" as const,
      kicker: `${area.regionName} | ${area.countryName}`,
      description: `Population ${(area.population ?? 0).toLocaleString()}, WBI ${wbiNow?.toFixed(1) ?? "?"}% (2021)`,
      priority: 99,
      areaCode: area.areaCode,
      areaName: area.areaName,
      regionName: area.regionName,
      population: area.population,
      wbiPct2021: area.wbiPct2021,
      wbiNow,
      wbi2051,
      searchText: [
        area.areaName,
        area.areaCode,
        area.regionName,
        area.countryName,
        "place",
        "local authority",
        "demographic",
        "projections"
      ]
        .join(" ")
        .toLowerCase()
    };
  });

  const regionEntries = getPublicPlaceRegions().map((region) => ({
    href: buildPublicPlaceRegionPath(region.regionName),
    title: region.regionName,
    kind: "region" as const,
    kicker: `${region.countryName} region`,
    description: `${region.publicPlaceCount} local authorities in ${region.regionName}.`,
    priority: 112,
    searchText: [
      region.regionName,
      region.countryName,
      "region",
      "regional"
    ]
      .join(" ")
      .toLowerCase()
  }));

  const kindOrder: Record<SiteSearchEntry["kind"], number> = { page: 0, region: 1, place: 2 };

  return [...STATIC_PAGE_ENTRIES, ...countyEntries, ...regionEntries, ...placeEntries].sort((left, right) => {
    if (left.kind !== right.kind) {
      return kindOrder[left.kind] - kindOrder[right.kind];
    }
    return right.priority - left.priority || left.title.localeCompare(right.title);
  });
}
