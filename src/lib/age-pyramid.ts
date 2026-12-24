/**
 * Age pyramids: population by single year of age and sex for each council and for
 * England and Wales, every year from mid-2011 (docs/product/age-pyramid-spec-2026-11-09.md).
 *
 * The figures are ONS's, table MYEB1, exactly as published; the file is built by
 * scripts/build/build-age-pyramids.mjs. This module reads it, derives the three
 * things the page states beside the chart (total, median age, the site's age bands)
 * and draws the chart as an SVG string at build time, so the page works with no
 * script. public/scripts/age-pyramid.js redraws the same marks for another year.
 */
import rawPyramids from "../data/live/age-pyramids.json";
import rawUk from "../data/live/age-pyramids-uk.json";
import { slugifyAreaName } from "./site";
import { plainPlaceName } from "./place-names";

type Rows = number[][];
interface RawArea { name: string; M: Rows; F: Rows }
const data = rawPyramids as unknown as {
  source: {
    publisher: string; title: string; table: string; published: string; nextPublication: string;
    geography: string; landing: string; sourceUrl: string; fileName: string; fileSha256: string;
  };
  years: number[];
  englandAndWales: RawArea;
  areas: Record<string, RawArea>;
};

export const PYRAMID_SOURCE = data.source;
export const PYRAMID_YEARS: readonly number[] = data.years;
export const PYRAMID_BASE_YEAR = data.years[0];
export const PYRAMID_LATEST_YEAR = data.years[data.years.length - 1];
export const ENGLAND_AND_WALES = "K04000001";
/** Index 90 is the open-ended group, 90 and over. */
export const OPEN_AGE = 90;
export const AGE_COUNT = 91;

