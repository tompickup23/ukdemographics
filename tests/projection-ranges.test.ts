import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  RANGE_GROUPS,
  checkedRanges,
  placeRange,
  projectionRanges,
  projectionRangesSource,
  statedLevel,
  rangeWording,
  validateAreaRanges,
  validateRangesFile,
  validateRangesMeta,
  withoutStoppedYears,
  type RangesFile
} from "../src/lib/projection-ranges";
import projections from "../src/data/live/ethnic-projections.json";

// The v8.1 projection ranges (docs/product/ukd-v81-plan-2026-12-14.md, "Output contract"),
// as published in ethnic-projections.json by scripts/model/apply_error_bands.mjs.
const fixture = () => structuredClone(projections) as unknown as RangesFile;
const live = projections as unknown as { areas: Record<string, { projections?: Record<string, Record<string, number>> }> };
const central = Object.fromEntries(Object.entries(live.areas).map(([c, a]) => [c, a.projections]));
const LONDON = "E09000030";
const REST = "E07000117";

describe("the published ranges", () => {
  it("keep the contract against the central projection", () => {
    expect(validateRangesFile(fixture(), central)).toEqual([]);
  });

  it("cover every council, London boroughs in the London stratum", () => {
    const r = projectionRanges();
    expect(Object.keys(r.areas).sort()).toEqual(Object.keys(live.areas).sort());
    expect(r.areas[LONDON].stratum).toBe("london");
    expect(r.areas[REST].stratum).toBe("rest");
    for (const [code, a] of Object.entries(r.areas)) expect(a.stratum, code).toBe(code.startsWith("E09") ? "london" : "rest");
  });

  it("give the place page 2031 and 2041 and nothing later", () => {
    const london = placeRange(LONDON, 2061)!;
    expect(london.stratum).toBe("london");
    expect(london.points).toHaveLength(12);
    expect(new Set(london.points.map((p) => p.year))).toEqual(new Set([2031, 2041]));
  });

  it("drop years past the page's horizon", () => {
    expect(placeRange(REST, 2031)!.points.every((p) => p.year === 2031)).toBe(true);
    expect(placeRange(REST, 2021)).toBeNull();
    expect(placeRange(REST, null)).toBeNull();
  });
});

describe("a year whose published figure is stopped", () => {
  const areas = projectionRanges().areas;
  it("shows no range, and the area keeps the years it has", () => {
    const shown = withoutStoppedYears({ [LONDON]: areas[LONDON], [REST]: areas[REST] }, (c) => (c === LONDON ? 2031 : 2061));
    expect(Object.keys(shown[LONDON].years)).toEqual(["2031"]);
    expect(shown[LONDON].stratum).toBe("london");
    expect(shown[REST]).toBe(areas[REST]);
  });
  it("leaves no record of an area with no year left", () => {
    expect(withoutStoppedYears({ [REST]: areas[REST] }, () => null)).toEqual({});
  });
});

