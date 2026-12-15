/**
 * The CSV behind each constituency page (search plan action 8, 2 December
 * 2026). It holds only figures the page itself shows, at the precision the
 * page shows them, each row naming its source and that source's date:
 *
 *   the 2024 general election result (winner, winning share, majority over the
 *   runner up, valid votes cast and every party's share drawn in the bar);
 *   Personal Independence Payment claimants, where DWP publishes a count;
 *   each local authority's share of the constituency's postcodes, for the
 *   authorities the page links;
 *   for seats in England and Wales, the ONS mid-year population, median age and
 *   the three age band shares the page's "Population and age" section shows
 *   (register row R629). Scottish seats are not in that ONS release.
 *
 * The page's "Demographic snapshot, estimated" figures are left out on
 * purpose. They are the site's own weighted roll up of council figures, which
 * the page frames as indicative only; a bare CSV row would lose that framing,
 * so they stay on the page with their caveat and nowhere else.
 */
import rawPcon from "../data/live/pcon-dataset.json";
import rawPip from "../data/live/pip-pcon.json";
import { getGeneralElectionDate, getPipClaimantsForPcon, type PconEntry } from "./pcon-data";
import { getPublicPlaceAreas } from "./site";
import { PCON_POPULATION_REFERENCE_DATE, PCON_POPULATION_SOURCE, getPconPopulation } from "./pcon-population";

export const PCON_CSV_COLUMNS = [
  "area_code", "area_name", "measure", "category", "period", "value", "unit", "source", "source_date"
] as const;
export type PconCsvRow = Record<(typeof PCON_CSV_COLUMNS)[number], string | number>;

export const pconCsvPath = (slug: string) => `/data/constituencies/${slug}.csv`;

const pconFile = rawPcon as unknown as { source: string; generatedAt: string };
const pipFile = rawPip as unknown as { lastUpdated: string; latestMonth: string };

/** The date the constituency dataset was built: the date its general election and lookup rows were taken. */
export const pconDatasetBuilt = (): string => pconFile.generatedAt.slice(0, 10);

/** "Jan-26" as the PIP transform stores it, to "January 2026", the label on the page. */
export function pipMonthLabel(stored: string = pipFile.latestMonth): string | null {
  const m = String(stored ?? "").match(/^([A-Za-z]{3})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(`${m[1]} 1, 20${m[2]} UTC`);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

/**
 * Source names. Since 15 December 2026 the election rows are built from the House of
 * Commons Library candidate votes (pcon-dataset.json records it); UK Elections supplies
 * only the party labels.
 */
export const PCON_SOURCES = {
  election: "House of Commons Library, UK Parliament election results, general election of 4 July 2024, candidacies (candidate votes), with party labels from UK Elections (ukelections.co.uk)",
  pip: "DWP Stat-Xplore, PIP Monthly (Personal Independence Payment claimants by Westminster Parliamentary Constituency 2024)",
  lookup: "ONS Open Geography Portal, Westminster Parliamentary Constituency to local authority lookup",
  population: PCON_POPULATION_SOURCE
    ? `ONS, ${PCON_POPULATION_SOURCE.title} (Nomis dataset ${PCON_POPULATION_SOURCE.datasetReference})`
    : "ONS small area population estimates (Nomis dataset PESTOA2021)",
};

/** The sources a seat's CSV and citation draw on: the ONS population only where the seat has a figure. */
export function pconSourcesFor(code: string): string[] {
  return Object.entries(PCON_SOURCES)
    .filter(([key]) => key !== "population" || getPconPopulation(code) !== null)
    .map(([, source]) => source);
}

// getPublicPlaceAreas() reads the projections file from disk on each call; read it once.
let placeNames: Map<string, string> | null = null;
const placeNameByCode = () => (placeNames ??= new Map(getPublicPlaceAreas().map((a) => [a.areaCode, a.areaName])));

const pct1 = (fraction: number) => Number((fraction * 100).toFixed(1));

export function pconCsvRows(pcon: PconEntry): PconCsvRow[] {
  const base = { area_code: pcon.code, area_name: pcon.name };
  const geDate = getGeneralElectionDate() ?? "2024";
  const built = pconDatasetBuilt();
  const ge = pcon.ge2024;
  const election = (measure: string, category: string, value: string | number, unit: string): PconCsvRow =>
    ({ ...base, measure, category, period: geDate, value, unit, source: PCON_SOURCES.election, source_date: built });

  const rows: PconCsvRow[] = [];
  if (ge.winner) rows.push(election("general_election_winner", ge.winner, ge.winner, "party"));
  if (ge.winnerSharePct > 0) rows.push(election("general_election_winning_share", ge.winner ?? "", Number(ge.winnerSharePct.toFixed(1)), "percent"));
  if (ge.majorityPp != null) rows.push(election("general_election_majority", ge.runnerUp ? `over ${ge.runnerUp}` : "", Number(ge.majorityPp.toFixed(1)), "percentage points"));
  if (ge.totalVotes != null) rows.push(election("general_election_valid_votes", "all parties", ge.totalVotes, "votes"));
  // The bar on the page: candidates above 0.1% of the vote, largest first, as RaceBar
  // draws them. Each independent is its own "Independent" row with its own share.
  for (const r of ge.results.filter((x) => x.share > 0.001)) {
    rows.push(election("general_election_vote_share", r.party, pct1(r.share), "percent"));
  }

  const pip = getPipClaimantsForPcon(pcon.code);
  if (pip != null) {
    rows.push({ ...base, measure: "pip_claimants", category: "all claimants", period: pipMonthLabel() ?? pipFile.latestMonth, value: pip, unit: "people", source: PCON_SOURCES.pip, source_date: pipFile.lastUpdated });
  }

  const areas = placeNameByCode();
  const linked = pcon.constituentLas
    .filter((l) => areas.has(l.ladCode))
    .sort((a, b) => areas.get(a.ladCode)!.localeCompare(areas.get(b.ladCode)!));
  for (const l of linked) {
    rows.push({ ...base, measure: "postcode_share_by_local_authority", category: `${l.ladCode} ${areas.get(l.ladCode)}`, period: built, value: pct1(l.postcodeShare), unit: "percent of constituency postcodes", source: PCON_SOURCES.lookup, source_date: built });
  }

  // The ONS figures the page's "Population and age" section shows, at its precision.
  const population = getPconPopulation(pcon.code);
  if (population && PCON_POPULATION_SOURCE && PCON_POPULATION_REFERENCE_DATE) {
    const ons = (measure: string, category: string, value: number, unit: string): PconCsvRow =>
      ({ ...base, measure, category, period: PCON_POPULATION_REFERENCE_DATE!, value, unit, source: PCON_SOURCES.population, source_date: PCON_POPULATION_SOURCE!.published });
    rows.push(ons("population", "usual residents, all ages", population.population, "people"));
    rows.push(ons("median_age", "usual residents", Number(population.medianAge.toFixed(1)), "years"));
    for (const [band, label] of [["0-17", "aged 0 to 17"], ["18-64", "aged 18 to 64"], ["65+", "aged 65 and over"]] as const) {
      rows.push(ons("population_share_by_age", label, pct1(population.bands[band] / population.population), "percent of residents"));
    }
  }
  return rows;
}

/** The newest source date among the CSV's rows: the year the citation gives. */
export function pconCsvLatestDate(): string {
  return [pconDatasetBuilt(), pipFile.lastUpdated, PCON_POPULATION_SOURCE?.published ?? ""].sort().at(-1)!;
}
