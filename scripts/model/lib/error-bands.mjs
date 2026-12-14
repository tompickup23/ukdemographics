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

/* ------------------------------------------------------------------------- *
 * London treatments (13 Dec 2026, check of PR 217). Opt-in research helpers
 * used only by score_london_bands.mjs; nothing above changes.
 *
 * All work on scores read on the PR 217 scale (|past change| + offset). A
 * bound that the finite sample rank rule cannot reach is Infinity, never the
 * largest score, so a stratum of 14 cannot claim a 95 per cent band.
 * ------------------------------------------------------------------------- */

/** Conformal upper bound, Infinity when k = ceil((n + 1) level) exceeds n. */
export function conformalUpperStrict(scores, level) {
  const n = scores.length;
  if (!n) return Infinity;
  const k = ceilRank((n + 1) * level);
  return k > n ? Infinity : kth(scores, k);
}

/** Signed conformal bounds, each side -Infinity or Infinity when its rank is out of reach. */
export function signedBoundsStrict(errors, level) {
  const n = errors.length;
  const tail = (1 - level) / 2;
  const kLo = floorRank((n + 1) * tail);
  const kHi = ceilRank((n + 1) * (1 - tail));
  return { lower: !n || kLo < 1 ? -Infinity : kth(errors, kLo), upper: !n || kHi > n ? Infinity : kth(errors, kHi) };
}

/**
 * Bounds, in scale units, on predicted minus actual for an area in a stratum
 * (London) with calibration scores `stratum` and the rest `rest`:
 *   base        PR 217: one quantile over stratum and rest together
 *   stratum     the stratum's own conformal quantile
 *   multiplier  the rest's quantile times median(stratum) / median(rest)
 *   shrink      w q_stratum + (1 - w) q_rest, w = n / (n + n0); an unreachable
 *               stratum quantile is replaced by its largest score
 *   asymmetric  signed conformal bounds within the stratum
 * Each score is { abs, signed }. Returns { lower, upper } with the band
 * [pred - upper * scale, pred - lower * scale].
 */
export function stratumBounds(treatment, stratum, rest, level, { n0 = 30 } = {}) {
  const abs = (xs) => xs.map((x) => x.abs);
  const sym = (q) => ({ lower: -q, upper: q });
  if (treatment === "base") return sym(conformalUpperStrict([...abs(stratum), ...abs(rest)], level));
  if (treatment === "stratum") return sym(conformalUpperStrict(abs(stratum), level));
  if (treatment === "multiplier") {
    const qR = conformalUpperStrict(abs(rest), level);
    return sym(qR * (median(abs(stratum)) / median(abs(rest))));
  }
  if (treatment === "shrink") {
    const n = stratum.length;
    let qS = conformalUpperStrict(abs(stratum), level);
    if (!Number.isFinite(qS)) qS = Math.max(...abs(stratum));
    const w = n / (n + n0);
    return sym(w * qS + (1 - w) * conformalUpperStrict(abs(rest), level));
  }
  if (treatment === "asymmetric") return signedBoundsStrict(stratum.map((x) => x.signed), level);
  throw new Error(`stratumBounds: unknown treatment ${treatment}`);
}

/** Exact (Clopper-Pearson) two-sided interval for k successes in n, as percentages. */
export function clopperPearson(k, n, conf = 0.95) {
  if (!(n > 0) || k < 0 || k > n) throw new Error("clopperPearson: need 0 <= k <= n, n > 0");
  const a = (1 - conf) / 2;
  // Binomial upper tail P(X >= k | p) rises with p; find p by bisection.
  const lnFact = (m) => { let t = 0; for (let i = 2; i <= m; i++) t += Math.log(i); return t; };
  const lnC = (i) => lnFact(n) - lnFact(i) - lnFact(n - i);
  const pmf = (i, p) => (p === 0 ? (i === 0 ? 1 : 0) : p === 1 ? (i === n ? 1 : 0) : Math.exp(lnC(i) + i * Math.log(p) + (n - i) * Math.log(1 - p)));
  const tailGE = (kk, p) => { let t = 0; for (let i = kk; i <= n; i++) t += pmf(i, p); return t; };
  const solve = (f, target) => { let lo = 0, hi = 1; for (let it = 0; it < 100; it++) { const mid = (lo + hi) / 2; if (f(mid) < target) lo = mid; else hi = mid; } return (lo + hi) / 2; };
  const lower = k === 0 ? 0 : solve((p) => tailGE(k, p), a);
  const upper = k === n ? 1 : solve((p) => tailGE(k + 1, p), 1 - a);
  return { lower: lower * 100, upper: upper * 100 };
}

/* ------------------------------------------------------------------------- *
 * Published ranges (14 Dec 2026, apply_error_bands.mjs). The production step
 * for the method PRs 217 and 222 recommended: conformal on |error| / scale,
 * London its own stratum, the rest calibrated without London, half-width
 * grown in proportion to the horizon. Nothing above changes.
 *
 * Calibration rows are validate_out_of_sample.mjs rows made with --band-inputs:
 * { code, predicted, actual, error, start: { region, share2001, share2011 } }.
 * ------------------------------------------------------------------------- */

