/**
 * Components of population change from each area's own publisher (December 2026):
 * Northern Ireland and its 11 local government districts from NISRA, and the United
 * Kingdom and Great Britain from ONS's table MYEB5, their only source. Scotland is not
 * here yet: NRS's robots.txt disallows the folder its workbooks are in, so they wait for a
 * browser download (docs/REFRESH.md).
 *
 * ONS's UK and Great Britain accounts miss the change in population by 100 in the years to
 * mid-2012, mid-2017 and mid-2020, because Scotland's migration figures in MYEB5 are whole
 * hundreds. Tom decided on 23 December 2026 that an account may be published where its gap
 * is within the publisher's stated rounding, with the gap shown as its own line so the
 * tables add up; the build refuses anything larger. The gap is worked out by the build
 * (`gap` on the area), never published as an ONS figure.
 *
 * The figures are read from src/data/live/population-change-publishers.json, built by
 * scripts/build/build-uk-components.mjs, which writes nothing unless (a) every account
 * adds up in every year, (b) every start and end population equals ONS's UK workbook,
 * which the short council pages and pyramids show, and (c) the districts sum to the
 * country row in every category that crosses the country's boundary.
 *
 * Each publisher's own categories are shown as published: NISRA splits migration into
 * moves within Northern Ireland, moves to and from the rest of the UK and moves to and
 * from the rest of the world, which are not ONS's categories for England and Wales, so
 * these pages carry no comparison with England and Wales.
 *
 * Both charts are SVG strings drawn at build time with the canvas of population-change.ts,
 * so the pages need no script. Every number in a sentence is read from the data.
 */
import raw from "../data/live/population-change-publishers.json";
import { CHANGE_INK, CHART_WIDTH, CHART_PAD, Canvas, headSize, niceStep, signed, wrapSvg, type Drawn } from "./population-change";
import { textWidth } from "./age-pyramid";
import { slugifyAreaName } from "./site";

type Series = number[];

export interface QuotedNote { number: number; text: string; sheet: string; cell: string }

interface RawPublisher {
  id: string;
  countryCode: string;
  councilPrefix: string;
  councils: number;
  source: {
    publisher: string;
    short: string;
    title: string;
    workbookTitle: string;
    sheet: string;
    fileName: string;
    fileSha256: string;
    sourceUrl: string;
    landing: string;
    licence: string;
    licenceUrl: string;
    published: string;
    publishedSentence: string;
    nextPublication: string;
    rounding: number;
    // NISRA only.
    methodologyUrl?: string;
    corrected?: string;
    correctionNotice?: string;
    notes?: { rounded: string; mayNotSum: string; precision: string };
    migrationNote?: string;
    // ONS only.
    release?: string;
    tableTitle?: string;
    consistentWith?: string;
    quotedNotes?: Record<"countryNotSum" | "internalMigration" | "comparing", QuotedNote>;
    roundedArea?: string;
    roundedSentence?: string;
  };
  categories: Array<{ key: string; label: string }>;
  account: { add: string[]; subtract: string[] };
  flows: Array<[string, string, string]>;
  notSummed: string[];
  countryTolerance: number;
  /** ONS only: the most an account may miss its change by, and only for this reason. */
  gapTolerance?: number;
  /** ONS only: the countries this publisher's rows are shown for. */
  countries?: string[];
}
interface RawArea {
  publisher: string;
  name: string;
  sourceName: string;
  kind: "country" | "council";
  values: Record<string, Series>;
  rows: Record<string, number[]>;
  /** ONS only: the cell of each figure. */
  cells?: Record<string, string[]>;
  /** ONS only: end minus start and the parts, worked out by the build. */
  gap?: Series;
}
interface GrossNet { code: string; name: string; to: number; flow: string; inMinusOut: number; net: number }
interface RawChecks {
  accounts: number; accountFailures: number; populations: number; populationFailures: number;
  countrySums: number; countrySumFailures: number;
  notSummed: Array<{ key: string; to: number; councils: number; country: number }>;
  grossNet: GrossNet[];
  gaps: Array<{ code: string; name: string; to: number; gap: number }>;
  unionCells?: number;
  unionFailures?: number;
}

