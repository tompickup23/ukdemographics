/**
 * The scenario explorer's data: alternatives to the central projection from the same
 * model and inputs, each changing one setting (scripts/model/lib/projection-scenarios.mjs
 * writes them; ProjectionAlternatives.astro draws them). Read only when
 * SCENARIO_EXPLORER=1 (src/lib/scenario-explorer.ts).
 *
 * Where from: with MODEL_CANDIDATE naming a candidate folder, its live/projection-scenarios.json
 * beside its live/ethnic-projections.json; otherwise src/data/live/projection-scenarios.json
 * beside the published ethnic-projections.json, which exists only after the publishing run.
 *
 * The rule the reader enforces: in every council and year the central scenario equals the
 * central projection in the same folder exactly. A file that breaks it stops the build.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { roundAxis } from "./chart-axis";
import { LABEL_MARGIN, baselineBelow, textWidth } from "./chart-text";
import { candidateLiveFile, readJsonOnce } from "./model-candidate";
import { plausibleThrough } from "./projection-plausibility";

export type GroupShares = Record<string, number>;
export interface ScenarioPoint {
  total: number;
  shares: GroupShares;
}
export interface ScenarioDef {
  id: string;
  label: string;
  /** What differs from the central projection; null for the central projection. */
  differs: string | null;
  capMode: "age-sex" | "total";
  countries: string[];
  controlTotals: string | null;
  /** Per country, the year after which the control totals are a straight-line extension. */
  extensionAfter: Record<string, number | null>;
}
export interface ScenariosFile {
  modelVersion: string;
  note: string;
  years: string[];
  groups: string[];
  scenarios: ScenarioDef[];
  areas: Record<string, Record<string, Record<string, ScenarioPoint>>>;
}
interface ProjectionArea {
  areaName?: string;
  projections?: Record<string, GroupShares>;
  current?: { groups?: GroupShares };
}
export interface ProjectionsFile {
  modelVersion?: string;
  areas: Record<string, ProjectionArea>;
}

export const CENTRAL = "central";

/**
 * The consistency rule, the same as centralMismatches() in the build script: the central
 * scenario equals the central projection in every council, year and group, and the two
 * cover the same councils and years. Empty means it holds.
 */
export function centralMismatches(file: Pick<ScenariosFile, "areas">, projections: ProjectionsFile): string[] {
  const out: string[] = [];
  const projected = Object.entries(projections.areas ?? {}).filter(([, a]) => a.projections);
  for (const [code, area] of projected) {
    const central = file.areas?.[code]?.[CENTRAL];
    if (!central) { out.push(`${code}: no central scenario`); continue; }
    for (const [y, want] of Object.entries(area.projections!)) {
      const got = central[y]?.shares;
      if (!got) { out.push(`${code} ${y}: no central scenario`); continue; }
      for (const k of new Set([...Object.keys(want), ...Object.keys(got)]))
        if (want[k] !== got[k]) out.push(`${code} ${y} ${k}: scenario ${got[k]}, projection ${want[k]}`);
    }
    for (const y of Object.keys(central)) if (!area.projections![y]) out.push(`${code} ${y}: central scenario has a year the projection does not`);
  }
  const have = new Set(projected.map(([c]) => c));
  for (const code of Object.keys(file.areas ?? {})) if (!have.has(code)) out.push(`${code}: scenario for a council with no central projection`);
  return out;
}

/** Every check the page relies on; empty means the file can be drawn. */
export function validateScenariosFile(file: ScenariosFile, projections: ProjectionsFile): string[] {
  const out: string[] = [];
  if (file.scenarios?.[0]?.id !== CENTRAL) out.push("the first scenario is not the central projection");
  if (file.scenarios?.[0]?.differs !== null) out.push("the central projection has a 'differs' text");
  const ids = new Set(file.scenarios.map((s) => s.id));
  if (ids.size !== file.scenarios.length) out.push("scenario ids repeat");
  for (const s of file.scenarios.slice(1)) if (!s.differs) out.push(`${s.id}: no text saying what differs`);
  if (projections.modelVersion && file.modelVersion !== projections.modelVersion)
    out.push(`model version ${file.modelVersion}, projections ${projections.modelVersion}`);
  for (const [code, entry] of Object.entries(file.areas)) {
    for (const [id, years] of Object.entries(entry)) {
      const def = file.scenarios.find((s) => s.id === id);
      if (!def) { out.push(`${code}: unknown scenario ${id}`); continue; }
      if (!def.countries.includes(code[0])) out.push(`${code}: ${id} covers ${def.countries.join(", ")} only`);
      for (const [y, p] of Object.entries(years)) {
        if (!file.years.includes(y)) out.push(`${code} ${id} ${y}: not a scenario year`);
        for (const g of file.groups) {
          const v = p.shares[g];
          if (typeof v !== "number" || v < 0 || v > 100) out.push(`${code} ${id} ${y} ${g}: ${v}`);
        }
      }
    }
  }
  return [...out, ...centralMismatches(file, projections)];
}

