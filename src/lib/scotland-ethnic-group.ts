/**
 * Scotland's Census 2022 count of usual residents by ethnic group, for the 32 council areas
 * (src/data/live/scotland-census-ethnic-group.json, built by
 * scripts/build/build-scotland-census-ethnic-group.mjs from National Records of Scotland
 * table UV201a).
 *
 * The categories are NRS's, with NRS's labels in NRS's order, and its five section totals.
 * They are not the England and Wales groups or NISRA's, so nothing here maps them to those
 * or compares the two. No list of councils is made or ordered by any of them.
 *
 * Counts are NRS's, unaltered. NRS adjusts cells and totals at random to protect people, so
 * a council's categories can miss its printed totals by a few people; the page shows both
 * and the difference. UV201a has no row for Scotland, so the Scotland shares are worked out
 * from the 32 councils added together, and the page says so.
 */
import raw from "../data/live/scotland-census-ethnic-group.json";
import type { EthnicBlock, EthnicCsvRow } from "./council-ethnic-group";

interface Area {
  name: string;
  counts: number[];
  lines: number[];
  publishedTotal: number;
  publishedTotalLine: number;
  sumOfCategories: number;
  difference: number;
  sectionDifferences: number[];
  sectionTotalsDifference: number;
}
interface HeldPage { title: string; url: string; read: string }
const data = raw as unknown as {
  publisher: string;
  title: string;
  censusDay: string;
  source: { table: string; label: string; downloaded: string; landing: string; fileName: string; fileSha256: string };
  report: HeldPage & { published: string };
  variable: HeldPage;
  definition: string;
  disclosure: string[];
  roma: string[];
  categories: Array<{ label: string; kind: "section" | "category"; section: string | null }>;
  scotland: { counts: number[]; sumOfCategories: number };
  areas: Record<string, Area>;
};

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const count = (n: number) => n.toLocaleString("en-GB");
const moreOrFewer = (d: number) => `${count(Math.abs(d))} ${d > 0 ? "more" : "fewer"}`;
const year = data.censusDay.slice(0, 4);
const s = data.source;
const sections = data.categories.filter((c) => c.kind === "section");
const categoryCount = data.categories.length - sections.length;

export const SCOTLAND_ETHNIC_SOURCE_ID = "nrs-uv201a";
/** "National Records of Scotland, Scotland's Census 2022, Ethnic group (21) by sex by age (20), table UV201a, downloaded 31 December 2026". */
export const SCOTLAND_ETHNIC_SOURCE_LINE = `${data.publisher}, ${data.title}, ${s.label}, table ${s.table}, downloaded ${day(s.downloaded)}`;
export const SCOTLAND_ETHNIC_TABLE = s.table;
export const SCOTLAND_ETHNIC_CITE_SOURCES: readonly string[] = [`${data.publisher}, ${data.title}: ${s.label}, table ${s.table} (downloaded ${day(s.downloaded)})`];
export const SCOTLAND_ETHNIC_CSV_NOTE = `The CSV holds ONS's population estimates (table MYEB3), the age bands and median age worked out from ONS's table MYEB1, and National Records of Scotland's Census ${year} counts (table ${s.table}), with a source column for each row`;

/** NRS's own caution about its Roma count. It goes wherever that count does: page, place CSV and sources.csv. */
const ROMA_LABEL = "White: Roma";
const romaCaution = `NRS says of its count of Roma: "${data.roma.join('" and "')}"`;

/** How a council's section totals compare with the categories beneath them, in words. */
function sectionWords(a: Area): string {
  const off = sections.flatMap((c, i) => (a.sectionDifferences[i] === 0 ? [] : [`the categories under "${c.label}" add up to ${moreOrFewer(a.sectionDifferences[i])} than it`]));
  if (off.length === 0) return "Each section total here equals the categories beneath it.";
  return `In this table ${off.join("; ")}.`;
}