const data = raw as unknown as {
  years: number[];
  toMidYears: number[];
  publishers: Record<string, RawPublisher>;
  checks: Record<string, RawChecks>;
  areas: Record<string, RawArea>;
};

export const PUB_CHANGE_DATASET = "population-change-publishers";
export const PUB_YEARS: readonly number[] = data.years;
export const PUB_BASE_YEAR = data.years[0];
export const PUB_LATEST_YEAR = data.years[data.years.length - 1];

// ---------------------------------------------------------------------------
// How each publisher's categories are shown. Labels in plain words; each table also
// gives the publisher's own name for the category.
// ---------------------------------------------------------------------------

export interface FlowView {
  /** The publisher's keys for moves in, moves out and its net; null where it gives only the net. */
  in: string | null;
  out: string | null;
  net: string;
  /** "Moves between districts, net": the chart and table label. */
  label: string;
  /** "from elsewhere in Northern Ireland" and "to elsewhere in Northern Ireland", in sentences. */
  from: string;
  to: string;
  /** "moves within Northern Ireland": the flow in running text. */
  noun: string;
  /** Shown for councils only: moves between councils stay inside the country. */
  councilsOnly: boolean;
}

export interface PublisherView {
  /** "Northern Ireland": the country this publisher covers. */
  country: string;
  /** "district", "districts": what a council is called. */
  councilWord: string;
  councilWords: string;
  flows: FlowView[];
  /** The publisher's own words for what its other changes are, with where they come from. */
  otherDefinition?: { text: string; url: string; read: string; appliesTo: "councils" | "all" };
  /** The publisher's own words for what its internal moves are. */
  internalDefinition?: { text: string; url: string; read: string };
}

export const PUBLISHER_VIEWS: Record<string, PublisherView> = {
  nisra: {
    country: "Northern Ireland",
    councilWord: "district",
    councilWords: "local government districts",
    flows: [
      { in: "internalIn", out: "internalOut", net: "internalNet", label: "Moves within Northern Ireland, net", noun: "moves within Northern Ireland", from: "from elsewhere in Northern Ireland", to: "to elsewhere in Northern Ireland", councilsOnly: true },
      { in: "ukIn", out: "ukOut", net: "ukNet", label: "Moves to and from the rest of the UK, net", noun: "moves to and from the rest of the UK", from: "from the rest of the UK", to: "to the rest of the UK", councilsOnly: false },
      { in: "worldIn", out: "worldOut", net: "worldNet", label: "Moves to and from the rest of the world, net", noun: "moves to and from the rest of the world", from: "from the rest of the world", to: "to the rest of the world", councilsOnly: false }
    ],
    // Read from NISRA's methodology paper for the 2025 estimates, section 3, on 23 December 2026.
    otherDefinition: {
      text: "Estimates resulting from the combination of these methods gives rise to a resultant population change which cannot be perfectly explained by the components of births, deaths and migration. As such, the remaining or unexplained difference is included in a category called \u201cOther Changes\u201d.",
      url: "https://datavis.nisra.gov.uk/population/2025-methodology-report.html",
      read: "23 December 2026",
      appliesTo: "councils"
    },
    // The same paper, section 3.1.1.
    internalDefinition: {
      text: "Internal (or within Northern Ireland) migration is defined as people moving their place of usual residence within Northern Ireland. Internal migration does not have an impact on the Northern Ireland level annual population estimates, only the distribution of the population across areas within Northern Ireland.",
      url: "https://datavis.nisra.gov.uk/population/2025-methodology-report.html",
      read: "23 December 2026"
    }
  }
};

