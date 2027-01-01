/**
 * When the projection takes an area's White British share below half, as the decade
 * between two published projection years, never as a single year.
 *
 * Until October 2026 the place pages, the homepage and the places index printed a year
 * interpolated in a straight line between projection decades ("around 2044"). The model
 * projects every tenth year only, so any year between them is an assumption, not model
 * output (maps plan v2.2, issue I28). The years are the files' own (projectedYears). Both ends of the decade returned here
 * are published model years inside the area's plausibility horizon; the start is the
 * 2021 Census as TS021 publishes it.
 */
import { figureFor } from "./projection-horizon";
import { publishableValue } from "./projection-plausibility";
import type { ProjectionFiles, Role } from "./uk-projection-types";
import { LIVE_FILES, projectedYears } from "./uk-projections";

/** The projected years, first to last, read from the files. */
export const PROJECTION_DECADES: readonly number[] = projectedYears().map(Number);

export interface CrossingDecade {
  /** Last year at or above half: the 2021 Census or a projection year. */
  from: number;
  /** First projection year below half. */
  to: number;
}

type Area = Parameters<typeof publishableValue>[0] & {
  current?: { groups?: Record<string, number>; census_groups?: Record<string, number> };
};

/** The 2021 Census White British share, as TS021 gives it. */
export function censusWhiteBritish2021(area: Area | null | undefined): number | null {
  return (area?.current?.census_groups ?? area?.current?.groups)?.white_british ?? null;
}

/**
 * Where a run of shares first falls below half. `now` is the 2021 Census share and `points`
 * are projected years in order; a null point ends the run, because a figure that has stopped
 * says nothing about the years after it.
 */
export function firstBelowHalf(now: number | null, points: Iterable<readonly [number, number | null]>): CrossingDecade | "already" | null {
  if (now == null) return null;
  if (now < 50) return "already";
  let from = 2021;
  for (const [year, share] of points) {
    if (share == null) return null;
    if (share < 50) return { from, to: year };
    from = year;
  }
  return null;
}

/**
 * "already" for an area below half at the 2021 Census; the decade the published
 * projection first falls below half; or null when it does not inside the horizon.
 */
export function crossingDecade(area: Area | null | undefined): CrossingDecade | "already" | null {
  return firstBelowHalf(
    censusWhiteBritish2021(area),
    PROJECTION_DECADES.map((y) => [y, publishableValue(area, y, area?.projections?.[String(y)]?.white_british)] as const),
  );
}

/** The same for either figure of an England and Wales council, by its code. Null for any other code. */
export function crossingDecadeFor(code: string, role: Role, files: ProjectionFiles = LIVE_FILES): CrossingDecade | "already" | null {
  if (!Object.hasOwn(files.published.areas, code)) return null;
  return firstBelowHalf(
    censusWhiteBritish2021(files.published.areas[code] as Area),
    projectedYears(files).map((y) => [Number(y), figureFor(code, role, y, files)?.white_british ?? null] as const),
  );
}

/** "between 2041 and 2051". */
export const decadePhrase = (d: CrossingDecade) => `between ${d.from} and ${d.to}`;

/** "first falls below half between 2041 and 2051", or what the figure does instead, up to its last year. */
export const crossingPhrase = (d: CrossingDecade | "already" | null, lastYear: number): string =>
  d === "already" ? "was already below half at the 2021 Census"
    : d ? `first falls below half ${decadePhrase(d)}`
      : `is still half or more in ${lastYear}`;
