/**
 * Label placement for the place page SVG charts (src/lib/chart-text.ts). Labels are
 * placed from estimated text boxes so they stay apart where a platform draws the font
 * wider than a Mac does (CI run 48579371347).
 */
import { describe, expect, it } from "vitest";
import { FONT_BOX, LABEL_MARGIN, WIDTH_SAFETY, baselineBelow, spreadLabels, textBox, textHeight, textWidth } from "../src/lib/chart-text";

describe("text width estimate", () => {
  it("adds up the measured advance widths and errs wide", () => {
    // Source Serif 4 600: "0" is 0.547 em, "%" 0.949 em, space 0.228 em.
    expect(textWidth("0", 10)).toBeCloseTo(5.47 * WIDTH_SAFETY, 6);
    expect(textWidth("10 %", 10)).toBeCloseTo((0.547 * 2 + 0.228 + 0.949) * 10 * WIDTH_SAFETY, 6);
    expect(WIDTH_SAFETY).toBeGreaterThan(1);
  });

  it("counts capitals, letter spacing and letters outside ASCII", () => {
    expect(textWidth("uk", 10, { uppercase: true })).toBe(textWidth("UK", 10));
    expect(textWidth("UK", 10, { letterSpacingEm: 0.04 })).toBeCloseTo(textWidth("UK", 10) + 0.08 * 10 * WIDTH_SAFETY, 6);
    expect(textWidth("Môn", 10)).toBeGreaterThan(textWidth("Mon", 10));
  });

  it("reads the sans table for the sans font", () => {
    expect(textWidth("2031", 11, { font: "sans" })).toBeLessThan(textWidth("2031", 11));
  });
});

describe("text boxes", () => {
  it("puts the next label a clear margin below", () => {
    const y = baselineBelow(15, { size: 10 }, { size: 10.5 });
    expect(textBox(y, 10.5).top - textBox(15, 10).bottom).toBeCloseTo(LABEL_MARGIN, 9);
    expect(textHeight(10)).toBeCloseTo((FONT_BOX.serif.ascent + FONT_BOX.serif.descent) * 10, 9);
  });
});

describe("spreading a column of labels", () => {
  const check = (out: number[], gap: number, min: number, max: number) => {
    const sorted = [...out].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i] - sorted[i - 1]).toBeGreaterThanOrEqual(gap - 1e-9);
    expect(sorted[0]).toBeGreaterThanOrEqual(min - 1e-9);
    expect(sorted[sorted.length - 1]).toBeLessThanOrEqual(max + 1e-9);
  };

  it("leaves labels that are already apart where they are", () => {
    expect(spreadLabels([50, 100, 30], { gap: 16, min: 31, max: 181 })).toEqual([50, 100, 31]);
  });

  it("keeps the gap, the floor and the ceiling when labels bunch at either end", () => {
    const cases: number[][] = [[31, 181, 181], [181, 181, 181, 181, 181, 181], [10, 10, 10, 10], [100, 101, 102, 103, 104, 105], [20, 190, 60, 61]];
    for (const t of cases) {
      const out = spreadLabels(t, { gap: 16, min: 31, max: 181 });
      expect(out).not.toBeNull();
      check(out!, 16, 31, 181);
    }
  });

  it("keeps the order of the lines it labels", () => {
    const t = [120, 118, 119, 60];
    const out = spreadLabels(t, { gap: 16, min: 31, max: 181 })!;
    expect(out[3]).toBeLessThan(out[1]);
    expect(out[1]).toBeLessThan(out[2]);
    expect(out[2]).toBeLessThan(out[0]);
  });

  it("says when the labels cannot fit", () => {
    expect(spreadLabels([50, 50, 50], { gap: 16, min: 31, max: 60 })).toBeNull();
    expect(spreadLabels([], { gap: 16, min: 31, max: 60 })).toEqual([]);
  });
});
