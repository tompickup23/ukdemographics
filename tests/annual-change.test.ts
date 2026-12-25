import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { annualChangeFor, shareFromCounts } from "../scripts/model/annual_change.mjs";
import { FILE } from "../scripts/model/annotate_withheld_years.mjs";

/**
 * annualChangePp was carried through several rebuilds of the shares it is made from. Eleven
 * councils held a change of zero beside a real one, and Sheffield's was half as large again
 * as its own shares give. The first repair then rounded twice and left 101 values 0.01 out.
 * Asylum Stats ranks councils on this field.
 */
const areas = Object.entries(JSON.parse(readFileSync(FILE, "utf8")).areas) as [string, any][];

describe("annualChangePp in ethnic-projections.json", () => {
  it("is the change between the file's own Census counts, for every council and group", () => {
    const wrong: string[] = [];
    for (const [code, area] of areas) {
      for (const [group, stored] of Object.entries(area.annualChangePp) as [string, number][]) {
        const change = (shareFromCounts(area.current, group) - shareFromCounts(area.baseline, group)) / 10;
        // Two decimal places, rounded once: never more than half a hundredth out.
        if (!(Math.abs(change - stored) <= 0.005 + 1e-9)) wrong.push(`${code} ${area.areaName} ${group}: ${stored}, counts give ${change.toFixed(4)}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("uses counts that give the Census shares the file prints, not the model's fitted base", () => {
    const wrong: string[] = [];
    for (const [code, area] of areas) {
      for (const group of Object.keys(area.annualChangePp)) {
        for (const [census, shares] of [[area.baseline, area.baseline.groups], [area.current, area.current.census_groups]]) {
          if (!(Math.abs(shareFromCounts(census, group) - shares[group]) <= 0.005 + 1e-9)) wrong.push(`${code} ${area.areaName} ${group} ${census.year}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("rounds a fall as it rounds a rise", () => {
    const counts = (wb: number) => ({ white_british: wb, white_other: 20000 - wb });
    const area = (from: number, to: number) => ({
      areaName: "Example",
      annualChangePp: { white_british: 0 },
      baseline: { year: 2011, groups_absolute: counts(from) },
      current: { year: 2021, groups_absolute: counts(to) },
    });
    // 0.129 and 0.126 points a year, down and then up.
    expect(annualChangeFor(area(10258, 10000)).white_british).toBe(-0.13);
    expect(annualChangeFor(area(10000, 10252)).white_british).toBe(0.13);
    expect(annualChangeFor(area(10252, 10000)).white_british).toBe(-0.13);
  });

  it("is never zero for every group at once", () => {
    const flat = areas.filter(([, a]) => Object.values(a.annualChangePp).every((v) => v === 0)).map(([, a]) => a.areaName);
    expect(flat).toEqual([]);
  });

  it("refuses an area with no 2011 count instead of writing zero", () => {
    const [, area] = areas[0];
    expect(() => annualChangeFor({ ...area, baseline: { ...area.baseline, year: 2021 } })).toThrow(/2011/);
    expect(() => annualChangeFor({ ...area, baseline: { ...area.baseline, groups_absolute: {} } })).toThrow(/count/);
  });
});
