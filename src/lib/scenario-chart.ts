/**
 * The scenario explorer's line chart on each place page (ScenarioSelector.astro).
 *
 * One function draws it, at build time for the central scenario (so the chart is
 * there with scripts off) and in the browser on each switch. It draws twice: a wide
 * picture for screens over 600 px and a narrow one for phones, so the text is at
 * least 9 px on a 390 px screen. Values are drawn exactly as held; nothing is added.
 */
import { roundAxis } from "./chart-axis";

export interface ScenarioYear {
  wbiPct: number;
  total: number;
}
export type ScenarioData = Record<string, Record<string, ScenarioYear>>;

export interface ScenarioLayout {
  name: "wide" | "narrow";
  width: number;
  height: number;
  pad: { top: number; right: number; bottom: number; left: number };
  /** Font size in viewBox units for ticks and years, and for the end label. */
  text: number;
  endText: number;
}

export const SCENARIO_LAYOUTS: ScenarioLayout[] = [
  { name: "wide", width: 480, height: 180, pad: { top: 14, right: 56, bottom: 28, left: 40 }, text: 11, endText: 12 },
  { name: "narrow", width: 360, height: 210, pad: { top: 14, right: 52, bottom: 28, left: 34 }, text: 11, endText: 12 }
];

export const SCENARIO_YEARS = [2031, 2041, 2051, 2061];

export interface ScenarioDrawing {
  years: number[];
  endYear: number | null;
  endValue: number | null;
  /** The SVG's inner markup, empty when the scenario has no years. */
  markup: string;
  ticks: number[];
}

export function scenarioDrawing(all: ScenarioData, central: string, scenario: string, L: ScenarioLayout): ScenarioDrawing {
  const data = all[scenario];
  const years = SCENARIO_YEARS.filter((y) => data?.[String(y)]);
  const values = years.map((y) => data[String(y)].wbiPct);
  if (values.length === 0) return { years, endYear: null, endValue: null, markup: "", ticks: [] };

  const centralData = all[central];
  const centralVals = years.map((y) => centralData?.[String(y)]?.wbiPct).filter((v): v is number => v !== undefined);
  const showCentral = scenario !== central && centralVals.length === years.length;

  const drawn = showCentral ? [...values, ...centralVals] : values;
  const axis = roundAxis(Math.min(...drawn) - 2, Math.max(...drawn) + 2, { intervals: 4, floor: 0, ceiling: 100 });
  const { pad, width: W, height: H } = L;
  const uw = W - pad.left - pad.right;
  const uh = H - pad.top - pad.bottom;
  const xRange = Math.max(years[years.length - 1] - years[0], 1);
  const sx = (yr: number) => pad.left + ((yr - years[0]) / xRange) * uw;
  const sy = (v: number) => pad.top + uh - ((v - axis.lo) / (axis.hi - axis.lo)) * uh;
  const path = (vals: number[]) => years.map((yr, i) => `${i === 0 ? "M" : "L"} ${sx(yr).toFixed(1)} ${sy(vals[i]).toFixed(1)}`).join(" ");

  const endValue = values[values.length - 1];
  const endYear = years[years.length - 1];
  // The end label sits right of the last point, inside the picture: the right margin is
  // wide enough for "100.0%", and the baseline is kept between the top and the axis.
  const endY = Math.min(Math.max(sy(endValue) + 4, pad.top + L.endText - 2), pad.top + uh);
  const tickStyle = `font-size:${L.text}px;fill:var(--text-faint);font-family:var(--font-sans)`;

  const markup = [
    ...axis.ticks.map(
      (t) =>
        `<line x1="${pad.left}" y1="${sy(t).toFixed(1)}" x2="${W - pad.right}" y2="${sy(t).toFixed(1)}" stroke="var(--border)" stroke-dasharray="4 6" />` +
        `<text class="sc-tick" x="${pad.left - 6}" y="${(sy(t) + 4).toFixed(1)}" text-anchor="end" style="${tickStyle}">${t}</text>`
    ),
    showCentral ? `<path d="${path(centralVals)}" fill="none" stroke="var(--border-strong)" stroke-width="1.5" stroke-dasharray="4 4" />` : "",
    `<path d="${path(values)}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" />`,
    `<circle cx="${sx(endYear).toFixed(1)}" cy="${sy(endValue).toFixed(1)}" r="4" fill="var(--accent)" />`,
    `<text class="sc-end" x="${(sx(endYear) + 8).toFixed(1)}" y="${endY.toFixed(1)}" style="font-size:${L.endText}px;fill:var(--accent);font-weight:600;font-family:var(--font-display)">${endValue.toFixed(1)}%</text>`,
    ...years.map(
      (yr) => `<text class="sc-year" x="${sx(yr).toFixed(1)}" y="${H - 8}" text-anchor="middle" style="${tickStyle}">${yr}</text>`
    )
  ].join("");
  return { years, endYear, endValue, markup, ticks: axis.ticks };
}

/** The words above the chart and in its accessible name, for the scenario on show. */
export function scenarioCaption(central: string, scenario: string, endValue: number, endYear: number): string {
  if (scenario === central) return `Central scenario: WBI ${endValue.toFixed(1)}% by ${endYear}`;
  const [fert, mig] = scenario.split("__").map((p) => p.replace(/_/g, " "));
  return `${fert} fertility, ${mig}: WBI ${endValue.toFixed(1)}% by ${endYear}`;
}
