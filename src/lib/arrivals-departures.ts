/**
 * Arrivals and departures (/migration/arrivals-and-departures/).
 *
 * Observed counts from four official releases, read from the committed JSON at build
 * time. Nothing here is modelled, estimated or interpolated: every figure the page
 * prints is a cell of a data file, and tests/arrivals-departures.test.ts re-reads each
 * one. Groups and routes keep the publisher's order; nothing is sorted by value.
 * The one exception to "observed" is the OBR's published age profile for the average
 * resident, shown on its own and never multiplied by the flows.
 */
import flowsJson from "../data/live/migration-flows.json";
import ltimJson from "../data/live/ons-ltim.json";
import payeJson from "../data/live/visa-holder-paye.json";
import ucJson from "../data/live/uc-immigration-status.json";
import journeyJson from "../data/live/migrant-journey.json";
import { chart413Cumulative, yearlyFromCumulative } from "./fiscal-ledger";

const flows = flowsJson as any;
const ltim = ltimJson as any;
const paye = payeJson as any;
const uc = ucJson as any;
const journey = journeyJson as any;

export const PAGE_PATH = "/migration/arrivals-and-departures/";

/* ------------------------------------------------------------------ labels */

/** Publisher labels that carry a spaced dash, given a display label without one. */
const DISPLAY_LABELS: Record<string, string> = {
  "Dependant - Global Business Mobility": "Global Business Mobility dependant",
  "CTA - UK, Ireland, Right of Abode": "CTA (UK, Ireland, Right of Abode)"
};

/** A publisher string as the page prints it: known labels mapped, any other spaced dash made a colon. */
export function display(text: string | null | undefined): string {
  if (text === null || text === undefined) return "";
  let out = String(text);
  for (const [from, to] of Object.entries(DISPLAY_LABELS)) out = out.split(from).join(to);
  return out.replace(/\s+[‐-―-]\s+/g, ": ");
}

/** A table title without its trailing note and definition references. */
export function tableTitle(title: string): string {
  return display(title.replace(/(\s*\[[^\]]*\])+\s*$/, "").trim());
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT_MONTHS: Record<string, string> = { Jan: "January", Feb: "February", Mar: "March", Apr: "April", May: "May", Jun: "June", Jul: "July", Aug: "August", Sep: "September", Oct: "October", Nov: "November", Dec: "December" };

/** "YE Jun 26" (with or without P or R markers) as "year ending June 2026". */
export function periodLong(period: string): string {
  const m = /^YE\s+([A-Z][a-z]{2})\s+(\d{2})/.exec(period.trim());
  if (!m) return period;
  return `year ending ${SHORT_MONTHS[m[1]] ?? m[1]} 20${m[2]}`;
}

/** The period code without P or R markers. */
export const periodStem = (period: string) => period.replace(/(\s+[PR])+$/, "").trim();

