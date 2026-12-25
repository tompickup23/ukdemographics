import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { plausibleThrough, publishableYears, withheldYearsFor, PROJECTION_YEARS } from "../src/lib/projection-plausibility";
import { strip, FILE, RECORD, LIMITATION_ID } from "../scripts/model/annotate_withheld_years.mjs";
import { REPLACED } from "../scripts/model/annual_change.mjs";

const text = readFileSync(FILE, "utf8");
const data = JSON.parse(text);
const areas = Object.entries(data.areas) as [string, any][];

describe("withheld years in ethnic-projections.json", () => {
  it("every council's flag is what the pages' rule gives", () => {
    for (const [code, area] of areas) {
      const w = withheldYearsFor(area);
      expect(area.withheldYears, code).toEqual(w.years);
      if (w.years.length) expect(area.withheldBecause, code).toEqual({ firstYear: w.firstYear, groups: w.groups });
      else expect(area.withheldBecause, code).toBeUndefined();
      // The pages publish through plausibleThrough/publishableYears: the flag is exactly what they drop.
      const shown = publishableYears(area, PROJECTION_YEARS as unknown as number[]);
      const all = PROJECTION_YEARS.filter((y) => area.projections?.[String(y)]);
      expect([...shown, ...area.withheldYears].sort(), code).toEqual([...all].sort());
      const through = plausibleThrough(area);
      for (const y of area.withheldYears) expect(through === null || y > through, `${code} ${y}`).toBe(true);
    }
  });

  it("withholds four councils at 2051 and fourteen at 2061", () => {
    const at = (y: number) => areas.filter(([, a]) => a.withheldYears.includes(y)).map(([, a]) => a.areaName).sort();
    expect(at(2031)).toEqual([]);
    expect(at(2041)).toEqual([]);
    expect(at(2051)).toEqual(["Barnet", "Enfield", "Hackney", "Haringey"]);
    expect(at(2061)).toEqual([
      "Barnet", "Brent", "Camden", "Dartford", "Ealing", "Enfield", "Hackney",
      "Haringey", "Harrow", "Hounslow", "Islington", "Lambeth", "Southwark", "Swindon",
    ]);
    expect(data.withholding.councilsWithheldByYear).toEqual({ "2051": 4, "2061": 14 });
  });

  it("changes nothing else: without the added fields, and with the run's annualChangePp back, it is the run's file", () => {
    const record = JSON.parse(readFileSync(RECORD, "utf8"));
    const published = record.published.find((p: any) => p.path === FILE);
    const run = JSON.stringify(strip(data, JSON.parse(readFileSync(REPLACED, "utf8")).areas), null, 2);
    expect(createHash("sha256").update(run).digest("hex")).toBe(published.sha256);
    const ann = record.annotations.find((a: any) => a.step === "annotate-withheld-years");
    expect(ann.from).toBe(published.sha256);
    expect(createHash("sha256").update(text).digest("hex")).toBe(ann.sha256);
  });

  it("names the Other group carry-forward among the known limitations, with no dashes", () => {
    const lim = data.knownLimitations.find((l: any) => l.id === LIMITATION_ID);
    expect(lim.description).toMatch(/Any other ethnic group \(OOT\)/);
    expect(JSON.stringify(lim) + JSON.stringify(data.withholding)).not.toMatch(/[\u2013\u2014]| - /);
  });
});
