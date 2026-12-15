/**
 * Where moves within the UK into each council in England and Wales come from, and where
 * moves out go (14 December 2026). Read from src/data/live/internal-migration.json,
 * built by scripts/build/build-internal-migration.mjs from ONS, Internal migration in
 * England and Wales, tables T1 and T2 of each year (the second is a square matrix of moves
 * between councils, Scotland and Northern Ireland).
 *
 * Nothing here is a new figure. The area rows are sums of ONS's rounded matrix cells; the
 * totals are ONS's own. No list of areas is ordered by a value: the areas go in the order
 * of ONS's own region table, the named councils A to Z.
 */
import raw from "../data/live/internal-migration.json";
import { changeFor, changeOnsName, changePath } from "./population-change";
import { withArticle } from "./place-comparisons";
import { slugifyAreaName } from "./site";
import { getCouncil } from "./areas/registry";

interface RawArea {
  name: string;
  in: number[];
  out: number[];
  groupsIn: number[][];
  groupsOut: number[][];
  latestIn: number[];
}
interface RawFile {
  source: {
    publisher: string;
    dataset: string;
    title: string;
    tables: string;
    published: string;
    release: string;
    geography: string;
    licence: string;
    licenceUrl: string;
    landing: string;
    editions: Array<{ file: string; years: number[]; published: string | null; sha256: string; sourceUrl: string }>;
  };
  quotes: { definition: string; excludes: string; methods: string; crossBorder: string; matrix: string };
  years: number[];
  latestYear: number;
  groups: Array<{ code: string; name: string }>;
  partners: string[];
  reconciliation: { rule: string; mergedCouncils: string[]; mergedGrossLimit: number; largestGaps: Record<string, number> };
  areas: Record<string, RawArea>;
}

const data = raw as unknown as RawFile;

export const MOVES_SOURCE = data.source;
export const MOVES_QUOTES = data.quotes;
export const MOVES_YEARS: readonly number[] = data.years;
export const MOVES_LATEST_YEAR = data.latestYear;
export const MOVES_GROUPS = data.groups;
export const MOVES_RECONCILIATION = data.reconciliation;
/** Named councils are listed when moves in and out together reach this many in the latest year. */
export const NAMED_THRESHOLD = 100;

export const MOVES_PUBLISHED_DAY = /(\d{1,2} [A-Z][a-z]+ \d{4})/.exec(data.source.published)?.[1] ?? "";
const latestTables = (y: number) => `tables IM${y}-T1 and IM${y}-T2`;
export const MOVES_SOURCE_LINE = `ONS, ${data.source.dataset}, year ending June ${data.latestYear}, ${latestTables(data.latestYear)}${MOVES_PUBLISHED_DAY ? `, published ${MOVES_PUBLISHED_DAY}` : ""}`;
export const MOVES_SOURCE_URL = data.source.editions.find((e) => e.years.includes(data.latestYear))!.sourceUrl;

export const movesCsvPath = (onsName: string) => `/data/internal-migration/${slugifyAreaName(onsName)}.csv`;
export const movesCodes = (): string[] => Object.keys(data.areas);
export const hasMoves = (code: string) => code in data.areas;

const SCOTLAND = "S92000003";
const NORTHERN_IRELAND = "N92000002";
const WALES = "W92000004";
const partnerIndex = new Map(data.partners.map((c, i) => [c, i]));

// Each council's own area (its English region, or Wales), from the area registry.
const homeGroups = new Map<string, { code: string; name: string }>();
for (const code of Object.keys(data.areas)) {
  const c = getCouncil(code);
  if (!c) throw new Error(`internal-migration: ${code} is not in the area registry`);
  const g = data.groups.find((x) => x.code === (c.country === WALES ? WALES : c.region));
  if (!g) throw new Error(`internal-migration: no area for ${code}`);
  homeGroups.set(code, g);
}

/** The area of the groups list a council is in: its English region, or Wales. */
export function homeGroup(code: string): { code: string; name: string } {
  const found = homeGroups.get(code);
  if (!found) throw new Error(`internal-migration: no council ${code}`);
  return found;
}

export interface MoveRow {
  code: string;
  label: string;
  movesIn: number;
  movesOut: number;
  net: number;
  own?: boolean;
  href?: string;
}

const yearIndex = (year: number) => {
  const i = data.years.indexOf(year);
  if (i < 0) throw new Error(`internal-migration: no year to mid-${year}`);
  return i;
};

/**
 * In minus out to four decimal places. Every year but one is whole numbers; ONS published
 * the year to mid-2015 of the back series (table IM2015-T1a) unrounded, to at most four
 * decimal places (Burnley 3,711.0016 in), so a plain subtraction would leave floating
 * point noise (-294.0005000000001) in the CSV. The page shows only the latest year.
 */
const netOf = (movesIn: number, movesOut: number) => Math.round((movesIn - movesOut) * 1e4) / 1e4;

/** ONS's own moves in and out for a council in one year (table T1). */
export function movesTotal(code: string, year = data.latestYear): MoveRow {
  const a = data.areas[code];
  const i = yearIndex(year);
  return { code, label: "All moves within the UK", movesIn: a.in[i], movesOut: a.out[i], net: netOf(a.in[i], a.out[i]) };
}

/** Moves in from and out to each English region, Wales, Scotland and Northern Ireland, in ONS's order. */
export function groupRows(code: string, year = data.latestYear): MoveRow[] {
  const a = data.areas[code];
  const i = yearIndex(year);
  const home = homeGroup(code);
  return data.groups.map((g, k) => {
    const own = g.code === home.code;
    return {
      code: g.code,
      label: own ? `Rest of ${withArticle(g.name)}` : g.name,
      movesIn: a.groupsIn[i][k],
      movesOut: a.groupsOut[i][k],
      net: a.groupsIn[i][k] - a.groupsOut[i][k],
      ...(own ? { own: true } : {})
    };
  });
}

