/**
 * Round ticks and the scenario chart (I033, R627). A tick label names the value at
 * its own gridline; the scenario chart (ProjectionAlternatives.astro) is drawn at build
 * time with its end label inside the picture, and draws the values it is given and nothing else.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { roundAxis, roundStep } from "../src/lib/chart-axis";
import { ALT_LAYOUTS, alternativesDrawing, alternativesLabel, type AlternativesView } from "../src/lib/projection-scenarios";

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

const view: AlternativesView = {
  areaCode: "E00000001", modelVersion: "8.1", fromCandidate: false, years: [2031, 2041, 2051, 2061], notCovered: [], extensionFrom: 2051,
  lines: [
    { id: "central", label: "Central projection", differs: null, values: [60.4, 52.3, 45.1, 39.2], totals: [1, 1, 1, 1] },
    { id: "england-3596", label: "England at the national rate (ONS 3596)", differs: "x", values: [60.9, 53.0, 46.2, 40.1], totals: [1, 1, 1, 1] },
    { id: "total-cap", label: "One adjustment per council", differs: "y", values: [59.8, 51.1, 43.9, 37.6], totals: [1, 1, 1, 1] }
  ]
};

function texts(markup: string) {
  return [...markup.matchAll(/<text class="(sc-[a-z]+)" x="([\d.]+)" y="([\d.]+)"[^>]*font-size:([\d.]+)px[^>]*>([^<]+)<\/text>/g)].map((m) => ({
    cls: m[1], x: +m[2], y: +m[3], size: +m[4], text: m[5]
  }));
}

describe("scenario chart", () => {
  for (const L of ALT_LAYOUTS) {
    it(`${L.name}: draws every year, every run and the central end value, inside the picture`, () => {
      const markup = alternativesDrawing(view, L);
      const t = texts(markup);
      expect(t.filter((x) => x.cls === "sc-year").map((x) => x.text)).toEqual(["2031", "2041", "2051", "2061"]);
      const end = t.find((x) => x.cls === "sc-end")!;
      expect(end.text).toBe("39.2%");
      // A glyph is at most 0.62 of the font size wide in the display face.
      expect(end.x + end.text.length * end.size * 0.62).toBeLessThanOrEqual(L.width);
      expect(end.y - end.size).toBeGreaterThanOrEqual(0);
      expect(end.y).toBeLessThanOrEqual(L.height);
      const ticks = t.filter((x) => x.cls === "sc-tick").map((x) => Number(x.text));
      expect(ticks.length).toBeGreaterThanOrEqual(3);
      expect(Math.min(...ticks)).toBeLessThanOrEqual(37.6);
      expect(Math.max(...ticks)).toBeGreaterThanOrEqual(60.9);
      for (const x of t) expect(x.size).toBeGreaterThanOrEqual(10.5);
      // One line per run, central drawn last (on top), each told apart by its dash.
      const lines = [...markup.matchAll(/<path class="sc-line" data-scenario="([a-z0-9-]+)"[^>]*\/>/g)];
      expect(lines.map((m) => m[1])).toEqual(["england-3596", "total-cap", "central"]);
      expect(new Set(lines.map((m) => /stroke-dasharray="([^"]+)"/.exec(m[0])?.[1] ?? "solid")).size).toBe(3);
    });
  }

  it("names every run and its last value in the chart's accessible name", () => {
    expect(alternativesLabel(view, "Testshire")).toBe(
      "Line chart of White British share in Testshire, 2031 to 2061, under 3 runs of the same model. In 2061: Central projection 39.2%; England at the national rate (ONS 3596) 40.1%; One adjustment per council 37.6%."
    );
  });

  it("is drawn at build time with no script, and has a table of every value", () => {
    const src = fs.readFileSync("src/components/ProjectionAlternatives.astro", "utf8");
    expect(src).toContain("set:html={alternativesDrawing(view, L)}");
    expect(src).not.toMatch(/<script/);
    expect(src).not.toContain("define:vars");
    expect(src).toMatch(/<table class="scenario-table">[\s\S]*l\.values\.map/);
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