/** "29 July 2026", read from the workbook's own publication sentence. */
export const PYRAMID_PUBLISHED_DAY = /(\d{1,2} [A-Z][a-z]+ \d{4})/.exec(data.source.published)?.[1] ?? "";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** The same day as an ISO date, for sitemap lastmod and schema; null if the sentence changes shape. */
export const PYRAMID_PUBLISHED_ISO: string | null = (() => {
  const m = /^(\d{1,2}) ([A-Z][a-z]+) (\d{4})$/.exec(PYRAMID_PUBLISHED_DAY);
  const month = m ? MONTHS.indexOf(m[2]) : -1;
  return m && month >= 0 ? `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
})();
export const PYRAMID_SOURCE_LINE = `ONS, ${data.source.title.split(". ")[0]}, detailed time series ${data.years[0]} to ${data.years[data.years.length - 1]}, table ${data.source.table}${PYRAMID_PUBLISHED_DAY ? `, published ${PYRAMID_PUBLISHED_DAY}` : ""}`;
/** ONS's own caution, quoted from the cover sheet of the workbook. */
export const PYRAMID_ACCURACY_NOTE =
  "ONS publishes these estimates unrounded and says they should not be taken to be accurate to the level of detail provided.";

/** Where a pyramid's figures come from, as the chart, the table and the download cite it. */
export interface PyramidSource {
  /** The id of its row in /data/sources.csv. */
  id: string;
  table: string;
  /** "ONS, Population estimates, ..., table MYEB1, published 29 July 2026". */
  line: string;
  publishedDay: string;
  landing: string;
}

export const PYRAMID_SOURCE_ID = "ons-myeb1";
const EW_SOURCE: PyramidSource = {
  id: PYRAMID_SOURCE_ID,
  table: data.source.table,
  line: PYRAMID_SOURCE_LINE,
  publishedDay: PYRAMID_PUBLISHED_DAY,
  landing: data.source.landing
};

export interface Pyramid {
  code: string;
  /** The name the page uses: the plain place name for a council. */
  name: string;
  years: readonly number[];
  M: Rows;
  F: Rows;
  /** Absent for England and Wales and its councils, which read age-pyramids.json. */
  source?: PyramidSource;
  /** The name in running text where it differs: "the United Kingdom". */
  prose?: string;
}

export const sourceOf = (p: Pyramid): PyramidSource => p.source ?? EW_SOURCE;

/**
 * The source as the chart's second source line gives it: "table MYEB1, published 29 July
 * 2026" for England and Wales, "United Kingdom, table MYEB4, published 1 October 2026" for
 * the UK edition. The chart, the page script and /data/pyramids/<slug>.json share it.
 */
export function sourceShortOf(p: Pyramid): string {
  const src = sourceOf(p);
  return `${p.source ? "United Kingdom, " : ""}table ${src.table}${src.publishedDay ? `, published ${src.publishedDay}` : ""}`;
}

/** What a pyramid is showing, for the sentence above it that says how to read it. */
export interface PyramidHowState {
  measure: "people" | "share";
  /** The year the bars show. */
  year: number;
  /** The year the solid outline shows, or null for none. */
  outlineYear: number | null;
  /** The other area drawn as a dashed outline, in running text, or null. */
  area: string | null;
}

/**
 * The two sentences above a pyramid that say what is drawn: the bars, then the outlines.
 * public/scripts/age-pyramid.js keeps them in step with the controls (kept in step with
 * this function); the page ships the default, people with mid-2011 as the outline.
 */
export function pyramidHowSentences(s: PyramidHowState): [string, string] {
  const bars = s.measure === "share"
    ? "Each bar shows the residents of one sex at one year of age as a share of all residents, males on the left and females on the right."
    : "Each bar is the number of residents at one year of age, males on the left and females on the right.";
  const outline = s.outlineYear !== null && s.outlineYear !== s.year ? s.outlineYear : null;
  const dashed = s.area ? `${s.area} at mid-${s.year}, each age as a share of its own residents` : null;
  let second: string;
  if (outline !== null && dashed) second = `The bars show mid-${s.year}, the solid outline shows mid-${outline} and the dashed outline shows ${dashed}.`;
  else if (dashed) second = `The bars show mid-${s.year} and the dashed outline shows ${dashed}.`;
  else if (outline !== null) second = `The bars show mid-${s.year} and the outline shows mid-${outline}, so the gap between them is the change.`;
  else second = `The bars show mid-${s.year}, with no outline.`;
  return [bars, second];
}

// ---------------------------------------------------------------------------
// The UK observed layer (scripts/build/build-uk-observed.mjs): ONS's UK detailed time
// series, table MYEB4, for the United Kingdom, Great Britain, Scotland and Northern
// Ireland (stage 1), and table MYEB1 for the 32 Scottish and 11 Northern Irish councils
// (stage 2, src/lib/uk-councils.ts).
// ---------------------------------------------------------------------------
interface UkArea { name: string; sourceName: string; totals: number[]; M: Rows; F: Rows }
interface UkCouncilArea { name: string; totals: number[]; M: Rows; F: Rows }
const uk = rawUk as unknown as {
  source: {
    publisher: string; title: string; release: string; published: string; nextPublication: string; consistentWith: string;
    landing: string; sourceUrl: string; fileName: string; fileSha256: string;
    notes: Record<"revisions" | "comparing" | "coverage" | "countryNotSum" | "internalMigration", string>;
    tables: { councils: string; countries: string };
  };
  years: number[];
  countries: Record<string, UkArea>;
  areas: Record<string, UkCouncilArea>;
};
if (JSON.stringify(uk.years) !== JSON.stringify(data.years)) throw new Error("age-pyramids-uk.json covers different years from age-pyramids.json");

export const UK_PYRAMID_SOURCE_DATA = uk.source;
export const UK_PYRAMID_PUBLISHED_DAY = /(\d{1,2} [A-Z][a-z]+ \d{4})/.exec(uk.source.published)?.[1] ?? "";
export const UK_PYRAMID_PUBLISHED_ISO: string | null = (() => {
  const m = /^(\d{1,2}) ([A-Z][a-z]+) (\d{4})$/.exec(UK_PYRAMID_PUBLISHED_DAY);
  const month = m ? MONTHS.indexOf(m[2]) : -1;
  return m && month >= 0 ? `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
})();
export const UK_PYRAMID_NEXT_STATED = /scheduled for (.+?)\.?$/.exec(uk.source.nextPublication)?.[1] ?? null;
export const UK_PYRAMID_SOURCE_ID = "ons-myeb4-uk";
export const UK_PYRAMID_SOURCE: PyramidSource = {
  id: UK_PYRAMID_SOURCE_ID,
  table: "MYEB4",
  line: `ONS, Population estimates, detailed time series ${data.years[0]} to ${data.years[data.years.length - 1]}, United Kingdom, table MYEB4${UK_PYRAMID_PUBLISHED_DAY ? `, published ${UK_PYRAMID_PUBLISHED_DAY}` : ""}`,
  publishedDay: UK_PYRAMID_PUBLISHED_DAY,
  landing: uk.source.landing
};

/**
 * The Scottish and Northern Irish councils, from table MYEB1 of the same UK edition: the
 * table and edition their pyramids, charts and downloads cite. Source id "ons-myeb1-uk"
 * in /data/sources.csv.
 */
export const UK_COUNCIL_PYRAMID_SOURCE_ID = "ons-myeb1-uk";
export const UK_COUNCIL_PYRAMID_SOURCE: PyramidSource = {
  id: UK_COUNCIL_PYRAMID_SOURCE_ID,
  table: "MYEB1",
  line: `ONS, Population estimates, detailed time series ${data.years[0]} to ${data.years[data.years.length - 1]}, United Kingdom, table MYEB1${UK_PYRAMID_PUBLISHED_DAY ? `, published ${UK_PYRAMID_PUBLISHED_DAY}` : ""}`,
  publishedDay: UK_PYRAMID_PUBLISHED_DAY,
  landing: uk.source.landing
};

/** The 32 Scottish and 11 Northern Irish councils, in ONS code order (Northern Ireland first). */
export const UK_COUNCIL_CODES: readonly string[] = Object.keys(uk.areas).sort();
export const isUkCouncil = (code: string): boolean => code in uk.areas;
/** The council's name as ONS gives it in MYEB1: also the name its pages use and are addressed by. */
export const ukCouncilName = (code: string): string | null => uk.areas[code]?.name ?? null;
/** The council's all-ages population each year, from table MYEB3 (the build checked it equals the sum of MYEB1). */
export const ukCouncilTotals = (code: string): readonly number[] => {
  const a = uk.areas[code];
  if (!a) throw new Error(`${code}: not a Scottish or Northern Irish council in age-pyramids-uk.json`);
  return a.totals;
};

