/**
 * Round ticks and the scenario chart (I033, R627). A tick label names the value at
 * its own gridline; the scenario chart is drawn at build time with its end label
 * inside the picture, and draws the values it is given and nothing else.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { roundAxis, roundStep } from "../src/lib/chart-axis";
import { SCENARIO_LAYOUTS, scenarioCaption, scenarioDrawing, type ScenarioData } from "../src/lib/scenario-chart";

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

const data: ScenarioData = {
  half_convergence__principal: { "2031": { wbiPct: 60.4, total: 1 }, "2041": { wbiPct: 52.3, total: 1 }, "2051": { wbiPct: 45.1, total: 1 }, "2061": { wbiPct: 39.2, total: 1 } },
  constant__high_migration: { "2031": { wbiPct: 58.0, total: 1 }, "2041": { wbiPct: 47.5, total: 1 }, "2051": { wbiPct: 38.0, total: 1 }, "2061": { wbiPct: 30.6, total: 1 } }
};
const central = "half_convergence__principal";

function texts(markup: string) {
  return [...markup.matchAll(/<text class="(sc-[a-z]+)" x="([\d.]+)" y="([\d.]+)"[^>]*font-size:([\d.]+)px[^>]*>([^<]+)<\/text>/g)].map((m) => ({
    cls: m[1], x: +m[2], y: +m[3], size: +m[4], text: m[5]
  }));
}

describe("scenario chart", () => {
  for (const L of SCENARIO_LAYOUTS) {
    for (const scenario of Object.keys(data)) {
      it(`${L.name}, ${scenario}: draws every year and the last value, inside the picture`, () => {
        const d = scenarioDrawing(data, central, scenario, L);
        const t = texts(d.markup);
        expect(t.filter((x) => x.cls === "sc-year").map((x) => x.text)).toEqual(["2031", "2041", "2051", "2061"]);
        const end = t.find((x) => x.cls === "sc-end")!;
        expect(end.text).toBe(`${data[scenario]["2061"].wbiPct.toFixed(1)}%`);
        // A glyph is at most 0.62 of the font size wide in the display face.
        expect(end.x + end.text.length * end.size * 0.62).toBeLessThanOrEqual(L.width);
        expect(end.y - end.size).toBeGreaterThanOrEqual(0);
        expect(end.y).toBeLessThanOrEqual(L.height);
        const ticks = t.filter((x) => x.cls === "sc-tick").map((x) => Number(x.text));
        expect(ticks.length).toBeGreaterThanOrEqual(3);
        expect(ticks).toEqual(d.ticks);
        for (const x of t) expect(x.size).toBeGreaterThanOrEqual(10.5);
      });
    }
  }

  it("names the scenario on show", () => {
    expect(scenarioCaption(central, central, 39.2, 2061)).toBe("Central scenario: WBI 39.2% by 2061");
    expect(scenarioCaption(central, "constant__high_migration", 30.6, 2061)).toBe("constant fertility, high migration: WBI 30.6% by 2061");
  });

  it("is drawn at build time, so it is there with scripts off", () => {
    const src = fs.readFileSync("src/components/ScenarioSelector.astro", "utf8");
    expect(src).toContain("set:html={d.markup}");
    expect(src).not.toContain("define:vars");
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