/** Every council with any move to or from this one in the latest year, A to Z by the name the site uses. */
export function councilRows(code: string): MoveRow[] {
  const a = data.areas[code];
  const rows: MoveRow[] = [];
  for (const partner of data.partners) {
    if (partner === code || partner === SCOTLAND || partner === NORTHERN_IRELAND) continue;
    const movesIn = a.latestIn[partnerIndex.get(partner)!];
    const movesOut = data.areas[partner].latestIn[partnerIndex.get(code)!];
    if (movesIn === 0 && movesOut === 0) continue;
    const onsName = changeOnsName(partner)!;
    rows.push({ code: partner, label: changeFor(partner)!.name, movesIn, movesOut, net: movesIn - movesOut, href: changePath(onsName) });
  }
  return rows.sort((x, y) => x.label.localeCompare(y.label, "en-GB"));
}

/** The named councils (at least NAMED_THRESHOLD moves both ways), and the rest summed. */
export function namedCouncils(code: string): { named: MoveRow[]; rest: MoveRow; restCount: number } {
  const all = councilRows(code);
  const named = all.filter((r) => r.movesIn + r.movesOut >= NAMED_THRESHOLD);
  const others = all.filter((r) => r.movesIn + r.movesOut < NAMED_THRESHOLD);
  const movesIn = others.reduce((t, r) => t + r.movesIn, 0);
  const movesOut = others.reduce((t, r) => t + r.movesOut, 0);
  return {
    named,
    restCount: others.length,
    rest: { code: "", label: "Every other council in England and Wales", movesIn, movesOut, net: movesIn - movesOut }
  };
}

/**
 * How ONS's two tables differ for one council in one year: this file's moves in and out
 * (internal migration table T1) against table MYEB3 of the population estimates, which
 * the rest of the population change page shows. Zero for most councils; up to 1 from
 * rounding; a few moves both ways for councils formed by merging councils since 2011.
 */
export function movesGap(code: string, year = data.latestYear): { movesIn: number; movesOut: number; merged: boolean } {
  const c = changeFor(code)!;
  const i = c.years.indexOf(year) - 1;
  const t = movesTotal(code, year);
  return { movesIn: t.movesIn - c.internalIn[i], movesOut: t.movesOut - c.internalOut[i], merged: data.reconciliation.mergedCouncils.includes(code) };
}

const count = (n: number) => n.toLocaleString("en-GB");

/** The sentences that answer the section's question. Every number is read from the data. */
export function movesSentences(code: string): string[] {
  const name = changeFor(code)!.name;
  const y = data.latestYear;
  const t = movesTotal(code);
  const own = groupRows(code).find((r) => r.own)!;
  const home = homeGroup(code);
  const where = withArticle(home.name);
  const sn = groupRows(code).filter((r) => r.code === SCOTLAND || r.code === NORTHERN_IRELAND);
  const snIn = sn.reduce((s, r) => s + r.movesIn, 0);
  const snOut = sn.reduce((s, r) => s + r.movesOut, 0);
  return [
    `In the year to mid-${y} ONS counts ${count(t.movesIn)} moves into ${name} from elsewhere in the UK and ${count(t.movesOut)} moves out to elsewhere in the UK.`,
    `${count(own.movesIn)} of the moves in came from other councils in ${where}, and ${count(own.movesOut)} of the moves out went to them.`,
    `${count(snIn)} moves in came from Scotland and Northern Ireland, and ${count(snOut)} moves out went there.`
  ];
}


// ---------------------------------------------------------------------------
// CSV: every year by area, then every council partner in the latest year.
// ---------------------------------------------------------------------------
export const MOVES_CSV_COLUMNS = [
  "area_code", "area_name", "from_mid_year", "to_mid_year", "partner_code", "partner_name", "partner_kind",
  "moves_in", "moves_out", "net", "source_table"
] as const;

const tableFor = (year: number) => {
  const back = data.source.editions.find((e) => e.years.includes(year))!;
  const suffix = back.years.length > 1 ? "a" : "";
  return { t1: `IM${year}-T1${suffix}`, t2: `IM${year}-T2${suffix}` };
};

export function movesCsvRows(code: string): Array<Record<(typeof MOVES_CSV_COLUMNS)[number], string | number>> {
  const onsName = data.areas[code].name;
  const out: Array<Record<(typeof MOVES_CSV_COLUMNS)[number], string | number>> = [];
  const base = (year: number) => ({ area_code: code, area_name: onsName, from_mid_year: year - 1, to_mid_year: year });
  for (const year of data.years) {
    const t = tableFor(year);
    const total = movesTotal(code, year);
    out.push({ ...base(year), partner_code: "", partner_name: "All moves within the UK", partner_kind: "total", moves_in: total.movesIn, moves_out: total.movesOut, net: total.net, source_table: t.t1 });
    for (const r of groupRows(code, year)) {
      const kind = r.code === SCOTLAND || r.code === NORTHERN_IRELAND || r.code === WALES ? "country" : "region";
      out.push({ ...base(year), partner_code: r.code, partner_name: data.groups.find((g) => g.code === r.code)!.name, partner_kind: kind, moves_in: r.movesIn, moves_out: r.movesOut, net: r.net, source_table: `${t.t2}, summed` });
    }
  }
  const t = tableFor(data.latestYear);
  for (const r of councilRows(code)) {
    out.push({ ...base(data.latestYear), partner_code: r.code, partner_name: changeOnsName(r.code)!, partner_kind: "council", moves_in: r.movesIn, moves_out: r.movesOut, net: r.net, source_table: t.t2 });
  }
  return out;
}