/** The four areas with a UK layer page, in ONS code order: United Kingdom, Great Britain, Northern Ireland, Scotland. */
export const UK_PYRAMID_CODES: readonly string[] = ["K02000001", "K03000001", "N92000002", "S92000003"];
for (const code of UK_PYRAMID_CODES) if (!uk.countries[code]) throw new Error(`age-pyramids-uk.json has no row for ${code}`);

/**
 * All four on the council pyramid pattern, /places/<slug>/population-pyramid/. None has a
 * page of its own above the pyramid, so the breadcrumb goes to /population-pyramids/.
 * tests/uk-observed-pages.test.ts checks that no council slug takes one of these names.
 */
export function ukPyramidPath(code: string): string {
  const name = uk.countries[code]?.name;
  if (!name || !UK_PYRAMID_CODES.includes(code)) throw new Error(`${code}: no UK layer pyramid page`);
  return `/places/${slugifyAreaName(name)}/population-pyramid/`;
}
export const ukPyramidCsvPath = (code: string) => `/data/pyramids/${slugifyAreaName(uk.countries[code].name)}.csv`;
export const ukPyramidName = (code: string): string | null => (UK_PYRAMID_CODES.includes(code) ? uk.countries[code].name : null);

export function pyramidCodes(): string[] {
  return Object.keys(data.areas);
}

export function pyramidFor(code: string): Pyramid | null {
  if (UK_PYRAMID_CODES.includes(code)) {
    const c = uk.countries[code];
    return { code, name: c.name, years: uk.years, M: c.M, F: c.F, source: UK_PYRAMID_SOURCE, ...(code === "K02000001" ? { prose: `the ${c.name}` } : {}) };
  }
  if (isUkCouncil(code)) {
    const c = uk.areas[code];
    return { code, name: c.name, years: uk.years, M: c.M, F: c.F, source: UK_COUNCIL_PYRAMID_SOURCE };
  }
  if (code === ENGLAND_AND_WALES) {
    return { code, name: data.englandAndWales.name, years: data.years, M: data.englandAndWales.M, F: data.englandAndWales.F };
  }
  const area = data.areas[code];
  return area ? { code, name: plainPlaceName(code, area.name), years: data.years, M: area.M, F: area.F } : null;
}

/** The ONS name of a council, which is what its place page address is built from. */
export function pyramidOnsName(code: string): string | null {
  return data.areas[code]?.name ?? null;
}

export const pyramidPath = (onsName: string) => `/places/${slugifyAreaName(onsName)}/population-pyramid/`;
export const pyramidCsvPath = (onsName: string) => `/data/pyramids/${slugifyAreaName(onsName)}.csv`;
export const PYRAMID_HUB_PATH = "/population-pyramids/";
/** How to read a population pyramid (R956), linked from the hub and every pyramid page. */
export const PYRAMID_EXPLAINER_PATH = "/population-pyramids/how-to-read/";

const sum = (row: number[]) => row.reduce((a, b) => a + b, 0);

export function yearIndex(p: Pyramid, year: number): number {
  const i = p.years.indexOf(year);
  if (i < 0) throw new Error(`${p.code}: no estimate for mid-${year}`);
  return i;
}

export interface YearSummary {
  year: number;
  population: number;
  males: number;
  females: number;
  /** Calculated from the single years of age, interpolating within the year the midpoint falls in. */
  medianAge: number;
  /** The site's three age bands, as on the place pages: 0 to 17, 18 to 64, 65 and over. */
  bands: { "0-17": number; "18-64": number; "65+": number };
}

/** Median age of a distribution by single year of age. Kept in step with medianOf in age-pyramid.js. */
export function medianAge(persons: number[]): number {
  const half = sum(persons) / 2;
  let run = 0;
  for (let age = 0; age < persons.length; age++) {
    if (persons[age] > 0 && run + persons[age] >= half) return age + (half - run) / persons[age];
    run += persons[age];
  }
  return NaN;
}

export function summarise(p: Pyramid, year: number): YearSummary {
  const i = yearIndex(p, year);
  const persons = p.M[i].map((v, a) => v + p.F[i][a]);
  const range = (from: number, to: number) => sum(persons.slice(from, to + 1));
  return {
    year,
    population: sum(persons),
    males: sum(p.M[i]),
    females: sum(p.F[i]),
    medianAge: medianAge(persons),
    bands: { "0-17": range(0, 17), "18-64": range(18, 64), "65+": range(65, OPEN_AGE) }
  };
}

/** The smallest of 1, 2, 2.5 or 5 times a power of ten that is at least v. */
function niceStep(v: number): number {
  const pow = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= v) return m * pow;
  return 10 * pow;
}

export interface AxisScale { max: number; step: number }

