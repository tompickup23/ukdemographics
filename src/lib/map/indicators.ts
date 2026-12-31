/**
 * The indicator registry: one entry per measure a map can show. The renderer knows
 * nothing about any topic; adding a topic means adding an entry here.
 *
 * Every value comes from a file the repo holds, and every entry names its source per
 * year. Nothing is interpolated: annual indicators have a value for every year, census
 * indicators only for census years.
 *
 * Projected years (the UK Demographics model, 2031 and 2041, the years the ranges cover)
 * are drawn only where a surface asks for them with { projections: true }. Tom decided on
 * 13 October 2026 that projected maps wait until every council is on one model run; model
 * v8.1 is that run. Which surfaces ask is set in one place, src/lib/map/projection-surfaces.ts
 * (R851): each surface passes projectionsOn(<its surface>) here. No range is drawn on a
 * map; a surface that prints projected figures in a table gives the range beside them.
 *
 * A file from a model before 8.1 is the older run: every council shows "n/a, older model
 * run". A council with no central projection shows "no projection", and a year the place
 * page does not show (src/lib/projection-horizon.ts) is withheld here too. A map has room for
 * one figure, so it draws the published one or nothing, never the second.
 */
import rawProjections from "../../data/live/ethnic-projections.json";
import { figureFor } from "../projection-horizon";
import type { ProjectionYear, SixGroup } from "../uk-projection-types";
import { LIVE_FILES, projectedYears, ukReleaseOn } from "../uk-projections";
import { v81PublishDay } from "../v81-publish";
import rawMye from "../../data/live/population-estimates.json";
import rawCensusTotals from "../../../data/raw/manifests/census_ethnic_groups.json";

export type Kind = "census" | "estimate" | "projection";
/**
 * ok: a value is shown. absent: the source has no value for this council and year.
 * formed_since: a council formed after 2011 with no 2011 figure in any held file.
 * older_run: a projected year from a model before 8.1.
 * no_projection: a projected year for a council the model run did not project.
 * withheld: a projected year the place page does not publish (a group's share ran away).
 */
export type Status = "ok" | "absent" | "formed_since" | "older_run" | "no_projection" | "withheld";

export interface Scale {
  /** Class boundaries, ascending. A value v takes the colour after every break it is at or above. */
  breaks: number[];
  colours: string[];
  /** One label per break, drawn at the break. */
  labels: string[];
  type: "sequential" | "diverging";
}

export interface Indicator {
  id: string;
  topic: "ethnicity" | "population";
  title: string;
  definition: string;
  years: number[];
  kind: (year: number) => Kind;
  status: (code: string, year: number) => Status;
  /** The value drawn, or null when status is not ok. */
  value: (code: string, year: number) => number | null;
  format: (v: number) => string;
  /** A second line under the value, or null. */
  sub: (code: string, year: number) => string | null;
  /** Text for a status other than ok, shown where the sub-line would be. */
  statusText: Partial<Record<Status, string>>;
  scale: Scale;
  reference: (year: number) => { label: string; value: number } | null;
  source: (year: number) => string;
  /** Footer notes for a year, given the councils on the map. */
  notes: (year: number, codes: string[]) => string[];
  motion: { hold: number; tween: number; labels: "fade" | "snap" };
  /** Ethnicity, migration and asylum: never posted automatically, extra presentation rules. */
  sensitive: boolean;
}

interface CensusSide {
  year: number;
  total_population: number;
  groups: Record<string, number>;
  /** Census 2021 only: TS021 shares as published. groups is the model base there. */
  census_groups: Record<string, number>;
  groups_absolute: Record<string, number>;
}
interface ModelArea {
  areaName: string;
  baseline: CensusSide;
  current: CensusSide;
  projections?: Record<string, Record<string, number>>;
}
const model = rawProjections as unknown as { modelVersion: string; lastUpdated: string; areas: Record<string, ModelArea> };
const mye = rawMye as unknown as {
  source: { title: string; published: string; fileName: string };
  areas: Record<string, { name: string; series?: Record<string, number> }>;
};
const censusTotals = rawCensusTotals as unknown as {
  englandAndWales: Record<string, { total: number; groups: Record<string, number> }>;
  resolution: { baseline2011: { predecessors: string[] } };
};
/**
 * Councils formed since 2011 whose 2011 figure in ethnic-projections.json is the exact sum
 * of their whole 2011 districts (scripts/build/rebase-census-groups.mjs records them as
 * "<code> from <districts>"). src/data/live/census-2011-successors.json holds the same sums,
 * derived separately, and tests/map.test.ts checks the two agree cell for cell.
 */
