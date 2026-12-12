/**
 * Data for the dataset hubs (search plan of 2 December 2026, action 5): births by
 * mother's country of birth and tenure by ethnic group, every council on one page with
 * a CSV. Why the National Insurance number hub is held back: src/lib/dataset-hub-paths.ts.
 *
 * Every figure is read from the committed data files, never typed. The one worked
 * figure is a share, owned households divided by all households in a group, and the
 * tenure page names both inputs beside it. Councils are listed A to Z by name only:
 * nothing here orders areas by a value (tests/area-order.test.ts).
 */
import rawBirths from "../data/live/births-by-mother-cob.json";
import rawTenure from "../data/live/census-tenure-ethnic.json";
import rawProjections from "../data/live/ethnic-projections.json";
import rawSuccessors from "../data/lookups/lad22-to-lad23.json";
import { canonicalAreaCode } from "./area-codes";
import { slugifyAreaName } from "./site";

export * from "./dataset-hub-paths";

// ---------------------------------------------------------------------------
// Councils: the same set, names and addresses as the place pages.

export interface Council {
  code: string;
  name: string;
  href: string;
}

const projectionAreas = (rawProjections as unknown as { areas: Record<string, { areaName: string }> }).areas;

export const COUNCILS: Council[] = Object.entries(projectionAreas)
  .map(([code, a]) => ({ code, name: a.areaName, href: `/places/${slugifyAreaName(a.areaName)}/` }))
  .sort((a, b) => a.name.localeCompare(b.name));

/** Re-key a dataset on the codes the place pages use (Barnsley and Sheffield hold two). */
function canonicalMap<T>(areas: Record<string, T>): Map<string, T> {
  const out = new Map<string, T>();
  for (const [code, value] of Object.entries(areas)) out.set(canonicalAreaCode(code), value);
  return out;
}

const nf = new Intl.NumberFormat("en-GB");
export const fmt = (n: number) => nf.format(n);
const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** A share to one decimal place, as the place pages and the CSVs give it. */
export const share = (part: number, whole: number): number | null => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);

export interface HubSource {
  publisher: string;
  title: string;
  table: string;
  edition: string;
  /** ISO date of the edition: the release, or the extract where the source is a query tool. */
  dateIso: string;
  url: string;
}

/** "Publisher, title, table (edition)": the form every hub's source line and citation take. */
export const sourceLine = (s: HubSource) => `${s.publisher}, ${s.title}, ${s.table} (${s.edition})`;

// ---------------------------------------------------------------------------
// Births by mother's country of birth (ONS, Table 6a).

interface BirthsByRegion { EU: number; NewEU: number; RestOfEurope_nonEU: number; Africa: number; MiddleEastAndAsia: number; RestOfWorld: number }
export interface BirthsArea {
  areaName: string;
  geographyType: string;
  totalBirths: number;
  ukBornMother: number;
  nonUkBornMother: number;
  nonUkBornMotherPct: number;
  byMotherRegion: BirthsByRegion;
}
const births = rawBirths as unknown as { source: string; sourceUrl: string; lastUpdated: string; year: number; areas: Record<string, BirthsArea> };
const birthsByCode = canonicalMap(births.areas);

export const BIRTHS_YEAR: number = births.year;
export const BIRTHS_SOURCE: HubSource = {
  publisher: "Office for National Statistics",
  title: `Births in England and Wales: ${births.year}, Parents' country of birth`,
  table: "Table 6a, live births by country of birth of mother and area of usual residence",
  edition: `${births.year} edition, released ${longDate(births.lastUpdated)}`,
  dateIso: births.lastUpdated,
  url: births.sourceUrl,
};

export const ENGLAND_AND_WALES = "K04000001";
export const birthsEnglandAndWales = (): BirthsArea => births.areas[ENGLAND_AND_WALES];
/** ONS's headline row: England and Wales plus births to mothers living elsewhere. */
export const birthsAllRegistered = (): BirthsArea => births.areas["K04000001, J99000001"];