function axisFor(largest: number): AxisScale {
  const step = niceStep(largest / 4);
  return { max: step * Math.ceil(largest / step), step };
}

/**
 * One scale per area and measure, fixed across every year, so growth reads as bars
 * getting longer and the picture never rescales under the reader. The share scale
 * also covers England and Wales, whose outline can be drawn over a council.
 */
export function pyramidScales(p: Pyramid): { people: AxisScale; share: AxisScale } {
  let people = 0;
  for (const rows of [p.M, p.F]) for (const row of rows) for (const v of row) people = Math.max(people, v);
  return { people: axisFor(people), share: axisFor(Math.max(largestShare(p), largestShare(data.englandAndWales))) };
}

/** Each cell of one year as a percentage of all residents that year, so areas of any size share a scale. Kept in step with `side` in age-pyramid.js. */
export function shareRows(area: { M: Rows; F: Rows }, yi: number): { M: number[]; F: number[] } {
  const total = sum(area.M[yi]) + sum(area.F[yi]);
  return { M: area.M[yi].map((v) => (v / total) * 100), F: area.F[yi].map((v) => (v / total) * 100) };
}

/** The largest single cell in any year, as a percentage of that year's residents. */
export function largestShare(area: { M: Rows; F: Rows }): number {
  let share = 0;
  area.M.forEach((_, i) => {
    const s = shareRows(area, i);
    for (const v of [...s.M, ...s.F]) share = Math.max(share, v);
  });
  return share;
}

/**
 * The share scale when another area is drawn as an outline. It grows only if the other
 * area has a larger cell than this one and England and Wales, and it is fixed across
 * every year, as the other scales are. Kept in step with `axisFor` in age-pyramid.js.
 */
export function shareScaleWith(p: Pyramid, other: { M: Rows; F: Rows } | null): AxisScale {
  return axisFor(Math.max(largestShare(p), largestShare(data.englandAndWales), other ? largestShare(other) : 0));
}

// ---------------------------------------------------------------------------
// Drawing. One geometry, shared with the client script through `PYRAMID_GEOMETRY`.
// The viewBox is 360 units wide so that on a 375 px phone a unit is close to a
// pixel and the smallest text stays readable.
// ---------------------------------------------------------------------------

export const PYRAMID_GEOMETRY = {
  width: 360,
  height: 508,
  centre: 180,
  gutter: 30,
  /* Bars stop 25 units short of each edge, which is the room the outermost axis label needs. */
  side: 140,
  top: 76,
  rowHeight: 4,
  barHeight: 3.4,
  /** Space between the 90 and over bar and age 89, so it is not read as one year of age. */
  openGap: 7
} as const;

/** Light-mode colours, written into the SVG so a saved image stands alone. The page's stylesheet overrides them with the tokens of the same name. */
export const PYRAMID_INK = {
  ground: "#ffffff",
  males: "#166ea5",
  females: "#b6550f",
  text: "#171b1f",
  muted: "#545c63",
  grid: "#dbdfe3"
} as const;

const G = PYRAMID_GEOMETRY;
export const plotBottom = G.top + G.rowHeight + G.openGap + OPEN_AGE * G.rowHeight;
/** Top edge of the row for an age; the open-ended group sits above a gap. */
export const rowY = (age: number) => (age === OPEN_AGE ? G.top : G.top + G.rowHeight + G.openGap + (OPEN_AGE - 1 - age) * G.rowHeight);
const leftEdge = G.centre - G.gutter / 2;
const rightEdge = G.centre + G.gutter / 2;
const r1 = (v: number) => Math.round(v * 10) / 10;
const count = (n: number) => n.toLocaleString("en-GB");
const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Rough width of a run of text in viewBox units. Digits in Source Sans 3 are about
 * half an em and letters a little more; 0.56 em a character errs on the wide side,
 * so anything that fits by this measure fits on the page.
 */
export const textWidth = (text: string, fontSize: number) => text.length * fontSize * 0.56;

/** The heading size: 14 units, stepped down for the longest names so the line stays inside the picture. */
export function headFontSize(name: string): number {
  const sample = `${name}, mid-${PYRAMID_LATEST_YEAR}`;
  const room = G.width - 16;
  return textWidth(sample, 14) <= room ? 14 : Math.floor((room / (sample.length * 0.56)) * 10) / 10;
}

/** Where each axis label sits and how wide it is, for both sides: used to draw them and to test that none clips or collides. */
export function tickPositions(scale: AxisScale, measure: "people" | "share"): Array<{ x: number; label: string; width: number }> {
  const out: Array<{ x: number; label: string; width: number }> = [];
  for (let t = 0; t <= scale.max + 1e-9; t += scale.step) {
    const label = tickLabel(t, measure);
    for (const dir of [-1, 1] as const) {
      out.push({ x: r1((dir < 0 ? leftEdge : rightEdge) + dir * (t / scale.max) * G.side), label, width: textWidth(label, TICK_FONT_SIZE) });
    }
  }
  return out;
}

export const TICK_FONT_SIZE = 10.5;