PUBLISHER_VIEWS.ons = {
  country: "the United Kingdom",
  councilWord: "council",
  councilWords: "councils",
  flows: [
    // ONS gives only the net for the UK and Great Britain: its moves in and out read "NO DATA".
    { in: null, out: null, net: "internalNet", label: "Moves within the UK, net", noun: "internal migration", from: "from elsewhere in the UK", to: "to elsewhere in the UK", councilsOnly: false },
    { in: "internationalIn", out: "internationalOut", net: "internationalNet", label: "Moves to and from outside the UK, net", noun: "international migration", from: "from outside the UK", to: "to outside the UK", councilsOnly: false }
  ]
};

/** The line for the gap left by rounding, in tables, charts and the CSV. */
export const GAP_LABEL = "Difference left by rounding";
export const GAP_KEY = "rounding_difference";

/** Countries whose publisher's components this site does not hold, and why, in the page's words. */
export const NOT_HELD: Record<string, string> = {
  S92000003:
    "National Records of Scotland publishes births, deaths and migration for Scotland and its council areas in its own tables, but its website asks automated programs not to fetch them, so this site does not hold them yet.",
};

// ---------------------------------------------------------------------------
// Areas.
// ---------------------------------------------------------------------------

export interface PubChange {
  code: string;
  name: string;
  /** The name in running text: "the United Kingdom", as on its pyramid page. */
  prose: string;
  slug: string;
  kind: "country" | "council";
  publisher: RawPublisher;
  view: PublisherView;
  values: Record<string, Series>;
  rows: Record<string, number[]>;
  cells: Record<string, string[]> | null;
  /** End minus start and the parts, each year; null where the accounts add up exactly. */
  gap: Series | null;
  /** One entry per year: the twelve months to mid-`to`. */
  toYears: number[];
  path: string;
  csvPath: string;
  countryCode: string;
}

export const pubChangeCodes = (): string[] => Object.keys(data.areas);
export const pubChangeCouncilCodes = (): string[] => pubChangeCodes().filter((c) => data.areas[c].kind === "council");
export const pubChangeCountryCodes = (): string[] => pubChangeCodes().filter((c) => data.areas[c].kind === "country");
export const hasPubChange = (code: string): boolean => code in data.areas;

export const pubChangePath = (name: string) => `/places/${slugifyAreaName(name)}/population-change/`;
export const pubChangeCsvPath = (name: string) => `/data/population-change/${slugifyAreaName(name)}.csv`;

export function pubChangeFor(code: string): PubChange {
  const a = data.areas[code];
  if (!a) throw new Error(`${code}: no publisher components in population-change-publishers.json`);
  const publisher = data.publishers[a.publisher];
  const view = PUBLISHER_VIEWS[a.publisher];
  if (!publisher || !view) throw new Error(`${code}: publisher ${a.publisher} not described`);
  return {
    code,
    name: a.name,
    prose: code === "K02000001" ? `the ${a.name}` : a.name,
    slug: slugifyAreaName(a.name),
    kind: a.kind,
    publisher,
    view,
    values: a.values,
    rows: a.rows,
    cells: a.cells ?? null,
    gap: a.gap ?? null,
    toYears: data.toMidYears,
    path: pubChangePath(a.name),
    csvPath: pubChangeCsvPath(a.name),
    // A country is its own country: the UK and Great Britain are both ONS's.
    countryCode: a.kind === "country" ? code : publisher.countryCode,
  };
}

