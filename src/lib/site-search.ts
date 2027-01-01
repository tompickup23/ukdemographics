/**
 * The site search index, /search-index.json (audit of 14 December 2026, D2 and D3).
 *
 * Every entry comes from the list the pages themselves are built from, so a new page of
 * a kind already here is indexed without an edit: councils from getPublicPlaceAreas(),
 * regions and county council areas from change-areas.ts, combined authorities,
 * ceremonial counties, metropolitan counties and police force areas from grouped-areas.ts, the four UK pyramid pages from
 * age-pyramid.ts, the Scottish and Northern Irish councils from uk-councils.ts, constituencies from pcon-data.ts and findings from the collection the
 * route passes in. A council's pyramid and population change pages, and a region's or
 * county's population change page, are held under the area as sub pages rather than as
 * entries of their own; the search shows them as links under the area, and as results of
 * their own when the query names them ("burnley pyramid"). tests/search-index.test.ts
 * fails on any indexable path this index does not reach, and
 * scripts/check/search-index-coverage.mjs does the same against the built sitemap.
 *
 * Each area carries one population figure, read through the module its own page leads
 * with: placeEstimate() for a council (the place page lead), coveredSeries() for a region,
 * county or grouped area (the sum of its councils, as the region pages show it), the
 * UK pyramid's latest year for the four UK pages, and the ONS constituency estimate for
 * a constituency where the page shows one. No Census 2021 count and no ethnic group share
 * is indexed.
 */
import rawRegistry from "../data/lookups/area-registry.json";
import { countyPath } from "./counties";
import { changeCounties, changeRegions } from "./change-areas";
import { CEREMONIAL_INDEX_PATH, COMBINED_INDEX_PATH, METRO_INDEX_PATH, POLICE_INDEX_PATH, ceremonialEntries, groupedAreas, setEntries } from "./grouped-areas";
import { pyramidFor, summarise, UK_PYRAMID_CODES, UK_PYRAMID_SOURCE, ukPyramidName, ukPyramidPath } from "./age-pyramid";
import { getAllPcons } from "./pcon-data";
import { NI_POPULATION_LABEL, NI_POPULATION_SOURCE_LINE, getNiPcons } from "./ni-pcon";
import { getPconPopulation, PCON_POPULATION_LABEL, PCON_POPULATION_PUBLISHED_DAY, PCON_POPULATION_SOURCE } from "./pcon-population";
import { coveredSeries, MYE_LATEST_YEAR, MYE_SOURCE_LINE, placeEstimate } from "./population-headline";
import { plainPlaceName, schemaAlternateNames } from "./place-names";
import { buildPlacePath, getPublicPlaceAreas } from "./site";
import { UK_COUNCIL_TOTAL_SOURCE_LINE, ukCouncils } from "./uk-councils";
import { hasPubChange, pubChangeCountryCodes, pubChangeFor } from "./publisher-change";
import { BIRTHS_HUB_PATH, NINO_HUB_PATH, TENURE_HUB_PATH } from "./dataset-hub-paths";
import { CHANGE_LIST_PATH, DENSITY_LIST_PATH, LIFE_EXPECTANCY_LIST_PATH, MEDIAN_AGE_LIST_PATH, POPULATION_LIST_PATH } from "./council-list-paths";
import { nationProjections, nationView, populationSpan } from "./nation-projections";
import type { ProjectionFiles } from "./uk-projection-types";
import { LIVE_FILES, ukReleaseOn } from "./uk-projections";
import type { SearchEntry, SearchIndex, SearchSource, SearchSub } from "./search-match";

export const SEARCH_INDEX_PATH = "/search-index.json";

/** Type words, in the order that settles a tie between pages of the same name. */
export const SEARCH_TYPES: Record<string, string> = {
  council: "Council",
  county: "County council area",
  region: "Region",
  country: "Country",
  "combined-authority": "Combined authority",
  "combined-county-authority": "Combined county authority",
  "ceremonial-county": "Ceremonial county",
  "metropolitan-county": "Metropolitan county",
  "police-force-area": "Police force area",
  "uk-pyramid": "Population pyramid",
  "uk-change": "Population change",
  constituency: "Constituency",
  section: "Section",
  dashboard: "Dashboard",
  dataset: "Dataset",
  migration: "Migration",
  guide: "Method and sources",
  about: "About the site",
  finding: "Finding",
};

