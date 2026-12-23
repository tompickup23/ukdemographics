import { describe, expect, it } from "vitest";
import { pyramidCardChartSvg, pyramidCardCodes, pyramidCardPath, pyramidCardText } from "../src/lib/pyramid-card";
import { ENGLAND_AND_WALES, OPEN_AGE, PYRAMID_LATEST_YEAR, pyramidFor, summarise } from "../src/lib/age-pyramid";
import { pyramidImageCodes, pyramidImagePage } from "../src/lib/pyramid-image";

describe("pyramid page share cards", () => {
  const codes = pyramidCardCodes();

  it("has one card for every pyramid page, and none for the hub", () => {
    expect(codes).toEqual(pyramidImageCodes().filter((c) => c !== ENGLAND_AND_WALES));
    expect(new Set(codes.map(pyramidCardPath)).size).toBe(codes.length);
    for (const code of codes) expect(pyramidImagePage(code)).toBe(`/places/${pyramidCardPath(code).split("/")[3].replace(/\.png$/, "")}/population-pyramid/`);
  });

  it("shows the latest estimate the page draws, with its source, and no projection or ethnicity", () => {
    for (const code of codes) {
      const card = pyramidCardText(code);
      expect(card.stat).toBe(summarise(pyramidFor(code)!, PYRAMID_LATEST_YEAR).population.toLocaleString("en-GB"));
      expect(card.source).toMatch(/^Source: ONS mid-year population estimates, .*table MYEB[14]/);
      // The area's name is left out: "Vale of White Horse" is not an ethnicity figure.
      expect(`${card.title} ${card.statLabel} ${card.source} ${card.alt}`.replaceAll(pyramidFor(code)!.name, "")).not.toMatch(/project|ethnic|white|[–—]| - /i);
    }
  });

  it("draws a bar for each sex at every age", () => {
    expect(pyramidCardChartSvg(codes[0]).match(/<rect /g)).toHaveLength(2 * (OPEN_AGE + 1));
  });
});
