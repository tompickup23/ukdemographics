/**
 * Prediction bands read from back-test errors (register row R658), and the
 * scoring helpers the ratio and difference test (R659) shares with them.
 *
 * Research code. Nothing here writes a site file. Every function is pure so the
 * band arithmetic can be tested on its own (tests/error-bands.test.mjs).
 *
 * Conventions
 * -----------
 * An error is predicted minus actual, in share points, as validate_out_of_sample.mjs
 * reports it. So the actual is the prediction minus the error, and a band built
 * from errors e is [pred - upper(e), pred - lower(e)].
 *
 * Quantiles are read by rank with the split conformal finite sample rule: from n
 * calibration scores, the level 1 - a bound is the k-th smallest with
 * k = ceil((n + 1)(1 - a)). When k exceeds n the bound is unbounded, which this
 * code reports as the largest score (and flags), so a band never silently claims
 * more than its data can give.
 */

// Ranks such as (n + 1) * 0.9 come out a hair off a whole number in floating
// point (0.1 is 0.0999...), which would move a bound by a whole rank.
const EPS = 1e-9;
const ceilRank = (x) => Math.ceil(x - EPS);
const floorRank = (x) => Math.floor(x + EPS);

/** k-th smallest (1-based) of xs, clamped to [1, n]. */
export function kth(xs, k) {
  const s = [...xs].sort((a, b) => a - b);
  const i = Math.min(s.length, Math.max(1, k)) - 1;
  return s[i];
}

/** Upper conformal bound at level `level` (for example 0.8) from scores. */
export function conformalUpper(scores, level) {
  const n = scores.length;
  if (!n) throw new Error("conformalUpper: no scores");
  const k = ceilRank((n + 1) * level);
  return { value: kth(scores, k), capped: k > n };
}

/**
 * Lower and upper bounds of a central interval at `level` from signed errors:
 * the lower tail at (1 - level) / 2 and the upper at 1 - (1 - level) / 2, each
 * read with the conformal rank rule (floor on the low side, ceil on the high).
 */
export function signedBounds(errors, level) {
  const n = errors.length;
  if (!n) throw new Error("signedBounds: no errors");
  const tail = (1 - level) / 2;
  const kLo = floorRank((n + 1) * tail);
  const kHi = ceilRank((n + 1) * (1 - tail));
  return { lower: kth(errors, kLo), upper: kth(errors, kHi), capped: kLo < 1 || kHi > n };
}

/** Clamp a share band to [0, 100]. */
export function clampBand([lo, hi]) {
  return [Math.max(0, lo), Math.min(100, hi)];
}

/** Band from signed error bounds around a prediction. */
export function bandFromSigned(pred, { lower, upper }) {
  return clampBand([pred - upper, pred - lower]);
}

/** Symmetric band pred +/- q * scale. */
export function bandFromScaled(pred, q, scale) {
  return clampBand([pred - q * scale, pred + q * scale]);
}

/**
 * The scale for the conformal method: how fast the area's share moved over the
 * fitting decade, plus an offset so that an area whose share stood still still
 * gets a band. The offset is the median absolute change across the calibration
 * areas, so it is fitted inside each fold, never on the area being scored.
 */
export function changeScale(share2011, share2001, offset) {
  return Math.abs(share2011 - share2001) + offset;
}

export function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  if (!n) return null;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

/**
 * Widen a ten-year band to horizon h years. rule "linear": the half-width grows
 * in proportion to the horizon (Rayer, Smith and Tayman, 2009, Table 2: error
 * rose roughly in line with each extra decade). rule "sqrt": in proportion to
 * the square root, as a random walk would. Both are assumptions: one ten-year
 * back-test cannot tell them apart.
 */
export function horizonFactor(h, rule = "linear", base = 10) {
  if (!(h > 0)) throw new Error("horizonFactor: horizon must be positive");
  if (rule === "linear") return h / base;
  if (rule === "sqrt") return Math.sqrt(h / base);
  throw new Error(`horizonFactor: unknown rule ${rule}`);
}

/** Widen a band about its centre by a factor, then clamp. */
export function widenBand(pred, [lo, hi], factor) {
  return clampBand([pred - (pred - lo) * factor, pred + (hi - pred) * factor]);
}

/**
 * Split rows into folds: "area" (leave one area out) or "region" (leave one
 * region out, keyed by row.start.region). Returns [{ key, test: [i], train: [i] }].
 */
export function folds(rows, by) {
  const keyOf = by === "area" ? (r) => r.code : by === "region" ? (r) => r.start.region : null;
  if (!keyOf) throw new Error(`folds: unknown split ${by}`);
  const keys = [...new Set(rows.map(keyOf))];
  return keys.map((key) => {
    const test = [], train = [];
    rows.forEach((r, i) => (keyOf(r) === key ? test : train).push(i));
    return { key, test, train };
  });
}

/** Share of [lo, hi] bands that contain their actual, as a percentage. */
export function coverage(cases) {
  if (!cases.length) return null;
  return (cases.filter((c) => c.actual >= c.band[0] && c.actual <= c.band[1]).length / cases.length) * 100;
}

export function meanWidth(cases) {
  if (!cases.length) return null;
  return cases.reduce((t, c) => t + (c.band[1] - c.band[0]), 0) / cases.length;
}

/** Seeded uniform generator (the same mulberry32 the validator uses). */
export function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Paired bootstrap over areas of the difference in mean absolute error, B minus
 * A. Returns the observed difference and a 95 per cent percentile interval, so
 * "beats by more than noise" means the interval excludes zero.
 */
export function pairedBootstrapMaeDiff(errA, errB, reps = 2000, seed = 1) {
  if (errA.length !== errB.length || !errA.length) throw new Error("pairedBootstrapMaeDiff: unequal or empty");
  const n = errA.length;
  const d = errA.map((a, i) => Math.abs(errB[i]) - Math.abs(a));
  const mean = (xs) => xs.reduce((t, x) => t + x, 0) / xs.length;
  const rand = mulberry32(seed);
  const stats = [];
  for (let r = 0; r < reps; r++) {
    let t = 0;
    for (let i = 0; i < n; i++) t += d[Math.floor(rand() * n)];
    stats.push(t / n);
  }
  stats.sort((a, b) => a - b);
  return { diff: mean(d), lo: stats[Math.floor(reps * 0.025)], hi: stats[Math.min(reps - 1, Math.floor(reps * 0.975))] };
}

export const mae = (errs) => errs.reduce((t, e) => t + Math.abs(e), 0) / errs.length;