export const SEARCH_SUBS: Record<string, SearchSub> = {
  pyramid: { suffix: "population-pyramid/", label: "Population pyramid", keywords: ["pyramid", "pyramids", "age", "ages"] },
  change: { suffix: "population-change/", label: "Population change", keywords: ["change", "births", "deaths", "components"] },
};

/** Added to the types only when the UK release is on, so the index is unchanged before it. */
export const PROJECTION_TYPE = { "uk-projection": "Population projection" };

interface StaticPage { path: string; name: string; type: string; words?: string }

/**
 * Pages that are not areas or findings, with the name their own heading gives. Every
 * fixed path in the sitemap must be here: tests/search-index.test.ts lists any that is not.
 */
export const STATIC_PAGES: StaticPage[] = [
  { path: "/", name: "UK Demographics home", type: "section", words: "home overview" },
  { path: "/places/", name: "Council profiles", type: "section", words: "places local authorities councils a to z directory scotland northern ireland" },
  { path: "/places/counties/", name: "County council areas", type: "section", words: "counties county profiles" },
  { path: COMBINED_INDEX_PATH, name: "Combined authorities", type: "section", words: "combined county authorities mayoral" },
  { path: CEREMONIAL_INDEX_PATH, name: "Ceremonial counties", type: "section", words: "lieutenancy counties" },
  { path: METRO_INDEX_PATH, name: "Metropolitan counties", type: "section", words: "metropolitan counties met county" },
  { path: POLICE_INDEX_PATH, name: "Police force areas", type: "section", words: "police force areas forces" },
  { path: "/constituencies/", name: "Constituencies", type: "section", words: "westminster parliament seats mp election" },
  { path: "/findings/", name: "Findings", type: "section", words: "research articles analysis" },
  { path: "/population-pyramids/", name: "Population pyramids", type: "section", words: "age sex single year median age" },
  { path: "/population-pyramids/how-to-read/", name: "How to read a population pyramid", type: "guide", words: "pyramid explained guide school gcse geography students teachers lesson cohort bulge" },
  { path: "/population-change/", name: "Population change", type: "section", words: "births deaths migration components" },
  { path: "/national/", name: "National picture", type: "dashboard", words: "england wales uk national insurance numbers births" },
  { path: "/regional/", name: "Regions", type: "dashboard", words: "regional english regions wales" },
  { path: "/maps/", name: "Maps", type: "dashboard", words: "map population change census" },
  { path: "/compare/", name: "Compare councils", type: "dashboard", words: "compare side by side" },
  { path: "/your-area/", name: "Your area: postcode lookup", type: "dashboard", words: "postcode lookup local authority constituency" },
  { path: "/pressure/", name: "Service pressure", type: "dashboard", words: "exposure index services" },
  { path: "/schools/", name: "Schools", type: "dashboard", words: "pupils school census dfe" },
  { path: "/housing/", name: "Housing", type: "dashboard", words: "social housing rent demand" },
  { path: TENURE_HUB_PATH, name: "Housing tenure by ethnic group", type: "dataset", words: "home ownership renting census rm134" },
  { path: BIRTHS_HUB_PATH, name: "Births by mother's country of birth", type: "dataset", words: "births mothers born outside uk table 6a" },
  { path: NINO_HUB_PATH, name: "National Insurance number registrations to overseas nationals", type: "dataset", words: "nino national insurance numbers nationality dwp stat-xplore overseas workers" },
  { path: POPULATION_LIST_PATH, name: "Population by local authority", type: "dataset", words: "every council population mid-year estimate mye4 list table" },
  { path: CHANGE_LIST_PATH, name: "Population change by local authority", type: "dataset", words: "every council growth change since 2011 list table" },
  { path: DENSITY_LIST_PATH, name: "Population density by local authority", type: "dataset", words: "every council people per square kilometre land area mye5 list table" },
  { path: MEDIAN_AGE_LIST_PATH, name: "Median age by local authority", type: "dataset", words: "every council median age mye6 list table" },
  { path: LIFE_EXPECTANCY_LIST_PATH, name: "Life expectancy by local authority", type: "dataset", words: "every council life expectancy at birth at 65 male female health list table" },
  { path: "/migration/", name: "Net migration", type: "migration", words: "immigration emigration ltim revisions" },
  { path: "/migration/arrivals-and-departures/", name: "Arrivals and departures", type: "migration", words: "immigration emigration visa universal credit" },
  { path: "/migration/by-region/", name: "International migration by region", type: "migration", words: "moves in out regions counties" },
  { path: "/migration/money-sent-abroad/", name: "Money sent abroad", type: "migration", words: "remittances transfers" },
  { path: "/migration/state-pension-paid-abroad/", name: "State Pension paid abroad", type: "migration", words: "pensions overseas frozen" },
  { path: "/migration/fiscal-estimates/", name: "What immigration costs or contributes: UK estimates", type: "migration", words: "fiscal tax spending" },
  { path: "/data/", name: "Data downloads", type: "guide", words: "download csv files spreadsheet" },
  { path: "/methodology/", name: "Methodology", type: "guide", words: "projection model method hamilton perry" },
  { path: "/sources/", name: "Sources", type: "guide", words: "ons census dwp dfe" },
  { path: "/releases/", name: "Releases", type: "guide", words: "updates changes corrections" },
  { path: "/glossary/", name: "Glossary", type: "guide", words: "terms definitions" },
  { path: "/about/", name: "About", type: "about", words: "about project" },
  { path: "/accessibility/", name: "Accessibility statement", type: "about" },
  { path: "/privacy/", name: "Privacy", type: "about", words: "privacy policy cookies" },
  { path: "/terms/", name: "Terms", type: "about", words: "terms of use licence" },
];