/**
 * Where single years of age are very small numbers the shape is mostly chance, and
 * the page says so. The line is drawn from the data: it appears when no bar in any
 * year reaches 100 people.
 */
export function smallNumbersNote(p: Pyramid): string | null {
  let largest = 0;
  for (const rows of [p.M, p.F]) for (const row of rows) for (const v of row) largest = Math.max(largest, v);
  if (largest >= 100) return null;
  const now = summarise(p, PYRAMID_LATEST_YEAR);
  return `${p.name} had ${count(now.population)} residents at mid-${now.year}, and no bar in any year is more than ${count(largest)} people. Numbers this small move a lot from one year to the next, so the age bands beside the chart are a steadier guide than any single bar.`;
}

export function tickLabel(v: number, measure: "people" | "share"): string {
  return measure === "share" ? `${Number(v.toFixed(2))}%` : count(v);
}

/** Stepped outline of one side for a comparison year: `dir` is -1 for males, 1 for females. */
export function outlinePath(values: number[], scaleMax: number, dir: -1 | 1): string {
  const edge = dir < 0 ? leftEdge : rightEdge;
  let d = "";
  for (let age = 0; age < OPEN_AGE; age++) {
    const x = r1(edge + dir * (values[age] / scaleMax) * G.side);
    d += `${age === 0 ? "M" : "L"}${x} ${r1(rowY(age) + G.rowHeight)}L${x} ${r1(rowY(age))}`;
  }
  const xo = r1(edge + dir * (values[OPEN_AGE] / scaleMax) * G.side);
  return `${d}M${xo} ${r1(rowY(OPEN_AGE) + G.rowHeight)}L${xo} ${r1(rowY(OPEN_AGE))}`;
}

export interface PyramidSvgOptions {
  /** The year the bars show. */
  year: number;
  /** The year the outline shows, or null for none. */
  compareYear: number | null;
  /** id prefix, so two charts on one page do not share title ids. */
  idPrefix?: string;
}

/** The source lines' font size, and the width they may take: the chart less 8 units each side. */
export const SOURCE_LINE_FONT = 9.5;
export const SOURCE_LINE_ROOM = G.width - 16;

/**
 * The chart for one year, in people, as the page ships it. Every mark the client
 * script later moves carries a data attribute; nothing here depends on script.
 */
