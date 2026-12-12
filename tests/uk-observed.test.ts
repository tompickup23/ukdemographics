/**
 * The UK observed layer, stage 1 (scripts/build/build-uk-observed.mjs): age and sex for the
 * Scottish and Northern Irish councils and ONS's own country and union rows, from the UK
 * detailed time series, release MYE25UK. The raw workbook is not in CI, so these tests
 * re-check the committed files against each other and against the England and Wales files
 * the site already publishes.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import {
  ENGLAND,
  ENGLAND_AND_WALES,
  GREAT_BRITAIN,
  NORTHERN_IRELAND,
  SCOTLAND,
  UNITED_KINGDOM,
  WALES,
  siteMembersOf
} from "../src/lib/areas/registry";
import { canReport } from "../src/lib/areas/dataset-coverage";

type Rows = number[][];
interface Area { name: string; totals: number[]; M: Rows; F: Rows }
const read = (f: string) => JSON.parse(fs.readFileSync(`src/data/live/${f}`, "utf8"));
const uk = read("age-pyramids-uk.json") as { years: number[]; source: Record<string, unknown>; countries: Record<string, Area>; areas: Record<string, Area> };
const ew = read("age-pyramids.json") as { years: number[]; englandAndWales: { M: Rows; F: Rows }; areas: Record<string, { M: Rows; F: Rows }> };
const ukChange = read("population-change-uk.json") as {
  years: number[];
  countries: Record<string, Record<string, number[] | string>>;
  refused: Record<string, { failures: Array<{ year: number }> }>;
  councilsRefused: Record<string, { councils: number; of: number; councilYears: number }>;
};
const ewChange = read("population-change.json") as { englandAndWales: Record<string, number[]> };

const sum = (a: number[]) => a.reduce((t, v) => t + v, 0);
const COUNTRIES = [UNITED_KINGDOM, GREAT_BRITAIN, ENGLAND_AND_WALES, ENGLAND, WALES, SCOTLAND, NORTHERN_IRELAND];

/** Cell-by-cell sum of a set of areas' rows. */
function summed(areas: Array<{ M: Rows; F: Rows }>): { M: Rows; F: Rows } {
  const zero = () => uk.years.map(() => new Array(91).fill(0));
  const out = { M: zero(), F: zero() };
  for (const a of areas) for (const sex of ["M", "F"] as const) a[sex].forEach((row, yi) => row.forEach((v, i) => { out[sex][yi][i] += v; }));
  return out;
}
const pick = (a: { M: Rows; F: Rows }) => ({ M: a.M, F: a.F });

describe("UK observed layer: the source", () => {
  it("is ONS's UK detailed time series, mid-2011 to mid-2025, with its notes quoted", () => {
    expect(uk.source.publisher).toBe("Office for National Statistics");
    expect(uk.source.release).toBe("Release number: MYE25UK");
    expect(uk.source.title).toBe("Population estimates. Detailed time series 2011 to 2025. United Kingdom, local authorities, sex and age");
    expect(uk.source.published).toMatch(/1 October 2026/);
    expect(uk.source.consistentWith).toMatch(/29 July 2026.*14 July 2026.*24 September 2026/);
    expect(uk.years).toEqual(ew.years);
    expect(ukChange.years).toEqual(ew.years);
    const notes = uk.source.notes as Record<string, string>;
    expect(notes.countryNotSum).toMatch(/not direct sums of local authority estimates/);
    expect(notes.comparing).toMatch(/different data sources and methods/);
  });
});

describe("UK observed layer: registry membership", () => {
  it("holds exactly the 32 Scottish and 11 Northern Irish councils of the area registry", () => {
    const scotland = siteMembersOf(SCOTLAND);
    const ni = siteMembersOf(NORTHERN_IRELAND);
    expect(scotland).toHaveLength(32);
    expect(ni).toHaveLength(11);
    expect(Object.keys(uk.areas).sort()).toEqual([...scotland, ...ni].sort());
  });

  it("holds every country and union row, and the England and Wales councils stay in age-pyramids.json", () => {
    expect(Object.keys(uk.countries).sort()).toEqual([...COUNTRIES].sort());
    expect(Object.keys(ew.areas).sort()).toEqual(siteMembersOf(ENGLAND_AND_WALES).sort());
  });
});

describe("UK observed layer: every council-year against a second table", () => {
  it.each(Object.entries(uk.areas))("%s: ages and sexes add up to its MYEB3 population in every year", (code, a) => {
    expect(a.M).toHaveLength(uk.years.length);
    uk.years.forEach((y, i) => {
      expect(a.M[i]).toHaveLength(91);
      expect(a.F[i]).toHaveLength(91);
      for (const v of [...a.M[i], ...a.F[i]]) expect(Number.isInteger(v) && v >= 0).toBe(true);
      expect(sum(a.M[i]) + sum(a.F[i]), `${code} mid-${y}`).toBe(a.totals[i]);
    });
  });

  it.each(COUNTRIES)("%s: ages and sexes add up to its MYEB5 population in every year", (code) => {
    const c = uk.countries[code];
    uk.years.forEach((y, i) => expect(sum(c.M[i]) + sum(c.F[i]), `${code} mid-${y}`).toBe(c.totals[i]));
  });
});

