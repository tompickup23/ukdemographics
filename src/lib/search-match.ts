/**
 * The site search matcher (audit of 14 December 2026, D2 and D3). Pure: no Node and no
 * DOM, so the browser script and the unit tests run the same code.
 *
 * A query matches a page by its names: the page's plain name, its other names (the
 * schema.org alternateName list from place-names.ts, ONS's own name, a ceremonial
 * county shown on that page) and its area codes. Accents, case, punctuation, "&"
 * against "and" and "St" against "Saint" are all folded away first. Results are ordered
 * by how well the name matches, then A to Z. No figure enters the order: the population
 * held on an entry is for display only (tests/search-match.test.ts holds this).
 */

/** One page, or one area with its pyramid and population change pages. */
export interface SearchEntry {
  /** The page's address. */
  path: string;
  /** Its plain name, as the page's own heading gives it. */
  name: string;
  /** A key into SearchIndex.types. */
  type: string;
  /** Words after the type: a region, a country, a finding's category. */
  where?: string;
  /** Other names that should find the page. */
  alt?: string[];
  /** Area codes, all aliases included. */
  codes?: string[];
  /** Words that find the page at the lower rank, after its names. */
  words?: string;
  /** Councils a constituency overlaps, as indexes into SearchIndex.entries. */
  councils?: number[];
  /** Pages under this one: keys into SearchIndex.subs. */
  sub?: string[];
  /** One current population figure: the count and a key into SearchIndex.sources. */
  pop?: [number, string];
}

export interface SearchSource {
  /** "mid-2025", shown beside the figure. */
  label: string;
  /** The publisher's short name, shown beside the figure. */
  publisher: string;
  /** The full source line: publisher, title, table and date. */
  line: string;
}

export interface SearchSub {
  /** The page's address under the area's: "population-pyramid/". */
  suffix: string;
  /** "Population pyramid". */
  label: string;
  /** Query words that bring this page up as a result of its own. */
  keywords: string[];
}

export interface SearchIndex {
  version: 2;
  /** Type key to the words shown: "council" to "Council". */
  types: Record<string, string>;
  sources: Record<string, SearchSource>;
  subs: Record<string, SearchSub>;
  /** Pages shown before anything is typed, in this order. */
  start: string[];
  entries: SearchEntry[];
}

/** Fold a name or a query to the form both are compared in. */
export function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((word) => (word === "saint" ? "st" : word))
    .join(" ");
}

export const words = (value: string): string[] => (value ? fold(value).split(" ").filter(Boolean) : []);

/** Match quality, best first. Zero is no match. */
export const QUALITY = {
  exact: 6,
  /** The query starts the name: "king" for Kingston upon Hull. */
  start: 5,
  /** Every query word starts a word of the name, in any order: "hull kingston". */
  wordStarts: 4,
  /** The same, against another name of the page. */
  altWordStarts: 3,
  /** Every query word starts a word of the name, the page's type, or a council it overlaps. */
  related: 2,
} as const;

function nameQuality(query: string, queryWords: string[], name: string): number {
  const folded = fold(name);
  if (!folded) return 0;
  if (folded === query) return QUALITY.exact;
  if (folded.startsWith(query)) return QUALITY.start;
  const nameWords = folded.split(" ");
  if (queryWords.every((q) => nameWords.some((w) => w.startsWith(q)))) return QUALITY.wordStarts;
  return 0;
}

export interface Prepared {
  entry: SearchEntry;
  name: string;
  alt: string[];
  /** Folded words of the type, the where line, the words and the overlapped councils. */
  related: string[];
}

/** Fold every entry once, when the index arrives. */
export function prepare(index: SearchIndex): Prepared[] {
  return index.entries.map((entry) => {
    const councilNames = (entry.councils ?? []).map((i) => index.entries[i]?.name ?? "");
    return {
      entry,
      name: entry.name,
      alt: [...(entry.alt ?? []), ...(entry.codes ?? [])],
      related: words([entry.name, index.types[entry.type] ?? "", entry.where ?? "", entry.words ?? "", ...councilNames].join(" ")),
    };
  });
}

export interface Hit {
  entry: SearchEntry;
  /** The page to link: the entry's own, or one of its sub pages when the query asks for it. */
  path: string;
  /** The sub page key when the hit is a sub page. */
  sub?: string;
  quality: number;
  /** The place of the entry's type in SearchIndex.types: a fixed order, never a figure. */
  rank: number;
  /** The name the result shows. */
  title: string;
}

