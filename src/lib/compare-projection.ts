/**
 * The projected figure /compare/ shows: the White British share in 2051, only where the
 * place page shows that year (src/lib/projection-plausibility.ts). Until 31 December 2026
 * the page read the projection file directly and showed 2051 for councils whose place
 * pages withhold it.
 */
import { plausibleThrough, publishableValue } from "./projection-plausibility";

export const COMPARE_PROJECTION_YEAR = 2051;

type Area = Parameters<typeof plausibleThrough>[0];

export interface CompareProjection {
  /** The central 2051 share, or null where there is none or the year is withheld. */
  wbi2051: number | null;
  /** True where the file holds a 2051 figure that is not to be shown. */
  wbi2051Withheld: boolean;
  /** Where withheld, the last projected year the place page shows; null if it shows none. */
  wbi2051ShownTo: number | null;
}

export function compareProjection(area: Area): CompareProjection {
  const held = area?.projections?.[String(COMPARE_PROJECTION_YEAR)]?.white_british ?? null;
  const wbi2051 = publishableValue(area, COMPARE_PROJECTION_YEAR, held);
  const wbi2051Withheld = held != null && wbi2051 == null;
  return { wbi2051, wbi2051Withheld, wbi2051ShownTo: wbi2051Withheld ? plausibleThrough(area) : null };
}