/** The councils of one publisher's country, A to Z. */
export function pubChangeCouncils(countryCode: string): PubChange[] {
  return pubChangeCouncilCodes()
    .map(pubChangeFor)
    .filter((c) => c.countryCode === countryCode)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const pubChecks = (publisherId: string): RawChecks => data.checks[publisherId];

/** The flows a page shows: a country has no moves within itself. */
export const flowsFor = (c: PubChange): FlowView[] => c.view.flows.filter((f) => c.kind === "council" || !f.councilsOnly);

/** The publisher's own label for a key: "Internal Inflows". */
export function labelOf(c: PubChange, key: string): string {
  const l = c.publisher.categories.find((x) => x.key === key)?.label;
  if (!l) throw new Error(`${c.publisher.id}: no category ${key}`);
  return l;
}

// ---------------------------------------------------------------------------
// One year.
// ---------------------------------------------------------------------------

export interface PubParts {
  from: number;
  to: number;
  start: number;
  end: number;
  births: number;
  deaths: number;
  natural: number;
  other: number;
  /** End minus start and the parts: 0 unless the publisher's rounding leaves a gap. */
  gap: number;
  change: number;
  flows: Array<{ view: FlowView; in: number | null; out: number | null; net: number; publishedNet: boolean }>;
}

export function partsFor(c: PubChange, to: number): PubParts {
  const i = c.toYears.indexOf(to);
  if (i < 0) throw new Error(`${c.code}: no year to mid-${to}`);
  const v = (k: string) => {
    const s = c.values[k];
    if (!s) throw new Error(`${c.code}: no ${k}`);
    return s[i];
  };
  const p: PubParts = {
    from: to - 1,
    to,
    start: v("start"),
    end: v("end"),
    births: v("births"),
    deaths: v("deaths"),
    natural: v("births") - v("deaths"),
    other: v("other"),
    gap: c.gap ? c.gap[i] : 0,
    change: v("end") - v("start"),
    flows: flowsFor(c).map((f) => {
      const inV = f.in ? v(f.in) : null;
      const outV = f.out ? v(f.out) : null;
      return { view: f, in: inV, out: outV, net: v(f.net), publishedNet: inV !== null && outV !== null && inV - outV !== v(f.net) };
    })
  };
  if (p.gap !== 0 && Math.abs(p.gap) > c.publisher.source.rounding) throw new Error(`${c.code}: gap ${p.gap} to mid-${to} is more than the publisher's rounding`);
  // The build refused any account that does not add up, so this cannot fail on built data.
  const sum = p.natural + p.flows.reduce((t, f) => t + f.net, 0) + p.other + p.gap;
  if (sum !== p.change) throw new Error(`${c.code}: parts to mid-${to} do not add up`);
  return p;
}

export const pubYearParts = (c: PubChange): PubParts[] => c.toYears.map((to) => partsFor(c, to));
export const pubLatestParts = (c: PubChange): PubParts => partsFor(c, c.toYears[c.toYears.length - 1]);

/** The years in which the publisher's parts miss the change, and by how much. */
export function roundingGaps(c: PubChange): Array<{ to: number; gap: number }> {
  return c.gap ? c.toYears.map((to, i) => ({ to, gap: c.gap![i] })).filter((g) => g.gap !== 0) : [];
}

/** Every year in which the publisher's net differs from its moves in minus out, for this area. */
export function grossNetGaps(c: PubChange): GrossNet[] {
  return pubChecks(c.publisher.id).grossNet.filter((g) => g.code === c.code);
}

// ---------------------------------------------------------------------------
// Words.
// ---------------------------------------------------------------------------

const count = (n: number) => n.toLocaleString("en-GB");
const netWords = (net: number) => (net > 0 ? `a net gain of ${count(net)}` : net < 0 ? `a net loss of ${count(-net)}` : "no net change");
const naturalWords = (p: { natural: number }) =>
  p.natural > 0 ? `births outnumbered deaths by ${count(p.natural)}` : p.natural < 0 ? `deaths outnumbered births by ${count(-p.natural)}` : "births and deaths were equal";
const otherWords = (other: number) =>
  other > 0 ? `Other changes added ${count(other)}.` : other < 0 ? `Other changes took away ${count(-other)}.` : "Other changes made no difference.";
function movement(p: { start: number; end: number; change: number }, name: string): string {
  if (p.change > 0) return `the population of ${name} rose by ${count(p.change)}, from ${count(p.start)} to ${count(p.end)}`;
  if (p.change < 0) return `the population of ${name} fell by ${count(-p.change)}, from ${count(p.start)} to ${count(p.end)}`;
  return `the population of ${name} stayed at ${count(p.start)}`;
}

/** The sentences for one year, in the order the chart reads. */
export function pubYearSentences(c: PubChange, p: PubParts = pubLatestParts(c)): string[] {
  const out = [
    `Between mid-${p.from} and mid-${p.to} ${movement(p, c.prose)}, ${c.publisher.source.short} estimates.`,
    `There were ${count(p.births)} births and ${count(p.deaths)} deaths, so ${naturalWords(p)}.`
  ];
  for (const f of p.flows) {
    if (f.in === null || f.out === null) {
      out.push(`${c.publisher.source.short} gives ${f.view.noun} only as a net figure: ${netWords(f.net)}.`);
      continue;
    }
    const gap = f.publishedNet ? `; ${c.publisher.source.short} gives the net as ${signed(f.net)}, which differs from moves in minus moves out` : "";
    out.push(`There were ${count(f.in)} moves into ${c.prose} ${f.view.from} and ${count(f.out)} moves out ${f.view.to}, ${netWords(f.net)}${gap}.`);
  }
  out.push(otherWords(p.other));
  if (p.gap !== 0) out.push(`Rounding left a difference of ${signed(p.gap)} between the parts and the change.`);
  return out;
}

/** The sentences for the whole run, summing the publisher's own yearly figures. */
export function pubSpanSentences(c: PubChange): string[] {
  const rows = pubYearParts(c);
  const first = rows[0];
  const last = rows[rows.length - 1];
  const total = (f: (p: PubParts) => number) => rows.reduce((t, p) => t + f(p), 0);
  const natural = total((p) => p.natural);
  const other = total((p) => p.other);
  const gap = total((p) => p.gap);
  const change = last.end - first.start;
  const net = (v: number) => (v > 0 ? `added ${count(v)}` : v < 0 ? `took away ${count(-v)}` : "made no difference");
  const parts = [...flowsFor(c).map((f, i) => `${f.noun} ${net(total((p) => p.flows[i].net))}`), `other changes ${net(other)}`];
  if (gap !== 0) parts.push(`the difference left by rounding ${net(gap)}`);
  return [
    `From mid-${first.from} to mid-${last.to} ${movement({ start: first.start, end: last.end, change }, c.prose)}.`,
    `Over those ${last.to - first.from} years ${naturalWords({ natural })}, ${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}.`
  ];
}

// ---------------------------------------------------------------------------
// Drawing, on the canvas of population-change.ts.
// ---------------------------------------------------------------------------

const PAD = CHART_PAD;

/** "NISRA, Mid-2025 population estimates: components of population change, sheet Flat, corrected 17 December 2026". */
export const pubSourceLine = (c: PubChange) =>
  `${c.publisher.source.short}, ${c.publisher.source.title}, ${tableWord(c)} ${c.publisher.source.sheet}, published ${c.publisher.source.published}${c.publisher.source.corrected ? `, corrected ${c.publisher.source.corrected}` : ""}`;

/** NISRA calls its sheet a sheet; ONS calls MYEB5 a table. */
const tableWord = (c: PubChange) => (c.publisher.id === "ons" ? "table" : "sheet");

/** The source under a chart, wrapped by measured width; returns the y below the last line. */
function sourceLines(k: Canvas, c: PubChange, y: number, tail = ""): number {
  const s = c.publisher.source;
  const words = `Source: ${s.short}, ${s.title}, ${tableWord(c)} ${s.sheet}, ${s.corrected ? `corrected ${s.corrected}` : `published ${s.published}`}.${tail}`.split(" ");
  const room = CHART_WIDTH - 2 * PAD;
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && textWidth(next, 9.5) > room) {
      k.text(line, PAD, y, 9.5, "pc-source", { fill: CHANGE_INK.muted });
      y += 11;
      line = w;
    } else line = next;
  }
  k.text(line, PAD, y, 9.5, "pc-source", { fill: CHANGE_INK.muted });
  return y + 9;
}