describe("UK observed layer: country and union rows against the sum of their councils", () => {
  const scotland = summed(siteMembersOf(SCOTLAND).map((c) => uk.areas[c]));
  const ni = summed(siteMembersOf(NORTHERN_IRELAND).map((c) => uk.areas[c]));
  const england = summed(siteMembersOf(ENGLAND).map((c) => ew.areas[c]));
  const wales = summed(siteMembersOf(WALES).map((c) => ew.areas[c]));

  it("Scotland and Northern Ireland are the exact sums of their councils", () => {
    expect(pick(uk.countries[SCOTLAND])).toEqual(scotland);
    expect(pick(uk.countries[NORTHERN_IRELAND])).toEqual(ni);
  });

  it("England, Wales and England and Wales equal the sums of the councils the site already publishes", () => {
    expect(pick(uk.countries[ENGLAND])).toEqual(england);
    expect(pick(uk.countries[WALES])).toEqual(wales);
    expect(pick(uk.countries[ENGLAND_AND_WALES])).toEqual(pick(ew.englandAndWales));
  });

  it("Great Britain and the United Kingdom are the exact sums of their countries", () => {
    expect(pick(uk.countries[GREAT_BRITAIN])).toEqual(summed([england, wales, scotland]));
    expect(pick(uk.countries[UNITED_KINGDOM])).toEqual(summed([england, wales, scotland, ni]));
  });
});

describe("UK observed layer: components of change", () => {
  it("writes only rows whose parts add up in every year", () => {
    for (const [code, c] of Object.entries(ukChange.countries)) {
      const s = (k: string) => c[k] as number[];
      ukChange.years.slice(1).forEach((y, i) => {
        const internal = c.internalNet ? s("internalNet")[i] : s("internalIn")[i] - s("internalOut")[i];
        const end = s("population")[i] + s("births")[i] - s("deaths")[i] + internal + s("internationalIn")[i] - s("internationalOut")[i] + s("other")[i];
        expect(end, `${code} mid-${y}`).toBe(s("population")[i + 1]);
      });
    }
  });

  it("refuses Scotland, Great Britain and the United Kingdom, whose published parts do not add up", () => {
    expect(Object.keys(ukChange.countries).sort()).toEqual([ENGLAND, NORTHERN_IRELAND, ENGLAND_AND_WALES, WALES].sort());
    expect(Object.keys(ukChange.refused).sort()).toEqual([UNITED_KINGDOM, GREAT_BRITAIN, SCOTLAND].sort());
    for (const r of Object.values(ukChange.refused)) expect(r.failures.length).toBeGreaterThan(0);
  });

  it("records the Scottish and Northern Irish councils refused, and writes no council components", () => {
    expect(ukChange.councilsRefused.Scotland).toEqual({ councils: 32, of: 32, councilYears: 261 });
    expect(ukChange.councilsRefused["Northern Ireland"]).toEqual({ councils: 2, of: 11, councilYears: 3 });
    expect(fs.readFileSync("src/data/live/population-change-uk.json", "utf8")).not.toMatch(/"(S12|N09)\d{6}": \{/);
  });

  it("ONS's own England and Wales row agrees with the sum of the councils the site publishes", () => {
    const own = ukChange.countries[ENGLAND_AND_WALES] as Record<string, number[]>;
    for (const k of ["population", "births", "deaths", "internationalIn", "internationalOut", "other"]) {
      expect(own[k], k).toEqual(ewChange.englandAndWales[k]);
    }
    // Only the net of the UK flow is comparable: the site's sum counts moves between two councils as both in and out.
    const net = ewChange.englandAndWales.internalIn.map((v, i) => v - ewChange.englandAndWales.internalOut[i]);
    expect(own.internalIn.map((v, i) => v - own.internalOut[i])).toEqual(net);
  });
});

describe("UK observed layer: what may be reported", () => {
  it("allows the UK pyramid file for Scotland, Northern Ireland and their councils", () => {
    for (const area of [SCOTLAND, NORTHERN_IRELAND, "S12000036", "N09000003"]) expect(canReport("age-pyramids-uk", area)).toEqual({ ok: true });
  });

  it("refuses the UK pyramid file for any area with councils it does not hold", () => {
    for (const area of [ENGLAND, WALES, ENGLAND_AND_WALES, GREAT_BRITAIN, UNITED_KINGDOM, "E06000001"]) {
      const result = canReport("age-pyramids-uk", area);
      expect(result.ok, area).toBe(false);
      if (!result.ok) expect(result.reason).toMatch(/holds the councils of Scotland and Northern Ireland only/);
    }
  });

  it("refuses to add up the components file, which is keyed by no council", () => {
    expect(canReport("population-change-uk", NORTHERN_IRELAND).ok).toBe(false);
  });

  it("still refuses a Scottish figure from the England and Wales files", () => {
    expect(canReport("age-pyramids", SCOTLAND).ok).toBe(false);
    expect(canReport("population-change", NORTHERN_IRELAND).ok).toBe(false);
  });
});
