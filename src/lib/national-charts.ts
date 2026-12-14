/**
 * The two time series charts on /national/: NINo registrations to adult overseas
 * nationals (DWP) and the share of births to mothers born outside the UK (ONS).
 *
 * Drawn on the chart text rules the place page charts follow since PR 203
 * (src/lib/chart-text.ts): every label is 9 px or more on a 390 px phone, ticks are
 * round steps from src/lib/chart-axis.ts, and no label sits on the line or on another
 * label. Each chart is laid out twice, a wide picture for screens over 640 px and a
 * narrow one for phones, as NinoHistoricalChart.astro does. Every value is read from
 * its data file here and nowhere else; tests/national-charts.test.ts reads each plotted
 * point back to the file.
 */
import ninoHistorical from "../data/live/nino-historical.json";
import birthsHistory from "../data/live/births-history-national.json";
import { roundAxis } from "./chart-axis";
import { LABEL_MARGIN, FONT_BOX, textWidth } from "./chart-text";

export interface Series {
  id: string;
  years: number[];
  values: number[];
  /** Text for a value on the chart and its axis. */
  format: (v: number) => string;
  /** Text for a value in the table twin: the figure as published. */
  formatExact: (v: number) => string;
  /** Indices of the points that carry a value label. */
  marked: Array<{ index: number; prefix: string }>;
  valueHeading: string;
  area: boolean;
  /** About how many gaps between ticks: chart-axis.ts picks a round step near max / intervals. */
  intervals: number;
}

const nino = ninoHistorical as unknown as { years: number[]; national: { totalByYear: number[] } };
const births = birthsHistory as unknown as { years: number[]; nonUkBornMotherPct: number[]; nonUkBornMother: number[]; totalBirths: number[] };

const whole = (v: number) => v.toLocaleString("en-GB");
/** 1,073,103 as "1.07m", 569,659 as "570k", 0 as "0". */
export function compact(v: number): string {
  if (v >= 1_000_000) return `${+(v / 1_000_000).toFixed(2)}m`;
  if (v >= 1_000) return `${Math.round(v / 1_000)}k`;
  return String(v);
}

function peakIndex(values: number[]): number {
  return values.reduce((best, v, i) => (v > values[best] ? i : best), 0);
}

export function ninoSeries(): Series {
  const values = nino.national.totalByYear;
  const last = values.length - 1;
  const peak = peakIndex(values);
  const marked = [{ index: peak, prefix: "Peak " }];
  if (last !== peak) marked.push({ index: last, prefix: "" });
  return {
    id: "nino",
    years: nino.years,
    values,
    format: compact,
    formatExact: whole,
    marked,
    valueHeading: "Registrations",
    area: true,
    intervals: 6
  };
}

export function birthsSeries(): Series {
  const values = births.nonUkBornMotherPct;
  const last = values.length - 1;
  const peak = peakIndex(values);
  const marked = [{ index: 0, prefix: "" }];
  if (peak !== 0 && peak !== last) marked.push({ index: peak, prefix: "" });
  if (last !== 0) marked.push({ index: last, prefix: "" });
  return {
    id: "births",
    years: births.years,
    values,
    format: (v) => `${v}%`,
    formatExact: (v) => `${v.toFixed(1)}%`,
    marked,
    valueHeading: "Share of births",
    area: false,
    intervals: 4
  };
}

/** The other columns of the births table twin, as published. */
export const birthsCounts = { nonUk: births.nonUkBornMother, total: births.totalBirths };

export interface Layout {
  name: "wide" | "narrow";
  width: number;
  height: number;
  pad: { top: number; right: number; bottom: number; left: number };
  /** Text size in viewBox units. */
  text: number;
}

/**
 * Narrow: drawn about 340 px wide in a 390 px screen's column, so 11 units is about
 * 9.8 px. Wide: shown from 641 px up, where the chart is at least about 600 px wide,
 * so 12 units is 10 px or more.
 */
export const LAYOUTS: Layout[] = [
  { name: "wide", width: 720, height: 250, pad: { top: 16, right: 20, bottom: 30, left: 52 }, text: 12 },
  { name: "narrow", width: 380, height: 250, pad: { top: 16, right: 12, bottom: 30, left: 44 }, text: 11 }
];

export interface Box { x0: number; y0: number; x1: number; y1: number }

export interface Placed {
  text: string;
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
  box: Box;
}

export interface Picture {
  layout: Layout;
  points: Array<{ x: number; y: number; year: number; value: number }>;
  linePath: string;
  areaPath: string | null;
  yTicks: Array<{ value: number; y: number; label: Placed }>;
  xTicks: Placed[];
  markers: Array<{ x: number; y: number; label: Placed; index: number }>;
  axis: { lo: number; hi: number };
  plot: Box;
  /** Value at a y position: used by the test to read the plotted points back. */
  valueAt: (y: number) => number;
}

function placeText(text: string, x: number, y: number, anchor: Placed["anchor"], size: number): Placed {
  const w = textWidth(text, size);
  const x0 = anchor === "start" ? x : anchor === "end" ? x - w : x - w / 2;
  return { text, x, y, anchor, box: { x0, y0: y - FONT_BOX.serif.ascent * size, x1: x0 + w, y1: y + FONT_BOX.serif.descent * size } };
}

export function boxesMeet(a: Box, b: Box, margin = LABEL_MARGIN): boolean {
  return a.x0 < b.x1 + margin && b.x0 < a.x1 + margin && a.y0 < b.y1 + margin && b.y0 < a.y1 + margin;
}

