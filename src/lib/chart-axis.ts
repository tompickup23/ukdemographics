/**
 * Round axis ticks for the place page line charts.
 *
 * A tick label must name the value at its own gridline. The charts used to place
 * five evenly spaced ticks across the data range and round each label, so a line
 * marked "23" sat at 22.75. Here the scale itself is widened to whole steps of
 * 1, 2, 5 or 10 times a power of ten, and every tick is a multiple of that step.
 */

/** The smallest of 1, 2, 5 or 10 times a power of ten that is at least v, and never below 1. */
export function roundStep(v: number): number {
  if (!(v > 1)) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 5, 10]) if (m * pow >= v) return m * pow;
  return 10 * pow;
}

export interface Axis {
  /** Bottom of the scale, a multiple of step. */
  lo: number;
  /** Top of the scale, a multiple of step. */
  hi: number;
  step: number;
  /** Every multiple of step from lo to hi, in ascending order. */
  ticks: number[];
}

/**
 * A scale from lo to hi in whole steps, with about `intervals` gaps between ticks.
 * `floor` and `ceiling` clamp the scale (0 and 100 for a share).
 */
export function roundAxis(
  min: number,
  max: number,
  { intervals = 4, floor = -Infinity, ceiling = Infinity }: { intervals?: number; floor?: number; ceiling?: number } = {}
): Axis {
  const a = Math.max(floor, Math.min(min, max));
  const b = Math.min(ceiling, Math.max(min, max));
  const step = roundStep((b - a || 1) / intervals);
  const lo = Math.max(floor, Math.floor(a / step) * step);
  let hi = Math.min(ceiling, Math.ceil(b / step) * step);
  if (hi <= lo) hi = lo + step;
  const ticks: number[] = [];
  for (let i = 0; lo + i * step <= hi + 1e-9; i++) ticks.push(+(lo + i * step).toFixed(6));
  return { lo, hi, step, ticks };
}
