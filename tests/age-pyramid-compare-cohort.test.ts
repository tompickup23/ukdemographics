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
  SOURCE_LINE_FONT,
  SOURCE_LINE_ROOM,
  pyramidHowSentences,
  renderPyramidSvg,
  sourceOf,
  sourceShortOf,
  textWidth,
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

describe("compare with an area from a different table: both sources named", () => {
  const SCOTLAND = "S92000003";
  const GLASGOW = "S12000049";
  const ewDay = raw.source.published.match(/\d{1,2} [A-Z][a-z]+ \d{4}/)[0];
  const ukDay = rawUk.source.published.match(/\d{1,2} [A-Z][a-z]+ \d{4}/)[0];

  it("gives each edition and table its own short source, with the publication date", () => {
    expect(sourceShortOf(pyramidFor(BURNLEY)!)).toBe(`table MYEB1, published ${ewDay}`);
    expect(sourceShortOf(pyramidFor(SCOTLAND)!)).toBe(`United Kingdom, table MYEB4, published ${ukDay}`);
    expect(sourceShortOf(pyramidFor(GLASGOW)!)).toBe(`United Kingdom, table MYEB1, published ${ukDay}`);
    for (const code of [BURNLEY, SCOTLAND, GLASGOW]) {
      const p = pyramidFor(code)!;
      expect(pyramidJson(code).sourceShort).toBe(sourceShortOf(p));
      expect(pyramidJson(code).source).toBe(sourceOf(p).line);
      expect(pyramidClientData(p).sourceShort).toBe(sourceShortOf(p));
    }
  });

  it("ships the chart's source lines with hooks the script rewrites, and fits every pair of compare lines", () => {
    const svg = renderPyramidSvg(pyramidFor(SCOTLAND)!, { year: PYRAMID_LATEST_YEAR, compareYear: PYRAMID_BASE_YEAR });
    expect(svg).toContain('data-ap="source-1">Source: ONS population estimates, detailed time series,</text>');
    expect(svg).toContain(`data-ap="source-2">United Kingdom, table MYEB4, published ${ukDay}.</text>`);
    // The script's line is "Bars: ONS, <short>." or "Dashed: ONS, <short>.", shrunk only past
    // the room; at the longest short source it stays within half a point of the shipped size.
    const longest = Math.max(...[BURNLEY, SCOTLAND, GLASGOW].map((c) => `Dashed: ONS, ${sourceShortOf(pyramidFor(c)!)}.`.length,
      ...[BURNLEY, SCOTLAND, GLASGOW].map((c) => `Bars: ONS, ${sourceShortOf(pyramidFor(c)!)}.`.length)));
    const fitted = Math.min(SOURCE_LINE_FONT, Math.floor((SOURCE_LINE_ROOM / (longest * 0.56)) * 10) / 10);
    expect(textWidth("x".repeat(longest), fitted)).toBeLessThanOrEqual(SOURCE_LINE_ROOM);
    expect(fitted).toBeGreaterThanOrEqual(SOURCE_LINE_FONT - 0.5);
  });

  it("says what is drawn above the chart, for people, share, outline and another area", () => {
    const Y = PYRAMID_LATEST_YEAR, B = PYRAMID_BASE_YEAR;
    expect(pyramidHowSentences({ measure: "people", year: Y, outlineYear: B, area: null })).toEqual([
      "Each bar is the number of residents at one year of age, males on the left and females on the right.",
      `The bars show mid-${Y} and the outline shows mid-${B}, so the gap between them is the change.`,
    ]);
    expect(pyramidHowSentences({ measure: "share", year: Y, outlineYear: null, area: null })).toEqual([
      "Each bar shows the residents of one sex at one year of age as a share of all residents, males on the left and females on the right.",
      `The bars show mid-${Y}, with no outline.`,
    ]);
    expect(pyramidHowSentences({ measure: "share", year: Y, outlineYear: B, area: "Burnley" })[1])
      .toBe(`The bars show mid-${Y}, the solid outline shows mid-${B} and the dashed outline shows Burnley at mid-${Y}, each age as a share of its own residents.`);
    expect(pyramidHowSentences({ measure: "share", year: Y, outlineYear: Y, area: "Burnley" })[1])
      .toBe(`The bars show mid-${Y} and the dashed outline shows Burnley at mid-${Y}, each age as a share of its own residents.`);
  });

  it("keeps the page script's sentences and source lines in step with the library", () => {
    const js = fs.readFileSync(path.resolve("public/scripts/age-pyramid.js"), "utf8");
    for (const s of [
      pyramidHowSentences({ measure: "people", year: 0, outlineYear: null, area: null })[0],
      pyramidHowSentences({ measure: "share", year: 0, outlineYear: null, area: null })[0],
      "so the gap between them is the change.",
      ", with no outline.",
      ", each age as a share of its own residents",
      '"Bars: ONS, " + d.sourceShort',
      '"Dashed: ONS, " + other.sourceShort',
      "Source of the dashed outline for ",
      '" Sources: bars, " + d.sourceLine + "; dashed outline, " + other.source',
    ]) expect(js, s).toContain(s);
  });
});