/** True when any part of the polyline passes within margin of the box. */
export function lineMeetsBox(points: Array<{ x: number; y: number }>, b: Box, margin = LABEL_MARGIN): boolean {
  const g = { x0: b.x0 - margin, y0: b.y0 - margin, x1: b.x1 + margin, y1: b.y1 + margin };
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1];
    const q = points[i];
    // Clip the segment to the box (Liang and Barsky).
    let t0 = 0;
    let t1 = 1;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    let hit = true;
    for (const [pp, qq] of [[-dx, p.x - g.x0], [dx, g.x1 - p.x], [-dy, p.y - g.y0], [dy, g.y1 - p.y]] as const) {
      if (pp === 0) {
        if (qq < 0) { hit = false; break; }
      } else {
        const r = qq / pp;
        if (pp < 0) { if (r > t1) { hit = false; break; } if (r > t0) t0 = r; }
        else { if (r < t0) { hit = false; break; } if (r < t1) t1 = r; }
      }
    }
    if (hit && t0 <= t1) return true;
  }
  return false;
}

const inside = (b: Box, area: Box) => b.x0 >= area.x0 && b.x1 <= area.x1 && b.y0 >= area.y0 && b.y1 <= area.y1;

export function drawSeries(s: Series, L: Layout): Picture {
  const { width, height, pad, text } = L;
  const plot: Box = { x0: pad.left, y0: pad.top, x1: width - pad.right, y1: height - pad.bottom };
  const axis = roundAxis(0, Math.max(...s.values), { intervals: s.intervals, floor: 0 });
  const first = s.years[0];
  const span = Math.max(s.years[s.years.length - 1] - first, 1);
  const x = (year: number) => plot.x0 + ((year - first) / span) * (plot.x1 - plot.x0);
  const y = (v: number) => plot.y1 - ((v - axis.lo) / (axis.hi - axis.lo)) * (plot.y1 - plot.y0);
  const valueAt = (py: number) => axis.lo + ((plot.y1 - py) / (plot.y1 - plot.y0)) * (axis.hi - axis.lo);
  const points = s.values.map((value, i) => ({ x: x(s.years[i]), y: y(value), year: s.years[i], value }));
  const r = (n: number) => n.toFixed(2);
  const linePath = points.map((p, i) => `${i ? "L" : "M"}${r(p.x)},${r(p.y)}`).join(" ");
  const areaPath = s.area ? `${linePath} L${r(plot.x1)},${r(plot.y1)} L${r(plot.x0)},${r(plot.y1)} Z` : null;

  const yTicks = axis.ticks.map((value) => ({ value, y: y(value), label: placeText(s.format(value), plot.x0 - 6, y(value) + text * 0.35, "end", text) }));

  // Year labels: the first and last always, then every fifth year that clears them.
  const xTicks: Placed[] = [];
  const baseline = height - 10;
  const tryYear = (year: number) => {
    const anchor: Placed["anchor"] = year === first ? "start" : year === s.years[s.years.length - 1] ? "end" : "middle";
    const t = placeText(String(year), x(year), baseline, anchor, text);
    if (!xTicks.some((o) => boxesMeet(o.box, t.box, LABEL_MARGIN * 3))) xTicks.push(t);
  };
  tryYear(first);
  tryYear(s.years[s.years.length - 1]);
  for (const year of s.years) if (year % 5 === 0) tryYear(year);
  xTicks.sort((a, b) => a.x - b.x);

  // Value labels: the first position that stays inside the chart and clear of the line,
  // the axis labels and the labels already placed.
  const markers: Picture["markers"] = [];
  const taken: Box[] = yTicks.map((t) => t.label.box);
  const room: Box = { x0: 0, y0: 0, x1: width, y1: plot.y1 - 2 };
  const dot = (i: number): Box => ({ x0: points[i].x - 5, y0: points[i].y - 5, x1: points[i].x + 5, y1: points[i].y + 5 });
  for (const m of s.marked) {
    const p = points[m.index];
    const others = s.marked.filter((o) => o.index !== m.index).map((o) => dot(o.index));
    // At the first or last year the year is already printed under the point, so when the
    // full label finds no clear place the value alone is tried.
    const atEnd = m.index === 0 || m.index === points.length - 1;
    const labels = [`${m.prefix}${p.year}: ${s.format(p.value)}`, ...(atEnd && !m.prefix ? [s.format(p.value)] : [])];
    const gap = 8;
    const up = p.y - gap;
    const down = p.y + gap + FONT_BOX.serif.ascent * text;
    const mid = p.y + text * 0.35;
    const candidates = labels.flatMap((label) => [
      placeText(label, p.x, up, "middle", text),
      placeText(label, p.x - 4, up, "end", text),
      placeText(label, p.x + 4, up, "start", text),
      placeText(label, p.x - gap, mid, "end", text),
      placeText(label, p.x + gap, mid, "start", text),
      placeText(label, p.x, down, "middle", text),
      placeText(label, p.x - 4, down, "end", text),
      placeText(label, p.x + 4, down, "start", text),
      placeText(label, p.x - gap, up - text, "end", text),
      placeText(label, p.x - gap, down + text, "end", text)
    ]);
    const chosen = candidates.find((c) => inside(c.box, room) && !lineMeetsBox(points, c.box) && ![...taken, ...others].some((b) => boxesMeet(b, c.box)));
    if (!chosen) throw new Error(`national chart ${s.id} (${L.name}): no clear place for the label "${labels[0]}"`);
    taken.push(chosen.box);
    markers.push({ x: p.x, y: p.y, label: chosen, index: m.index });
  }

  return { layout: L, points, linePath, areaPath, yTicks, xTicks, markers, axis, plot, valueAt };
}
