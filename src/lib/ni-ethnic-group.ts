/**
 * Northern Ireland's Census 2021 count of usual residents by ethnic group, for the 11
 * local government districts (src/data/live/ni-census-ethnic-group.json, built by
 * scripts/build/build-ni-census-ethnic-group.mjs from NISRA tables C21005LGD, C21005NI
 * and C21001LGD).
 *
 * The categories are NISRA's, with NISRA's labels in NISRA's order. They are not the
 * England and Wales groups (one White group; Irish Traveller and Roma are listed apart
 * from it), so nothing here maps them to those groups or compares the two. No list of
 * districts is made or ordered by any of them.
 *
 * Counts are NISRA's, unaltered. NISRA adds noise to its tables, so a district's
 * categories can miss its published total by a few people; the page shows both and the
 * difference. For Northern Ireland the figures are NISRA's own row, never the sum of the
 * districts. Shares are worked out here, on the sum of the categories.
 */
import type { EthnicBlock } from "./council-ethnic-group";
import raw from "../data/live/ni-census-ethnic-group.json";

interface TableSource {
  table: string;
  label: string;
  /** The day the NISRA data portal says the table was last updated. */
  updated: string;
  landing: string;
  sourceUrl: string;
  fileName: string;
  fileSha256: string;
}
interface Area {
  name: string;
  counts: number[];
  cells: number[];
  sumOfCategories: number;
  publishedTotal: number;
  publishedTotalCell: number;
  difference: number;
}
const data = raw as unknown as {
  publisher: string;
  censusDay: string;
  sources: Record<"districts" | "northernIreland" | "districtTotals", TableSource>;
  definition: string;
  disclosure: { pageTitle: string; url: string; read: string; quote: string };
  categories: Array<{ id: string; label: string }>;
  northernIreland: { counts: number[]; sumOfCategories: number };
  areas: Record<string, Area>;
};

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const line = (s: TableSource) => `NISRA, Census 2021, ${s.label}, table ${s.table}, NISRA data portal, updated ${day(s.updated)}`;

export const NI_ETHNIC_SOURCES = data.sources;
/** "NISRA, Census 2021, Ethnic group, table C21005LGD, NISRA data portal, updated 8 October 2024". */
export const NI_ETHNIC_SOURCE_LINE = line(data.sources.districts);
export const NI_TOTAL_SOURCE_LINE = line(data.sources.districtTotals);
/** The census tables a district page shows, for its citation: publisher, title, table and date of each. */
export const NI_ETHNIC_CITE_SOURCES: readonly string[] = (() => {
  const { districts, northernIreland, districtTotals } = data.sources;
  const cite = (s: TableSource) => `${s.label}, table ${s.table} (updated ${day(s.updated)})`;
  return [`${data.publisher} (NISRA), Census 2021, NISRA data portal: ${[districts, northernIreland, districtTotals].map(cite).join("; ")}`];
})();
/** What a district's CSV holds, for the note under the citation. Table C21005NI is on the page and not in the CSV. */
export const NI_ETHNIC_CSV_NOTE = `The CSV holds ONS's population estimates (table MYEB3), the age bands and median age worked out from ONS's table MYEB1, and NISRA's Census 2021 counts (tables ${data.sources.districtTotals.table} and ${data.sources.districts.table}), with a source column for each row`;
export const NI_ETHNIC_DISCLOSURE = { ...data.disclosure, readDay: day(data.disclosure.read) };
export const NI_ETHNIC_SOURCE_ID = "nisra-c21005lgd";
export const NI_TOTAL_SOURCE_ID = "nisra-c21001lgd";

export interface NiEthnicGroup {
  year: string;
  censusDay: string;
  definition: string;
  rows: Array<{ id: string; label: string; count: number; share: number; niShare: number }>;
  sumOfCategories: number;
  /** Usual residents in table C21001LGD, a different table. */
  publishedTotal: number;
  /** Sum of the categories less the published total. */
  difference: number;
  /** The sum of the categories in NISRA's own Northern Ireland row, table C21005NI. */
  niSum: number;
}

/** The count for one Northern Irish district; null for any other council. */
export function niEthnicGroup(code: string): NiEthnicGroup | null {
  const a = data.areas[code];
  if (!a) return null;
  const ni = data.northernIreland;
  return {
    year: data.censusDay.slice(0, 4),
    censusDay: day(data.censusDay),
    definition: data.definition,
    rows: data.categories.map((c, i) => ({
      id: c.id,
      label: c.label,
      count: a.counts[i],
      share: (a.counts[i] / a.sumOfCategories) * 100,
      niShare: (ni.counts[i] / ni.sumOfCategories) * 100,
    })),
    sumOfCategories: a.sumOfCategories,
    publishedTotal: a.publishedTotal,
    difference: a.difference,
    niSum: ni.sumOfCategories,
  };
}