/** "2026-08" as "August 2026". */
export function monthLong(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

export const fmt = (v: number | null | undefined) => (v === null || v === undefined ? "Not available" : v.toLocaleString("en-GB"));
/** A count as a percentage of a total, rounded once to one decimal place. */
export const pctOf = (count: number | null | undefined, total: number | null | undefined) =>
  typeof count === "number" && typeof total === "number" && total > 0 ? `${(Math.round((count * 1000) / total) / 10).toFixed(1)}%` : "Not available";
export const fmtPct = (share: number | null | undefined) => (share === null || share === undefined ? "Not available" : `${(share * 100).toFixed(1)}%`);
export const fmtGbp = (v: number | null | undefined) => (v === null || v === undefined ? "Not available" : `£${v.toLocaleString("en-GB")}`);
export const fmtGbpM = (v: number | null | undefined) =>
  v === null || v === undefined ? "Not available" : `£${v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}m`;

/* --------------------------------------------------------- flow pyramid */

export type FlowGroupKey = "british" | "eu_plus_visa" | "eu_settled" | "non_eu_plus";
export type Flow = "immigration" | "emigration" | "net_migration";
export type Sex = "all" | "male" | "female";
export type BandKey = "under_16" | "16_24" | "25_34" | "35_44" | "45_54" | "55_64" | "65_plus";

/** ONS's order, Tables 7a to 7d. */
export const FLOW_GROUPS: { key: FlowGroupKey; label: string; what: string }[] = [
  { key: "british", label: "British nationals", what: "British nationals as ONS defines them for these estimates, from National Insurance and Migrant Worker Scan records (definition 2 in the ONS workbook)." },
  { key: "eu_plus_visa", label: "EU+ nationals holding a visa", what: "Nationals of the EU, Norway, Iceland, Liechtenstein and Switzerland who came on a visa." },
  { key: "eu_settled", label: "EU+ nationals with settled status", what: "EU+ nationals moving under the EU Settlement Scheme." },
  { key: "non_eu_plus", label: "Non-EU+ nationals", what: "Nationals of every other country, British nationals excepted." }
];

/** ONS's age bands, youngest first. */
export const AGE_BANDS: { key: BandKey; label: string }[] = [
  { key: "under_16", label: "Under 16" },
  { key: "16_24", label: "16 to 24" },
  { key: "25_34", label: "25 to 34" },
  { key: "35_44", label: "35 to 44" },
  { key: "45_54", label: "45 to 54" },
  { key: "55_64", label: "55 to 64" },
  { key: "65_plus", label: "65 and over" }
];

export interface FlowRow {
  period: string;
  provisional: boolean;
  revised: boolean;
  flow: Flow;
  sex: Sex;
  ages: Record<"all" | BandKey, number | null>;
}

export const flowSource = {
  publisher: "Office for National Statistics",
  title: flows.source_title as string,
  url: flows.source_url as string,
  datasetUrl: flows.dataset_url as string,
  releaseDate: flows.release_date as string,
  nextRelease: flows.next_release as string | null,
  file: flows.source_file as { name: string; sha256: string },
  tables: FLOW_GROUPS.map((g) => ({ code: flows.tables[g.key].table as string, title: tableTitle(flows.tables[g.key].title) })),
  notes: (flows.notes as string[]).map(display)
};

export function flowRows(group: FlowGroupKey): FlowRow[] {
  return (flows.by_age_sex[group] ?? []) as FlowRow[];
}

/** Periods in the order the file gives them (oldest first), taken from Table 7a. */
export const FLOW_PERIODS: string[] = Array.from(new Set(flowRows("british").map((r) => r.period)));
export const LATEST_FLOW_PERIOD = FLOW_PERIODS[FLOW_PERIODS.length - 1];

export function flowRow(group: FlowGroupKey, period: string, flow: Flow, sex: Sex): FlowRow | null {
  return flowRows(group).find((r) => r.period === period && r.flow === flow && r.sex === sex) ?? null;
}

export function flowValue(group: FlowGroupKey, period: string, flow: Flow, sex: Sex, band: "all" | BandKey): number | null {
  const v = flowRow(group, period, flow, sex)?.ages?.[band];
  return typeof v === "number" ? v : null;
}

export function periodMarkers(group: FlowGroupKey, period: string): { provisional: boolean; revised: boolean } {
  const r = flowRow(group, period, "immigration", "all");
  return { provisional: !!r?.provisional, revised: !!r?.revised };
}

export function periodLabel(group: FlowGroupKey, period: string): string {
  const m = periodMarkers(group, period);
  const marks = [m.provisional ? "provisional" : "", m.revised ? "revised" : ""].filter(Boolean).join(", ");
  return `${periodLong(period)}${marks ? ` (${marks})` : ""}`;
}

/** Arrivals, departures and net for all ages and both sexes, per group, in ONS order. */
export function flowHeadline(period = LATEST_FLOW_PERIOD) {
  return FLOW_GROUPS.map((g) => ({
    key: g.key,
    label: g.label,
    arrivals: flowValue(g.key, period, "immigration", "all", "all"),
    departures: flowValue(g.key, period, "emigration", "all", "all"),
    net: flowValue(g.key, period, "net_migration", "all", "all"),
    ...periodMarkers(g.key, period)
  }));
}

/** One scale for every panel and every period, so neither the period control nor the group moves it. */
function niceScale(max: number): { max: number; step: number } {
  if (!(max > 0)) return { max: 1, step: 1 };
  const raw = max / 5;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw)!;
  return { max: Math.ceil(max / step) * step, step };
}

export const FLOW_SCALE = (() => {
  let max = 0;
  for (const g of FLOW_GROUPS)
    for (const r of flowRows(g.key))
      if ((r.flow === "immigration" || r.flow === "emigration") && r.sex !== "all")
        for (const b of AGE_BANDS) {
          const v = r.ages[b.key];
          if (typeof v === "number" && v > max) max = v;
        }
  return niceScale(max);
})();

export const FLOW_GEOMETRY = {
  width: 480,
  height: 312,
  top: 44,
  rowHeight: 32,
  barHeight: 11,
  gutter: 84,
  margin: 14
};

const r1 = (v: number) => Math.round(v * 10) / 10;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const tickLabel = (v: number) => (v === 0 ? "0" : v >= 1000 ? `${(v / 1000).toLocaleString("en-GB")}k` : v.toLocaleString("en-GB"));

