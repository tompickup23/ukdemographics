import { describe, expect, it } from "vitest";
import byNat from "../src/data/live/nino-uk-by-nationality.json";
import totals from "../src/data/live/nino-totals.json";
import visaRoutes from "../src/data/live/visa-routes.json";
import bridge from "../src/data/live/asylum-bridge.json";
import payroll from "../src/data/live/payroll-by-nationality.json";

const latest = byNat.periods.filter((p) => p.kind === "yearEnding").at(-1)!.key;
const count = (n: string, period = latest) => {
  const row = byNat.nationalities.find((x) => x.nationality === n);
  // A Home Office name with no DWP nationality of that name carries 0, as before.
  return row ? (row.counts as Record<string, number>)[period] : 0;
};
/** DWP's bulletins print figures to two significant figures. */
const twoSf = (n: number) => Number(n.toPrecision(2));

describe("NINo registrations for the UK by nationality, one cell each", () => {
  it("sums to the UK cell in every period within the random error of the cells", () => {
    expect(byNat.periods).toHaveLength(totals.years.length + totals.yearEnding.length);
    for (const c of byNat.checks) expect(Math.abs(c.sumLessUk), c.period).toBeLessThanOrEqual(100);
  });

  it("agrees with DWP's bulletin to March 2026 (published 21 May 2026), sections 1, 5 and 6", () => {
    expect(latest).toBe("2026-03");
    const printed: [string, number, number | null][] = [
      ["India", 120000, 140000],
      ["Pakistan", 44000, 67000],
      ["Nigeria", 43000, 38000],
      ["China", 28000, 30000],
      ["Nepal", 24000, 21000],
      ["Ireland", 12000, 11000],
      ["Romania", 6700, 8100],
      ["France", 5300, null],
      ["Italy", 5100, null],
      ["Spain", 4300, null],
    ];
    for (const [n, ye26, ye25] of printed) {
      expect(twoSf(count(n)), n).toBe(ye26);
      if (ye25 !== null) expect(twoSf(count(n, "2025-03")), n).toBe(ye25);
    }
    expect(twoSf(totals.uk.yearEnding["2026-03"])).toBe(560000);
    expect(twoSf(totals.uk.yearEnding["2025-03"])).toBe(640000);
  });

  it("is what the joined files carry, for the latest year ending", () => {
    for (const b of visaRoutes.bridge) expect(b.ninoFlowRollingYear_UK, b.country).toBe(count(b.country));
    for (const b of bridge.bridge) expect(b.ninoFlowRollingYear_UK, b.country).toBe(count(b.country));
    for (const r of payroll.topByLatestPayroll) expect(r.ninoFlowRollingYear_UK, r.country).toBe(count(r.ninoCountryNameUsed));
    expect(bridge.nationalTotals.ninoUk_rollingYearTotal).toBe(totals.uk.yearEnding[latest as "2026-03"]);
  });

  it("orders nationalities A to Z and holds no dashes", () => {
    const names = byNat.nationalities.map((n) => n.nationality);
    expect(names).toEqual([...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
    expect(JSON.stringify(byNat) + JSON.stringify(bridge)).not.toMatch(/[\u2013\u2014]/);
  });
});