function entryQuality(p: Prepared, query: string, queryWords: string[]): number {
  const own = nameQuality(query, queryWords, p.name);
  if (own) return own;
  let alt = 0;
  for (const name of p.alt) {
    const q = nameQuality(query, queryWords, name);
    if (q) alt = Math.max(alt, q === QUALITY.wordStarts ? QUALITY.altWordStarts : q - 1);
  }
  if (alt) return alt;
  if (queryWords.every((q) => p.related.some((w) => w.startsWith(q)))) return QUALITY.related;
  return 0;
}

/**
 * Best match first, then A to Z by the name shown. Where two pages share a name (Burnley
 * the council and Burnley the constituency) they go in the fixed order of the types in
 * SearchIndex.types, councils before constituencies; then by address.
 */
export function compareHits(a: Hit, b: Hit): number {
  return b.quality - a.quality || a.title.localeCompare(b.title, "en-GB") || a.rank - b.rank || a.path.localeCompare(b.path);
}

/**
 * Words people add to a place name that no name holds: "burnley population". Tried only
 * when the whole query finds nothing, so "Population pyramids" still finds its hub.
 */
export const FILLER = new Set(["population", "populations", "demographics", "demographic", "profile", "statistics", "stats", "data"]);

function quality(p: Prepared, queryWords: string[]): number {
  const full = entryQuality(p, queryWords.join(" "), queryWords);
  if (full) return full;
  const kept = queryWords.filter((w) => !FILLER.has(w));
  return kept.length && kept.length < queryWords.length ? entryQuality(p, kept.join(" "), kept) : 0;
}

/**
 * Every entry the query matches, best match first, then A to Z. A query that ends in a
 * sub page's word ("burnley pyramid", "lancashire population change") also matches that
 * page under each area whose name the rest of the query matches.
 */
export function search(index: SearchIndex, prepared: Prepared[], rawQuery: string): Hit[] {
  const query = fold(rawQuery);
  if (!query) return [];
  const queryWords = query.split(" ");
  const hits: Hit[] = [];
  const typeOrder = Object.keys(index.types);
  const rankOf = (type: string) => {
    const i = typeOrder.indexOf(type);
    return i < 0 ? typeOrder.length : i;
  };

  // A sub page is asked for when the query holds one of its keywords; the other words are the area.
  const asked: Array<{ key: string; rest: string[] }> = [];
  for (const [key, sub] of Object.entries(index.subs)) {
    const keys = new Set(sub.keywords.flatMap(words));
    const rest = queryWords.filter((w) => !keys.has(w) && !FILLER.has(w));
    if (rest.length > 0 && queryWords.some((w) => keys.has(w))) asked.push({ key, rest });
  }

  for (const p of prepared) {
    const q0 = quality(p, queryWords);
    if (q0) hits.push({ entry: p.entry, path: p.entry.path, quality: q0, rank: rankOf(p.entry.type), title: p.entry.name });
    for (const { key, rest } of asked) {
      if (!p.entry.sub?.includes(key)) continue;
      const q = entryQuality(p, rest.join(" "), rest);
      if (!q) continue;
      hits.push({
        entry: p.entry,
        path: `${p.entry.path}${index.subs[key].suffix}`,
        sub: key,
        // A sub page asked for by name ranks with an exact match of its area.
        quality: q + 1,
        rank: rankOf(p.entry.type),
        title: `${p.entry.name} ${index.subs[key].label.toLowerCase()}`,
      });
    }
  }
  return hits.sort(compareHits);
}

/** "100,946", as the pages print counts. */
export const formatCount = (n: number): string => n.toLocaleString("en-GB");

/** "Population 100,946, mid-2025 (ONS)". */
export function figureText(index: SearchIndex, entry: SearchEntry): string | null {
  if (!entry.pop) return null;
  const [value, key] = entry.pop;
  const source = index.sources[key];
  if (!source) return null;
  return `Population ${formatCount(value)}, ${source.label} (${source.publisher})`;
}

/** "Council, North West"; for a sub page, "Population pyramid, council, North West". */
export function typeText(index: SearchIndex, entry: SearchEntry, sub?: string): string {
  const own = index.types[entry.type] ?? "";
  // A sub page names its own kind first, then the kind of area it belongs to: "Population change, council, North West".
  const type = sub ? `${index.subs[sub].label}, ${own.toLowerCase()}` : own;
  return entry.where ? `${type}, ${entry.where}` : type;
}