/** The block a district page draws (src/lib/council-ethnic-group.ts); null for any other council. */
export function niEthnicBlock(code: string, name: string): EthnicBlock | null {
  const g = niEthnicGroup(code);
  if (!g) return null;
  const count = (n: number) => n.toLocaleString("en-GB");
  const { districts, northernIreland, districtTotals } = data.sources;
  return {
    key: "ni-ethnic",
    year: g.year,
    intro: `Usual residents of ${name} on ${g.censusDay}, the day of the census, in the ${g.rows.length} categories the ${data.publisher} (NISRA) uses, with its labels and in its order. The categories are NISRA's and are not the ones used for England and Wales on this site.`,
    captionEnd: "and the share in Northern Ireland (NI) as a whole",
    nationShareHeading: "NI share",
    rows: g.rows.map((r) => ({ id: r.id, label: r.label, count: r.count, share: r.share, nationShare: r.niShare })),
    categoryCount: g.rows.length,
    sumOfCategories: g.sumOfCategories,
    publishedTotalLabel: `Usual residents, as published in table ${districtTotals.table}`,
    publishedTotal: g.publishedTotal,
    difference: g.difference,
    shares: `This site works out the shares from NISRA's counts: each is the count divided by the sum of the ${g.rows.length} categories, so before rounding they add up to 100%. For Northern Ireland that sum is ${count(g.niSum)}, from NISRA's own Northern Ireland table (${northernIreland.table}).`,
    noise: {
      text: `The counts are as NISRA published them. ${g.difference !== 0
        ? `The categories add up to ${count(Math.abs(g.difference))} ${g.difference > 0 ? "more" : "fewer"} than the total in table ${districtTotals.table}, a different table.`
        : `Here the categories add up to the total in table ${districtTotals.table}, a different table; for some districts they do not.`} NISRA says:`,
      quote: NI_ETHNIC_DISCLOSURE.quote,
      link: { text: NI_ETHNIC_DISCLOSURE.pageTitle, href: NI_ETHNIC_DISCLOSURE.url },
      after: `, read ${NI_ETHNIC_DISCLOSURE.readDay}`,
    },
    notes: [{ text: `NISRA's definition: "${g.definition}"` }],
    sources: [
      { lead: "Source: ", link: { text: NI_ETHNIC_SOURCE_LINE, href: districts.landing } },
      { lead: "Published total: ", link: { text: NI_TOTAL_SOURCE_LINE, href: districtTotals.landing } },
    ],
    citeSources: NI_ETHNIC_CITE_SOURCES,
    csvNote: NI_ETHNIC_CSV_NOTE,
    variableMeasured: "Usual residents by ethnic group, Census 2021 (NISRA categories)",
    basedOn: [districts.landing, districtTotals.landing],
    opening: "The Census 2021 count by ethnic group and the census total beside it are NISRA's own. This page has no other census figure and no projection: see",
    notHere: {
      heading: "Other Census topics and projections.",
      text: "Northern Ireland's Census 2021 is published by the Northern Ireland Statistics and Research Agency in its own tables, and this page has only its count by ethnic group and its total of usual residents.",
    },
  };
}

/** A share to one decimal place; a count that would round to 0.0% reads "under 0.1%". */
export const shareText = (share: number): string => (share > 0 && share < 0.05 ? "under 0.1%" : `${share.toFixed(1)}%`);

/** The rows this adds to a district's /data/places/<slug>.csv; none for any other council. */
export function niEthnicCsvRows(code: string): Array<{ measure: string; category: string; period: string; value: number; source_id: string; source_locator: string }> {
  const a = data.areas[code];
  if (!a) return [];
  const period = `Census ${data.censusDay.slice(0, 4)}`;
  return [
    {
      measure: "census_usual_residents", category: "all usual residents", period, value: a.publishedTotal,
      source_id: NI_TOTAL_SOURCE_ID, source_locator: `table=${data.sources.districtTotals.table};LGD2014=${code};value index=${a.publishedTotalCell}`,
    },
    ...data.categories.map((c, i) => ({
      measure: "census_ethnic_group", category: `${c.label} (NISRA category)`, period, value: a.counts[i],
      source_id: NI_ETHNIC_SOURCE_ID, source_locator: `table=${data.sources.districts.table};LGD2014=${code};ETHNIC_GROUP_INTERMEDIATE=${c.id};value index=${a.cells[i]}`,
    })),
  ];
}

const sourceRow = (id: string, s: TableSource, note: string) => ({
  id, publisher: data.publisher, title: `Census 2021: ${s.label}`, table: s.table, edition: `NISRA data portal, updated ${day(s.updated)}`,
  url: s.sourceUrl, file: s.fileName, sha256: s.fileSha256, note,
});

/** Rows for /data/sources.csv. */
export const NI_ETHNIC_SOURCE_ROWS = [
  sourceRow(NI_ETHNIC_SOURCE_ID, data.sources.districts, "Usual residents of Northern Ireland's 11 local government districts by ethnic group, in NISRA's own 13 categories, which are not the England and Wales ones. Counts as published. NISRA adds noise to its tables, so the categories of a district can add up to a few more or fewer than its total in table C21001LGD. Used by the district pages and their place CSV files."),
  sourceRow("nisra-c21005ni", data.sources.northernIreland, "The same categories for Northern Ireland as a whole, NISRA's own figures and not the sum of the districts. Used for the Northern Ireland shares on the district pages."),
  sourceRow(NI_TOTAL_SOURCE_ID, data.sources.districtTotals, "Usual residents of each of the 11 districts, all persons. Used by the district pages and their place CSV files."),
];