/** Bar geometry for one value: departures grow left of the age labels, arrivals right. */
export function flowBar(flow: "immigration" | "emigration", value: number | null) {
  const G = FLOW_GEOMETRY;
  const side = (G.width - G.gutter) / 2 - G.margin;
  const w = value && value > 0 ? (value / FLOW_SCALE.max) * side : 0;
  const centre = G.width / 2;
  return flow === "emigration" ? { x: r1(centre - G.gutter / 2 - w), width: r1(w) } : { x: r1(centre + G.gutter / 2), width: r1(w) };
}

/** The flow pyramid for one group and one period, as an SVG string. */
export function renderFlowPyramidSvg(group: FlowGroupKey, period: string, idBase: string): string {
  const G = FLOW_GEOMETRY;
  const g = FLOW_GROUPS.find((x) => x.key === group)!;
  const centre = G.width / 2;
  const side = (G.width - G.gutter) / 2 - G.margin;
  const leftEdge = centre - G.gutter / 2;
  const rightEdge = centre + G.gutter / 2;
  const plotBottom = G.top + AGE_BANDS.length * G.rowHeight;
  const arrivals = flowValue(group, period, "immigration", "all", "all");
  const departures = flowValue(group, period, "emigration", "all", "all");
  const titleText = `${g.label}, ${periodLabel(group, period)}: arrivals and departures by age and sex`;
  const descText = `Departures to the left and arrivals to the right, males above females in each age band. ${fmt(arrivals)} arrived and ${fmt(departures)} left, all ages. Every value is in the table below the chart.`;

  const parts: string[] = [];
  parts.push(`<svg class="fp-svg" viewBox="0 0 ${G.width} ${G.height}" role="img" aria-labelledby="${idBase}-t ${idBase}-d" data-fp-svg="${group}">`);
  parts.push(`<title id="${idBase}-t" data-fp="svg-title">${esc(titleText)}</title>`);
  parts.push(`<desc id="${idBase}-d" data-fp="svg-desc">${esc(descText)}</desc>`);
  parts.push(`<text class="fp-head" x="${r1(leftEdge)}" y="20" text-anchor="end">Departures</text>`);
  parts.push(`<text class="fp-head" x="${r1(rightEdge)}" y="20" text-anchor="start">Arrivals</text>`);
  parts.push(`<text class="fp-sub" x="${r1(leftEdge)}" y="37" text-anchor="end" data-fp="sub-dep">${esc(fmt(departures))} left</text>`);
  parts.push(`<text class="fp-sub" x="${r1(rightEdge)}" y="37" text-anchor="start" data-fp="sub-arr">${esc(fmt(arrivals))} arrived</text>`);
  // Grid and ticks on the shared scale.
  for (let t = 0; t <= FLOW_SCALE.max + 1e-9; t += FLOW_SCALE.step) {
    for (const dir of [-1, 1]) {
      const x = r1((dir < 0 ? leftEdge : rightEdge) + dir * (t / FLOW_SCALE.max) * side);
      parts.push(`<line class="fp-grid" x1="${x}" x2="${x}" y1="${G.top}" y2="${plotBottom}" />`);
      if (t > 0 || dir > 0)
        parts.push(`<text class="fp-tick" x="${x}" y="${plotBottom + 16}" text-anchor="middle">${tickLabel(t)}</text>`);
    }
  }
  parts.push(`<text class="fp-tick" x="${r1(leftEdge)}" y="${plotBottom + 16}" text-anchor="middle">0</text>`);
  // Oldest band at the top.
  AGE_BANDS.slice().reverse().forEach((b, i) => {
    const y = G.top + i * G.rowHeight;
    parts.push(`<text class="fp-age" x="${centre}" y="${r1(y + G.rowHeight / 2 + 4.5)}" text-anchor="middle">${esc(b.label)}</text>`);
    (["male", "female"] as const).forEach((sex, j) => {
      const by = r1(y + 4 + j * (G.barHeight + 2));
      for (const flow of ["emigration", "immigration"] as const) {
        const v = flowValue(group, period, flow, sex, b.key);
        const bar = flowBar(flow, v);
        parts.push(`<rect class="fp-${sex === "male" ? "m" : "f"}" x="${bar.x}" y="${by}" width="${bar.width}" height="${G.barHeight}" data-fp-bar="${flow}|${sex}|${b.key}" />`);
      }
    });
  });
  parts.push(`<line class="fp-axis" x1="${r1(leftEdge)}" x2="${r1(leftEdge)}" y1="${G.top}" y2="${plotBottom}" />`);
  parts.push(`<line class="fp-axis" x1="${r1(rightEdge)}" x2="${r1(rightEdge)}" y1="${G.top}" y2="${plotBottom}" />`);
  parts.push(`<text class="fp-tick" x="${centre}" y="${G.height - 6}" text-anchor="middle">People, one scale for all four charts in this section</text>`);
  parts.push(`</svg>`);
  return parts.join("");
}

