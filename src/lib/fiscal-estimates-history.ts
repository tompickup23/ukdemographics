/**
 * Read src/data/live/fiscal-estimates-history.json (built by
 * scripts/build/build-fiscal-estimates-history.mjs) for /migration/fiscal-estimates/, and
 * draw its charts as inline SVG strings.
 *
 * Rules the charts keep, from the research behind the page (Reports, research G, section 5):
 * no line joins figures from different studies; a line is drawn only inside one study's
 * own series, with that study's UK-born line beside it; totals over a span are bars, not
 * spread into years; OBR scenarios, HMRC tax by nationality and asylum spending never
 * share an axis with the estimates.
 */
import data from "../data/live/fiscal-estimates-history.json";

type Doc = { publisher: string; cite: string; title: string; reference: string; url: string; held_copy: boolean };
export const SOURCES = data.sources as unknown as Record<string, Doc>;
export const REGISTER = data.register as any[];
export const SPANS = data.spans as any[];
export const A8 = data.a8 as any[];
export const OBR = data.obr as any[];
export const HMRC = data.hmrc as any[];
export const ASYLUM = data.asylum as any[];
export const LEFT_OUT = data.left_out as { what: string; why: string }[];
export const DF_SERIES = data.series.df_2013 as { year: number; all_immigrants: number; natives: number; eea: number; non_eea: number; relative_ratio: number }[];
export const IPPR_SERIES = data.series.ippr_2005 as any[];
export const QUOTES = data.quotes as { id: string; source: string; quote: string; page: string }[];
export const quote = (id: string) => QUOTES.find((q) => q.id === id);

/** Narrative Harvard form for running text and tables: "Dustmann and Frattini (2013)". */
export const cite = (id: string) => {
  const c = SOURCES[id]?.cite ?? id;
  const m = c.match(/^(.*), ((?:\d{4}[a-z]?)|n\.d\.)$/);
  return m ? `${m[1]} (${m[2]})` : c;
};

/** £ million with the sign in words: "plus £1,880m", "minus £143m". */
export function gbpM(v: number | null | undefined): string {
  if (v === null || v === undefined) return "Not given";
  if (v === 0) return "£0m";
  return `${v < 0 ? "minus" : "plus"} £${Math.abs(v).toLocaleString("en-GB")}m`;
}

/** £ billion to one decimal place with the sign in words. */
export function gbpBn(m: number | null | undefined): string {
  if (m === null || m === undefined) return "Not given";
  const b = Math.round(Math.abs(m) / 100) / 10;
  if (b === 0) return "£0bn";
  return `${m < 0 ? "minus" : "plus"} £${b.toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}bn`;
}

/** £ thousand as printed by the Home Office, shown in £ million to the nearest million. */
export const gbpK = (k: number) => `£${Math.round(k / 1000).toLocaleString("en-GB")}m`;

export const ratio = (v: number | null | undefined) => (v === null || v === undefined ? "Not given" : v.toFixed(2));

/** Years of the single-year estimates and spans, for page text. */
export const FIRST_YEAR = Math.min(...REGISTER.map((r) => r.period.start), ...SPANS.map((s) => s.period.start));
export const LAST_YEAR = Math.max(...REGISTER.map((r) => r.period.end));
export const DF_FIRST = DF_SERIES[0].year;
export const DF_LAST = DF_SERIES[DF_SERIES.length - 1].year;
export const UK_BORN_SWING = (() => {
  const max = DF_SERIES.reduce((a, r) => (r.natives > a.natives ? r : a));
  const min = DF_SERIES.reduce((a, r) => (r.natives < a.natives ? r : a));
  return { high: max, low: min };
})();

/** Studies in the single-year panel, in order of first year covered, with mark and colour. */
const SINGLE_STUDIES = Array.from(new Set(REGISTER.map((r) => r.study)));
const MARKS = ["circle", "square", "triangle", "diamond", "cross", "ring"] as const;
export const STUDY_STYLE: Record<string, { cls: string; mark: (typeof MARKS)[number] }> = Object.fromEntries(
  SINGLE_STUDIES.map((s, i) => [s, { cls: `fh-s${(i % MARKS.length) + 1}`, mark: MARKS[i % MARKS.length] }])
);
export const SINGLE_LEGEND = SINGLE_STUDIES.map((s) => ({ study: s, cite: cite(s), ...STUDY_STYLE[s] }));

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function mark(kind: string, x: number, y: number, cls: string): string {
  const r = 5;
  switch (kind) {
    case "square":
      return `<rect class="${cls}" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}"/>`;
    case "triangle":
      return `<path class="${cls}" d="M${x} ${y - r - 1}L${x + r + 1} ${y + r}L${x - r - 1} ${y + r}Z"/>`;
    case "diamond":
      return `<path class="${cls}" d="M${x} ${y - r - 1}L${x + r + 1} ${y}L${x} ${y + r + 1}L${x - r - 1} ${y}Z"/>`;
    case "cross":
      return `<path class="${cls} fh-cross" d="M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}"/>`;
    case "ring":
      return `<circle class="${cls} fh-ring" cx="${x}" cy="${y}" r="${r}"/>`;
    default:
      return `<circle class="${cls}" cx="${x}" cy="${y}" r="${r}"/>`;
  }
}