const summed2011 = new Set(censusTotals.resolution.baseline2011.predecessors.map((line) => line.split(" ")[0]));
export const isSummed2011 = (code: string): boolean => summed2011.has(code);

export const MODEL_VERSION = model.modelVersion.split("-")[0];
/**
 * The projected years a map shows: the tested step and the one carried on from it, which are
 * the years the ranges cover (2031 and 2041). An illustration year has no range, so no map
 * draws one. Read from the files' yearBasis, so a later last year adds nothing here.
 */
export const PROJECTED_YEARS: number[] = projectedYears().filter((y) => LIVE_FILES.uk.yearBasis[y] !== "illustration").map(Number);
/** The first model version whose projections a map draws. */
export const MAP_MODEL_FROM = "8.1";

const versionAtLeast = (v: string, min: string): boolean => {
  const [a, b] = v.split("-")[0].split(".").map(Number), [c, d] = min.split(".").map(Number);
  return a > c || (a === c && (b || 0) >= (d || 0));
};

export interface ProjectionSource {
  /** The model version, e.g. "8.1". */
  version: string;
  lastUpdated: string;
  areas: Record<string, ModelArea>;
  /** True when the run is one a map draws (8.1 or later). */
  current: boolean;
}
let projSource: ProjectionSource | null = null;
/** The published projection file. */
export function projectionSource(): ProjectionSource {
  if (projSource) return projSource;
  const version = model.modelVersion.split("-")[0];
  projSource = { version, lastUpdated: model.lastUpdated, areas: model.areas, current: versionAtLeast(version, MAP_MODEL_FROM) };
  return projSource;
}

/**
 * Whether a projected year can be shown for a council: the run is one a map draws, the
 * council has a central projection for the year, and the place page publishes the year.
 */
export function projectionStatus(code: string, y: number, group = "white_british"): Status {
  const src = projectionSource();
  if (!src.current) return "older_run";
  const p = src.areas[code];
  if (p?.projections?.[String(y)]?.[group] == null) return "no_projection";
  return figureFor(code, "published", String(y) as ProjectionYear)?.[group as SixGroup] != null ? "ok" : "withheld";
}

/** A group's projected share for a council and year, or null where it is not shown. */
export function projectedGroupShare(code: string, y: number, group: string): number | null {
  if (projectionStatus(code, y, group) !== "ok") return null;
  return projectionSource().areas[code].projections![String(y)][group];
}

// Formatting. U+2212 is the minus sign, not a dash.
const MINUS = "−";
const pct1 = (v: number) => `${v.toFixed(1)}%`;
const signedPct = (v: number) => {
  const r = Number(v.toFixed(1));
  return `${r > 0 ? "+" : r < 0 ? MINUS : ""}${Math.abs(r).toFixed(1)}%`;
};
const count = (v: number) => v.toLocaleString("en-GB");

/**
 * Fixed classes for every year and every model version, so a colour always means the same
 * value. The top of the sequential ramp stops at a mid-light indigo: a near-white fill for
 * a "White British" measure would carry a meaning of its own. No red for any group.
 */
export const SEQUENTIAL = ["#25233e", "#2e2b5c", "#39357b", "#46419c", "#5751be", "#6d66de", "#8c86f5"];
// The neutral class (about no change) is a mid grey: the darker #3d434b it replaced was
// 0.032 from the first indigo class in OKLab under tritanopia; #6e747a keeps every adjacent
// pair at least 0.09 apart under protan, deutan and tritan simulation (tests/map.test.ts).
export const DIVERGING = ["#b0703a", "#7a5636", "#6e747a", "#3b3878", "#524dad", "#7b74f2", "#b9b5f9"];