/** What the period control needs: every value of every table, keyed as the page marks them. */
export function flowClientData() {
  const groups: Record<string, Record<string, Record<string, number | null>>> = {};
  for (const g of FLOW_GROUPS) {
    groups[g.key] = {};
    for (const p of FLOW_PERIODS) {
      const cells: Record<string, number | null> = {};
      for (const flow of ["immigration", "emigration", "net_migration"] as const)
        for (const sex of ["all", "male", "female"] as const)
          for (const band of ["all", ...AGE_BANDS.map((b) => b.key)] as const) cells[`${flow}|${sex}|${band}`] = flowValue(g.key, p, flow, sex, band);
      groups[g.key][p] = cells;
    }
  }
  return {
    geometry: FLOW_GEOMETRY,
    scale: FLOW_SCALE,
    periods: FLOW_PERIODS.map((p) => ({
      code: p,
      long: periodLong(p),
      labels: Object.fromEntries(FLOW_GROUPS.map((g) => [g.key, periodLabel(g.key, p)]))
    })),
    groupLabels: Object.fromEntries(FLOW_GROUPS.map((g) => [g.key, g.label])),
    groups
  };
}

/** The year from which ONS's current method for British nationals applies, read from its own note. */
export const BRITISH_METHOD_FROM: string | null = (() => {
  const m = /from YE (\w+) (\d{4}) onwards/.exec(String(ltim.methodology ?? ""));
  return m ? `${m[1]} ${m[2]}` : null;
})();

/** ONS's note that the British figures in this release rest on a projection, where the release carries one. */
export const BRITISH_PROJECTION_NOTE: string | null =
  ((ltim.release_notes ?? []) as string[]).find((n) => /^British figures/.test(n)) ?? null;

/** Irish nationals: in ONS's EU+ total, not in Tables 7a to 7d. Read from the EU+ breakdown in ons-ltim.json. */
export function irishInLatest(): number | null {
  const r = ((ltim.eu_plus_breakdown ?? []) as any[]).find((x) => x.flow === "immigration" && periodStem(x.period) === periodStem(LATEST_FLOW_PERIOD));
  return typeof r?.irish_nationals === "number" ? r.irish_nationals : null;
}

/* ---------------------------------------------------------- reasons (4b) */

/** The ONS tables the reasons and the Irish figure come from, held in ons-ltim.json. */
export const REASONS_TABLE = "4b";
export const EU_BREAKDOWN_TABLE = "8";

/** ONS Table 4b columns, in ONS's order. */
export const REASONS: { key: string; label: string }[] = [
  { key: "work_all", label: "Work" },
  { key: "study_all", label: "Study" },
  { key: "family", label: "Family" },
  { key: "humanitarian_all", label: "Humanitarian" },
  { key: "asylum", label: "Asylum" },
  { key: "other", label: "Other" }
];

/** Non-EU+ arrivals and departures by reason for the flow pyramid's latest period, or null when Table 4b lacks either. */
export function reasonsLatest() {
  const rows = (ltim.non_eu_plus_by_reason ?? []) as any[];
  const find = (flow: string) => rows.find((r) => r.flow === flow && periodStem(r.period) === periodStem(LATEST_FLOW_PERIOD)) ?? null;
  const imm = find("immigration");
  const emi = find("emigration");
  const net = find("net_migration");
  if (!imm || !emi) return null;
  const num = (r: any, k: string) => (r && typeof r[k] === "number" ? (r[k] as number) : null);
  return {
    period: imm.period as string,
    provisional: /\sP\b/.test(imm.period),
    all: { arrivals: num(imm, "all_reasons"), departures: num(emi, "all_reasons"), net: num(net, "all_reasons") },
    rows: REASONS.map((r) => ({ ...r, arrivals: num(imm, r.key), departures: num(emi, r.key), net: num(net, r.key) }))
  };
}

export const ltimSource = {
  title: ltim.source_title as string,
  url: ltim.source_url as string,
  releaseDate: ltim.release_date as string,
  sameWorkbook: ltim.source_file?.sha256 === flows.source_file?.sha256
};