describe("contract rules", () => {
  const good = () => structuredClone(fixture().areas[REST].ranges!) as any;
  const check = (r: unknown, code = REST) => validateAreaRanges(code, r, central[code]);

  it("accepts the fixture area", () => expect(check(good())).toEqual([]));

  it("refuses more than two decimal places", () => {
    const r = good();
    r.years["2031"].asian.low = 10.123;
    expect(check(r).join()).toMatch(/not to two decimal places/);
  });

  it("refuses low above central and central above high", () => {
    const c = central[REST]!["2031"].white_british;
    const r = good();
    r.years["2031"].white_british.low = Math.round((c + 1) * 100) / 100;
    expect(check(r).join()).toMatch(/out of order/);
    const s = good();
    s.years["2041"].black.high = 0;
    expect(check(s).join()).toMatch(/out of order/);
  });

  it("refuses values outside 0 to 100", () => {
    const r = good();
    r.years["2031"].asian.high = 100.5;
    expect(check(r).join()).toMatch(/outside 0 to 100/);
  });

  it("refuses any year but 2031 and 2041", () => {
    const r = good();
    r.years["2051"] = r.years["2041"];
    expect(check(r).join()).toMatch(/2051 is not 2031 or 2041/);
  });

  it("refuses a missing or extra group", () => {
    const r = good();
    delete r.years["2031"].other;
    expect(check(r).join()).toMatch(/six groups/);
    const s = good();
    s.years["2031"].irish = { low: 1, high: 2 };
    expect(check(s).join()).toMatch(/six groups/);
  });

  it("refuses a range where there is no central projection", () => {
    expect(validateAreaRanges(REST, good(), { "2031": {} }).join()).toMatch(/no central projection/);
  });

  it("refuses a London borough outside the London stratum, and the reverse", () => {
    const r = good();
    r.stratum = "london";
    expect(check(r).join()).toMatch(/expected "rest"/);
    const london = structuredClone(fixture().areas[LONDON].ranges!) as any;
    london.stratum = "rest";
    expect(check(london, LONDON).join()).toMatch(/expected "london"/);
  });

  it("refuses an area the projection file does not hold", () => {
    const f = fixture();
    f.areas.E99999999 = { ranges: good() };
    expect(validateRangesFile(f, central).join()).toMatch(/E99999999: not an area/);
  });

  it("refuses metadata that breaks the contract", () => {
    const m = () => structuredClone(fixture().rangesMeta!) as any;
    expect(validateRangesMeta(m())).toEqual([]);
    expect(validateRangesMeta(undefined)).toEqual(["rangesMeta is missing"]);
    const a = m();
    a.strata.london.level = 80;
    expect(validateRangesMeta(a).join()).toMatch(/london.level must be null/);
    const b = m();
    b.years = [2031, 2041, 2051];
    expect(validateRangesMeta(b).join()).toMatch(/\[2031, 2041\]/);
    const c = m();
    c.groups = RANGE_GROUPS.slice(0, 5);
    expect(validateRangesMeta(c).join()).toMatch(/six groups/);
    const d = m();
    d.horizonRule = "Linear — an assumption.";
    expect(validateRangesMeta(d).join()).toMatch(/horizonRule carries a dash/);
    const e = m();
    e.strata.rest.level = null;
    expect(validateRangesMeta(e).join()).toMatch(/rest.level/);
  });

  it("states a level for 2031 outside London only: 2041 is an assumption, London never has one", () => {
    const m = () => structuredClone(fixture().rangesMeta!) as any;
    const a = m();
    a.yearLevels["2041"].strata.rest.level = 80;
    expect(validateRangesMeta(a).join()).toMatch(/2041 must be an assumption with level null/);
    const b = m();
    b.yearLevels["2041"].basis = "back-test";
    expect(validateRangesMeta(b).join()).toMatch(/2041 must be an assumption/);
    const c = m();
    c.yearLevels["2031"].strata.london.level = 80;
    expect(validateRangesMeta(c).join()).toMatch(/London's level must be null in every year/);
    const d = m();
    d.yearLevels["2031"].strata.rest.level = 90;
    expect(validateRangesMeta(d).join()).toMatch(/2031 must be the back-test year/);
    const e = m();
    delete e.yearLevels;
    expect(validateRangesMeta(e).join()).toMatch(/yearLevels is missing/);
    const f = m();
    delete f.otherGroupNote;
    expect(validateRangesMeta(f).join()).toMatch(/otherGroupNote is missing/);
    const meta = fixture().rangesMeta!;
    expect([statedLevel(meta, "rest", 2031), statedLevel(meta, "rest", "2041"), statedLevel(meta, "london", 2031), statedLevel(meta, "london", 2041)])
      .toEqual([80, null, null, null]);
  });

  it("stops the build when the file breaks a rule", () => {
    const broken = JSON.parse(readFileSync(resolve("tests/fixtures/projection-ranges-broken.json"), "utf8")) as RangesFile;
    expect(() => checkedRanges(broken, "the broken fixture")).toThrow(/breaks the ranges contract/);
  });
});

describe("wording", () => {
  const meta = fixture().rangesMeta!;

  it("states the 2031 level outside London, from the metadata, and none for 2041", () => {
    const w = rangeWording("rest", meta);
    expect(w.label).toBe("Range");
    expect(w.sentence).toContain("80 per cent of areas in England and Wales outside London");
    const y = structuredClone(meta);
    y.yearLevels["2031"].strata.rest.level = 90;
    const other = rangeWording("rest", y);
    expect(other.sentence).toContain("90 per cent");
    expect(other.sentence).not.toContain("80");
  });

  it("never puts a level in a sentence or label that names 2041", () => {
    for (const s of ["rest", "london"] as const) {
      const w = rangeWording(s, meta);
      expect(w.label).not.toMatch(/per ?cent|%|\d/);
      for (const sentence of w.sentence.split(/(?<=\.)\s+/)) {
        if (sentence.includes("2041")) expect(sentence, sentence).not.toMatch(/per ?cent|%/);
      }
      expect(w.sentence).toMatch(/2041 is the same rule taken twice as far/);
    }
    for (const sentence of projectionRangesSource(meta).note.split(/(?<=\.)\s+/)) {
      if (sentence.includes("2041")) expect(sentence, sentence).not.toMatch(/\d+ per cent/);
    }
  });

  it("states no level for London and says why", () => {
    const w = rangeWording("london", meta);
    for (const text of [w.label, w.sentence]) {
      expect(text).not.toContain("80");
      expect(text).not.toMatch(/per ?cent|%/);
    }
    expect(w.label).toMatch(/no stated level/);
    expect(w.sentence).toMatch(/missed London by more/);
    expect(w.sentence).toContain("33 London boroughs");
  });

  it("uses no dashes and no hedging words in either stratum", () => {
    for (const s of ["rest", "london"] as const) {
      const w = rangeWording(s, meta);
      for (const text of [w.label, w.sentence]) {
        expect(text).not.toMatch(/[–—]| - /);
        expect(text).not.toMatch(/\b(may|might|perhaps|arguably|likely)\b/i);
      }
    }
  });
});