const PUBLISHED = /(\d{1,2} [A-Z][a-z]+ \d{4})/.exec(mye.source.published)?.[1];
const MYE_SOURCE = `ONS, ${mye.source.title}, table MYE4${PUBLISHED ? ` (published ${PUBLISHED})` : ""}`;

/**
 * The six groups' shares of usual residents at a Census, straight from the Census counts
 * (KS201EW for 2011, TS021 for 2021), rounded to 2 places: the composition bars on the
 * ethnicity cards (maps plan v2.2, issue I27). Null where the council has no record.
 */
export function censusGroupShares(code: string, year: 2011 | 2021): Record<string, number> | null {
  const a = model.areas[code];
  const side = year === 2011 ? a?.baseline : a?.current;
  if (!side || side.year !== year || !(side.total_population > 0)) return null;
  return Object.fromEntries(Object.entries(side.groups_absolute).map(([g, n]) => [g, Math.round((n / side.total_population) * 10000) / 100]));
}

function ewShare(year: number): number | null {
  const t = censusTotals.englandAndWales?.[String(year)];
  return t ? (t.groups.white_british / t.total) * 100 : null;
}

/** The source line for a projected year, from the run it is drawn from. */
function projectedSource(): string {
  const src = projectionSource();
  // Model 8.0's wording is kept as published; 8.1 holds totals to the v8.1 control totals.
  const totals = src.current ? "totals held to ONS and Welsh Government projections" : "ONS SNPP 2022-based totals";
  return `UK Demographics model ${src.version} (Hamilton-Perry, 2021 base, ${totals}), run on ${v81PublishDay(String(src.lastUpdated).slice(0, 10))}`;
}

function whiteBritishShare(projections: boolean): Indicator {
  const isProjected = (y: number) => y > 2021;
  const status = (code: string, y: number): Status => {
    const a = model.areas[code];
    if (!a) return "absent";
    if (y === 2011) return a.baseline?.year === 2011 ? "ok" : "formed_since";
    if (y === 2021) return a.current?.year === 2021 ? "ok" : "absent";
    if (!projections) return "absent";
    return projectionStatus(code, y);
  };
  const value = (code: string, y: number): number | null => {
    if (status(code, y) !== "ok") return null;
    const a = model.areas[code];
    if (y === 2011) return a.baseline.groups.white_british;
    if (y === 2021) return a.current.census_groups.white_british; // TS021 as published, not the model base
    return projectionSource().areas[code].projections![String(y)].white_british;
  };
  return {
    id: "white_british_share",
    topic: "ethnicity",
    title: "White British share of residents",
    definition: "Share of usual residents in the White: English, Welsh, Scottish, Northern Irish or British group.",
    years: projections ? [2011, 2021, ...PROJECTED_YEARS] : [2011, 2021],
    kind: (y) => (isProjected(y) ? "projection" : "census"),
    status,
    value,
    format: pct1,
    sub: (code, y) => {
      if (y !== 2021) return null;
      const now = value(code, 2021), then = value(code, 2011);
      if (now == null || then == null) return null;
      const d = Number((now - then).toFixed(1));
      if (d === 0) return "no change from 2011";
      return `${d < 0 ? "fell" : "rose"} ${Math.abs(d).toFixed(1)} points from 2011`;
    },
    statusText: { formed_since: "no 2011 figure", older_run: "older model run", no_projection: "no projection", withheld: "not published" },
    scale: {
      breaks: [40, 50, 60, 70, 80, 90],
      colours: SEQUENTIAL,
      labels: ["40", "50", "60", "70", "80", "90%"],
      type: "sequential"
    },
    reference: (y) => {
      const v = ewShare(y > 2021 ? 2021 : y);
      return v == null ? null : { label: `England and Wales ${y > 2021 ? 2021 : y}`, value: v };
    },
    source: (y) =>
      y === 2011 ? "ONS Census 2011, table KS201EW"
        : y === 2021 ? "ONS Census 2021, table TS021; change from Census 2011, table KS201EW"
          : projectedSource(),
    notes: (y, codes) => {
      const out: string[] = [];
      const summed = codes.filter(isSummed2011).map((c) => model.areas[c].areaName).sort();
      if (y <= 2021 && summed.length)
        out.push(`2011 ${summed.length > 1 ? "figures" : "figure"} summed from the 2011 districts now in ${summed.length > 1 ? "each council" : "the council"}: ${summed.join("; ")}.`);
      if (y === 2011 && codes.some((c) => status(c, 2011) === "formed_since"))
        out.push("n/a in 2011: councils formed since 2011 have no 2011 figure in this dataset.");
      if (isProjected(y)) {
        const src = projectionSource();
        out.push(`${y} projection, model ${src.version}. Not a count. Ranges are on each place page; none is drawn on a map.`);
        if (codes.some((c) => status(c, y) === "older_run"))
          out.push(`n/a, older model run: projected maps start with model ${MAP_MODEL_FROM}.`);
        if (codes.some((c) => status(c, y) === "no_projection"))
          out.push(`n/a, no projection: the model run did not project ${codes.filter((c) => status(c, y) === "no_projection").length > 1 ? "these councils" : "this council"}.`);
        if (codes.some((c) => status(c, y) === "withheld"))
          out.push(ukReleaseOn()
            ? "n/a, not published: the council's published figure is stopped before this year. Its own page gives the reason."
            : "n/a, not published: a group's projected share runs away by this year, so the place page stops before it.");
      }
      return out;
    },
    motion: { hold: 1.1, tween: 0.7, labels: "fade" },
    sensitive: true
  };
}