export interface LoadedScenarios {
  file: ScenariosFile;
  projections: ProjectionsFile;
  /** True when read from a candidate folder (MODEL_CANDIDATE), not the published files. */
  fromCandidate: boolean;
}

let loaded: LoadedScenarios | null = null;
/** Reads and checks the scenarios and the projection they must agree with. Throws on any breach. */
export function loadScenarios(): LoadedScenarios {
  if (loaded) return loaded;
  const candScenarios = candidateLiveFile("projection-scenarios.json");
  const fromCandidate = candScenarios != null;
  const scenariosPath = candScenarios ?? path.resolve("src/data/live/projection-scenarios.json");
  const projectionsPath = fromCandidate ? candidateLiveFile("ethnic-projections.json")! : path.resolve("src/data/live/ethnic-projections.json");
  if (!existsSync(scenariosPath))
    throw new Error("SCENARIO_EXPLORER=1 needs MODEL_CANDIDATE=<candidate folder> or a published src/data/live/projection-scenarios.json");
  const file = readJsonOnce<ScenariosFile>(scenariosPath);
  const projections = readJsonOnce<ProjectionsFile>(projectionsPath);
  const errs = validateScenariosFile(file, projections);
  if (errs.length) throw new Error(`${scenariosPath}: ${errs.length} problems, first: ${errs.slice(0, 5).join("; ")}`);
  loaded = { file, projections, fromCandidate };
  return loaded;
}

export interface AlternativeLine {
  id: string;
  label: string;
  differs: string | null;
  /** White British share for each year, as held (two places). */
  values: number[];
  totals: number[];
}
export interface AlternativesView {
  areaCode: string;
  modelVersion: string;
  fromCandidate: boolean;
  years: number[];
  lines: AlternativeLine[];
  /** Scenarios with no line for this council, by label (ONS 3596 in Wales). */
  notCovered: string[];
  /** The first year whose control totals are a straight-line extension, if any shown year is. */
  extensionFrom: number | null;
}

/**
 * The view for one council: the years its central projection is published for (the same
 * cut-off the place page applies, src/lib/projection-plausibility.ts), and one line per
 * scenario that covers it. Null when the council has no central projection.
 */
export function alternativesFor(code: string, src: LoadedScenarios = loadScenarios()): AlternativesView | null {
  const area = src.projections.areas[code];
  const entry = src.file.areas[code];
  if (!area?.projections || !entry?.[CENTRAL]) return null;
  const through = plausibleThrough(area as Parameters<typeof plausibleThrough>[0]);
  if (through == null) return null;
  const years = src.file.years.map(Number).filter((y) => y <= through && entry[CENTRAL][String(y)]);
  if (years.length === 0) return null;
  const lines: AlternativeLine[] = [];
  const notCovered: string[] = [];
  let extensionFrom: number | null = null;
  for (const s of src.file.scenarios) {
    const series = entry[s.id];
    if (!series) { notCovered.push(s.label); continue; }
    const ext = s.extensionAfter?.[code[0]];
    if (ext != null) {
      const first = years.find((y) => y > ext);
      if (first != null) extensionFrom = extensionFrom == null ? first : Math.min(extensionFrom, first);
    }
    lines.push({
      id: s.id, label: s.label, differs: s.differs,
      values: years.map((y) => series[String(y)].shares.white_british),
      totals: years.map((y) => series[String(y)].total),
    });
  }
  return { areaCode: code, modelVersion: src.file.modelVersion, fromCandidate: src.fromCandidate, years, lines, notCovered, extensionFrom };
}

// ---------------------------------------------------------------- drawing

export interface AltLayout {
  name: "wide" | "narrow";
  width: number;
  height: number;
  pad: { top: number; right: number; bottom: number; left: number };
  text: number;
  endText: number;
}
export const ALT_LAYOUTS: AltLayout[] = [
  { name: "wide", width: 480, height: 190, pad: { top: 14, right: 56, bottom: 31, left: 40 }, text: 11, endText: 12 },
  { name: "narrow", width: 360, height: 220, pad: { top: 14, right: 52, bottom: 31, left: 34 }, text: 11, endText: 12 }
];

