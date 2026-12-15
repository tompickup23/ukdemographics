import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ENGLAND_AND_WALES,
  OPEN_AGE,
  PYRAMID_BASE_YEAR,
  PYRAMID_LATEST_YEAR,
  PYRAMID_YEARS,
  UK_PYRAMID_CODES,
  cohortFirstYear,
  cohortInYear,
  compareSuggestions,
  largestShare,
  pyramidClientData,
  pyramidCodes,
  pyramidCompareAreas,
  pyramidFor,
  pyramidJson,
  pyramidScales,
  pyramidSlug,
  shareRows,
  shareScaleWith,
  UK_COUNCIL_CODES,
} from "../src/lib/age-pyramid";
import { PLACE_COUNT } from "../src/lib/coverage";

/**
 * Compare with another area (I563) and follow a cohort (I1004, R617) on the pyramid
 * pages. Every expected value is re-read from the data files here, never typed, so next
 * year's edition passes without editing this file.
 */

const read = (p: string) => JSON.parse(fs.readFileSync(path.resolve(p), "utf8"));
const raw = read("src/data/live/age-pyramids.json");
const rawUk = read("src/data/live/age-pyramids-uk.json");
const BURNLEY = "E07000117";
const yi = (year: number) => raw.years.indexOf(year);
const sumAges = (code: string, year: number, lo: number, hi: number) => {
  const area = raw.areas[code];
  let t = 0;
  for (let a = lo; a <= hi; a++) t += area.M[yi(year)][a] + area.F[yi(year)][a];
  return t;
};