export interface LedgerRow { key: string; label: string; value: (p: PubParts) => number }

/**
 * Births, deaths, each net flow and other changes, as the ledger and its table give them,
 * and the difference left by rounding where the year has one.
 */
export function ledgerRows(c: PubChange, p?: PubParts): LedgerRow[] {
  const rows: LedgerRow[] = [
    { key: "births", label: "Births", value: (x) => x.births },
    { key: "deaths", label: "Deaths", value: (x) => -x.deaths },
    ...flowsFor(c).map((f, i) => ({ key: f.net, label: f.label, value: (x: PubParts) => x.flows[i].net })),
    { key: "other", label: "Other changes", value: (x) => x.other }
  ];
  if (p && p.gap !== 0) rows.push({ key: GAP_KEY, label: GAP_LABEL, value: (x) => x.gap });
  return rows;
}

export function renderPubYearSvg(c: PubChange, p: PubParts = pubLatestParts(c), id = "pc-year"): Drawn {
  const k = new Canvas();
  const ROW = 34;
  const valueRight = CHART_WIDTH - PAD;
  const barLeft = PAD;
  const barRight = valueRight - 66;
  const head = `${c.name}, mid-${p.from} to mid-${p.to}`;
  k.text(head, PAD, 20, headSize(head), "pc-head", { weight: 600 });
  k.text("Change in population, by part", PAD, 35, 10.5, "pc-sub", { fill: CHANGE_INK.muted });

  let y = 52;
  k.text(`Mid-${p.from} population`, PAD, y + 11, 11, "pc-label");
  k.text(count(p.start), valueRight, y + 11, 11, "pc-value", { anchor: "end", weight: 600 });
  y += 22;
  k.line(PAD, y, CHART_WIDTH - PAD, y, "pc-rule", CHANGE_INK.grid);
  y += 6;

  const rows = ledgerRows(c, p);
  const values = [...rows.map((r) => r.value(p)), p.change];
  const pos = Math.max(0, ...values);
  const neg = Math.max(0, ...values.map((v) => -v));
  const span = pos + neg || 1;
  const zero = barLeft + (neg / span) * (barRight - barLeft);
  const w = (v: number) => (Math.abs(v) / span) * (barRight - barLeft);
  const row = (label: string, v: number, cls: string, fill: string, weight?: number) => {
    k.text(label, PAD, y + 11, 11, "pc-label", { weight });
    k.line(zero, y + 14, zero, y + 29, "pc-zero", CHANGE_INK.text, 1);
    k.marks.push({ x: zero - 0.5, y: y + 14, width: 1, height: 15 });
    const width = w(v);
    if (width > 0) k.rect(v >= 0 ? zero : zero - width, y + 16, Math.max(width, 0.6), 11, cls, fill);
    k.text(signed(v), valueRight, y + 26, 11, "pc-value", { anchor: "end", weight: weight ?? 400 });
    y += ROW;
  };
  for (const r of rows) row(r.label, r.value(p), "pc-part", CHANGE_INK.part);
  k.line(PAD, y + 2, CHART_WIDTH - PAD, y + 2, "pc-rule", CHANGE_INK.grid);
  y += 8;
  row("Total change", p.change, "pc-total", CHANGE_INK.total, 600);
  k.line(PAD, y, CHART_WIDTH - PAD, y, "pc-rule", CHANGE_INK.grid);
  y += 6;
  k.text(`Mid-${p.to} population`, PAD, y + 11, 11, "pc-label");
  k.text(count(p.end), valueRight, y + 11, 11, "pc-value", { anchor: "end", weight: 600 });
  y += 30;
  const height = sourceLines(k, c, y) + 11;

  const title = `${c.name}: components of population change, mid-${p.from} to mid-${p.to}`;
  const alt = `Bars from zero for each part of the change, gains to the right and losses to the left. Mid-${p.from}: ${count(p.start)}. ${rows.map((r) => `${r.label} ${signed(r.value(p))}`).join(", ")}. Total change ${signed(p.change)}. Mid-${p.to}: ${count(p.end)}. Source: ${pubSourceLine(c)}.`;
  return { svg: wrapSvg(id, title, alt, height, k, "pc-year"), width: CHART_WIDTH, height, texts: k.texts, marks: k.marks, alt };
}

