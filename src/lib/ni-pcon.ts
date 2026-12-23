/**
 * Northern Ireland's 18 Westminster constituencies (2024 boundaries, codes N05000001 to
 * N05000018), from src/data/live/ni-pcon-dataset.json, built by
 * scripts/build/build-ni-pcon-dataset.mjs (23 December 2026).
 *
 * Each page holds what a published source gives for the seat itself: the 2024 result
 * from the House of Commons Library candidate votes, with party names as that file
 * prints them; the sitting MP from the UK Parliament Members API; NISRA's mid-2024
 * population estimate for the seat, by single year of age and sex, with NISRA's own
 * median age; and the Northern Ireland districts the seat overlaps, by share of its
 * postcodes in the ONS Postcode Directory.
 *
 * Kept apart from Great Britain's 632 seats (pcon-dataset.json): there is no PIP count
 * (DWP's Stat-Xplore covers Great Britain; in Northern Ireland PIP is run by the
 * Department for Communities), no projection and no ethnic group figure, and no NISRA
 * figure is ever added to or set beside an ONS one as if they were one series.
 */
import rawNi from "../data/live/ni-pcon-dataset.json";
import rawPartyChanges from "../data/lookups/ni-mp-party-changes.json";
import type { PconCandidateResult, PconLa } from "./pcon-data";
import type { PconCsvRow } from "./pcon-downloads";
import { fitDescription } from "./meta-description";
import { formatDay } from "./section-dates";
import { DATA_LICENCE_URL, SITE_URL, buildAbsoluteUrl, type StructuredDataNode } from "./site";
import { ukCouncil } from "./uk-councils";

export interface NiCellLocator {
  table: string;
  index: number;
  [dimension: string]: string | number;
}

export interface NiPopulation {
  year: number;
  referenceDate: string;
  population: number;
  populationRounded: number;
  females: number;
  males: number;
  medianAge: number;
  bands: { "0-17": number; "18-64": number; "65+": number };
  locators: {
    population: NiCellLocator;
    populationRounded: NiCellLocator;
    females: NiCellLocator;
    males: NiCellLocator;
    medianAge: NiCellLocator;
    bands: string;
  };
}

export interface NiPconEntry {
  code: string;
  name: string;
  slug: string;
  country: "Northern Ireland";
  ge2024: {
    results: PconCandidateResult[];
    totalVotes: number;
    electorate: number;
    resultSummary: string;
    winner: string;
    winnerSharePct: number;
    runnerUp: string;
    runnerUpSharePct: number;
    majorityPp: number;
    majorityVotes: number;
    winnerMemberId: number | null;
  };
  constituentLas: (PconLa & { postcodeCount: number })[];
  population: NiPopulation;
}

interface NiTable { matrix: string; label: string; updated: string; url: string; sha256: string }
interface NiFile {
  sources: {
    election: { publisher: string; title: string; url: string; sha256: string };
    population: {
      publisher: string; title: string; published: string; landing: string;
      tables: Record<string, NiTable>; geography: string; precisionNote: string;
      newerEdition: { year: number; published: string; landing: string; read: string } | null;
    };
    lookup: { publisher: string; title: string; method: string; takenAt: string; file: string; sha256: string };
  };
  generatedAt: string;
  constituencyCount: number;
  northernIreland: NiPopulation;
  pcons: Record<string, NiPconEntry>;
}

const data = rawNi as unknown as NiFile;

export const NI_PCON_SOURCES = data.sources;
export const NI_PCON_BUILT = data.generatedAt;
export const NI_POPULATION = data.northernIreland;
export const NI_POPULATION_LABEL = `mid-${data.northernIreland.year}`;
export const NI_POPULATION_DAY = formatDay(data.northernIreland.referenceDate);
export const NI_POPULATION_PUBLISHED_DAY = formatDay(data.sources.population.published);
/** A later NISRA edition not yet on the data portal, which the page names. */
export const NI_NEWER_EDITION = data.sources.population.newerEdition;
/** NISRA's three tables, in the order the page cites them. */
export const NI_POPULATION_TABLES = Object.values(data.sources.population.tables);

/** The 18 seats, A to Z. */
export function getNiPcons(): NiPconEntry[] {
  return Object.values(data.pcons).sort((a, b) => a.name.localeCompare(b.name));
}

export const isNiPconCode = (code: string): boolean => code in data.pcons;

/** One decimal place, as every share on the constituency pages. */
export const sharePct1 = (part: number, whole: number): string => `${((part / whole) * 100).toFixed(1)}%`;

