/**
 * Moves in from outside the UK and moves out of the UK, for each council, county
 * council area, region and for England and Wales, every year from mid-2011
 * (docs/product/arrivals-departures-by-area-spec-2026-12-02.md).
 *
 * The counts are ONS's, table MYEB3, already held in population-change.json: this
 * file reads them through src/lib/population-change.ts and adds no data. The one thing
 * worked out here is a rate, moves for every 1,000 residents at the start of the year,
 * which is the published count divided by the published population. It is there so
 * that a district and a region can be read on one scale.
 *
 * The charts are SVG strings drawn at build time, in the same shape as the population
 * change charts: each returns its text and mark boxes so the tests can check that no
 * label clips, collides or sits on a bar.
 */
import { textWidth } from "./age-pyramid";
import {
  CHANGE_BASE_YEAR,
  CHANGE_INK,
  CHANGE_LATEST_YEAR,
  CHANGE_PUBLISHED_DAY,
  CHANGE_SOURCE,
  CHANGE_SOURCE_LINE,
  CHART_PAD as PAD,
  CHART_WIDTH,
  Canvas,
  ENGLAND_AND_WALES,
  headSize,
  proseName,
  signed,
  wrapSvg,
  yearTicks,
  type Change,
  type Drawn
} from "./population-change";

export const FLOWS_HUB_PATH = "/migration/by-region/";

const count = (n: number) => n.toLocaleString("en-GB");

/** Moves for every 1,000 residents at the start of the year, to one decimal place. */
export const perThousand = (moves: number, residents: number) => Math.round((moves / residents) * 10000) / 10;
export const rateText = (v: number) => v.toFixed(1);

export interface FlowRow {
  from: number;
  to: number;
  /** Population at mid-`from`, the start of the twelve months. */
  start: number;
  arrivals: number;
  departures: number;
  net: number;
  arrivalRate: number;
  departureRate: number;
}

export function flowRows(c: Change): FlowRow[] {
  return c.years.slice(1).map((to, i) => ({
    from: c.years[i],
    to,
    start: c.population[i],
    arrivals: c.internationalIn[i],
    departures: c.internationalOut[i],
    net: c.internationalIn[i] - c.internationalOut[i],
    arrivalRate: perThousand(c.internationalIn[i], c.population[i]),
    departureRate: perThousand(c.internationalOut[i], c.population[i])
  }));
}

export const latestFlow = (c: Change): FlowRow => flowRows(c).at(-1)!;

export interface FlowTotal { from: number; to: number; arrivals: number; departures: number; net: number }
export function flowTotal(c: Change): FlowTotal {
  const rows = flowRows(c);
  const arrivals = rows.reduce((t, r) => t + r.arrivals, 0);
  const departures = rows.reduce((t, r) => t + r.departures, 0);
  return { from: rows[0].from, to: rows.at(-1)!.to, arrivals, departures, net: arrivals - departures };
}

const netWords = (net: number) => (net > 0 ? `a net gain of ${count(net)}` : net < 0 ? `a net loss of ${count(-net)}` : "no net change");

/**
 * The sentences beside the charts. The first gives the area's own rates; each
 * comparator (its region, then England and Wales) follows with the same two rates.
 */
