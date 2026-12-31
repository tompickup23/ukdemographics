/**
 * /compare/ shows no projected figure for a year the place page withholds (31 December
 * 2026). It had read ethnic-projections.json directly and showed 2051 for Barnet, Enfield,
 * Hackney and Haringey. Council codes and years are read from the data file, none typed.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import { COMPARE_PROJECTION_YEAR, compareProjection } from "../src/lib/compare-projection";

const data = JSON.parse(fs.readFileSync("src/data/live/ethnic-projections.json", "utf8"));
const areas = Object.values(data.areas) as any[];
const page = fs.readFileSync("src/pages/compare.astro", "utf8");

describe("/compare/ and withheld projection years", () => {
  it("gives no 2051 figure exactly where the data file withholds 2051", () => {
    expect(areas.some((a) => a.withheldYears.includes(COMPARE_PROJECTION_YEAR))).toBe(true);
    for (const a of areas) {
      const held = a.projections?.[String(COMPARE_PROJECTION_YEAR)]?.white_british ?? null;
      const withheld = a.withheldYears.includes(COMPARE_PROJECTION_YEAR);
      const shown = compareProjection(a);
      expect(shown.wbi2051, a.areaName).toBe(withheld ? null : held);
      expect(shown.wbi2051Withheld, a.areaName).toBe(withheld && held != null);
      expect(shown.wbi2051ShownTo, a.areaName).toBe(shown.wbi2051Withheld ? a.withheldBecause.firstYear - 10 : null);
    }
  });

  it("takes its projected figure from that rule and reads none from the file itself", () => {
    expect(page).toContain("...compareProjection(proj)");
    expect(page).not.toMatch(/projections\??\.?\[/);
    expect(page).not.toContain("2061");
  });
});