/** Paired bars for arrivals and departures by reason, as an SVG string. */
export function renderReasonsSvg(data: NonNullable<ReturnType<typeof reasonsLatest>>): string {
  const W = 480, top = 30, row = 40, bh = 13, labelW = 104, right = 10;
  const H = top + data.rows.length * row + 10;
  const max = niceScale(Math.max(1, ...data.rows.flatMap((r) => [r.arrivals ?? 0, r.departures ?? 0])));
  const span = W - labelW - right;
  const parts: string[] = [];
  parts.push(`<svg class="rs-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="rs-t rs-d">`);
  parts.push(`<title id="rs-t">Non-EU+ nationals, ${esc(periodLong(data.period))}: arrivals and departures by reason</title>`);
  parts.push(`<desc id="rs-d">For each reason, the upper bar is arrivals and the lower bar departures, on one scale. Every value is in the table below the chart.</desc>`);
  parts.push(`<rect class="fp-m" x="${labelW}" y="8" width="12" height="12" /><text class="fp-tick" x="${labelW + 17}" y="18.5">Arrivals</text>`);
  parts.push(`<rect class="fp-f" x="${labelW + 96}" y="8" width="12" height="12" /><text class="fp-tick" x="${labelW + 113}" y="18.5">Departures</text>`);
  data.rows.forEach((r, i) => {
    const y = top + i * row;
    parts.push(`<text class="fp-age" x="${labelW - 8}" y="${y + bh + 5}" text-anchor="end">${esc(r.label)}</text>`);
    // A missing value draws no bar; the table beneath says "Not available".
    if (r.arrivals != null) parts.push(`<rect class="fp-m" x="${labelW}" y="${y}" width="${Math.max(0, r1((r.arrivals / max.max) * span))}" height="${bh}" />`);
    if (r.departures != null) parts.push(`<rect class="fp-f" x="${labelW}" y="${y + bh + 2}" width="${Math.max(0, r1((r.departures / max.max) * span))}" height="${bh}" />`);
  });
  parts.push(`<line class="fp-axis" x1="${labelW}" x2="${labelW}" y1="${top - 4}" y2="${H - 10}" />`);
  parts.push(`</svg>`);
  return parts.join("");
}

/* ------------------------------------------------------ Migrant journey */

export const journeySource = {
  publisher: journey.source as string,
  title: journey.source_title as string,
  url: journey.source_url as string,
  releaseDate: journey.release_date as string,
  nextRelease: journey.next_release as string | null,
  tableCode: journey.table.code as string,
  tableTitle: display(journey.table.title),
  notes: (journey.notes as { number: number; text: string }[]).map((n) => ({ ...n, text: display(n.text) })),
  definitions: (journey.definitions as { key: string; text: string }[]).map((d) => ({ ...d, text: display(d.text) })),
  shareNote: journey.share_note as string
};

export interface JourneyPoint {
  year: number;
  years_into_journey: string;
  journeys: number | null;
  valid_leave: number | null;
  indefinite_leave: number | null;
  expired: number | null;
  share_valid_leave: number | null;
  share_indefinite_leave: number | null;
  share_expired: number | null;
}

/** Route groups of first leave in the order the table gives them. */
export const JOURNEY_GROUPS: string[] = Array.from(
  new Set((journey.series as any[]).filter((s) => s.level === "group").map((s) => s.initial_leave_type_group as string))
);

/** The most recent cohort the table follows for ten full years or more after the year of grant. */
export const STAY_COHORT: number = (() => {
  const all = (journey.series as any[]).filter((s) => s.level === "all" && s.by_year.length >= 11).map((s) => s.cohort as number);
  return Math.max(...all);
})();

export function stayCurve(group: string, cohort = STAY_COHORT): JourneyPoint[] | null {
  const s = (journey.series as any[]).find((x) => x.level === "group" && x.initial_leave_type_group === group && x.cohort === cohort);
  return s ? (s.by_year as JourneyPoint[]) : null;
}

/** First cohort the table holds for a route group, for the note on a group with no curve for the chosen cohort. */
export function firstCohort(group: string): number | null {
  const c = (journey.series as any[]).filter((x) => x.level === "group" && x.initial_leave_type_group === group).map((x) => x.cohort as number);
  return c.length ? Math.min(...c) : null;
}

