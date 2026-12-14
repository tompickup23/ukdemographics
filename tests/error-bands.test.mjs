import { describe, expect, it } from "vitest";
import {
  kth, conformalUpper, signedBounds, clampBand, bandFromSigned, bandFromScaled, changeScale, median,
  horizonFactor, widenBand, folds, coverage, meanWidth, mulberry32, pairedBootstrapMaeDiff, mae,
} from "../scripts/model/lib/error-bands.mjs";

/**
 * Band arithmetic for register row R658 (bands read from back-test errors) and
 * the scoring helpers R659 shares. Made-up numbers; only the arithmetic is checked.
 */
const ONE_TO = (n) => Array.from({ length: n }, (_, i) => i + 1);

describe("error band arithmetic", () => {
  it("reads the k-th smallest, clamped to the sample", () => {
    expect(kth([5, 1, 3], 1)).toBe(1);
    expect(kth([5, 1, 3], 3)).toBe(5);
    expect(kth([5, 1, 3], 9)).toBe(5);
    expect(kth([5, 1, 3], 0)).toBe(1);
  });

  it("conformal upper bound uses rank ceil((n + 1) * level)", () => {
    // n = 9, level 0.8: k = ceil(8) = 8, the eighth smallest of 1..9.
    expect(conformalUpper(ONE_TO(9), 0.8)).toEqual({ value: 8, capped: false });
    // n = 9, level 0.95: k = ceil(9.5) = 10 > 9, so the largest, flagged.
    expect(conformalUpper(ONE_TO(9), 0.95)).toEqual({ value: 9, capped: true });
  });

  it("signed bounds read both tails by rank", () => {
    // n = 19, level 0.8: tails 0.1; kLo = floor(2) = 2, kHi = ceil(18) = 18.
    expect(signedBounds(ONE_TO(19), 0.8)).toEqual({ lower: 2, upper: 18, capped: false });
    // n = 19, level 0.95: kLo = floor(0.5) = 0 (< 1), flagged.
    expect(signedBounds(ONE_TO(19), 0.95).capped).toBe(true);
  });

  it("turns errors (predicted minus actual) into a band around the prediction", () => {
    // Errors between -1 and +3: the actual lies between pred - 3 and pred + 1.
    expect(bandFromSigned(50, { lower: -1, upper: 3 })).toEqual([47, 51]);
    expect(bandFromScaled(50, 1.5, 2)).toEqual([47, 53]);
  });

  it("keeps a share band inside 0 to 100", () => {
    expect(clampBand([-2, 101])).toEqual([0, 100]);
    expect(bandFromSigned(1, { lower: -4, upper: 3 })).toEqual([0, 5]);
  });

  it("scales by the past change plus an offset", () => {
    expect(changeScale(80, 84, 1.5)).toBe(5.5);
    expect(changeScale(84, 80, 0)).toBe(4);
  });

  it("takes the median of odd and even samples", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it("widens with horizon on the stated rule", () => {
    expect(horizonFactor(10)).toBe(1);
    expect(horizonFactor(40, "linear")).toBe(4);
    expect(horizonFactor(40, "sqrt")).toBe(2);
    expect(() => horizonFactor(0)).toThrow();
    expect(() => horizonFactor(10, "cubic")).toThrow();
    expect(widenBand(50, [48, 53], 2)).toEqual([46, 56]);
  });

  it("splits by area and by region", () => {
    const rows = [
      { code: "a", start: { region: "L" } },
      { code: "b", start: { region: "L" } },
      { code: "c", start: { region: "N" } },
    ];
    expect(folds(rows, "area").map((f) => f.test)).toEqual([[0], [1], [2]]);
    const byRegion = folds(rows, "region");
    expect(byRegion).toEqual([
      { key: "L", test: [0, 1], train: [2] },
      { key: "N", test: [2], train: [0, 1] },
    ]);
    expect(() => folds(rows, "county")).toThrow();
  });

  it("counts coverage with closed ends and averages width", () => {
    const cases = [
      { actual: 5, band: [5, 6] },
      { actual: 7, band: [5, 6] },
      { actual: 5.5, band: [5, 6] },
      { actual: 1, band: [0, 4] },
    ];
    expect(coverage(cases)).toBe(75);
    expect(meanWidth(cases)).toBe(1.75);
    expect(coverage([])).toBeNull();
  });

  it("conformal bands hold their level out of sample on exchangeable errors", () => {
    // 400 areas with errors drawn from one distribution scaled by each area's
    // past change: leave one out, the 80 per cent band should hold about 80.
    const rand = mulberry32(3);
    const rows = Array.from({ length: 400 }, () => {
      const s = 0.5 + rand() * 4;
      return { s, e: (rand() * 2 - 1) * s };
    });
    let inside = 0;
    rows.forEach((t, i) => {
      const scores = rows.filter((_, j) => j !== i).map((r) => Math.abs(r.e) / r.s);
      const q = conformalUpper(scores, 0.8).value;
      if (Math.abs(t.e) <= q * t.s) inside++;
    });
    expect(inside / 4).toBeGreaterThan(76);
    expect(inside / 4).toBeLessThan(84);
  });

  it("paired bootstrap is repeatable and centred on the observed difference", () => {
    const a = [1, -2, 3, -1, 0.5, 2];
    const b = [0.5, -1, 2, -1, 0.5, 1];
    const x = pairedBootstrapMaeDiff(a, b, 500, 9);
    expect(pairedBootstrapMaeDiff(a, b, 500, 9)).toEqual(x);
    expect(x.diff).toBeCloseTo(mae(b) - mae(a), 12);
    expect(x.lo).toBeLessThanOrEqual(x.diff);
    expect(x.hi).toBeGreaterThanOrEqual(x.diff);
    expect(pairedBootstrapMaeDiff(a, a, 200, 1)).toEqual({ diff: 0, lo: 0, hi: 0 });
    expect(() => pairedBootstrapMaeDiff([1], [1, 2])).toThrow();
  });
});