describe("compare with another area", () => {
  it("lists every area with a pyramid once, A to Z by name, each with its own page", () => {
    const areas = pyramidCompareAreas();
    expect(areas.length).toBe(PLACE_COUNT + 1 + UK_PYRAMID_CODES.length + UK_COUNCIL_CODES.length);
    expect(new Set(areas.map((a) => a.slug)).size).toBe(areas.length);
    expect(new Set(areas.map((a) => a.name)).size).toBe(areas.length);
    const names = areas.map((a) => a.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    for (const a of areas) {
      expect(a.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(a.slug).not.toBe("areas");
      expect(a.path).toMatch(a.code === ENGLAND_AND_WALES ? /^\/population-pyramids\/$/ : new RegExp(`^/places/${a.slug}/population-pyramid/$`));
    }
  });

  it("serves each area's file with exactly the rows of the data file", () => {
    const burnley = pyramidJson(BURNLEY);
    expect(burnley.slug).toBe(pyramidSlug(BURNLEY));
    expect(burnley.M).toEqual(raw.areas[BURNLEY].M);
    expect(burnley.F).toEqual(raw.areas[BURNLEY].F);
    expect(burnley.source).toMatch(/^ONS, .*table MYEB1, published \d{1,2} [A-Z][a-z]+ \d{4}$/);
    const ew = pyramidJson(ENGLAND_AND_WALES);
    expect(ew.M).toEqual(raw.englandAndWales.M);
    for (const code of UK_PYRAMID_CODES) {
      const file = pyramidJson(code);
      expect(file.M).toEqual(rawUk.countries[code].M);
      expect(file.F).toEqual(rawUk.countries[code].F);
      expect(file.source).toMatch(/table MYEB4/);
    }
  });

  it("suggests England and Wales and the United Kingdom in that order, never the area itself", () => {
    expect(compareSuggestions(BURNLEY).map((s) => s.slug)).toEqual(["england-and-wales", "united-kingdom"]);
    expect(compareSuggestions(ENGLAND_AND_WALES).map((s) => s.slug)).toEqual(["united-kingdom", "great-britain"]);
    expect(compareSuggestions("K02000001").map((s) => s.slug)).toEqual(["england-and-wales", "great-britain"]);
    expect(compareSuggestions("K02000001")[0].prose).toBe("England and Wales");
    expect(compareSuggestions(BURNLEY)[1].prose).toBe("the United Kingdom");
  });

  it("gives each year's shares of the area's own residents, adding to 100", () => {
    for (const code of [BURNLEY, ENGLAND_AND_WALES, ...UK_PYRAMID_CODES]) {
      const p = pyramidFor(code)!;
      p.years.forEach((year, i) => {
        const s = shareRows(p, i);
        const total = [...p.M[i], ...p.F[i]].reduce((a, b) => a + b, 0);
        expect([...s.M, ...s.F].reduce((a, b) => a + b, 0)).toBeCloseTo(100, 9);
        expect(s.M[30]).toBeCloseTo((p.M[i][30] / total) * 100, 12);
      });
    }
  });

  it("keeps the share scale unless the other area has a larger cell, then covers every cell of both", () => {
    const burnley = pyramidFor(BURNLEY)!;
    expect(shareScaleWith(burnley, null)).toEqual(pyramidScales(burnley).share);
    expect(shareScaleWith(burnley, pyramidFor(ENGLAND_AND_WALES)!)).toEqual(pyramidScales(burnley).share);
    expect(pyramidClientData(burnley).shareLargest).toBe(Math.max(largestShare(burnley), largestShare(raw.englandAndWales)));
    let widened = 0;
    for (const code of pyramidCodes()) {
      const other = pyramidFor(code)!;
      const scale = shareScaleWith(burnley, other);
      expect(scale.max).toBeGreaterThanOrEqual(largestShare(other));
      expect(scale.max).toBeGreaterThanOrEqual(largestShare(burnley));
      if (scale.max > pyramidScales(burnley).share.max) widened++;
    }
    // Some council (a university town) has a larger single cell than Burnley and England and Wales.
    expect(widened).toBeGreaterThan(0);
  });
});

describe("follow a cohort", () => {
  const burnley = pyramidFor(BURNLEY)!;
  const L = PYRAMID_LATEST_YEAR;
  const B = PYRAMID_BASE_YEAR;

  it("puts people born between mid-(L-30) and mid-(L-20) on ages 20 to 29 at mid-L and one year younger each year back", () => {
    const c = { bornFrom: L - 30, bornTo: L - 20 };
    for (const year of PYRAMID_YEARS) {
      const back = L - year;
      const got = cohortInYear(burnley, c, year);
      expect(got.ages).toEqual([20 - back, 29 - back]);
      expect(got.size).toBe(sumAges(BURNLEY, year, 20 - back, 29 - back));
      expect(got.unbornYears).toBe(0);
      expect(got.openYears).toBe(0);
    }
    expect(cohortFirstYear(burnley, c)).toBe(B);
  });

  it("counts a single birth year as one bar", () => {
    const c = { bornFrom: L - 41, bornTo: L - 40 };
    const got = cohortInYear(burnley, c, L);
    expect(got.ages).toEqual([40, 40]);
    expect(got.size).toBe(raw.areas[BURNLEY].M[yi(L)][40] + raw.areas[BURNLEY].F[yi(L)][40]);
  });

  it("leaves out members not yet born, and starts in the first year any of them is", () => {
    const c = { bornFrom: L - 10, bornTo: L };
    const atBase = cohortInYear(burnley, c, B);
    const span = L - B;
    // Born in the years to mid-(L-9) ... mid-L; at mid-B only those born by mid-B exist.
    const born = B - (L - 10);
    if (born > 0) {
      expect(atBase.ages).toEqual([0, born - 1]);
      expect(atBase.unbornYears).toBe(10 - born);
    } else {
      expect(atBase.ages).toBeNull();
      expect(atBase.unbornYears).toBe(10);
      expect(cohortFirstYear(burnley, c)).toBe(L - 10 + 1);
    }
    expect(span).toBeGreaterThan(0);
    const latest = cohortInYear(burnley, c, L);
    expect(latest.ages).toEqual([0, 9]);
    expect(latest.size).toBe(sumAges(BURNLEY, L, 0, 9));
  });

  it("cannot follow anyone into the 90 and over group, and says how many birth years are there", () => {
    // Aged 85 to 94 at mid-L: only 85 to 89 can be counted.
    const c = { bornFrom: L - 95, bornTo: L - 85 };
    const got = cohortInYear(burnley, c, L);
    expect(got.ages).toEqual([85, OPEN_AGE - 1]);
    expect(got.openYears).toBe(5);
    expect(got.size).toBe(sumAges(BURNLEY, L, 85, 89));
    // The oldest span the control allows still has one age to count in the first year.
    const oldest = { bornFrom: B - (OPEN_AGE - 1) - 10, bornTo: B - (OPEN_AGE - 1) };
    expect(cohortInYear(burnley, oldest, B).ages).toEqual([89, 89]);
    expect(cohortInYear(burnley, oldest, L).ages).toBeNull();
    expect(cohortInYear(burnley, oldest, L).openYears).toBe(10);
    expect(cohortFirstYear(burnley, oldest)).toBe(B);
  });

  it("refuses an empty span", () => {
    expect(() => cohortInYear(burnley, { bornFrom: 2000, bornTo: 2000 }, L)).toThrow();
  });
});