export interface Panel { key: string; label: string; value: (p: PubParts) => number; total: boolean }

export function panelsFor(c: PubChange): Panel[] {
  return [
    { key: "natural", label: "Births minus deaths", value: (p) => p.natural, total: false },
    ...flowsFor(c).map((f, i) => ({ key: f.net, label: f.label, value: (p: PubParts) => p.flows[i].net, total: false })),
    { key: "other", label: "Other changes", value: (p) => p.other, total: false },
    { key: "total", label: "Total change", value: (p) => p.change, total: true }
  ];
}

/** Every year as small multiples on one scale, one panel per part and one for the total. */
export function renderPubYearsSvg(c: PubChange, id = "pc-years"): Drawn {
  const rows = pubYearParts(c);
  const panels = panelsFor(c);
  const all = rows.flatMap((p) => panels.map((d) => d.value(p)));
  const posMax = Math.max(0, ...all);
  const negMax = Math.max(0, ...all.map((v) => -v));
  const step = niceStep(Math.max(posMax, negMax) / 2);
  const scale = { top: step * Math.ceil(posMax / step), bottom: -step * Math.ceil(negMax / step) };
  const k = new Canvas();
  const lastTo = rows[rows.length - 1].to;
  const head = `${c.name}, every year to mid-${lastTo}`;
  k.text(head, PAD, 20, headSize(head), "pc-head", { weight: 600 });
  k.text("Change in the twelve months to each mid-year, on one scale", PAD, 35, 10.5, "pc-sub", { fill: CHANGE_INK.muted });
  const gutter = Math.max(...[scale.top, 0, scale.bottom].map((v) => textWidth(signed(v), 10))) + PAD + 6;
  const left = gutter;
  const right = CHART_WIDTH - PAD;
  const plotH = 62;
  const slot = (right - left) / rows.length;
  const barW = Math.min(16, slot * 0.72);
  const yOf = (v: number, top: number) => top + ((scale.top - v) / (scale.top - scale.bottom || 1)) * plotH;
  const ticks = [...rows.map((p) => p.to).filter((t, i) => i % 4 === 0 && lastTo - t >= 3), lastTo];
  let y = 50;
  for (const panel of panels) {
    k.text(panel.label, PAD, y + 11, 11, "pc-label", { weight: 600 });
    const top = y + 20;
    for (const v of new Set([scale.top, 0, scale.bottom])) {
      const gy = yOf(v, top);
      k.line(left, gy, right, gy, v === 0 ? "pc-zero" : "pc-grid", v === 0 ? CHANGE_INK.text : CHANGE_INK.grid, v === 0 ? 1 : 0.6);
      k.text(signed(v), left - 6, gy + 3.5, 10, "pc-tick", { anchor: "end", fill: CHANGE_INK.muted });
    }
    rows.forEach((p, i) => {
      const v = panel.value(p);
      const x = left + i * slot + (slot - barW) / 2;
      const y0 = yOf(0, top);
      const y1 = yOf(v, top);
      const h = Math.abs(y1 - y0);
      if (h > 0) k.rect(x, Math.min(y0, y1), barW, Math.max(h, 0.6), panel.total ? "pc-total" : "pc-part", panel.total ? CHANGE_INK.total : CHANGE_INK.part);
    });
    const axisY = top + plotH + 12;
    for (const t of ticks) {
      const i = rows.findIndex((p) => p.to === t);
      k.text(String(t), left + i * slot + slot / 2, axisY, 10, "pc-tick", { anchor: "middle", fill: CHANGE_INK.muted });
    }
    y = axisY + 12;
  }
  y += 10;
  const height = sourceLines(k, c, y, " Each year runs to 30 June.") + 11;
  const title = `${c.name}: components of population change in each year from mid-${rows[0].from} to mid-${lastTo}`;
  const alt = `${panels.length} panels of columns on one scale, one column for each year to mid-${rows[0].to} through mid-${lastTo}: ${panels.map((p) => p.label.charAt(0).toLowerCase() + p.label.slice(1)).join(", ")}. Every value is in the tables below the chart. Source: ${pubSourceLine(c)}.`;
  return { svg: wrapSvg(id, title, alt, height, k, "pc-years"), width: CHART_WIDTH, height, texts: k.texts, marks: k.marks, alt };
}

