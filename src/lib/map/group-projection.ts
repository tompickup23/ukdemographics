/**
 * Projected years on the county and region maps (R851, December 2026).
 *
 * One inline map carries both projected years of the White British share as data-
 * attributes (the web map's per-year switch, src/lib/map/render.ts), so the geometry is
 * drawn once: with no script it shows 2031, and public/scripts/group-map-years.js switches
 * to 2041. Two full maps per year in both templates would have doubled the map block on
 * the region pages. Under it, every council A to Z with the Census 2021 share and each
 * projected year's central figure and range, worded as the place pages word it.
 *
 * A council with status no_projection shows "n/a" and no range; a withheld one shows "n/a",
 * points to the note, and is named there with the reason (src/lib/stopped-years.ts). Every render
 * goes through the QA gates (qa in render.ts), which require each projected frame to say
 * it is a projection, name the model version and state the year.
 */
import { areaName, type Frame } from "./geo";
import { getIndicator, PROJECTED_YEARS, projectionSource, type Indicator } from "./indicators";
import { qa, renderChecked, renderStill } from "./render";
import { projectionRanges, statedLevel, type RangeYear } from "../projection-ranges";
import { stoppedNotes } from "../stopped-years";
import type { ProjectionYear } from "../uk-projection-types";
import { ukReleaseOn, yearLabel } from "../uk-projections";
import { FLOOR_NOTE, lowAtFloor, rangeText } from "../range-floor";

/** The data- key the projected map's per-year attributes carry. */
export const GROUP_PROJECTION_KEY = "j";

export interface GroupProjectionRow {
  code: string;
  name: string;
  census2021: string;
  years: Array<{ year: number; value: string; range: string }>;
}

export interface GroupProjection {
  /** The model version named on every frame, e.g. "8.1". */
  version: string;
  years: number[];
  /** The inline SVG, both years held as data- attributes, opening on the first. */
  svg: string;
  rows: GroupProjectionRow[];
  source: string;
  /** Notes for the table: projection, statuses, levels, floor. */
  notes: string[];
}

/** The White British share indicator with the projected years only. */
export function projectedOnly(): Indicator {
  const base = getIndicator("white_british_share", { projections: true });
  return { ...base, id: "white_british_share_projected", years: [...PROJECTED_YEARS] };
}

const pct = (v: number | null) => (v == null ? "n/a" : `${v.toFixed(1)}%`);

/** Stands in the range cell of a council whose published figure is stopped, so the row says why it is blank. */
export const STOPPED_CELL = "Stopped: see the note under the table";

/** What the ranges in the table mean, for the councils on this map. No level beside 2041, none for London. */
export function rangeNotes(codes: string[]): string[] {
  const meta = projectionRanges().meta;
  const out: string[] = [];
  const outside = codes.some((c) => !c.startsWith("E09"));
  const london = codes.some((c) => c.startsWith("E09"));
  const level = statedLevel(meta, "rest", 2031);
  if (outside && level != null)
    out.push(`Each range comes from how far this method missed when it projected 2021 from 2011. Outside London, ranges built that way held the Census 2021 figure in ${level} per cent of areas in the 2031 test.`);
  else out.push("Each range comes from how far this method missed when it projected 2021 from 2011.");
  if (london) out.push(`London boroughs carry a range with no stated level: the method missed London by more, and on ${meta.strata.london.areas} boroughs the test cannot support one.`);
  out.push(`The ${PROJECTED_YEARS[PROJECTED_YEARS.length - 1]} range is the same rule taken twice as far, an assumption with no stated level.`);
  // From the UK release: what each year rests on, and why a council has no figure.
  if (ukReleaseOn()) {
    out.push(`Each figure is the published one. ${PROJECTED_YEARS.map((y) => `${y} is labelled ${yearLabel(String(y) as ProjectionYear).toLowerCase()}`).join(", and ")}.`);
    out.push(...PROJECTED_YEARS.flatMap((y) => stoppedNotes(String(y) as ProjectionYear, codes)));
  }
  return out;
}

const cache = new Map<string, GroupProjection>();

export function groupProjection(frame: Frame): GroupProjection {
  const hit = cache.get(frame.id);
  if (hit) return hit;
  const ind = projectedOnly();
  const census = getIndicator("white_british_share", { projections: false });
  const f = { ...frame, id: `${frame.id}-projected` };
  const [first, ...rest] = PROJECTED_YEARS;
  const res = renderStill(f, ind, "inline", first, { measure: GROUP_PROJECTION_KEY });
  const errs = qa(res);
  if (errs.length) throw new Error(`${frame.id} projected map: ${errs.join("; ")}`);
  // The other years' text is checked by rendering each on its own (renderChecked throws).
  for (const y of rest) renderChecked(f, ind, "inline", y);
  const svg = res.svg.replace(/<!--\/?m\d+-->/g, "");

  const ranges = projectionRanges().areas;
  let floor = false;
  const rows = frame.members.map((code) => ({
    code,
    name: areaName(code),
    census2021: pct(census.value(code, 2021)),
    years: PROJECTED_YEARS.map((year) => {
      const v = ind.value(code, year);
      const r = v == null ? undefined : ranges[code]?.years[String(year) as RangeYear]?.white_british;
      if (r && lowAtFloor(r.low)) floor = true;
      return { year, value: pct(v), range: r ? rangeText(r.low, r.high) : ind.status(code, year) === "withheld" ? STOPPED_CELL : "" };
    })
  }));
  const version = projectionSource().version;
  const notes = [
    `${PROJECTED_YEARS.join(" and ")} figures are projections from model ${version}: central figures, not counts. No range is drawn on the map; the range for each council is in the table.`,
    // The registry's own lines for a council it cannot show (no projection, not published).
    ...new Set(PROJECTED_YEARS.flatMap((y) => ind.notes(y, frame.members)).filter((n) => n.startsWith("n/a") && !(ukReleaseOn() && n.startsWith("n/a, not published")))),
    ...rangeNotes(frame.members)
  ];
  if (floor) notes.push(FLOOR_NOTE);
  const out: GroupProjection = { version, years: [...PROJECTED_YEARS], svg, rows, source: ind.source(first), notes };
  cache.set(frame.id, out);
  return out;
}
