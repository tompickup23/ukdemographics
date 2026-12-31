/**
 * The census ethnic group block of a Scottish or Northern Irish council page, in one shape
 * for both nations, so src/components/UkCouncilPage.astro draws one block. Each nation's
 * words, categories and sources come from its own file: src/lib/ni-ethnic-group.ts (NISRA,
 * Census 2021) and src/lib/scotland-ethnic-group.ts (National Records of Scotland, Census
 * 2022). The two sets of categories are different and nothing here sets them side by side.
 */
import { niEthnicBlock, niEthnicCsvRows } from "./ni-ethnic-group";
import { scotlandEthnicBlock, scotlandEthnicCsvRows } from "./scotland-ethnic-group";

export interface EthnicRow {
  /** Marks the row in the page: NISRA's category id, or the category's place in NRS's order. */
  id: string;
  label: string;
  count: number;
  share: number;
  nationShare: number;
  /** A total the publisher prints for the categories beneath it. */
  section?: boolean;
  /** One of the categories beneath a section total. */
  nested?: boolean;
}
export interface EthnicLink { text: string; href: string }

export interface EthnicBlock {
  /** Names the block's data attributes: "ni-ethnic", "scotland-ethnic". */
  key: string;
  year: string;
  intro: string;
  /** What follows "<council>: usual residents by ethnic group, Census <year>, " in the caption. */
  captionEnd: string;
  nationShareHeading: string;
  rows: EthnicRow[];
  /** How many of the rows are categories, leaving out section totals. */
  categoryCount: number;
  sumOfCategories: number;
  publishedTotalLabel: string;
  publishedTotal: number;
  /** Sum of the categories less the published total. */
  difference: number;
  /** How the shares are worked out. */
  shares: string;
  /** How the counts add up here, then the publisher's words and where they are. */
  noise: { text: string; quote: string; link: EthnicLink; after: string };
  /** Further notes: each its words, and where they are from if not the table. */
  notes: Array<{ id?: string; text: string; link?: EthnicLink; after?: string }>;
  /** The source line: each part's lead-in and its link. */
  sources: Array<{ lead: string; link: EthnicLink }>;
  /** For the page's citation, the note under it, and its structured data. */
  citeSources: readonly string[];
  csvNote: string;
  variableMeasured: string;
  basedOn: string[];
  /** The sentence in the page's opening on what it has from the census. */
  opening: string;
  /** "What this page does not have": the heading and the sentence on the nation's census. */
  notHere: { heading: string; text: string };
}

export interface EthnicCsvRow { measure: string; category: string; period: string; value: number; source_id: string; source_locator: string }

/** The block for one council; null where this site holds no census count for it. */
export const councilEthnicBlock = (code: string, councilName: string): EthnicBlock | null =>
  niEthnicBlock(code, councilName) ?? scotlandEthnicBlock(code, councilName);

/** The census rows of a council's /data/places/<slug>.csv. */
export const councilEthnicCsvRows = (code: string): EthnicCsvRow[] => [...niEthnicCsvRows(code), ...scotlandEthnicCsvRows(code)];

/** A share to one decimal place; a count that would round to 0.0% reads "under 0.1%". */
export { shareText } from "./ni-ethnic-group";