// ---------------------------------------------------------------------------
// Download and citation.
// ---------------------------------------------------------------------------

export const PUB_CSV_COLUMNS = ["area_code", "area_name", "from_mid_year", "to_mid_year", "category", "publisher_category", "value", "unit", "source_id", "source_locator"] as const;
export type PubCsvRow = Record<(typeof PUB_CSV_COLUMNS)[number], string | number>;
export const pubSourceId = (c: PubChange) => `${c.publisher.id}-components`;

/**
 * Every figure the publisher gives for the area, one row each, with its sheet and row (and
 * cell, for ONS). Where rounding leaves a gap, one more row that year holds it, marked as
 * worked out here.
 */
export function pubCsvRows(c: PubChange): PubCsvRow[] {
  const out: PubCsvRow[] = [];
  c.toYears.forEach((to, i) => {
    for (const cat of c.publisher.categories) {
      const cell = c.cells?.[cat.key]?.[i];
      out.push({
        area_code: c.code,
        area_name: c.name,
        from_mid_year: to - 1,
        to_mid_year: to,
        category: cat.key,
        publisher_category: cat.label,
        value: c.values[cat.key][i],
        unit: "persons",
        source_id: pubSourceId(c),
        source_locator: `file=${c.publisher.source.fileName};sheet=${c.publisher.source.sheet};row=${c.rows[cat.key][i]}${cell ? `;cell=${cell}` : ""}`
      });
    }
    if (c.gap && c.gap[i] !== 0) {
      out.push({
        area_code: c.code,
        area_name: c.name,
        from_mid_year: to - 1,
        to_mid_year: to,
        category: GAP_KEY,
        publisher_category: "",
        value: c.gap[i],
        unit: "persons",
        source_id: pubSourceId(c),
        source_locator: `worked out by UK Demographics: population at the end minus population at the start and the parts, from file=${c.publisher.source.fileName};sheet=${c.publisher.source.sheet};row=${c.rows.end[i]}; not a figure ${c.publisher.source.short} publishes`
      });
    }
  });
  return out;
}