/** Shares by year as two lines on a 0 to 100 percent axis. */
export function renderStaySvg(group: string, points: JourneyPoint[], idBase: string): string {
  const W = 480, H = 250, L = 46, R = 14, T = 14, B = 44;
  const pw = W - L - R, ph = H - T - B;
  const n = points.length;
  const x = (i: number) => r1(L + (n > 1 ? (i / (n - 1)) * pw : 0));
  const y = (share: number) => r1(T + (1 - share) * ph);
  const line = (key: "share_valid_leave" | "share_indefinite_leave") => {
    let d = "";
    let pen = false;
    points.forEach((p, i) => {
      const v = p[key];
      if (typeof v !== "number") { pen = false; return; }
      d += `${pen ? "L" : "M"}${x(i)} ${y(v)}`;
      pen = true;
    });
    return d;
  };
  const last = points[n - 1];
  const parts: string[] = [];
  parts.push(`<svg class="sc-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${idBase}-t ${idBase}-d">`);
  parts.push(`<title id="${idBase}-t">${esc(group)}, journeys starting in ${STAY_COHORT}: share holding valid leave and share settled, by year</title>`);
  parts.push(`<desc id="${idBase}-d">${esc(`At the end of ${last.year}, ${pctOf(last.valid_leave, last.journeys)} still held valid leave and ${pctOf(last.indefinite_leave, last.journeys)} held indefinite leave to remain. Every value is in the table below the chart.`)}</desc>`);
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    parts.push(`<line class="fp-grid" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" />`);
    parts.push(`<text class="fp-tick" x="${L - 6}" y="${y(t) + 4.5}" text-anchor="end">${t * 100}%</text>`);
  }
  points.forEach((p, i) => {
    if (i % 2 === 0 || i === n - 1) parts.push(`<text class="fp-tick" x="${x(i)}" y="${H - B + 18}" text-anchor="middle">${i + 1}</text>`);
  });
  parts.push(`<text class="fp-tick" x="${r1(L + pw / 2)}" y="${H - 6}" text-anchor="middle">End of year after grant (1 is the year of grant)</text>`);
  parts.push(`<path class="sc-valid" d="${line("share_valid_leave")}" />`);
  parts.push(`<path class="sc-settled" d="${line("share_indefinite_leave")}" />`);
  points.forEach((p, i) => {
    if (typeof p.share_valid_leave === "number") parts.push(`<circle class="sc-valid-dot" cx="${x(i)}" cy="${y(p.share_valid_leave)}" r="3" />`);
    if (typeof p.share_indefinite_leave === "number") parts.push(`<rect class="sc-settled-dot" x="${x(i) - 3}" y="${y(p.share_indefinite_leave) - 3}" width="6" height="6" />`);
  });
  parts.push(`</svg>`);
  return parts.join("");
}

/* ------------------------------------------------------------ PAYE */

export const payeSource = {
  publisher: paye.source as string,
  title: paye.source_title as string,
  url: paye.source_url as string,
  releaseDate: paye.release_date as string,
  nextRelease: paye.next_release as string | null,
  nextReleaseNote: paye.next_release_note as string | null,
  userGuide: paye.user_guide as { title: string; url: string },
  geography: paye.geography as string,
  tables: [...paye.tables.entry_clearance, ...paye.tables.extension_of_stay].map((t: any) => ({ sheet: t.sheet as string, title: display(t.title) })),
  caveats: (paye.caveats as { key: string; source: string; text: string }[]).map((c) => ({ ...c, text: display(c.text) })),
  rowOrder: paye.row_order as string
};

export const PAYE_LATEST_YEAR: string = paye.years[paye.years.length - 1];

/** The caveats BUILD_CONTROL requires beside the figures, in this order. */
export const PAYE_REQUIRED_CAVEATS = [
  { key: "lower_bound", heading: "A lower bound" },
  { key: "not_final_liability", heading: "Not the final Income Tax bill" },
  { key: "unmatched_counted_as_no_earnings", heading: "Unmatched records count as no PAYE earnings" },
  { key: "paye_only", heading: "PAYE only" },
  { key: "no_national_insurance", heading: "No National Insurance" },
  { key: "no_self_assessment", heading: "No Self Assessment" },
  { key: "switch_detection", heading: "Nothing after a switch of route" },
  { key: "settlement_not_detected", heading: "Settlement not detected" },
  { key: "match_rate", heading: "Match rate" }
] as const;

export const GRANT_TYPES = [
  { key: "entry_clearance", label: "Visas granted to come to the UK (entry clearance)" },
  { key: "extension_of_stay", label: "Extensions of stay granted in the UK" }
] as const;

export interface PayeRow {
  grantType: string;
  group: string;
  route: string;
  applicant: string;
  eligible: number | null;
  pctWithPaye: number | null;
  medianEarnings: number | null;
  liable: number | null;
  totalTaxM: number | null;
  medianTax: number | null;
  suppressed: boolean;
}

