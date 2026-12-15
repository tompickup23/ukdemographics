import { describe, expect, it } from "vitest";
import { AREA_TITLE_MAX, topicTitle } from "../src/lib/area-headline";
import {
  PYRAMID_BASE_YEAR,
  PYRAMID_LATEST_YEAR,
  UK_COUNCIL_CODES,
  pyramidCodes,
  pyramidFor,
  pyramidOnsName,
} from "../src/lib/age-pyramid";
import { CHANGE_BASE_YEAR, CHANGE_LATEST_YEAR, changeCodes, changeOnsName } from "../src/lib/population-change";
import { plainPlaceName } from "../src/lib/place-names";
import { OBSERVED_COUNCIL_COUNT, PLACE_COUNT } from "../src/lib/coverage";

const SUFFIX = " | UK Demographics";

// The names each page puts in its title: the plain name for the 318 councils of England
// and Wales (population-pyramid.astro, population-change.astro), ONS's name for the 43
// councils of Scotland and Northern Ireland (UkPyramidPage.astro).
const pyramidNames = [
  ...pyramidCodes().map((code) => plainPlaceName(code, pyramidOnsName(code)!)),
  ...UK_COUNCIL_CODES.map((code) => pyramidFor(code)!.name),
];
const changeNames = changeCodes().map((code) => plainPlaceName(code, changeOnsName(code)!));

const cases = [
  {
    page: "population pyramid",
    names: pyramidNames,
    count: OBSERVED_COUNCIL_COUNT,
    title: (n: string) => topicTitle(n, "population pyramid", "age and sex", `${PYRAMID_BASE_YEAR} to ${PYRAMID_LATEST_YEAR}`),
    full: (n: string) => `${n} population pyramid: age and sex, ${PYRAMID_BASE_YEAR} to ${PYRAMID_LATEST_YEAR}${SUFFIX}`,
  },
  {
    page: "population change",
    names: changeNames,
    count: PLACE_COUNT,
    title: (n: string) => topicTitle(n, "population change", "births, deaths and migration", `${CHANGE_BASE_YEAR} to ${CHANGE_LATEST_YEAR}`),
    full: (n: string) => `${n} population change: births, deaths and migration, ${CHANGE_BASE_YEAR} to ${CHANGE_LATEST_YEAR}${SUFFIX}`,
  },
];

describe("council pyramid and population change titles", () => {
  for (const c of cases) {
    it(`${c.page}: one title per council, every one within ${AREA_TITLE_MAX} characters`, () => {
      expect(c.names).toHaveLength(c.count);
      const over = c.names.map(c.title).filter((t) => t.length > AREA_TITLE_MAX);
      expect(over).toEqual([]);
    });

    it(`${c.page}: a title that fits in full is unchanged, and every title names its council`, () => {
      for (const n of c.names) {
        const t = c.title(n);
        if (c.full(n).length <= AREA_TITLE_MAX) expect(t).toBe(c.full(n));
        expect(t.startsWith(`${n} ${c.page}`)).toBe(true);
        expect(t.endsWith(SUFFIX)).toBe(true);
      }
    });
  }

  it("drops the span first, then the detail, then both", () => {
    const span = `${PYRAMID_BASE_YEAR} to ${PYRAMID_LATEST_YEAR}`;
    expect(topicTitle("Burnley", "population pyramid", "age and sex", span)).toBe(`Burnley population pyramid: age and sex, ${span}${SUFFIX}`);
    expect(topicTitle("Bournemouth, Christchurch and Poole", "population pyramid", "age and sex", span)).toBe(
      `Bournemouth, Christchurch and Poole population pyramid: age and sex${SUFFIX}`
    );
    expect(topicTitle("Armagh City, Banbridge and Craigavon", "population pyramid", "age and sex", span)).toBe(
      `Armagh City, Banbridge and Craigavon population pyramid${SUFFIX}`
    );
    const cspan = `${CHANGE_BASE_YEAR} to ${CHANGE_LATEST_YEAR}`;
    expect(topicTitle("Bournemouth, Christchurch and Poole", "population change", "births, deaths and migration", cspan)).toBe(
      `Bournemouth, Christchurch and Poole population change, ${cspan}${SUFFIX}`
    );
  });
});