/** Shown before anything is typed, in this order. */
export const START_PATHS = ["/places/", "/constituencies/", "/population-pyramids/", "/population-change/", "/migration/", "/findings/", "/data/", "/methodology/"];

export interface FindingInput { path: string; title: string; category: string }

const CATEGORY_WORDS: Record<string, string> = { "social-care": "Social care", send: "SEND" };
const categoryWords = (c: string) => CATEGORY_WORDS[c] ?? c[0].toUpperCase() + c.slice(1);

/** The registry codes that stand for a site code: Barnsley and Sheffield since their April 2026 codes. */
function codeAliases(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const c of Object.values((rawRegistry as unknown as { councils: Record<string, { code: string; siteCode?: string }> }).councils)) {
    if (c.siteCode && c.siteCode !== c.code) out.set(c.siteCode, [...(out.get(c.siteCode) ?? []), c.code]);
  }
  return out;
}

/** The population of an area larger than a council, as the sum of its councils' latest estimates. */
function summed(members: string[]): [number, string] {
  const s = coveredSeries(members);
  if (s.latest.year !== MYE_LATEST_YEAR) throw new Error(`site-search: summed series ends at mid-${s.latest.year}`);
  return [s.latest.population, "mye-sum"];
}

export function searchSources(files: ProjectionFiles = LIVE_FILES): Record<string, SearchSource> {
  const sources: Record<string, SearchSource> = {
    mye: { label: `mid-${MYE_LATEST_YEAR}`, publisher: "ONS", line: `Councils: ${MYE_SOURCE_LINE}.` },
    "mye-sum": {
      label: `mid-${MYE_LATEST_YEAR}`,
      publisher: "ONS",
      line: `Regions, counties and other groups of councils: the sum of their councils' figures in the ${MYE_SOURCE_LINE}.`,
    },
  };
  const ukYears = pyramidFor(UK_PYRAMID_CODES[0])!.years;
  sources.uk = { label: `mid-${ukYears[ukYears.length - 1]}`, publisher: "ONS", line: `The UK and its countries: ${UK_PYRAMID_SOURCE.line}.` };
  sources["uk-council"] = { label: `mid-${ukYears[ukYears.length - 1]}`, publisher: "ONS", line: `Councils in Scotland and Northern Ireland: ${UK_COUNCIL_TOTAL_SOURCE_LINE}.` };
  if (PCON_POPULATION_SOURCE && PCON_POPULATION_LABEL) {
    const s = PCON_POPULATION_SOURCE;
    sources.pcon = {
      label: PCON_POPULATION_LABEL,
      publisher: "ONS",
      line: `Constituencies in England and Wales: ${s.publisher}, ${s.title}, dataset ${s.datasetReference} on Nomis${PCON_POPULATION_PUBLISHED_DAY ? `, published ${PCON_POPULATION_PUBLISHED_DAY}` : ""}. ONS publishes no constituency estimate for Scotland.`,
    };
  }
  sources["ni-pcon"] = {
    label: NI_POPULATION_LABEL,
    publisher: "NISRA",
    line: `Constituencies in Northern Ireland: ${NI_POPULATION_SOURCE_LINE}.`,
  };
  // The projection pages show ONS's projected total, never an ethnic group's share.
  const [projected] = nationProjections(files);
  if (projected) {
    const v = nationView(projected.code, files);
    sources["uk-projection"] = { label: `projected, mid-${populationSpan(v).last.year}`, publisher: "ONS", line: `Population of the UK and its nations, projected, ${populationSpan(v).last.year}: ${v.population.source}.` };
  }
  return sources;
}