export function payeRows(grantType: string, year = PAYE_LATEST_YEAR): PayeRow[] {
  return (paye.rows as any[])
    .filter((r) => r.grant_type === grantType)
    .map((r) => {
      const y = (r.by_year as any[]).find((x) => x.year_ending === year) ?? {};
      return {
        grantType: r.grant_type,
        group: r.visa_type_group,
        route: display(r.visa_type_subgroup),
        applicant: display(r.applicant_type),
        eligible: y.count_eligible_to_earn ?? null,
        pctWithPaye: y.percent_with_paye_earnings ?? null,
        medianEarnings: y.median_annual_earnings_gbp ?? null,
        liable: y.count_with_income_tax_liability ?? null,
        totalTaxM: y.total_income_tax_liability_gbp_m ?? null,
        medianTax: y.median_income_tax_liability_gbp ?? null,
        suppressed: !!y.suppressed
      };
    });
}

/* ------------------------------------------------------- Universal Credit */

export const ucSource = {
  publisher: uc.source as string,
  title: uc.source_title as string,
  url: uc.source_url as string,
  releaseDate: uc.release_date as string,
  nextRelease: uc.next_release as string | null,
  geography: uc.geography as string,
  status: uc.statistics_status as string,
  referenceDay: uc.reference_day as string,
  table1: { number: uc.tables.by_status.number as string, title: display(uc.tables.by_status.title) },
  table2: { number: uc.tables.by_status_nationality_employment.number as string, title: display(uc.tables.by_status_nationality_employment.title) },
  notes: (uc.tables.by_status.notes as string[]).map(display),
  statusDefinitions: ((uc.definitions?.["Immigration Status Categories"] ?? []) as { label: string; text: string }[]).map((d) => {
    // DWP writes its list of schemes inline with asterisks; split it into items so it reads as a list.
    const [lead, ...rest] = display(d.text).split(" * ");
    const last = rest.length ? rest[rest.length - 1] : "";
    const tail = /\)\s+(Before|So)\b|\)\s+[A-Z]/.exec(last);
    const items = rest.slice();
    let after = "";
    if (tail && items.length) {
      const cut = tail.index + 1;
      items[items.length - 1] = last.slice(0, cut).trim();
      after = last.slice(cut).trim();
    }
    return { label: display(d.label), text: lead.trim(), items, after };
  }),
  employmentStates: uc.employment_states as Record<string, string>
};

export const UC_LATEST_MONTH: string = uc.tables.by_status.last_month;
export const UC_TABLE2_MONTH: string = uc.tables.by_status_nationality_employment.last_month;

/** The same month a year before the latest, as "YYYY-MM". */
export const UC_YEAR_EARLIER: string = (() => {
  const [y, m] = UC_LATEST_MONTH.split("-");
  return `${Number(y) - 1}-${m}`;
})();

/** People on Universal Credit by DWP immigration status, DWP's order. */
export function ucByStatus() {
  return (uc.by_status as any[]).map((s) => {
    const at = (month: string) => (s.months as any[]).find((m) => m.month === month) ?? null;
    const now = at(UC_LATEST_MONTH);
    const before = at(UC_YEAR_EARLIER);
    return {
      status: display(s.immigration_status),
      latest: typeof now?.people === "number" ? (now.people as number) : null,
      latestProvisional: !!now?.provisional,
      yearEarlier: typeof before?.people === "number" ? (before.people as number) : null
    };
  });
}

/** Table 2 rows for its latest month, as DWP gives them: status by DWP nationality group by employment state. */
export function ucEmployment() {
  return (uc.by_status_nationality_employment as any[]).map((s) => {
    const m = (s.months as any[]).find((x) => x.month === UC_TABLE2_MONTH) ?? {};
    return {
      status: display(s.immigration_status),
      nationality: display(s.nationality_group),
      provisional: !!m.provisional,
      cells: Object.keys(uc.employment_states).map((k) => (typeof m[k] === "number" ? (m[k] as number) : null))
    };
  });
}

/* ------------------------------------------------------------ OBR age profile */

/**
 * The OBR's net fiscal contribution of the average UK resident at each age, 0 to 100.
 * Chart 4.13 publishes it as a running total from birth; the value at each age is the
 * running total at that age minus the one before (yearlyFromCumulative, which the ledger
 * harness checks against sheet C4.6). It describes residents, not movers, and the page
 * never multiplies the flows by it: see decision 2 of the 3 December 2026 decisions record.
 */
export function residentProfile(): { age: number; value: number }[] {
  const yearly = yearlyFromCumulative(chart413Cumulative("Representative UK resident"));
  return yearly.ages.map((age, i) => ({ age, value: yearly.values[i] as number }));
}