function populationChange(): Indicator {
  const series = (code: string) => mye.areas[code]?.series;
  const status = (code: string, y: number): Status =>
    series(code)?.[String(y)] != null && series(code)?.["2011"] != null ? "ok" : "absent";
  return {
    id: "population_change",
    topic: "population",
    title: "Population change since 2011",
    definition: "Change in the estimated resident population at 30 June, compared with mid-2011.",
    years: Array.from({ length: 15 }, (_, i) => 2011 + i),
    kind: () => "estimate",
    status,
    value: (code, y) => {
      if (status(code, y) !== "ok") return null;
      const s = series(code)!;
      return (s[String(y)] / s["2011"] - 1) * 100;
    },
    format: signedPct,
    sub: (code, y) => (status(code, y) === "ok" ? `${count(series(code)![String(y)])} people` : null),
    statusText: {},
    scale: {
      breaks: [-4, -1, 1, 4, 8, 12],
      colours: DIVERGING,
      labels: [`${MINUS}4`, `${MINUS}1`, "+1", "+4", "+8", "+12%"],
      type: "diverging"
    },
    reference: () => null,
    source: () => MYE_SOURCE,
    notes: () => [],
    motion: { hold: 0.45, tween: 0.2, labels: "snap" },
    sensitive: false
  };
}

export type IndicatorId = "white_british_share" | "population_change";
export const INDICATOR_IDS: IndicatorId[] = ["population_change", "white_british_share"];

export function getIndicator(id: IndicatorId, opts: { projections?: boolean } = {}): Indicator {
  const projections = opts.projections ?? false;
  return id === "white_british_share" ? whiteBritishShare(projections) : populationChange();
}

export const KIND_TAG: Record<Kind, string> = {
  census: "CENSUS · OBSERVED",
  estimate: "ONS ESTIMATE",
  // Read when drawn, so it names the run the projected values come from.
  get projection() { return `PROJECTION · MODEL ${projectionSource().version}`; }
};

/** The fill for a value: fixed classes, the same in every year. */
export function colourFor(ind: Indicator, v: number): string {
  return ind.scale.colours[ind.scale.breaks.filter((b) => v >= b).length];
}

/** The latest year an indicator shows. */
export const latestYear = (ind: Indicator): number => ind.years[ind.years.length - 1];