export function buildSearchIndex(findings: readonly FindingInput[] = [], files: ProjectionFiles = LIVE_FILES): SearchIndex {
  const entries: SearchEntry[] = [];
  const add = (e: SearchEntry) => {
    entries.push(e);
    return e;
  };

  for (const page of STATIC_PAGES) add({ path: page.path, name: page.name, type: page.type, ...(page.words ? { words: page.words } : {}) });

  const aliases = codeAliases();
  const councilIndex = new Map<string, number>();
  for (const area of getPublicPlaceAreas()) {
    const plain = plainPlaceName(area.areaCode, area.areaName);
    const alt = [...new Set([...(plain !== area.areaName ? [area.areaName] : []), ...schemaAlternateNames(area.areaCode)])].filter((n) => n !== plain);
    const estimate = placeEstimate(area.areaCode);
    const codes = [area.areaCode, ...(aliases.get(area.areaCode) ?? [])];
    for (const code of codes) councilIndex.set(code, entries.length);
    add({
      path: buildPlacePath(area),
      name: plain,
      type: "council",
      where: area.regionName,
      ...(alt.length ? { alt } : {}),
      codes,
      sub: ["pyramid", "change"],
      ...(estimate ? { pop: [estimate.population, "mye"] as [number, string] } : {}),
    });
  }

  // Scottish and Northern Irish councils: a short page with population and age, and a
  // pyramid under it (src/lib/uk-councils.ts), and a population change page where this
  // site holds the publisher's own components (src/lib/publisher-change.ts).
  for (const c of ukCouncils()) {
    councilIndex.set(c.code, entries.length);
    const latest = c.series[c.series.length - 1];
    add({ path: c.path, name: c.name, type: "council", where: c.country, codes: [c.code], sub: hasPubChange(c.code) ? ["pyramid", "change"] : ["pyramid"], pop: [latest.population, "uk-council"] });
  }

  for (const r of changeRegions()) {
    const isCountry = r.name === "Wales";
    add({ path: r.placePath, name: r.name, type: isCountry ? "country" : "region", codes: [r.code], sub: ["change"], pop: summed(r.members) });
  }

  for (const c of changeCounties()) {
    if (c.placePath !== countyPath(c.name)) throw new Error(`site-search: ${c.name} county path differs`);
    add({ path: c.placePath, name: c.name, type: "county", codes: [c.code], sub: ["change"], pop: summed(c.members) });
  }

  for (const g of groupedAreas()) {
    const type = g.kind !== "combined-authority" ? g.kind : g.kindWords === "combined county authority" ? "combined-county-authority" : "combined-authority";
    const alt = [g.label, ...g.sameAs.map((s) => s.words.replace(/^the /, ""))];
    add({ path: g.path, name: g.name, type, where: "population change", alt, codes: [g.code], pop: summed(g.members) });
  }

  // A ceremonial county with no page of its own is found on the page that shows it.
  for (const c of ceremonialEntries()) {
    if (c.shownOn.how === "own") continue;
    const host = entries.find((e) => e.path === c.shownOn.path || (e.sub?.includes("change") && `${e.path}${SEARCH_SUBS.change.suffix}` === c.shownOn.path));
    if (!host) throw new Error(`site-search: no entry shows the ceremonial county of ${c.name} (${c.shownOn.path})`);
    host.alt = [...new Set([...(host.alt ?? []), `ceremonial county of ${c.name}`])];
    host.codes = [...(host.codes ?? []), c.code];
  }

  // Likewise a metropolitan county or police force area with no page of its own.
  for (const c of setEntries()) {
    if (c.shownOn.how === "own") continue;
    const host = entries.find((e) => e.path === c.shownOn.path || (e.sub?.includes("change") && `${e.path}${SEARCH_SUBS.change.suffix}` === c.shownOn.path));
    if (!host) throw new Error(`site-search: no entry shows ${c.words} (${c.shownOn.path})`);
    host.alt = [...new Set([...(host.alt ?? []), c.words.replace(/^the /, "")])];
    host.codes = [...(host.codes ?? []), c.code];
  }

  for (const code of UK_PYRAMID_CODES) {
    const p = pyramidFor(code)!;
    const latest = summarise(p, p.years[p.years.length - 1]);
    add({ path: ukPyramidPath(code), name: ukPyramidName(code)!, type: "uk-pyramid", codes: [code], pop: [latest.population, "uk"] });
  }

  // A country's population change page, from its own publisher.
  for (const code of pubChangeCountryCodes()) {
    const c = pubChangeFor(code);
    add({ path: c.path, name: c.name, type: "uk-change", codes: [code], pop: [c.values.end[c.values.end.length - 1], "uk"] });
  }

  // The projection pages of the UK, Great Britain, Scotland and Northern Ireland, once the
  // UK release is on (src/lib/nation-projections.ts).
  for (const n of nationProjections(files)) {
    const { last } = populationSpan(nationView(n.code, files));
    add({ path: n.path, name: n.name, type: "uk-projection", codes: [n.code], words: `projection projections projected forecast forecasts future ethnic group ${last.year}`, pop: [last.population, "uk-projection"] });
  }

  for (const pcon of getAllPcons()) {
    const population = getPconPopulation(pcon.code);
    const councils = [...new Set(pcon.constituentLas.map((l) => councilIndex.get(l.ladCode)).filter((i): i is number => i != null))];
    add({
      path: `/constituencies/${pcon.slug}/`,
      name: pcon.name,
      type: "constituency",
      where: pcon.country,
      codes: [pcon.code],
      ...(councils.length ? { councils } : {}),
      ...(population && PCON_POPULATION_LABEL ? { pop: [population.population, "pcon"] as [number, string] } : {}),
    });
  }

  // Northern Ireland's 18 seats, with NISRA's figure for the seat (src/lib/ni-pcon.ts).
  for (const pcon of getNiPcons()) {
    const councils = [...new Set(pcon.constituentLas.map((l) => councilIndex.get(l.ladCode)).filter((i): i is number => i != null))];
    add({
      path: `/constituencies/${pcon.slug}/`,
      name: pcon.name,
      type: "constituency",
      where: pcon.country,
      codes: [pcon.code],
      ...(councils.length ? { councils } : {}),
      pop: [pcon.population.population, "ni-pcon"],
    });
  }

  for (const f of findings) add({ path: f.path, name: f.title, type: "finding", where: categoryWords(f.category) });

  const seen = new Set<string>();
  for (const e of entries) {
    if (seen.has(e.path)) throw new Error(`site-search: ${e.path} is indexed twice`);
    seen.add(e.path);
  }
  for (const path of START_PATHS) if (!seen.has(path)) throw new Error(`site-search: start page ${path} is not indexed`);

  const types: Record<string, string> = { ...SEARCH_TYPES, ...(ukReleaseOn(files) ? PROJECTION_TYPE : {}) };
  for (const e of entries) if (!types[e.type]) throw new Error(`site-search: no words for type ${e.type}`);

  return { version: 2, types, sources: searchSources(files), subs: SEARCH_SUBS, start: START_PATHS, entries };
}

/** Every address the index reaches: entries and the pages under them. */
export function indexedPaths(index: SearchIndex): Set<string> {
  const out = new Set<string>();
  for (const e of index.entries) {
    out.add(e.path);
    for (const s of e.sub ?? []) out.add(`${e.path}${index.subs[s].suffix}`);
  }
  return out;
}