/** How each line is drawn: told apart by dash as well as colour. */
export const LINE_STYLE: Record<string, { stroke: string; width: number; dash: string | null }> = {
  central: { stroke: "var(--accent)", width: 2.5, dash: null },
  "england-3596": { stroke: "var(--text)", width: 1.75, dash: "7 4" },
  "total-cap": { stroke: "var(--text-faint)", width: 1.75, dash: "2 3" }
};
const styleOf = (id: string) => LINE_STYLE[id] ?? { stroke: "var(--text-faint)", width: 1.5, dash: "4 4" };
export const strokeAttrs = (id: string) => {
  const s = styleOf(id);
  return `stroke="${s.stroke}" stroke-width="${s.width}"${s.dash ? ` stroke-dasharray="${s.dash}"` : ""}`;
};

/** The chart's inner markup: every line, the central end value, round ticks and the years. */
export function alternativesDrawing(view: AlternativesView, L: AltLayout): string {
  const { years, lines } = view;
  const central = lines.find((l) => l.id === CENTRAL)!;
  const all = lines.flatMap((l) => l.values);
  const axis = roundAxis(Math.min(...all) - 2, Math.max(...all) + 2, { intervals: 4, floor: 0, ceiling: 100 });
  const endValue = central.values[central.values.length - 1];
  const endYear = years[years.length - 1];
  const endText = `${endValue.toFixed(1)}%`;
  const { width: W, height: H } = L;
  const pad = { ...L.pad, right: Math.max(L.pad.right, Math.ceil(8 + textWidth(endText, L.endText) + LABEL_MARGIN)) };
  const uw = W - pad.left - pad.right, uh = H - pad.top - pad.bottom;
  const xRange = Math.max(years[years.length - 1] - years[0], 1);
  const sx = (yr: number) => (years.length === 1 ? pad.left + uw / 2 : pad.left + ((yr - years[0]) / xRange) * uw);
  const sy = (v: number) => pad.top + uh - ((v - axis.lo) / (axis.hi - axis.lo)) * uh;
  const path = (vals: number[]) => years.map((yr, i) => `${i === 0 ? "M" : "L"} ${sx(yr).toFixed(1)} ${sy(vals[i]).toFixed(1)}`).join(" ");
  const yearY = Math.max(H - 8, baselineBelow(pad.top + uh + 4, { size: L.text, font: "sans" }, { size: L.text, font: "sans" }));
  const endY = Math.min(Math.max(sy(endValue) + 4, pad.top + L.endText - 2), pad.top + uh);
  const tickStyle = `font-size:${L.text}px;fill:var(--text-faint);font-family:var(--font-sans)`;
  // Alternatives first, so the central line is drawn on top.
  const ordered = [...lines.filter((l) => l.id !== CENTRAL), central];
  return [
    ...axis.ticks.map(
      (t) =>
        `<line x1="${pad.left}" y1="${sy(t).toFixed(1)}" x2="${W - pad.right}" y2="${sy(t).toFixed(1)}" stroke="var(--border)" stroke-dasharray="4 6" />` +
        `<text class="sc-tick" x="${pad.left - 6}" y="${(sy(t) + 4).toFixed(1)}" text-anchor="end" style="${tickStyle}">${t}</text>`
    ),
    ...ordered.map((l) => `<path class="sc-line" data-scenario="${l.id}" d="${path(l.values)}" fill="none" ${strokeAttrs(l.id)} stroke-linejoin="round" />`),
    `<circle cx="${sx(endYear).toFixed(1)}" cy="${sy(endValue).toFixed(1)}" r="4" fill="var(--accent)" />`,
    `<text class="sc-end" x="${(sx(endYear) + 8).toFixed(1)}" y="${endY.toFixed(1)}" style="font-size:${L.endText}px;fill:var(--accent);font-weight:600;font-family:var(--font-display)">${endText}</text>`,
    ...years.map((yr) => `<text class="sc-year" x="${sx(yr).toFixed(1)}" y="${yearY.toFixed(1)}" text-anchor="middle" style="${tickStyle}">${yr}</text>`)
  ].join("");
}

/** The chart's accessible name, from its own data. */
export function alternativesLabel(view: AlternativesView, areaName: string): string {
  const first = view.years[0], last = view.years[view.years.length - 1];
  const parts = view.lines.map((l) => `${l.label} ${l.values[l.values.length - 1].toFixed(1)}%`);
  return `Line chart of White British share in ${areaName}, ${first} to ${last}, under ${view.lines.length} runs of the same model. In ${last}: ${parts.join("; ")}.`;
}