export function renderPyramidSvg(p: Pyramid, opts: PyramidSvgOptions): string {
  const { year, compareYear, idPrefix = "ap" } = opts;
  const i = yearIndex(p, year);
  const scale = pyramidScales(p).people;
  const now = summarise(p, year);
  const then = compareYear === null ? null : summarise(p, compareYear);
  const ci = compareYear === null ? -1 : yearIndex(p, compareYear);
  const w = (v: number) => r1((v / scale.max) * G.side);

  const title = `${p.name}: population by single year of age and sex, mid-${year}${then ? ` against mid-${then.year}` : ""}`;
  const src = sourceOf(p);
  const desc = `Back-to-back bars, males on the left and females on the right, with age rising upwards from 0. Mid-${year}: ${count(now.population)} residents, median age ${now.medianAge.toFixed(1)}.${then ? ` Mid-${then.year}: ${count(then.population)} residents, median age ${then.medianAge.toFixed(1)}.` : ""} Source: ${src.line}.`;

  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${G.width} ${G.height}" role="img" aria-labelledby="${idPrefix}-title ${idPrefix}-desc" class="ap-svg" font-family="'Source Sans 3', system-ui, sans-serif">`);
  parts.push(`<title id="${idPrefix}-title" data-ap="svg-title">${escapeXml(title)}</title><desc id="${idPrefix}-desc" data-ap="svg-desc">${escapeXml(desc)}</desc>`);
  parts.push(`<rect class="ap-ground" width="${G.width}" height="${G.height}" fill="${PYRAMID_INK.ground}"/>`);
  parts.push(`<text class="ap-t ap-head" x="8" y="18" font-size="${headFontSize(p.name)}" font-weight="600" fill="${PYRAMID_INK.text}" data-ap="head">${escapeXml(`${p.name}, mid-${year}`)}</text>`);
  parts.push(`<text class="ap-t ap-sub" x="8" y="31" font-size="10.5" fill="${PYRAMID_INK.muted}" data-ap="sub-now">${escapeXml(`Bars: mid-${year}, ${count(now.population)} residents`)}</text>`);
  parts.push(`<g data-ap="sub-then-group"${then ? "" : ' display="none"'}><line class="ap-key-line" x1="8" x2="22" y1="40" y2="40" stroke="${PYRAMID_INK.text}" stroke-width="1.3"/><text class="ap-t ap-sub" x="26" y="43.5" font-size="10.5" fill="${PYRAMID_INK.muted}" data-ap="sub-then">${then ? escapeXml(`Outline: mid-${then.year}, ${count(then.population)} residents`) : ""}</text></g>`);
  parts.push(`<g data-ap="sub-ew-group" display="none"><line class="ap-key-line" x1="8" x2="22" y1="52.5" y2="52.5" stroke="${PYRAMID_INK.text}" stroke-width="1.3" stroke-dasharray="3 2"/><text class="ap-t ap-sub" x="26" y="56" font-size="10.5" fill="${PYRAMID_INK.muted}" data-ap="sub-ew"></text></g>`);
  // Identity is carried by side and by a swatch beside an ink label, never by coloured text.
  parts.push(`<rect class="ap-m" x="${r1(leftEdge - 46)}" y="${G.top - 13}" width="8" height="8" rx="1.5" fill="${PYRAMID_INK.males}"/><text class="ap-t" x="${r1(leftEdge - 35)}" y="${G.top - 6}" font-size="10.5" font-weight="600" fill="${PYRAMID_INK.text}">Males</text>`);
  parts.push(`<rect class="ap-f" x="${r1(rightEdge + 2)}" y="${G.top - 13}" width="8" height="8" rx="1.5" fill="${PYRAMID_INK.females}"/><text class="ap-t" x="${r1(rightEdge + 13)}" y="${G.top - 6}" font-size="10.5" font-weight="600" fill="${PYRAMID_INK.text}">Females</text>`);

  parts.push(`<g data-ap="grid">`);
  for (let t = 0; t <= scale.max + 1e-9; t += scale.step) {
    for (const dir of [-1, 1] as const) {
      const x = r1((dir < 0 ? leftEdge : rightEdge) + dir * w(t));
      parts.push(`<line class="ap-grid" x1="${x}" x2="${x}" y1="${G.top}" y2="${plotBottom}" stroke="${PYRAMID_INK.grid}" stroke-width="0.6"/>`);
      parts.push(`<text class="ap-t ap-tick" x="${x}" y="${plotBottom + 12}" font-size="10.5" text-anchor="middle" fill="${PYRAMID_INK.muted}">${tickLabel(t, "people")}</text>`);
    }
  }
  parts.push(`</g>`);

  for (let age = 0; age < AGE_COUNT; age++) {
    const y = r1(rowY(age) + (G.rowHeight - G.barHeight) / 2);
    parts.push(`<rect class="ap-m" data-ap-bar="M" data-age="${age}" x="${r1(leftEdge - w(p.M[i][age]))}" y="${y}" width="${w(p.M[i][age])}" height="${G.barHeight}" fill="${PYRAMID_INK.males}"/>`);
    parts.push(`<rect class="ap-f" data-ap-bar="F" data-age="${age}" x="${rightEdge}" y="${y}" width="${w(p.F[i][age])}" height="${G.barHeight}" fill="${PYRAMID_INK.females}"/>`);
    if (age % 10 === 0) {
      parts.push(`<text class="ap-t ap-age" x="${G.centre}" y="${r1(rowY(age) + G.rowHeight + 1.5)}" font-size="10" text-anchor="middle" fill="${PYRAMID_INK.text}">${age === OPEN_AGE ? "90+" : age}</text>`);
    }
  }

  parts.push(`<path class="ap-outline" data-ap="outline-M" fill="none" stroke="${PYRAMID_INK.text}" stroke-width="1.1" stroke-linejoin="round" d="${ci < 0 ? "" : outlinePath(p.M[ci], scale.max, -1)}"/>`);
  parts.push(`<path class="ap-outline" data-ap="outline-F" fill="none" stroke="${PYRAMID_INK.text}" stroke-width="1.1" stroke-linejoin="round" d="${ci < 0 ? "" : outlinePath(p.F[ci], scale.max, 1)}"/>`);
  parts.push(`<path class="ap-outline ap-outline-ew" data-ap="ew-M" fill="none" stroke="${PYRAMID_INK.text}" stroke-width="1.1" stroke-dasharray="3 2" d=""/>`);
  parts.push(`<path class="ap-outline ap-outline-ew" data-ap="ew-F" fill="none" stroke="${PYRAMID_INK.text}" stroke-width="1.1" stroke-dasharray="3 2" d=""/>`);
  parts.push(`<rect class="ap-cursor" data-ap="cursor" x="8" y="0" width="${G.width - 16}" height="${G.rowHeight}" fill="${PYRAMID_INK.text}" fill-opacity="0.16" display="none"/>`);

  parts.push(`<text class="ap-t ap-axis" x="${G.centre}" y="${plotBottom + 27}" font-size="10" text-anchor="middle" fill="${PYRAMID_INK.muted}" data-ap="axis-label">People at each single year of age (90+ is 90 and over)</text>`);
  // Two source lines. With another area drawn from a different table, the page script
  // rewrites them to name both (SOURCE_LINE_FONT and SOURCE_LINE_ROOM below).
  parts.push(`<text class="ap-t ap-source" x="8" y="${plotBottom + 44}" font-size="${SOURCE_LINE_FONT}" fill="${PYRAMID_INK.muted}" data-ap="source-1">Source: ONS population estimates, detailed time series,</text>`);
  parts.push(`<text class="ap-t ap-source" x="8" y="${plotBottom + 55}" font-size="${SOURCE_LINE_FONT}" fill="${PYRAMID_INK.muted}" data-ap="source-2">${escapeXml(`${sourceShortOf(p)}.`)}</text>`);
  parts.push(`</svg>`);
  return parts.join("");
}

