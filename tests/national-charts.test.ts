/**
 * The /national/ charts (src/lib/national-charts.ts): every plotted value read back to
 * its data file, and the chart text rules of src/lib/chart-text.ts (PR 203): text 9 px
 * or more on a 390 px phone, round ticks, no label on the line or on another label.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { LAYOUTS, birthsSeries, boxesMeet, drawSeries, lineMeetsBox, ninoSeries } from "../src/lib/national-charts";

const json = (f: string) => JSON.parse(fs.readFileSync(f, "utf8"));
const nino = json("src/data/live/nino-historical.json");
const births = json("src/data/live/births-history-national.json");

const cases = [
  { series: ninoSeries(), years: nino.years as number[], values: nino.national.totalByYear as number[] },
  { series: birthsSeries(), years: births.years as number[], values: births.nonUkBornMotherPct as number[] }
];

/** The narrowest the phone picture is drawn: a 390 px screen less the page's side padding. */
const PHONE_CHART_PX = 340;
/** The narrowest the wide picture is drawn: just over 640 px less the page padding. */
const WIDE_CHART_PX = 600;

describe("national charts", () => {
  for (const { series, years, values } of cases) {
    for (const L of LAYOUTS) {
      const g = drawSeries(series, L);
      const tag = `${series.id} ${L.name}`;

      it(`${tag}: plots every value in the file, at its year`, () => {
        expect(g.points.map((p) => p.year)).toEqual(years);
        g.points.forEach((p, i) => {
          expect(p.value).toBe(values[i]);
          expect(g.valueAt(p.y)).toBeCloseTo(values[i], 6);
        });
      });

      it(`${tag}: marks the right points with the right values`, () => {
        for (const m of g.markers) {
          expect(m.label.text).toContain(series.format(values[m.index]));
          // The year is in the label, or printed under the point as the first or last year.
          const atEnd = m.index === 0 || m.index === values.length - 1;
          if (!m.label.text.includes(String(years[m.index]))) {
            expect(atEnd).toBe(true);
            expect(g.xTicks.map((t) => t.text)).toContain(String(years[m.index]));
          }
        }
        const peak = values.indexOf(Math.max(...values));
        expect(g.markers.map((m) => m.index)).toContain(peak);
        expect(g.markers.map((m) => m.index)).toContain(values.length - 1);
      });

      it(`${tag}: round ticks from zero that cover the data`, () => {
        const step = g.yTicks[1].value - g.yTicks[0].value;
        expect(g.yTicks[0].value).toBe(0);
        expect(g.axis.hi).toBeGreaterThanOrEqual(Math.max(...values));
        for (const t of g.yTicks) expect(Math.abs(t.value / step - Math.round(t.value / step))).toBeLessThan(1e-9);
        expect(String(step)).toMatch(/^[125]0*$|^0\.[0-9]*[125]$/);
      });

      it(`${tag}: text is 9 px or more where it is shown`, () => {
        const px = L.name === "narrow" ? PHONE_CHART_PX : WIDE_CHART_PX;
        expect((L.text * px) / L.width).toBeGreaterThanOrEqual(9);
      });

      it(`${tag}: no value label on the line, on a dot or on another label`, () => {
        const labels = [...g.markers.map((m) => m.label.box), ...g.yTicks.map((t) => t.label.box), ...g.xTicks.map((t) => t.box)];
        for (const m of g.markers) expect(lineMeetsBox(g.points, m.label.box)).toBe(false);
        for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) expect(boxesMeet(labels[i], labels[j], 0)).toBe(false);
        for (const m of g.markers) for (const o of g.markers) if (o !== m) {
          expect(boxesMeet(m.label.box, { x0: o.x - 4, y0: o.y - 4, x1: o.x + 4, y1: o.y + 4 }, 0)).toBe(false);
        }
        for (const m of g.markers) {
          expect(m.label.box.x0).toBeGreaterThanOrEqual(0);
          expect(m.label.box.x1).toBeLessThanOrEqual(L.width);
          expect(m.label.box.y0).toBeGreaterThanOrEqual(0);
        }
      });
    }
  }

  it("the page draws both charts through the component and no hand-drawn SVG", () => {
    const src = fs.readFileSync("src/pages/national.astro", "utf8");
    expect(src.match(/<NationalSeriesChart/g)?.length).toBe(2);
    expect(src).not.toMatch(/<svg/);
  });
});