const niceStep = (span: number) => {
  const raw = span / 5;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? raw;
};

function yAxis(min: number, max: number) {
  const step = niceStep(max - min);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let t = lo; t <= hi + 1e-9; t += step) ticks.push(Math.round(t * 1000) / 1000);
  return { lo, hi, ticks };
}

const bnTick = (b: number) => (b === 0 ? "£0" : `${b < 0 ? "minus " : ""}£${Math.abs(b).toLocaleString("en-GB")}bn`);

/** Dot chart: one mark per study and year, nothing joined. £ billion, prices of each year. */
export function renderDotChart(idBase: string): string {
  const W = 480, H = 300, L = 96, R = 12, T = 14, B = 40;
  const pts = REGISTER.map((r) => ({ r, x: r.period.start, y: r.value_m / 1000 }));
  const xs = pts.map((p) => p.x);
  const x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1;
  const ax = yAxis(Math.min(0, ...pts.map((p) => p.y)), Math.max(0, ...pts.map((p) => p.y)));
  const X = (v: number) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
  const Y = (v: number) => T + ((ax.hi - v) / (ax.hi - ax.lo)) * (H - T - B);
  const out: string[] = [];
  out.push(`<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${idBase}-t ${idBase}-d" class="fh-svg">`);
  out.push(`<title id="${idBase}-t">Estimates for a single year, by study</title>`);
  out.push(
    `<desc id="${idBase}-d">${esc(
      `One mark for each study and year from ${Math.min(...xs)} to ${Math.max(...xs)}, in pounds of the year. Marks from different studies are not joined. Every value is in the register table below.`
    )}</desc>`
  );
  for (const t of ax.ticks) {
    out.push(`<line class="${t === 0 ? "fh-zero" : "fh-grid"}" x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}"/>`);
    out.push(`<text class="fh-tick" x="${L - 6}" y="${Y(t) + 4.5}" text-anchor="end">${bnTick(t)}</text>`);
  }
  for (let yr = Math.ceil(x0 / 5) * 5; yr <= x1; yr += 5) {
    out.push(`<text class="fh-tick" x="${X(yr)}" y="${H - B + 18}" text-anchor="middle">${yr}</text>`);
  }
  out.push(`<text class="fh-tick" x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">First year covered</text>`);
  for (const p of pts) {
    const st = STUDY_STYLE[p.r.study];
    out.push(`<g data-fh-dot="${p.r.id}">${mark(st.mark, X(p.x), Y(p.y), st.cls)}</g>`);
  }
  out.push(`</svg>`);
  return out.join("");
}

/** Horizontal bars for totals over a span, £ billion at 2011 prices. */
export function renderSpanBars(idBase: string): string {
  const W = 480, rowH = 64, T = 10, L = 36, R = 30;
  const H = T + SPANS.length * rowH + 44;
  const vals = SPANS.map((s) => s.value_m / 1000);
  const ax = yAxis(Math.min(0, ...vals), Math.max(0, ...vals));
  const X = (v: number) => L + ((v - ax.lo) / (ax.hi - ax.lo)) * (W - L - R);
  const out: string[] = [];
  out.push(`<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${idBase}-t ${idBase}-d" class="fh-svg">`);
  out.push(`<title id="${idBase}-t">Totals over a span of years, two studies of the same data</title>`);
  out.push(`<desc id="${idBase}-d">${esc(SPANS.map((s) => `${cite(s.study)}, ${s.period.label}: ${gbpBn(s.value_m)}`).join(". "))}. In pounds of 2011.</desc>`);
  for (const t of ax.ticks) {
    out.push(`<line class="${t === 0 ? "fh-zero" : "fh-grid"}" x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${T + SPANS.length * rowH}"/>`);
    out.push(`<text class="fh-tick" x="${X(t)}" y="${T + SPANS.length * rowH + 18}" text-anchor="middle">${t === 0 ? "£0" : `${t < 0 ? "minus " : ""}${Math.abs(t)}`}</text>`);
  }
  out.push(`<text class="fh-tick" x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">£ billion, pounds of 2011</text>`);
  SPANS.forEach((s, i) => {
    const y = T + i * rowH;
    const v = s.value_m / 1000;
    const a = X(Math.min(0, v)), b = X(Math.max(0, v));
    const cls = STUDY_STYLE[s.study]?.cls ?? (s.study === "migrationwatch_2014" ? "fh-s5" : "fh-s4");
    out.push(`<text class="fh-label" x="12" y="${y + 14}">${esc(`${cite(s.study)}, ${s.period.label}`)}</text>`);
    out.push(`<text class="fh-label" x="12" y="${y + 31}">${esc(s.group === "recent" ? "Recent arrivals: " : "All immigrants: ")}<tspan class="fh-val">${esc(gbpBn(s.value_m))}</tspan></text>`);
    out.push(`<rect class="${cls}" data-fh-span="${s.id}" x="${a}" y="${y + 38}" width="${Math.max(1, b - a)}" height="16"/>`);
  });
  out.push(`</svg>`);
  return out.join("");
}