export function flowSentences(c: Change, comparators: readonly Change[] = []): string[] {
  const l = latestFlow(c);
  const out = [
    `Between mid-${l.from} and mid-${l.to} there were ${rateText(l.arrivalRate)} moves into ${proseName(c)} from outside the UK for every 1,000 residents, and ${rateText(l.departureRate)} moves out of the UK.`
  ];
  const others = comparators.filter((o) => o.code !== c.code);
  if (others.length) {
    const parts = others.map((o, n) => {
      const r = latestFlow(o);
      return `for ${proseName(o)} ${n === 0 ? "the same two figures were " : ""}${rateText(r.arrivalRate)} and ${rateText(r.departureRate)}`;
    });
    const joined = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}`;
    out.push(`${joined[0].toUpperCase()}${joined.slice(1)}.`);
  }
  const t = flowTotal(c);
  out.push(`From mid-${t.from} to mid-${t.to} ONS counts ${count(t.arrivals)} moves in from outside the UK and ${count(t.departures)} moves out, ${netWords(t.net)}.`);
  return out;
}

export const FLOW_RATE_NOTE =
  "The rate is the number of moves in the twelve months divided by the population at the start of them, times 1,000. It is worked out here from the two ONS figures.";

// ---------------------------------------------------------------------------
// Drawing.
// ---------------------------------------------------------------------------

const sourceLines = (k: Canvas, y: number, tail = "Each year runs to 30 June.") => {
  k.text("Source: ONS population estimates, detailed time series,", PAD, y, 9.5, "pc-source", { fill: CHANGE_INK.muted });
  k.text(`table ${CHANGE_SOURCE.table}${CHANGE_PUBLISHED_DAY ? `, published ${CHANGE_PUBLISHED_DAY}` : ""}. ${tail}`, PAD, y + 11, 9.5, "pc-source", { fill: CHANGE_INK.muted });
};

/**
 * Moves in, moves out and the difference, one column per year, three panels on one
 * scale: a column the same height means the same number of moves in each.
 */
export function renderFlowsSvg(c: Change, id = "if-flows"): Drawn {
  const rows = flowRows(c);
  const k = new Canvas();
  const head = `${c.name}, moves in and out of the UK`;
  k.text(head, PAD, 20, headSize(head), "pc-head", { weight: 600 });
  k.text("Moves in the twelve months to each mid-year, on one scale", PAD, 35, 10.5, "pc-sub", { fill: CHANGE_INK.muted });

  const top = roundTop(Math.max(1, ...rows.flatMap((r) => [r.arrivals, r.departures])));
  // The difference panel keeps the scale of the two above it. Below zero it goes as far
  // as the largest loss needs, and never so little that its two labels would touch.
  const gain = Math.max(0, ...rows.map((r) => r.net));
  const loss = Math.max(0, ...rows.map((r) => -r.net));
  const netTop = gain > 0 || loss === 0 ? top : 0;
  const netBottom = loss > 0 ? -Math.max(roundTop(loss), roundTop(top * 0.3)) : 0;
  const FULL = 62;
  const unit = FULL / top;
  const panels = [
    { key: "in", label: "Moves in from outside the UK", value: (r: FlowRow) => r.arrivals, hi: top, lo: 0, total: false, fmt: count },
    { key: "out", label: "Moves out of the UK", value: (r: FlowRow) => r.departures, hi: top, lo: 0, total: false, fmt: count },
    { key: "net", label: "Moves in minus moves out", value: (r: FlowRow) => r.net, hi: netTop, lo: netBottom, total: true, fmt: signed }
  ];
  const tickValues = (p: (typeof panels)[number]) => [...new Set([p.hi, 0, p.lo])];
  const gutter = Math.max(...panels.flatMap((p) => tickValues(p).map((v) => textWidth(p.fmt(v), 10)))) + PAD + 6;
  const left = gutter;
  const right = CHART_WIDTH - PAD;
  const slot = (right - left) / rows.length;
  const barW = Math.min(16, slot * 0.72);
  const ticks = yearTicks(rows);

  let y = 50;
  for (const p of panels) {
    k.text(p.label, PAD, y + 11, 11, "pc-label", { weight: 600 });
    const topY = y + 20;
    const plotH = Math.max((p.hi - p.lo) * unit, FULL / 2);
    const span = p.hi - p.lo;
    const yOf = (v: number) => topY + ((p.hi - v) / span) * plotH;
    for (const v of tickValues(p)) {
      const gy = yOf(v);
      k.line(left, gy, right, gy, v === 0 ? "pc-zero" : "pc-grid", v === 0 ? CHANGE_INK.text : CHANGE_INK.grid, v === 0 ? 1 : 0.6);
      k.text(p.fmt(v), left - 6, gy + 3.5, 10, "pc-tick", { anchor: "end", fill: CHANGE_INK.muted });
    }
    rows.forEach((r, i) => {
      const v = p.value(r);
      const x = left + i * slot + (slot - barW) / 2;
      const y0 = yOf(0);
      const y1 = yOf(v);
      const h = Math.abs(y1 - y0);
      if (h > 0) k.rect(x, Math.min(y0, y1), barW, Math.max(h, 0.6), p.total ? "pc-total" : "pc-part", p.total ? CHANGE_INK.total : CHANGE_INK.part);
    });
    const axisY = topY + plotH + 12;
    for (const t of ticks) {
      const i = rows.findIndex((r) => r.to === t);
      k.text(String(t), left + i * slot + slot / 2, axisY, 10, "pc-tick", { anchor: "middle", fill: CHANGE_INK.muted });
    }
    y = axisY + 12;
  }
  y += 10;
  sourceLines(k, y);
  const height = y + 20;

  const t = flowTotal(c);
  const l = rows.at(-1)!;
  const title = `${c.name}: moves in from outside the UK and moves out of the UK in each year from mid-${CHANGE_BASE_YEAR} to mid-${CHANGE_LATEST_YEAR}`;
  const alt = `Three panels of columns on one scale, one column for each year to mid-${CHANGE_BASE_YEAR + 1} through mid-${CHANGE_LATEST_YEAR}: moves in from outside the UK, moves out of the UK, and moves in minus moves out. In the year to mid-${l.to}: ${count(l.arrivals)} in, ${count(l.departures)} out, difference ${signed(l.net)}. Summed over the whole period: ${count(t.arrivals)} in, ${count(t.departures)} out, difference ${signed(t.net)}. Every value is in the table below the chart. Source: ${CHANGE_SOURCE_LINE}.`;
  return { svg: wrapSvg(id, title, alt, height, k, "if-flows"), width: CHART_WIDTH, height, texts: k.texts, marks: k.marks, alt };
}

/** Keep two line-end labels at least `gap` apart, in their own order, inside [lo, hi]. */
export function spreadLabels(a: number, b: number, gap: number, lo: number, hi: number): [number, number] {
  if (Math.abs(a - b) >= gap) return [Math.min(Math.max(a, lo), hi), Math.min(Math.max(b, lo), hi)];
  const aFirst = a <= b;
  let upper = (a + b) / 2 - gap / 2;
  upper = Math.min(Math.max(upper, lo), hi - gap);
  return aFirst ? [upper, upper + gap] : [upper + gap, upper];
}

/**
 * A round top for an axis: the smallest of 1, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 times a
 * power of ten that is at least the largest value, and never below 1.
 */
export function roundTop(largest: number): number {
  if (largest <= 1) return 1;
  const pow = 10 ** Math.floor(Math.log10(largest));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8]) if (m * pow >= largest) return m * pow;
  return 10 * pow;
}
export const rateTop = roundTop;

export const COMPARE_SHORT = "E&W";

/**
 * Moves in and moves out for every 1,000 residents, as two panels of lines on one
 * scale: the area as a solid line, England and Wales as a dashed one. The two are told
 * apart by line style and by a written label at the line end, not by colour alone.
 */
export function renderRatesSvg(c: Change, compare: Change | null, id = "if-rates"): Drawn {
  const rows = flowRows(c);
  const other = compare && compare.code !== c.code ? flowRows(compare) : null;
  const k = new Canvas();
  const head = `${c.name}, per 1,000 residents`;
  k.text(head, PAD, 20, headSize(head), "pc-head", { weight: 600 });
  k.text("Moves in and out of the UK in the year to each mid-year", PAD, 35, 10.5, "pc-sub", { fill: CHANGE_INK.muted });

  let y = 46;
  const keyRow = (label: string, cls: string, stroke: string, width: number, dash?: string) => {
    k.path([[PAD, y + 7], [PAD + 20, y + 7]], cls, stroke, width, dash);
    k.text(label, PAD + 26, y + 10.5, 10.5, "pc-label");
    y += 15;
  };
  keyRow(c.name, "if-line", CHANGE_INK.part, 2);
  if (other) keyRow(`${compare!.name} (${COMPARE_SHORT})`, "if-compare", CHANGE_INK.text, 1.2, "4 3");
  y += 4;

  const top = rateTop(Math.max(...rows.flatMap((r) => [r.arrivalRate, r.departureRate]), ...(other ?? []).flatMap((r) => [r.arrivalRate, r.departureRate])));
  const left = PAD + textWidth(String(top), 10) + 8;
  const endRoom = Math.max(
    textWidth(rateText(Math.max(rows.at(-1)!.arrivalRate, rows.at(-1)!.departureRate)), 10.5),
    other ? textWidth(`${COMPARE_SHORT} ${rateText(Math.max(other.at(-1)!.arrivalRate, other.at(-1)!.departureRate))}`, 10) : 0
  );
  const right = CHART_WIDTH - PAD - endRoom - 6;
  const slot = (right - left) / rows.length;
  const plotH = 74;
  const ticks = yearTicks(rows);
  const xOf = (i: number) => left + i * slot + slot / 2;

  const panels = [
    { label: "Moves in from outside the UK, for every 1,000 residents", value: (r: FlowRow) => r.arrivalRate },
    { label: "Moves out of the UK, for every 1,000 residents", value: (r: FlowRow) => r.departureRate }
  ];
  for (const p of panels) {
    k.text(p.label, PAD, y + 11, 11, "pc-label", { weight: 600 });
    const topY = y + 20;
    const yOf = (v: number) => topY + ((top - v) / top) * plotH;
    for (const v of [top, 0]) {
      const gy = yOf(v);
      k.line(left, gy, right, gy, v === 0 ? "pc-zero" : "pc-grid", v === 0 ? CHANGE_INK.text : CHANGE_INK.grid, v === 0 ? 1 : 0.6);
      k.text(String(v), left - 6, gy + 3.5, 10, "pc-tick", { anchor: "end", fill: CHANGE_INK.muted });
    }
    if (other) k.path(other.map((r, i) => [xOf(i), yOf(p.value(r))] as [number, number]), "if-compare", CHANGE_INK.text, 1.2, "4 3");
    k.path(rows.map((r, i) => [xOf(i), yOf(p.value(r))] as [number, number]), "if-line", CHANGE_INK.part, 2);

    const own = p.value(rows.at(-1)!);
    const labelX = right + 6;
    if (other) {
      const theirs = p.value(other.at(-1)!);
      const [ya, yb] = spreadLabels(yOf(own), yOf(theirs), 12, topY + 4, topY + plotH);
      k.text(rateText(own), labelX, ya + 3.5, 10.5, "pc-value", { weight: 600 });
      k.text(`${COMPARE_SHORT} ${rateText(theirs)}`, labelX, yb + 3.5, 10, "pc-tick", { fill: CHANGE_INK.muted });
    } else {
      k.text(rateText(own), labelX, Math.min(Math.max(yOf(own), topY + 4), topY + plotH) + 3.5, 10.5, "pc-value", { weight: 600 });
    }
    const axisY = topY + plotH + 12;
    for (const t of ticks) k.text(String(t), xOf(rows.findIndex((r) => r.to === t)), axisY, 10, "pc-tick", { anchor: "middle", fill: CHANGE_INK.muted });
    y = axisY + 12;
  }
  y += 10;
  sourceLines(k, y, "Rates worked out here.");
  const height = y + 20;

  const l = rows.at(-1)!;
  const title = `${c.name}: moves in from outside the UK and moves out of the UK for every 1,000 residents, each year from mid-${CHANGE_BASE_YEAR} to mid-${CHANGE_LATEST_YEAR}`;
  const alt = `Two panels of lines on one scale, one point for each year to mid-${CHANGE_BASE_YEAR + 1} through mid-${CHANGE_LATEST_YEAR}. In the year to mid-${l.to}, ${c.name}: ${rateText(l.arrivalRate)} moves in and ${rateText(l.departureRate)} moves out for every 1,000 residents.${other ? ` ${compare!.name}: ${rateText(other.at(-1)!.arrivalRate)} in and ${rateText(other.at(-1)!.departureRate)} out.` : ""} Every value is in the table below the chart. Source: ${CHANGE_SOURCE_LINE}.`;
  return { svg: wrapSvg(id, title, alt, height, k, "if-rates"), width: CHART_WIDTH, height, texts: k.texts, marks: k.marks, alt };
}

/**
 * One small panel per area, two to a row, in the order given (the caller passes ONS
 * code order): moves in as a solid line and moves out as a dashed one, for every 1,000
 * residents, every panel on one scale.
 */
export function renderAreaGridSvg(areas: readonly Change[], headline: string, id = "if-grid"): Drawn {
  const k = new Canvas();
  k.text(headline, PAD, 20, headSize(headline), "pc-head", { weight: 600 });
  k.text("Moves for every 1,000 residents, each year, on one scale", PAD, 35, 10.5, "pc-sub", { fill: CHANGE_INK.muted });
  let y = 46;
  k.path([[PAD, y + 7], [PAD + 20, y + 7]], "if-line", CHANGE_INK.part, 2);
  k.text("Moves in from outside the UK", PAD + 26, y + 10.5, 10.5, "pc-label");
  y += 15;
  k.path([[PAD, y + 7], [PAD + 20, y + 7]], "if-compare", CHANGE_INK.text, 1.2, "4 3");
  k.text("Moves out of the UK", PAD + 26, y + 10.5, 10.5, "pc-label");
  y += 22;

  const all = areas.map((a) => flowRows(a));
  const top = rateTop(Math.max(...all.flat().flatMap((r) => [r.arrivalRate, r.departureRate])));
  const GAP = 10;
  const colW = (CHART_WIDTH - 2 * PAD - GAP) / 2;
  const tickRoom = textWidth(String(top), 10) + 6;
  const endRoom = textWidth("out 00.0", 10) + 5;
  const plotH = 52;
  const rowH = 16 + plotH + 26;

  areas.forEach((a, n) => {
    const rows = all[n];
    const x0 = PAD + (n % 2) * (colW + GAP);
    const y0 = y + Math.floor(n / 2) * rowH;
    k.text(a.name, x0, y0 + 10, 10.5, "pc-label", { weight: 600 });
    const topY = y0 + 18;
    const left = x0 + tickRoom;
    const right = x0 + colW - endRoom;
    const slot = (right - left) / rows.length;
    const xOf = (i: number) => left + i * slot + slot / 2;
    const yOf = (v: number) => topY + ((top - v) / top) * plotH;
    for (const v of [top, 0]) {
      const gy = yOf(v);
      k.line(left, gy, right, gy, v === 0 ? "pc-zero" : "pc-grid", v === 0 ? CHANGE_INK.text : CHANGE_INK.grid, v === 0 ? 1 : 0.6);
      k.text(String(v), left - 5, gy + 3.5, 10, "pc-tick", { anchor: "end", fill: CHANGE_INK.muted });
    }
    k.path(rows.map((r, i) => [xOf(i), yOf(r.departureRate)] as [number, number]), "if-compare", CHANGE_INK.text, 1.2, "4 3");
    k.path(rows.map((r, i) => [xOf(i), yOf(r.arrivalRate)] as [number, number]), "if-line", CHANGE_INK.part, 2);
    const l = rows.at(-1)!;
    const [ya, yb] = spreadLabels(yOf(l.arrivalRate), yOf(l.departureRate), 12, topY + 4, topY + plotH);
    k.text(`in ${rateText(l.arrivalRate)}`, right + 5, ya + 3.5, 10, "pc-value", { weight: 600 });
    k.text(`out ${rateText(l.departureRate)}`, right + 5, yb + 3.5, 10, "pc-tick", { fill: CHANGE_INK.muted });
    k.text(String(rows[0].to), left, topY + plotH + 13, 10, "pc-tick", { fill: CHANGE_INK.muted });
    k.text(String(l.to), right, topY + plotH + 13, 10, "pc-tick", { anchor: "end", fill: CHANGE_INK.muted });
  });
  y += Math.ceil(areas.length / 2) * rowH + 6;
  sourceLines(k, y, "Rates worked out here.");
  const height = y + 20;

  const latest = areas.map((a, n) => `${a.name} ${rateText(all[n].at(-1)!.arrivalRate)} in and ${rateText(all[n].at(-1)!.departureRate)} out`).join("; ");
  const title = `${headline}: moves in from outside the UK and moves out of the UK for every 1,000 residents, mid-${CHANGE_BASE_YEAR} to mid-${CHANGE_LATEST_YEAR}`;
  const alt = `${areas.length} small panels of two lines on one scale, one point for each year to mid-${CHANGE_BASE_YEAR + 1} through mid-${CHANGE_LATEST_YEAR}. In the year to mid-${CHANGE_LATEST_YEAR}, for every 1,000 residents: ${latest}. Every value is in the table below the chart. Source: ${CHANGE_SOURCE_LINE}.`;
  return { svg: wrapSvg(id, title, alt, height, k, "if-grid"), width: CHART_WIDTH, height, texts: k.texts, marks: k.marks, alt };
}

export const isEnglandAndWales = (c: Change) => c.code === ENGLAND_AND_WALES;