/** What the client script needs, inline in the page: the council's rows and the fixed scales. */
export function pyramidClientData(p: Pyramid) {
  return {
    code: p.code,
    name: p.name,
    years: p.years,
    M: p.M,
    F: p.F,
    scales: pyramidScales(p),
    geometry: PYRAMID_GEOMETRY,
    openAge: OPEN_AGE,
    plotBottom,
    /** The raw largest share behind `scales.share`, so the script can widen the scale for another area. */
    shareLargest: Math.max(largestShare(p), largestShare(data.englandAndWales)),
    prose: p.prose ?? p.name,
    slug: pyramidSlug(p.code),
    areasUrl: PYRAMID_AREAS_PATH,
    jsonBase: PYRAMID_JSON_DIR,
    /** Fixed suggestions beside the picker, in a set order and never by a value. */
    suggestions: compareSuggestions(p.code),
    sourceTable: sourceOf(p).table,
    sourceLine: sourceOf(p).line,
    sourceShort: sourceShortOf(p),
    sourceFont: SOURCE_LINE_FONT,
    sourceRoom: SOURCE_LINE_ROOM
  };
}

// ---------------------------------------------------------------------------
// Compare with another area (I563). Every area with a pyramid has one compact JSON file
// at /data/pyramids/<slug>.json, fetched only when a reader picks it, and the picker
// reads /data/pyramids/areas.json, the list of areas A to Z.
// ---------------------------------------------------------------------------

export const PYRAMID_JSON_DIR = "/data/pyramids/";
export const PYRAMID_AREAS_PATH = "/data/pyramids/areas.json";
export const ENGLAND_AND_WALES_SLUG = "england-and-wales";

/** The slug an area takes in its addresses and in `?compare=`. */
export function pyramidSlug(code: string): string {
  if (code === ENGLAND_AND_WALES) return ENGLAND_AND_WALES_SLUG;
  if (UK_PYRAMID_CODES.includes(code)) return slugifyAreaName(uk.countries[code].name);
  if (isUkCouncil(code)) return slugifyAreaName(uk.areas[code].name);
  const onsName = data.areas[code]?.name;
  if (!onsName) throw new Error(`${code}: no pyramid`);
  return slugifyAreaName(onsName);
}

/** The page that shows an area's own pyramid: England and Wales is on the hub. */
export function pyramidPagePath(code: string): string {
  if (code === ENGLAND_AND_WALES) return PYRAMID_HUB_PATH;
  if (UK_PYRAMID_CODES.includes(code)) return ukPyramidPath(code);
  if (isUkCouncil(code)) return pyramidPath(uk.areas[code].name);
  return pyramidPath(data.areas[code].name);
}

export interface CompareArea { code: string; slug: string; name: string; path: string }