/** The districts a seat overlaps, A to Z, each with its page on this site. */
export function niConstituentDistricts(p: NiPconEntry) {
  return p.constituentLas
    .map((l) => ({ ...l, council: ukCouncil(l.ladCode) }))
    .sort((a, b) => a.council.name.localeCompare(b.council.name));
}

/** The source line for the results, in the words the GB pages use for the same file. */
export const NI_ELECTION_SOURCE = `${data.sources.election.publisher}, UK Parliament election results, general election of 4 July 2024, candidacies (candidate votes)`;
export const NI_POPULATION_SOURCE_LINE = `${data.sources.population.publisher}, ${data.sources.population.title}, tables ${NI_POPULATION_TABLES.map((t) => t.matrix).join(", ")}, published ${NI_POPULATION_PUBLISHED_DAY}`;
/** One NISRA table, as a CSV row's source. */
export const niPopulationSource = (table: string) =>
  `${data.sources.population.publisher}, ${data.sources.population.title}, table ${table}, published ${NI_POPULATION_PUBLISHED_DAY}`;
export const NI_LOOKUP_SOURCE = "ONS, ONS Postcode Directory: live postcodes by Westminster constituency (2024) and local authority district (2025)";

// ---------------------------------------------------------------------------
// Page words, structured data and CSV
// ---------------------------------------------------------------------------

export const niPconPath = (slug: string) => `/constituencies/${slug}/`;
export const niPconCsvPath = (slug: string) => `/data/constituencies/${slug}.csv`;
export const niPconTitle = (p: NiPconEntry) => `${p.name} population, age and MP`;

/** Answer first: NISRA's figure for the seat, then the result, then what else the page holds. */
export function niPconDescription(p: NiPconEntry, hasMp: boolean): string {
  return fitDescription([
    `${p.name} constituency had ${p.population.population.toLocaleString("en-GB")} residents at ${NI_POPULATION_LABEL}, NISRA estimate.`,
    `${p.ge2024.winner} won it at the 2024 general election with ${p.ge2024.winnerSharePct.toFixed(1)}% of the vote.`,
    hasMp ? "Also the sitting MP, age bands and the councils it covers." : "Also age bands and the councils it covers.",
  ]);
}

/** The sources a seat's CSV and citation draw on. */
export const NI_PCON_CITE_SOURCES = [NI_ELECTION_SOURCE, NI_POPULATION_SOURCE_LINE, NI_LOOKUP_SOURCE] as const;

/** The newest date among the CSV's sources: the year the citation gives. */
export const niPconCsvLatestDate = (): string => [NI_PCON_BUILT, data.sources.population.published].sort().at(-1)!;

export function niPconStructuredData(p: NiPconEntry, description: string): StructuredDataNode[] {
  const url = buildAbsoluteUrl(niPconPath(p.slug));
  const areaId = `${url}#area`;
  const datasetId = `${url}#dataset`;
  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Constituencies", item: buildAbsoluteUrl("/constituencies/") },
        { "@type": "ListItem", position: 3, name: p.name, item: url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "AdministrativeArea",
      "@id": areaId,
      name: `${p.name} (UK Parliament constituency)`,
      identifier: p.code,
      containedInPlace: { "@type": "Country", name: "Northern Ireland" },
      subjectOf: { "@id": datasetId },
    },
    {
      "@context": "https://schema.org",
      "@type": "Dataset",
      "@id": datasetId,
      name: `${p.name} constituency profile`,
      description,
      url,
      isAccessibleForFree: true,
      dateModified: niPconCsvLatestDate(),
      measurementTechnique: [
        "UK Parliament general election results, 2024",
        `NISRA mid-year population estimates for parliamentary constituencies, ${NI_POPULATION_LABEL}`,
      ],
      spatialCoverage: { "@id": areaId },
      citation: [
        { "@type": "WebPage", name: "UK Parliament election results", url: "https://electionresults.parliament.uk/" },
        { "@type": "WebPage", name: "UK Parliament Members API", url: "https://members-api.parliament.uk/" },
        { "@type": "Dataset", name: data.sources.population.title, url: data.sources.population.landing },
      ],
      creator: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@id": `${SITE_URL}/#organization` },
      keywords: ["constituency profile", "general election result", "population", "Northern Ireland", p.name],
      variableMeasured: ["Sitting MP", "General election vote shares", "Population by age (NISRA mid-year estimate)"],
      distribution: [{
        "@type": "DataDownload",
        name: `${p.name}: general election result, NISRA population and age, and council postcode shares`,
        encodingFormat: "text/csv",
        contentUrl: buildAbsoluteUrl(niPconCsvPath(p.slug)),
        license: DATA_LICENCE_URL,
        dateModified: niPconCsvLatestDate(),
      }],
    },
  ];
}