/** ONS statistical Inner London (Census output definition), 14 with the City. */
export const INNER_LONDON = new Set([
  "E09000001", "E09000007", "E09000012", "E09000013", "E09000014", "E09000019", "E09000020",
  "E09000022", "E09000023", "E09000025", "E09000028", "E09000030", "E09000032", "E09000033",
]);

/** Change in a group's share over the back-test's fitting decade, 2001 to 2011. */
export const pastChange2001to2011 = (row, g) => Math.abs(row.start.share2011[g] - row.start.share2001[g]);

/**
 * Conformal calibration for one group in one stratum: the offset is the median
 * 2001 to 2011 change of the calibration rows, each score is |error| over
 * (that row's change + offset), and q is the strict conformal quantile at
 * `level`. Throws when the rank is out of reach (q would be unbounded), so a
 * published range never rests on a quantile the sample cannot give.
 */
export function calibrateConformal(rows, g, level) {
  if (!rows.length) throw new Error(`calibrateConformal: no rows for ${g}`);
  const offset = median(rows.map((r) => pastChange2001to2011(r, g)));
  if (!(offset > 0)) throw new Error(`calibrateConformal: offset for ${g} is ${offset}; the scale would be zero for an area whose share stood still`);
  const scores = rows.map((r) => Math.abs(r.error[g]) / (pastChange2001to2011(r, g) + offset));
  const q = conformalUpperStrict(scores, level);
  if (!Number.isFinite(q)) throw new Error(`calibrateConformal: ${rows.length} rows cannot give a ${level} quantile for ${g}`);
  return { n: rows.length, offset, q, k: ceilRank((rows.length + 1) * level) };
}

/**
 * Coverage of conformal bands calibrated on `cal` and scored on `test`, on the
 * back-test's own scale: covered when the actual 2021 share lies in
 * predicted +/- q x (2001 to 2011 change + offset). An unreachable quantile is
 * reported as `unbounded` (every test row is then counted covered).
 */
export function conformalCoverage(cal, test, g, level) {
  const offset = median(cal.map((r) => pastChange2001to2011(r, g)));
  const q = conformalUpperStrict(cal.map((r) => Math.abs(r.error[g]) / (pastChange2001to2011(r, g) + offset)), level);
  let covered = 0;
  for (const t of test) {
    const half = q * (pastChange2001to2011(t, g) + offset);
    if (Math.abs(t.predicted[g] - t.actual[g]) <= half) covered++;
  }
  return { covered, n: test.length, unbounded: !Number.isFinite(q) };
}

/** Sum covered and n over folds (each fold calibrated on its own `cal`). */
export function pooledFoldCoverage(foldList, g, level) {
  let covered = 0, n = 0, unbounded = 0;
  for (const { cal, test } of foldList) {
    const c = conformalCoverage(cal, test, g, level);
    covered += c.covered; n += c.n; if (c.unbounded) unbounded++;
  }
  return { covered, n, pct: n ? (covered / n) * 100 : null, unboundedFolds: unbounded };
}

const roundTo2 = (x) => Number(x.toFixed(2));
/** Round down to two decimal places (outward for a low bound). */
export const floor2 = (x) => roundTo2(Math.floor(x * 100 + 1e-7) / 100);
/** Round up to two decimal places (outward for a high bound). */
export const ceil2 = (x) => roundTo2(Math.ceil(x * 100 - 1e-7) / 100);

/**
 * The published range about a central share: central +/- half, clipped to
 * [0, 100], each bound rounded outward to two decimal places so rounding never
 * narrows the range. Because the range is symmetric about the central value
 * before clipping, low <= central <= high holds whenever the central value is
 * a share in [0, 100] to two places; anything else throws (it would mean a bad
 * central figure or a negative half-width, never something to repair quietly).
 * Clipping leaves the range one-sided at 0 or 100; it is reported, not undone.
 */
export function rangeAround(central, half) {
  if (!(typeof central === "number" && Number.isFinite(central) && central >= 0 && central <= 100)) {
    throw new Error(`rangeAround: central ${central} is not a share in 0 to 100`);
  }
  if (!(typeof half === "number" && Number.isFinite(half) && half >= 0)) throw new Error(`rangeAround: half-width ${half} is not a non-negative number`);
  const rawLow = central - half;
  const rawHigh = central + half;
  const low = floor2(Math.max(0, rawLow));
  const high = ceil2(Math.min(100, rawHigh));
  if (!(low <= central && central <= high)) throw new Error(`rangeAround: low ${low}, central ${central}, high ${high} out of order`);
  return { low, high, clippedLow: rawLow < 0, clippedHigh: rawHigh > 100 };
}
