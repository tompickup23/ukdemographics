/**
 * The projected figure /compare/ shows: the published White British share in 2051, only
 * where projection-horizon.ts gives it, as the place page does. Until 31 December 2026 the
 * page read the projection file directly and showed 2051 for councils whose place pages
 * withhold it. One figure fits here, so the second figure is never put in its place.
 */
import { figureFor } from "./projection-horizon";
import type { ProjectionFiles, ProjectionYear } from "./uk-projection-types";
import { LIVE_FILES, projectedYears } from "./uk-projections";

export const COMPARE_PROJECTION_YEAR: ProjectionYear = "2051";

export interface CompareProjection {
  /** The published 2051 share, or null where there is none or the year is stopped. */
  wbi2051: number | null;
  /** True where the file holds a 2051 figure that is not to be shown. */
  wbi2051Withheld: boolean;
  /** Where withheld, the last projected year the place page shows; null if it shows none. */
  wbi2051ShownTo: number | null;
}

export function compareProjection(code: string, files: ProjectionFiles = LIVE_FILES): CompareProjection {
  const shown = (year: ProjectionYear) => figureFor(code, "published", year, files)?.white_british ?? null;
  const wbi2051 = shown(COMPARE_PROJECTION_YEAR);
  const wbi2051Withheld = wbi2051 === null && files.published.areas[code]?.projections[COMPARE_PROJECTION_YEAR]?.white_british != null;
  const last = projectedYears(files).filter((y) => shown(y) !== null).at(-1);
  return { wbi2051, wbi2051Withheld, wbi2051ShownTo: wbi2051Withheld && last ? Number(last) : null };
}
