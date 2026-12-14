/**
 * Alternatives to the central projection from the same model and inputs, each changing
 * one setting (scripts/model/lib/projection-scenarios.mjs writes them into
 * live/projection-scenarios.json). Shown as one table on the v8.1 methodology page
 * (MODEL_V81=1, src/lib/model-evidence.ts): how far each alternative moves the central
 * White British share across councils, as a distribution. No place page shows them: on
 * 14 December 2026 the place page explorer was withdrawn, because the alternatives barely
 * move the share in one council and a per-council chart of near-identical lines says less
 * than one table across all of them.
 *
 * The rule the reader enforces: in every council and year the central scenario equals the
 * central projection in the same folder exactly. A file that breaks it stops the build.
 */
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

// ---------------------------------------------------------------- distribution

/** Bin edges in percentage points for the size of a move, whichever way it goes. */
export const MOVE_EDGES = [0.5, 1, 2] as const;
export const MOVE_BIN_LABELS = ["under 0.5", "0.5 to 1", "1 to 2", "2 or more"] as const;

export interface AlternativeMoves {
  id: string;
  label: string;
  differs: string;
  year: number;
  /** Councils with both a published central share and this alternative in this year. */
  councils: number;
  /** Alternative minus central, White British share, percentage points. */
  median: number;
  lowerQuartile: number;
  upperQuartile: number;
  /** Councils in each MOVE_BIN_LABELS range of the size of the move. */
  counts: number[];
}

/** Quantile of sorted numbers by linear interpolation between ranks (type 7). */
function quantile(sorted: number[], p: number): number {
  const h = (sorted.length - 1) * p;
  const lo = Math.floor(h);
  return sorted[lo] + (h - lo) * ((sorted[Math.min(lo + 1, sorted.length - 1)] ?? sorted[lo]) - sorted[lo]);
}
const r2 = (x: number) => Math.round(x * 100) / 100;

/**
 * For each alternative and year: how far it moves the central White British share,
 * across councils. A council counts in a year only where the place page publishes its
 * central projection for that year (projection-plausibility.ts). Names and orders no
 * council: the result is a distribution (tests/area-order.test.ts).
 */
export function alternativesMoves(file: ScenariosFile, projections: ProjectionsFile): AlternativeMoves[] {
  const rows: AlternativeMoves[] = [];
  for (const s of file.scenarios) {
    if (s.id === CENTRAL) continue;
    for (const y of file.years) {
      const moves: number[] = [];
      for (const [code, entry] of Object.entries(file.areas)) {
        const area = projections.areas[code];
        const alt = entry[s.id]?.[y];
        const central = entry[CENTRAL]?.[y];
        if (!area?.projections || !alt || !central) continue;
        const through = plausibleThrough(area as Parameters<typeof plausibleThrough>[0]);
        if (through == null || Number(y) > through) continue;
        moves.push(alt.shares.white_british - central.shares.white_british);
      }
      if (!moves.length) continue;
      const sorted = [...moves].sort((a, b) => a - b);
      const counts = MOVE_BIN_LABELS.map(() => 0);
      for (const m of moves) {
        const size = Math.abs(m);
        const i = MOVE_EDGES.findIndex((e) => size < e);
        counts[i === -1 ? MOVE_EDGES.length : i]++;
      }
      rows.push({
        id: s.id, label: s.label, differs: s.differs ?? "", year: Number(y), councils: moves.length,
        median: r2(quantile(sorted, 0.5)), lowerQuartile: r2(quantile(sorted, 0.25)), upperQuartile: r2(quantile(sorted, 0.75)),
        counts,
      });
    }
  }
  return rows;
}