/** The block for one Scottish council; null for any other. */
export function scotlandEthnicBlock(code: string, name: string): EthnicBlock | null {
  const a = data.areas[code];
  if (!a) return null;
  const sc = data.scotland;
  return {
    key: "scotland-ethnic",
    year,
    intro: `Usual residents of ${name} on ${day(data.censusDay)}, the day of the census, in the ${categoryCount} categories ${data.publisher} (NRS) uses, with its labels and in its order. Scotland's census was held a year after the one in the rest of the UK. The categories are NRS's and are not the ones used for England and Wales or for Northern Ireland on this site.`,
    captionEnd: "and the share in Scotland as a whole",
    nationShareHeading: "Scotland share",
    rows: data.categories.map((c, i) => ({
      id: String(i + 1),
      // Under a section total the section's name is not repeated.
      label: c.kind === "category" && c.section ? c.label.slice(c.section.length + 2) : c.label,
      count: a.counts[i],
      share: (a.counts[i] / a.sumOfCategories) * 100,
      nationShare: (sc.counts[i] / sc.sumOfCategories) * 100,
      section: c.kind === "section",
      nested: c.kind === "category" && c.section !== null,
    })),
    categoryCount,
    sumOfCategories: a.sumOfCategories,
    publishedTotalLabel: `All people, as published in table ${s.table}`,
    publishedTotal: a.publishedTotal,
    difference: a.difference,
    shares: `This site works out the shares from NRS's counts: each is the count divided by the sum of the ${categoryCount} categories, so before rounding those shares add up to 100%. Rows ending "Total" are NRS's own totals for the categories beneath them and are not added in. Table ${s.table} has no row for Scotland, so the Scotland shares come from the ${Object.keys(data.areas).length} council areas added together, whose categories sum to ${count(sc.sumOfCategories)}.`,
    noise: {
      text: `The counts are as NRS published them. ${a.difference === 0
        ? `Here the ${categoryCount} categories add up to the published total; for some councils they do not.`
        : `The ${categoryCount} categories add up to ${moreOrFewer(a.difference)} than the published total.`} ${sectionWords(a)} NRS says of the table:`,
      // Two sentences that are not next to each other in the footnotes, so two quotations.
      quote: data.disclosure.join('" and "'),
      link: { text: `table ${s.table}`, href: s.landing },
      after: `, footnotes, downloaded ${day(s.downloaded)}`,
    },
    notes: [
      { id: "roma", text: romaCaution, link: { text: "Ethnic group, Scotland's Census metadata", href: data.variable.url }, after: `, read ${day(data.variable.read)}` },
      { text: `NRS's definition: "${data.definition}"` },
    ],
    sources: [
      { lead: "Source: ", link: { text: SCOTLAND_ETHNIC_SOURCE_LINE, href: s.landing } },
      { lead: "Census day: ", link: { text: `National Records of Scotland, report on ethnic group, national identity, language and religion, published ${day(data.report.published)}`, href: data.report.url } },
    ],
    citeSources: SCOTLAND_ETHNIC_CITE_SOURCES,
    csvNote: SCOTLAND_ETHNIC_CSV_NOTE,
    variableMeasured: `Usual residents by ethnic group, Census ${year} (National Records of Scotland categories)`,
    basedOn: [s.landing],
    opening: `The Census ${year} count by ethnic group and the census total beside it are ${data.publisher}'s own. This page has no other census figure and no projection: see`,
    notHere: {
      heading: "Other Census topics and projections.",
      text: `Scotland's census was held in ${year}, a year later, and is published by ${data.publisher} in its own tables, and this page has only its count by ethnic group and its total of usual residents.`,
    },
  };
}

/** The rows this adds to a Scottish council's /data/places/<slug>.csv; none for any other council. */
export function scotlandEthnicCsvRows(code: string): EthnicCsvRow[] {
  const a = data.areas[code];
  if (!a) return [];
  const period = `Census ${year}`;
  const locator = (line: number) => `table=${s.table};Council Area 2019=${a.name};Sex=All people;Age=Total;file line=${line}`;
  return [
    { measure: "census_usual_residents", category: "all usual residents", period, value: a.publishedTotal, source_id: SCOTLAND_ETHNIC_SOURCE_ID, source_locator: locator(a.publishedTotalLine) },
    ...data.categories.map((c, i) => ({
      measure: c.kind === "section" ? "census_ethnic_group_section_total" : "census_ethnic_group",
      category: `${c.label} (NRS category)${c.label === ROMA_LABEL ? `. ${romaCaution}` : ""}`, period, value: a.counts[i], source_id: SCOTLAND_ETHNIC_SOURCE_ID, source_locator: locator(a.lines[i]),
    })),
  ];
}

/** The row for /data/sources.csv. */
export const SCOTLAND_ETHNIC_SOURCE_ROWS = [{
  id: SCOTLAND_ETHNIC_SOURCE_ID, publisher: data.publisher, title: `${data.title}: ${s.label}`, table: s.table, edition: `downloaded ${day(s.downloaded)}`,
  url: s.landing, file: s.fileName, sha256: s.fileSha256,
  note: `Usual residents of Scotland's 32 council areas by ethnic group on ${day(data.censusDay)}, in National Records of Scotland's own ${categoryCount} categories and ${sections.length} section totals, which are not the England and Wales or the Northern Ireland ones. Counts as published, all people of all ages. NRS adjusts cells and totals at random, so a council's categories can add up to a few more or fewer than its totals. The table has no row for Scotland. ${romaCaution} (${data.variable.title}, ${data.variable.url}, read ${day(data.variable.read)}). Used by the Scottish council pages and their place CSV files.`,
}];