/** ONS publishes Cornwall and the Isles of Scilly as one row in Table 6a. */
export const BIRTHS_JOINT_KEY = "E06000052, E06000053";
export const BIRTHS_JOINT_CODES = ["E06000052", "E06000053"];
export const birthsJoint = (): BirthsArea => births.areas[BIRTHS_JOINT_KEY];

export interface BirthsRow extends Council { births: BirthsArea | null; joint: boolean }

export const birthsRows = (): BirthsRow[] =>
  COUNCILS.map((c) => ({ ...c, births: birthsByCode.get(c.code) ?? null, joint: BIRTHS_JOINT_CODES.includes(c.code) }));

/** One value per published row: every council with its own row, and Cornwall with the Isles of Scilly once. */
export const birthsChartValues = (): number[] => [
  ...birthsRows().filter((r) => r.births).map((r) => r.births!.nonUkBornMotherPct),
  birthsJoint().nonUkBornMotherPct,
];

export function birthsAnswer(): string[] {
  const ew = birthsEnglandAndWales();
  return [
    `This page counts live births registered in ${BIRTHS_YEAR} by the mother's local authority of usual residence and whether she was born in the UK.`,
    `Of the ${fmt(ew.totalBirths)} births registered in ${BIRTHS_YEAR} to mothers living in England and Wales, ${fmt(ew.nonUkBornMother)} were to mothers born outside the UK, ${ew.nonUkBornMotherPct}% as ONS publishes it (${BIRTHS_SOURCE.publisher}, ${BIRTHS_SOURCE.title}, Table 6a, released ${longDate(births.lastUpdated)}).`,
  ];
}

export const BIRTHS_CSV_COLUMNS = [
  "area_code", "area_name", "year", "all_births", "mother_born_in_uk", "mother_born_outside_uk", "mother_born_outside_uk_pct",
  "mother_born_eu", "mother_born_new_eu", "mother_born_rest_of_europe", "mother_born_africa", "mother_born_middle_east_and_asia", "mother_born_rest_of_world",
  "period", "source", "source_date",
] as const;

export function birthsCsvRows(): Array<Record<string, string | number>> {
  const src = sourceLine(BIRTHS_SOURCE);
  const row = (code: string, name: string, b: BirthsArea) => ({
    area_code: code, area_name: name, year: BIRTHS_YEAR, all_births: b.totalBirths, mother_born_in_uk: b.ukBornMother,
    mother_born_outside_uk: b.nonUkBornMother, mother_born_outside_uk_pct: b.nonUkBornMotherPct,
    mother_born_eu: b.byMotherRegion.EU, mother_born_new_eu: b.byMotherRegion.NewEU, mother_born_rest_of_europe: b.byMotherRegion.RestOfEurope_nonEU,
    mother_born_africa: b.byMotherRegion.Africa, mother_born_middle_east_and_asia: b.byMotherRegion.MiddleEastAndAsia, mother_born_rest_of_world: b.byMotherRegion.RestOfWorld,
    period: `Births registered in ${BIRTHS_YEAR}`, source: src, source_date: BIRTHS_SOURCE.dateIso,
  });
  const out = [row(ENGLAND_AND_WALES, "England and Wales", birthsEnglandAndWales())];
  for (const r of birthsRows()) if (r.births) out.push(row(r.code, r.name, r.births));
  out.push(row(BIRTHS_JOINT_CODES.join(" "), "Cornwall and Isles of Scilly (published together)", birthsJoint()));
  return out;
}

// ---------------------------------------------------------------------------
// Tenure by ethnic group (ONS Census 2021, RM134).

interface TenureCell {
  Total: number;
  Owned: number;
  "Owned: Owns outright": number;
  "Owned: Owns with a mortgage or loan or shared ownership": number;
  Rented: number;
  "Rented: Social rented": number;
  "Rented: Private rented or lives rent free": number;
  ownershipPct?: number;
}
interface TenureArea { areaName: string; byEthnic: Record<string, TenureCell> }
const tenure = rawTenure as unknown as { referenceDate: string; lastFetched: string; areas: Record<string, TenureArea> };
const tenureByCode = canonicalMap(tenure.areas);

