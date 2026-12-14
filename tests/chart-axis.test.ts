/**
 * Round ticks (I033, R627): a tick label names the value at its own gridline. The
 * scenario chart this file also tested left the place page on 14 December 2026.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { roundAxis, roundStep } from "../src/lib/chart-axis";

describe("round axis", () => {
  it("steps in 1, 2 or 5 times a power of ten", () => {
    expect([0.4, 1, 1.5, 3, 4.2, 7, 12, 35, 260, 2600].map(roundStep)).toEqual([1, 1, 2, 5, 5, 10, 20, 50, 500, 5000]);
  });

  it("puts every tick on a multiple of the step and covers the data", () => {
    const cases: Array<[number, number]> = [[37, 82], [3.2, 13.7], [0, 91], [48.4, 52.1], [6, 72], [0, 1141], [0, 20538], [0, 35112]];
    for (const [lo, hi] of cases) {
      const a = roundAxis(lo, hi, { floor: 0 });
      expect(a.lo).toBeLessThanOrEqual(lo);
      expect(a.hi).toBeGreaterThanOrEqual(hi);
      for (const t of a.ticks) expect(Math.abs(t / a.step - Math.round(t / a.step))).toBeLessThan(1e-9);
      expect(a.ticks.length).toBeGreaterThanOrEqual(3);
      expect(a.ticks.length).toBeLessThanOrEqual(9);
      expect(a.ticks[0]).toBe(a.lo);
      expect(a.ticks[a.ticks.length - 1]).toBe(a.hi);
    }
  });

  it("keeps a share between 0 and 100", () => {
    const a = roundAxis(-3, 104, { floor: 0, ceiling: 100 });
    expect(a.lo).toBe(0);
    expect(a.hi).toBe(100);
  });
});

describe("chart accessibility in the components", () => {
  const read = (f: string) => fs.readFileSync(`src/components/${f}`, "utf8");

  it("gives the shift-share chart a role, a label and a table twin", () => {
    const src = read("ShiftShareChart.astro");
    expect(src).toMatch(/role="img" aria-label=\{ariaLabel\}/);
    expect(src).toMatch(/<table>[\s\S]*Total change/);
  });

  it("gives the ethnicity timeline a role, a label, a table of every value and says what it leaves out", () => {
    const src = read("EthnicityTimeline.astro");
    expect(src).toMatch(/role="img" aria-label=\{ariaLabel\}/);
    expect(src).toContain("{timeline.map((t) => <td>{pct(t.groups[k])}</td>)}");
    expect(src).toContain("left out of the bars");
  });
});