const pct1 = (fraction: number) => Number((fraction * 100).toFixed(1));

/** The CSV behind a Northern Ireland seat's page: only figures the page shows, at its precision, each with its source and date. */
export function niPconCsvRows(p: NiPconEntry): PconCsvRow[] {
  const base = { area_code: p.code, area_name: p.name };
  const ge = p.ge2024;
  const election = (measure: string, category: string, value: string | number, unit: string): PconCsvRow =>
    ({ ...base, measure, category, period: "2024-07-04", value, unit, source: NI_ELECTION_SOURCE, source_date: NI_PCON_BUILT });
  const rows: PconCsvRow[] = [
    election("general_election_winner", ge.winner, ge.winner, "party"),
    election("general_election_winning_share", ge.winner, Number(ge.winnerSharePct.toFixed(1)), "percent"),
    election("general_election_majority", `over ${ge.runnerUp}`, Number(ge.majorityPp.toFixed(1)), "percentage points"),
    election("general_election_valid_votes", "all parties", ge.totalVotes, "votes"),
  ];
  for (const r of ge.results.filter((x) => x.share > 0.001)) rows.push(election("general_election_vote_share", r.party, pct1(r.share), "percent"));
  for (const l of niConstituentDistricts(p)) {
    rows.push({ ...base, measure: "postcode_share_by_local_authority", category: `${l.ladCode} ${l.council.name}`, period: data.sources.lookup.takenAt.slice(0, 10), value: pct1(l.postcodeShare), unit: "percent of constituency postcodes", source: NI_LOOKUP_SOURCE, source_date: NI_PCON_BUILT });
  }
  const pop = p.population;
  const nisra = (measure: string, category: string, value: number, unit: string, table: string): PconCsvRow =>
    ({ ...base, measure, category, period: pop.referenceDate, value, unit, source: niPopulationSource(table), source_date: data.sources.population.published });
  rows.push(nisra("population", "usual residents, all ages", pop.population, "people", pop.locators.population.table));
  rows.push(nisra("median_age", "usual residents", pop.medianAge, "years", pop.locators.medianAge.table));
  for (const [band, label] of [["0-17", "aged 0 to 17"], ["18-64", "aged 18 to 64"], ["65+", "aged 65 and over"]] as const) {
    rows.push(nisra("population_share_by_age", label, pct1(pop.bands[band] / pop.population), "percent of residents", pop.locators.population.table));
  }
  return rows;
}

// ---------------------------------------------------------------------------
// The sitting MP's party against the 2024 result
// ---------------------------------------------------------------------------

/**
 * The MP list (mp-directory.json, written by scripts/fetch/fetch-mp-data.mjs) shortens
 * some party names; these are the names the House of Commons Library file prints for the
 * same parties, so the two can be compared.
 */
export const MP_PARTY_TO_COMMONS: Record<string, string> = {
  DUP: "Democratic Unionist Party",
  "Sinn Fein": "Sinn Féin",
  SDLP: "Social Democratic & Labour Party",
  Alliance: "Alliance",
  UUP: "Ulster Unionist Party",
  "Traditional Unionist Voice": "Traditional Unionist Voice",
  Independent: "Independent",
};

export interface NiPartyChange {
  code: string; constituency: string; memberId: number; mpName: string;
  wonFor: string; nowListedAs: string; since: string; source: string; read: string;
}
export const NI_PARTY_CHANGES = (rawPartyChanges as { changes: NiPartyChange[] }).changes;

/** A recorded change of party for the seat's MP since 2024, if the MP list shows one. */
export function niPartyChange(p: NiPconEntry, mp: { memberId: number; party: string } | null): NiPartyChange | null {
  if (!mp || mp.memberId !== p.ge2024.winnerMemberId) return null;
  if (MP_PARTY_TO_COMMONS[mp.party] === p.ge2024.winner) return null;
  const change = NI_PARTY_CHANGES.find((c) => c.code === p.code && c.memberId === mp.memberId && c.nowListedAs === MP_PARTY_TO_COMMONS[mp.party]);
  if (!change) throw new Error(`${p.name}: ${mp.party} MP for a seat won by ${p.ge2024.winner}, and no change is recorded in ni-mp-party-changes.json`);
  return change;
}