export const TENURE_SOURCE: HubSource = {
  publisher: "Office for National Statistics",
  title: "Census 2021",
  table: "table RM134, Tenure by ethnic group, household reference persons",
  edition: `Census day 21 March 2021, retrieved ${longDate(tenure.lastFetched)}`,
  dateIso: tenure.lastFetched,
  url: "https://www.ons.gov.uk/datasets/RM134/editions/2021/versions",
};

/** The five high level Census 2021 groups, in the order ONS lists them, with short column labels. */
export const TENURE_GROUPS: Array<{ key: string; short: string }> = [
  { key: "Asian, Asian British or Asian Welsh", short: "Asian" },
  { key: "Black, Black British, Black Welsh, Caribbean or African", short: "Black" },
  { key: "Mixed or Multiple ethnic groups", short: "Mixed" },
  { key: "White", short: "White" },
  { key: "Other ethnic group", short: "Other" },
];
/** Every group in the file, for the CSV: the total, the five groups and the three White groups. */
export const TENURE_ALL_GROUPS = Object.keys(Object.values(tenure.areas)[0].byEthnic);

export interface TenureFigures { households: number; owned: number; ownedShare: number | null }
export const tenureFigures = (cell: TenureCell | undefined): TenureFigures | null =>
  cell ? { households: cell.Total, owned: cell.Owned, ownedShare: share(cell.Owned, cell.Total) } : null;

const successors = (rawSuccessors as unknown as { successors: Record<string, { successorName: string; predecessors: Array<{ code: string; name: string }> }> }).successors;

export interface TenureRow extends Council {
  area: TenureArea | null;
  /** For a council formed after Census day: the districts Census 2021 counted instead. */
  predecessors: Array<{ code: string; name: string }>;
}

export const tenureRows = (): TenureRow[] =>
  COUNCILS.map((c) => {
    const area = tenureByCode.get(c.code) ?? null;
    return { ...c, area, predecessors: area ? [] : successors[c.code]?.predecessors ?? [] };
  });

export const tenureCovered = () => tenureRows().filter((r) => r.area).length;

export function tenureAnswer(): string[] {
  return [
    `This page counts the households in each local authority by whether they own or rent their home and by the ethnic group of the household reference person, as Census 2021 recorded them on 21 March 2021.`,
    `It gives the published counts for ${tenureCovered()} councils from ${TENURE_SOURCE.publisher} table RM134, Tenure by ethnic group, and each share is owned households divided by all households in the group; this site holds the council rows of RM134, not its England and Wales row.`,
  ];
}

export const TENURE_CSV_COLUMNS = [
  "area_code", "area_name", "ethnic_group", "households", "owned", "owned_outright", "owned_with_mortgage_or_shared_ownership",
  "rented", "social_rented", "private_rented_or_rent_free", "owned_share_pct", "note", "period", "source", "source_date",
] as const;

export function tenureCsvRows(): Array<Record<string, string | number>> {
  const src = sourceLine(TENURE_SOURCE);
  const out: Array<Record<string, string | number>> = [];
  const push = (code: string, name: string, area: TenureArea, note: string) => {
    for (const g of TENURE_ALL_GROUPS) {
      const c = area.byEthnic[g];
      if (!c) continue;
      out.push({
        area_code: code, area_name: name, ethnic_group: g, households: c.Total, owned: c.Owned,
        owned_outright: c["Owned: Owns outright"], owned_with_mortgage_or_shared_ownership: c["Owned: Owns with a mortgage or loan or shared ownership"],
        rented: c.Rented, social_rented: c["Rented: Social rented"], private_rented_or_rent_free: c["Rented: Private rented or lives rent free"],
        owned_share_pct: share(c.Owned, c.Total) ?? "", note, period: "Census day, 21 March 2021", source: src, source_date: TENURE_SOURCE.dateIso,
      });
    }
  };
  for (const r of tenureRows()) {
    if (r.area) push(r.code, r.name, r.area, "");
    for (const p of r.predecessors) {
      const area = tenure.areas[p.code];
      if (area) push(p.code, p.name, area, `District in place on Census day; part of ${r.name} since 1 April 2023`);
    }
  }
  return out;
}