export const profileSource = (() => {
  const s = chart413Cumulative("Representative UK resident").source;
  return { publisher: s.publisher, title: s.title, date: s.date, url: s.url, chart: "Chart 4.13", row: "Representative UK resident" };
})();

/** The OBR's own words on who the extra British emigrants are; ledger row OBR-EFO-01, read in the PDF text. */
export const EMIGRANT_ASSUMPTION = {
  quote: "concentrated among younger adults with slightly higher employment rates but lower earnings than the average for the UK adult population",
  title: "Economic and fiscal outlook, March 2026",
  url: "https://obr.uk/download/economic-and-fiscal-outlook-march-2026/",
  locator: "para 2.13, p.22",
  forecast: "March 2026"
};

/** Wording with figures in it, kept here so the page template types none. */
export const PROFILE_TEXT = {
  span: "from birth to 100",
  terms: "for the financial year 2028 to 2029",
  rounding: "Rounded to the nearest £100.",
  newer: "Its July 2026 profiles are newer but give ten year bands only, which do not line up with the ONS bands."
};

/** The edges of the ONS age bands, as ages where a band starts. */
export const ONS_BAND_STARTS = [0, 16, 25, 35, 45, 55, 65];

/** A profile value (£ thousand) as the page prints it: whole pounds rounded to the nearest £100, sign in words. */
export function profileText(thousand: number): string {
  const pounds = Math.round(thousand * 10) * 100;
  if (pounds === 0) return "£0";
  return `${pounds < 0 ? "minus" : "plus"} £${Math.abs(pounds).toLocaleString("en-GB")}`;
}

/** Bars by single year of age, above or below zero, with the ONS age bands shaded behind. */
export function renderProfileSvg(idBase: string): string {
  const pts = residentProfile();
  const W = 480, H = 260, L = 74, R = 10, T = 12, B = 46;
  const pw = W - L - R, ph = H - T - B;
  const lo = -60, hi = 30;
  const step = pw / pts.length;
  const x = (age: number) => r1(L + age * step);
  const y = (v: number) => r1(T + ((hi - v) / (hi - lo)) * ph);
  const first = pts[0], last = pts[pts.length - 1];
  const crossings = pts.filter((p, i) => i > 0 && Math.sign(p.value) !== Math.sign(pts[i - 1].value)).map((p) => p.age);
  const parts: string[] = [];
  parts.push(`<svg class="pf-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${idBase}-t ${idBase}-d">`);
  parts.push(`<title id="${idBase}-t">Net fiscal contribution of the average UK resident at each age, 0 to 100, OBR ${esc(profileSource.chart)}</title>`);
  parts.push(`<desc id="${idBase}-d">${esc(`At age 0 the value is ${profileText(first.value)} and at age ${last.age} ${profileText(last.value)}. It turns from minus to plus at age ${crossings[0]} and back to minus at age ${crossings[1]}. The shaded bands are the ONS age bands. Every value is in the table below the chart.`)}</desc>`);
  ONS_BAND_STARTS.forEach((start, i) => {
    const end = ONS_BAND_STARTS[i + 1] ?? last.age + 1;
    if (i % 2 === 1) parts.push(`<rect class="pf-band" x="${x(start)}" y="${T}" width="${r1((end - start) * step)}" height="${ph}" />`);
  });
  for (const t of [-60, -40, -20, 0, 20]) {
    parts.push(`<line class="${t === 0 ? "fp-axis" : "fp-grid"}" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" />`);
    parts.push(`<text class="fp-tick" x="${L - 6}" y="${y(t) + 4.5}" text-anchor="end">${t === 0 ? "£0" : `${t < 0 ? "minus " : ""}${Math.abs(t)}k`}</text>`);
  }
  for (const p of pts) {
    const top = y(Math.max(p.value, 0)), bottom = y(Math.min(p.value, 0));
    parts.push(`<rect class="pf-bar" x="${r1(x(p.age) + step * 0.1)}" y="${top}" width="${r1(step * 0.8)}" height="${r1(Math.max(bottom - top, 0.5))}" />`);
  }
  for (const start of [...ONS_BAND_STARTS, last.age]) {
    parts.push(`<text class="fp-tick" x="${r1(x(start) + (start === last.age ? step : 0))}" y="${H - B + 18}" text-anchor="middle">${start}</text>`);
  }
  parts.push(`<text class="fp-tick" x="${r1(L + pw / 2)}" y="${H - 6}" text-anchor="middle">Age (marks at the ONS age band edges)</text>`);
  parts.push(`</svg>`);
  return parts.join("");
}