export function pubCitation(c: PubChange, opts: { title: string; url: string }): string {
  const s = c.publisher.source;
  const date = s.corrected ?? s.published;
  return `UK Demographics (${date.slice(-4)}) ${opts.title}. Data: ${s.publisher}, ${s.title}, ${tableWord(c)} ${s.sheet} (published ${s.published}${s.corrected ? `, corrected ${s.corrected}` : ""}). Available at: ${opts.url} (Accessed: [date]).`;
}

/** ISO date of the publisher's correction, or of its publication where it made none, for the sitemap and schema. */
export function pubSourceIso(c: PubChange): string {
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const date = c.publisher.source.corrected ?? c.publisher.source.published;
  const m = /^(\d{1,2}) ([A-Z][a-z]+) (\d{4})$/.exec(date);
  if (!m || MONTHS.indexOf(m[2]) < 0) throw new Error(`${c.code}: cannot read the date ${date}`);
  return `${m[3]}-${String(MONTHS.indexOf(m[2]) + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

/** The latest correction date of a publisher's countries, for the sitemap: each publisher's pages are dated apart. */
export const pubChangeIsoFor = (publisherId: string): string =>
  pubChangeCountryCodes()
    .map(pubChangeFor)
    .filter((c) => c.publisher.id === publisherId)
    .map(pubSourceIso)
    .sort()
    .at(-1)!;

/** NISRA's pages: Northern Ireland and its districts. */
export const PUB_CHANGE_ISO: string = pubChangeIsoFor("nisra");
/** ONS's pages: the United Kingdom and Great Britain. */
export const ONS_CHANGE_ISO: string = pubChangeIsoFor("ons");

/** The paths of one publisher's pages, in code order. */
export const pubChangePathsFor = (publisherId: string): string[] =>
  pubChangeCodes().map(pubChangeFor).filter((c) => c.publisher.id === publisherId).map((c) => c.path);
