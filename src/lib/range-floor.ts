/**
 * Ranges cut at the 0% floor (audit D7, December 2026).
 *
 * The range contract (src/lib/projection-ranges.ts) keeps every low and high between
 * 0 and 100, so where the back-test error taken from a small central share would go
 * below zero, apply_error_bands.mjs stores a low of exactly 0. Printed as "0.0% to
 * 22.7%" that reads as though a share of nothing were a possible outcome. The data is
 * left as it is; every surface that prints a range words a low at the floor the same
 * way, through these helpers: the chart's whisker label and table in
 * ProjectionChart.astro, and the place CSV (a `low=floor` mark in source_locator,
 * explained in the ranges source note). tests/range-floor.test.ts holds them to it.
 */

/** The floor every range is cut at, in per cent. */
export const RANGE_FLOOR = 0;

/** True where a range's low was cut at the floor. */
export const lowAtFloor = (low: number): boolean => low <= RANGE_FLOOR;

const pct = (v: number) => `${v.toFixed(1)}%`;

/** One range in words: "9.6% to 21.6%", or "up to 22.7% (low end at the 0% floor)". */
export function rangeText(low: number, high: number): string {
  return lowAtFloor(low) ? `up to ${pct(high)} (low end at the 0% floor)` : `${pct(low)} to ${pct(high)}`;
}

/** The low of a range for a table cell. */
export function rangeLowCell(low: number): string {
  return lowAtFloor(low) ? "0% floor" : pct(low);
}

/** The note that goes wherever a low at the floor is printed. */
export const FLOOR_NOTE =
  "Where the low of a range is given as the 0% floor, the range as worked out went below zero and is cut at 0%: read it as up to the high figure, not as a share that could fall to nothing.";

/** The mark added to a CSV row's source_locator where the low is at the floor. */
export const CSV_FLOOR_MARK = "low=floor";