/** Every area with a pyramid: the councils of the UK, England and Wales, and the four UK layer areas, A to Z by name. */
export function pyramidCompareAreas(): CompareArea[] {
  return [ENGLAND_AND_WALES, ...UK_PYRAMID_CODES, ...pyramidCodes(), ...UK_COUNCIL_CODES]
    .map((code) => ({ code, slug: pyramidSlug(code), name: pyramidFor(code)!.name, path: pyramidPagePath(code) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** England and Wales, then the United Kingdom, then Great Britain: a fixed order, leaving out the area itself, two at most. */
export function compareSuggestions(code: string): Array<{ slug: string; name: string; prose: string; path: string }> {
  return [ENGLAND_AND_WALES, "K02000001", "K03000001"]
    .filter((c) => c !== code)
    .slice(0, 2)
    .map((c) => {
      const p = pyramidFor(c)!;
      return { slug: pyramidSlug(c), name: p.name, prose: p.prose ?? p.name, path: pyramidPagePath(c) };
    });
}

/** The compact file for one area, as /data/pyramids/<slug>.json serves it. */
export function pyramidJson(code: string) {
  const p = pyramidFor(code);
  if (!p) throw new Error(`${code}: no pyramid`);
  return { code, slug: pyramidSlug(code), name: p.name, prose: p.prose ?? p.name, path: pyramidPagePath(code), source: sourceOf(p).line, sourceShort: sourceShortOf(p), years: p.years, M: p.M, F: p.F };
}

// ---------------------------------------------------------------------------
// Follow a cohort (I1004, R617). People aged a at mid-Y were born between mid-(Y-a-1)
// and mid-Y-a. A cohort is a span of such birth years; in each year it sits on the ages
// its members have reached. The 90 and over group holds every age from 90 up, so a
// member who reaches it cannot be followed. Kept in step with age-pyramid.js.
// ---------------------------------------------------------------------------

/** People born between mid-`bornFrom` and mid-`bornTo`. */
export interface Cohort { bornFrom: number; bornTo: number }

export interface CohortYear {
  year: number;
  /** Youngest and oldest age counted, or null if no member can be counted that year. */
  ages: [number, number] | null;
  /** Residents at the counted ages: males and females together. */
  size: number;
  /** Single birth years in the span not yet born at mid-year. */
  unbornYears: number;
  /** Single birth years in the span aged 90 or over, inside the open group. */
  openYears: number;
}

export function cohortInYear(p: Pyramid, c: Cohort, year: number): CohortYear {
  if (!(c.bornTo > c.bornFrom)) throw new Error(`cohort ${c.bornFrom} to ${c.bornTo} is empty`);
  const i = yearIndex(p, year);
  const youngest = year - c.bornTo;
  const oldest = year - c.bornFrom - 1;
  const lo = Math.max(0, youngest);
  const hi = Math.min(OPEN_AGE - 1, oldest);
  let size = 0;
  for (let age = lo; age <= hi; age++) size += p.M[i][age] + p.F[i][age];
  return {
    year,
    ages: lo <= hi ? [lo, hi] : null,
    size: lo <= hi ? size : 0,
    unbornYears: Math.max(0, Math.min(c.bornTo - c.bornFrom, -youngest)),
    openYears: Math.max(0, Math.min(c.bornTo - c.bornFrom, oldest - (OPEN_AGE - 1)))
  };
}

/** The first year in the series in which any member of the cohort can be counted, or null. */
export function cohortFirstYear(p: Pyramid, c: Cohort): number | null {
  return p.years.find((y) => cohortInYear(p, c, y).ages !== null) ?? null;
}

/** Change between two years in the words the page uses: "13,914 more", "1.0 years lower". */
export function changeWords(now: number, then: number, more = "more", fewer = "fewer"): string {
  const diff = now - then;
  if (diff === 0) return "no change";
  return `${count(Math.abs(diff))} ${diff > 0 ? more : fewer}`;
}

/** The sentences under the heading. Every number is read from the data. */
export function pyramidSentences(p: Pyramid): string[] {
  const now = summarise(p, PYRAMID_LATEST_YEAR);
  const then = summarise(p, PYRAMID_BASE_YEAR);
  return [
    `At mid-${now.year} ${p.prose ?? p.name} had ${count(now.population)} residents and a median age of ${now.medianAge.toFixed(1)}.`,
    `At mid-${then.year} it had ${count(then.population)} residents and a median age of ${then.medianAge.toFixed(1)}.`
  ];
}

export const PYRAMID_CSV_COLUMNS = ["area_code", "area_name", "year", "sex", "age", "population", "source_id"] as const;

/** Long-format rows for the download: one per year, sex and single year of age. */
export function pyramidCsvRows(p: Pyramid): Array<Record<(typeof PYRAMID_CSV_COLUMNS)[number], string | number>> {
  const rows: Array<Record<(typeof PYRAMID_CSV_COLUMNS)[number], string | number>> = [];
  p.years.forEach((year, i) => {
    for (const [sex, label] of [["M", "male"], ["F", "female"]] as const) {
      p[sex][i].forEach((population, age) => {
        rows.push({ area_code: p.code, area_name: data.areas[p.code]?.name ?? p.name, year, sex: label, age: age === OPEN_AGE ? "90+" : age, population, source_id: sourceOf(p).id });
      });
    }
  });
  return rows;
}

/** "How to cite this page" for a pyramid page, in the shape src/lib/cite.ts gives place pages. */
export function pyramidCitation(opts: { title: string; url: string }): string {
  const year = PYRAMID_PUBLISHED_ISO?.slice(0, 4) ?? String(PYRAMID_LATEST_YEAR + 1);
  const edition = `${PYRAMID_SOURCE.title.split(". ")[0]}, detailed time series ${PYRAMID_BASE_YEAR} to ${PYRAMID_LATEST_YEAR}, table ${PYRAMID_SOURCE.table}${PYRAMID_PUBLISHED_DAY ? ` (published ${PYRAMID_PUBLISHED_DAY})` : ""}`;
  return `UK Demographics (${year}) ${opts.title}. Data: ${PYRAMID_SOURCE.publisher}, ${edition}. Available at: ${opts.url} (Accessed: [date]).`;
}

/** "summer 2027", from the workbook's own sentence about its next publication. */
export const PYRAMID_NEXT_STATED = /scheduled for (.+?)\.?$/.exec(PYRAMID_SOURCE.nextPublication)?.[1] ?? null;

/** "How to cite this page" for a UK layer pyramid page. */
export function ukPyramidCitation(opts: { title: string; url: string; table?: string }): string {
  const year = UK_PYRAMID_PUBLISHED_ISO?.slice(0, 4) ?? String(PYRAMID_LATEST_YEAR + 1);
  const edition = `Population estimates, detailed time series ${PYRAMID_BASE_YEAR} to ${PYRAMID_LATEST_YEAR}, United Kingdom, table ${opts.table ?? "MYEB4"}${UK_PYRAMID_PUBLISHED_DAY ? ` (published ${UK_PYRAMID_PUBLISHED_DAY})` : ""}`;
  return `UK Demographics (${year}) ${opts.title}. Data: ${UK_PYRAMID_SOURCE_DATA.publisher}, ${edition}. Available at: ${opts.url} (Accessed: [date]).`;
}
