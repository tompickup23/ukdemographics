import { describe, expect, it } from "vitest";
import oos from "../src/data/live/out-of-sample-validation.json";
import projections from "../src/data/live/ethnic-projections.json";

/**
 * Locks the model's calibration to the evidence that selected it.
 *
 * The guardrails were chosen on an out-of-sample test that fits cohort change
 * ratios on Census 2001 to 2011 and forecasts 2021, scored against the actual
 * Census 2021. If someone changes the settings without re-running that test, or
 * re-runs it and the numbers move materially, these fail.
 */
describe("out-of-sample calibration", () => {
  const wb = (oos as any).summary.white_british;

  it("scores against a target the fitting window never saw", () => {
    expect((oos as any).design).toMatch(/2001 to Census 2011, projected one decade to 2021/);
    expect((oos as any).areasScored).toBeGreaterThan(250);
  });

  it("is fitted at the granularity the published model runs at", () => {
    // The shrinkage constant is a cell count, not a proportion, so a setting
    // selected on a six-group fit shrinks the published 20-group model much
    // harder than intended. The validation fits at 16 groups for that reason.
    expect((oos as any).grouping).toBe("detailed");
  });

  it("is close to unbiased on the White British share", () => {
    // Bias matters more than MAE because it compounds across projection steps.
    // Selected at +0.05pp; anything beyond half a point in either direction means
    // the calibration has drifted and needs reselecting.
    expect(Math.abs(wb.bias)).toBeLessThan(0.5);
  });

  it("beats the settings it replaced", () => {
    // Previous guardrails (ceiling 5.0, freeze at a 2011 base of five or fewer)
    // scored MAE 2.82pp with bias -2.13pp on this same test.
    expect(wb.mae).toBeLessThan(2.0);
  });

  // A check that this beat NEWETHPOP's 3.95pp stood here until 25 December 2026. The 3.95pp is
  // withdrawn, and the two score different groups: White British here, and White British, Irish
  // and Gypsy or Irish Traveller together there (src/data/live/newethpop-validation.json).

  it("does not buy the headline group's accuracy at another group's expense", () => {
    const total = Object.values((oos as any).summary)
      .filter(Boolean)
      .reduce((t: number, s: any) => t + s.mae, 0);
    // 5.34 at selection, against 8.14 for the settings replaced.
    expect(total).toBeLessThan(7);
  });
});

describe("published projections carry the calibrated model", () => {
  const meta = projections as any;

  it("records the model version the calibration belongs to", () => {
    expect(meta.modelVersion).toBe("8.1");
    expect((oos as any).capMode).toBe("age-sex");
  });

  it("no longer advertises the withdrawn backcast comparison", () => {
    expect(meta.methodology).not.toMatch(/beats NEWETHPOP/i);
    expect(meta.methodology).toMatch(/out-of-sample/i);
  });
});