type Line = { label: string; cls: string; points: { x: number; y: number }[] };

/** Lines inside one study's own series. y in £ billion unless `ratioAxis`. */
export function renderLines(idBase: string, title: string, desc: string, lines: Line[], opts: { ratioAxis?: boolean; xLabel?: (x: number) => string } = {}): string {
  const W = 480, H = 280, L = opts.ratioAxis ? 46 : 96, R = 14, T = 14, B = 40;
  const all = lines.flatMap((l) => l.points);
  const xs = all.map((p) => p.x);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const ys = all.map((p) => p.y);
  const ax = opts.ratioAxis ? yAxis(Math.min(0.8, ...ys), Math.max(1.2, ...ys)) : yAxis(Math.min(0, ...ys), Math.max(0, ...ys));
  const X = (v: number) => L + ((v - x0) / Math.max(1, x1 - x0)) * (W - L - R);
  const Y = (v: number) => T + ((ax.hi - v) / (ax.hi - ax.lo)) * (H - T - B);
  const ref = opts.ratioAxis ? 1 : 0;
  const out: string[] = [];
  out.push(`<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${idBase}-t ${idBase}-d" class="fh-svg">`);
  out.push(`<title id="${idBase}-t">${esc(title)}</title><desc id="${idBase}-d">${esc(desc)}</desc>`);
  for (const t of ax.ticks) {
    out.push(`<line class="${t === ref ? "fh-zero" : "fh-grid"}" x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}"/>`);
    out.push(`<text class="fh-tick" x="${L - 6}" y="${Y(t) + 4.5}" text-anchor="end">${opts.ratioAxis ? t.toFixed(2) : bnTick(t)}</text>`);
  }
  const span = x1 - x0;
  const step = span > 10 ? 4 : 1;
  for (let x = x0; x <= x1; x += step) out.push(`<text class="fh-tick" x="${X(x)}" y="${H - B + 18}" text-anchor="${x === x0 ? "start" : x + step > x1 ? "end" : "middle"}">${esc(opts.xLabel ? opts.xLabel(x) : String(x))}</text>`);
  for (const l of lines) {
    const d = l.points.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join("");
    out.push(`<path class="fh-line ${l.cls}" d="${d}" data-fh-line="${esc(l.label)}"/>`);
    for (const p of l.points) out.push(`<circle class="fh-pt ${l.cls}" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="3"/>`);
  }
  out.push(`</svg>`);
  return out.join("");
}

export const dfLines = (): Line[] => [
  { label: "Immigrants", cls: "fh-s1", points: DF_SERIES.map((r) => ({ x: r.year, y: r.all_immigrants / 1000 })) },
  { label: "UK-born", cls: "fh-uk", points: DF_SERIES.map((r) => ({ x: r.year, y: r.natives / 1000 })) }
];
export const ipprLines = (): Line[] => [
  { label: "Immigrants", cls: "fh-s1", points: IPPR_SERIES.map((r) => ({ x: r.start, y: r.migrant_net.value / 1000 })) },
  { label: "UK-born", cls: "fh-uk", points: IPPR_SERIES.map((r) => ({ x: r.start, y: r.uk_born_net.value / 1000 })) }
];
export const ratioLines = (): Line[] => [
  { label: cite("df_2013"), cls: "fh-s1", points: DF_SERIES.map((r) => ({ x: r.year, y: r.relative_ratio })) },
  { label: cite("ippr_2005"), cls: "fh-s2", points: IPPR_SERIES.map((r) => ({ x: r.start, y: r.ratio_of_ratios.value })) }
];

export const fiscalYear = (start: number) => `${start}/${String((start + 1) % 100).padStart(2, "0")}`;
/** "2013-14" as "2013/14". */
export const slashYear = (y: string) => y.replace("-", "/");

/** HMRC rows by year, EEA and non-EEA side by side, in two runs. */
export function hmrcRows() {
  const years = Array.from(new Set(HMRC.map((h) => h.year)));
  return years.map((year) => {
    const eea = HMRC.find((h) => h.year === year && h.group === "eea");
    const non = HMRC.find((h) => h.year === year && h.group === "non_eea");
    return { year: slashYear(year), run: eea.run as string, eea, non };
  });
}

/** Every source the page cites, in reference list order (author, then year). */
export const REFERENCES = Object.entries(SOURCES)
  .map(([id, d]) => ({ id, ...d }))
  .sort((a, b) => a.reference.localeCompare(b.reference));

/** A legend swatch that matches a study's mark in the dot chart. */
export function legendMark(kind: string, cls: string): string {
  return `<svg viewBox="0 0 14 14" aria-hidden="true" class="fh-key">${mark(kind, 7, 7, cls).replace(/r="5"/, 'r="5"')}</svg>`;
}
