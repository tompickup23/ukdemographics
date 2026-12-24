import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import projections from "../src/data/live/ethnic-projections.json";
import { LAST_RANGED_YEAR, longHorizonCaution } from "../src/lib/long-horizon-caution";
import { plausibleThrough } from "../src/lib/projection-plausibility";
import { RANGE_YEARS } from "../src/lib/projection-ranges";

const areas = Object.values(projections.areas) as unknown as ({ areaName: string } & Parameters<typeof plausibleThrough>[0])[];

describe("the caution on Mixed and Other after 2041", () => {
  it("starts after the last year with a range", () => {
    expect(LAST_RANGED_YEAR).toBe(Math.max(...RANGE_YEARS));
  });

  it("names only the years shown, and is absent where none is", () => {
    expect(longHorizonCaution(null)).toBeNull();
    expect(longHorizonCaution(2031)).toBeNull();
    expect(longHorizonCaution(2041)).toBeNull();
    expect(longHorizonCaution(2051)?.years).toEqual([2051]);
    expect(longHorizonCaution(2051)?.lead).not.toContain("2061");
    expect(longHorizonCaution(2061)?.lead).toContain("2051 and 2061");
  });

  it("covers every council but the four whose projections stop at 2041", () => {
    const without = areas.filter((area) => !longHorizonCaution(plausibleThrough(area)));
    expect(without.map((area) => area.areaName).sort()).toEqual(["Barnet", "Enfield", "Hackney", "Haringey"]);
    expect(areas).toHaveLength(318);
  });

  it("is printed by the place page and the CSV notes from the one source", () => {
    for (const file of ["src/pages/places/[slug].astro", "src/pages/data/index.astro"]) {
      expect(readFileSync(file, "utf8"), file).toContain("longHorizonCaution(");
    }
  });
});
