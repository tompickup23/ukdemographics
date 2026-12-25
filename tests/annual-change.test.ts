import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { annualChangeFor } from "../scripts/model/annual_change.mjs";
import { FILE } from "../scripts/model/annotate_withheld_years.mjs";

/**
 * annualChangePp was carried through several rebuilds of the shares it is made from. Eleven
 * councils held a change of zero beside a real one, and Sheffield's was half as large again
 * as its own shares give. Asylum Stats ranks councils on this field.
 */
const areas = Object.entries(JSON.parse(readFileSync(FILE, "utf8")).areas) as [string, any][];

describe("annualChangePp in ethnic-projections.json", () => {
  it("is the change between the file's own Census shares, for every council and group", () => {
    const wrong: string[] = [];
    for (const [code, area] of areas) {
      const shares = area.current.census_groups ?? area.current.groups;
      for (const [group, stored] of Object.entries(area.annualChangePp) as [string, number][]) {
        const change = (shares[group] - area.baseline.groups[group]) / 10;
        // Two decimal places, so half a hundredth either way.
        if (!(Math.abs(change - stored) <= 0.00501)) wrong.push(`${code} ${area.areaName} ${group}: ${stored}, shares give ${change.toFixed(3)}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("is never zero for every group at once", () => {
    const flat = areas.filter(([, a]) => Object.values(a.annualChangePp).every((v) => v === 0)).map(([, a]) => a.areaName);
    expect(flat).toEqual([]);
  });

  it("refuses an area with no 2011 share instead of writing zero", () => {
    const [, area] = areas[0];
    expect(() => annualChangeFor({ ...area, baseline: { ...area.baseline, year: 2021 } })).toThrow(/2011/);
  });
});
