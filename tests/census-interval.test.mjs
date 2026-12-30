/**
 * scripts/model/lib/census-interval.mjs on SYNTHETIC populations. Every number
 * here is made up so that the true answer is known by construction. None is an
 * estimate for Scotland or any other place, and none may be quoted.
 */
import { describe, expect, it } from "vitest";
import {
  asPop2011, CENSUS_DAYS, censusShift, cohortRatios, cohortShares, midYear, moveCensusPair, moveCensusToBase, SEXES, steadyRateRatio, yearsBetween,
} from "../scripts/model/lib/census-interval.mjs";

const AGES = Array.from({ length: 91 }, (_, a) => a);
const MID_2011 = 2011.5;
const MID_2021 = 2021.5;
const SHIFT_2022 = censusShift(midYear(2021), CENSUS_DAYS.S[2022]);
const SHIFT_2011 = censusShift(midYear(2011), CENSUS_DAYS.S[2011]);

/**
 * A synthetic group: births per year at time t, a hazard of death by exact age
 * and a net migration rate by exact age and time. The population aged x at time t
 * is births(t - x) times survival times migration along the life lived.
 */
function population({ births, death = () => 0, migration = () => 0 }, t, steps = 25) {
  const out = new Array(91).fill(0);
  const dx = 1 / steps;
  for (let k = 0; k < 105 * steps; k++) {
    const x = (k + 0.5) * dx;
    let log = 0;
    // Migration only matters from 2010 on in these synthetic cases.
    const from = Math.max(0, x - (t - 2010));
    const m = Math.max(1, Math.ceil((x - from) * 50));
    const h = (x - from) / m;
    for (let j = 0; j < m; j++) {
      const age = from + (j + 0.5) * h;
      log += (migration(age, t - x + age) - death(age)) * h;
    }
    out[Math.min(90, Math.floor(x))] += births(t - x) * Math.exp(log) * dx;
  }
  return out;
}

const death = (age) => 0.00005 * Math.exp(0.095 * age);
const sum = (v) => v.reduce((a, b) => a + b, 0);
const both = (v) => ({ M: Object.fromEntries(v.map((x, a) => [a, x])), F: Object.fromEntries(v.map((x, a) => [a, x])) });
const areaOf = (byGroup) => ({ SYN: Object.fromEntries(Object.entries(byGroup).map(([g, v]) => [g, both(v)])) });
const estimateOf = (byGroup) => ({ SYN: both(AGES.map((a) => sum(Object.values(byGroup).map((v) => v[a])))) });
const at = (groups, t) => Object.fromEntries(Object.entries(groups).map(([g, d]) => [g, population(d, t)]));
const move = (groups, base, shift, extra = {}) => moveCensusToBase({
  census: areaOf(at(groups, base + shift)), estimates: estimateOf(at(groups, base)),
  groups: Object.keys(groups), ages: AGES, shift, ...extra,
});
const vec = (areas, g, sex = "F") => AGES.map((a) => areas.SYN[g][sex][a]);

describe("the gap between census day and the base date", () => {
  it("is eleven years for Scotland and ten for the rest, to within three weeks", () => {
    expect(yearsBetween(CENSUS_DAYS.S[2011], CENSUS_DAYS.S[2022])).toBeCloseTo(10.98, 2);
    expect(yearsBetween(CENSUS_DAYS.E[2011], CENSUS_DAYS.E[2021])).toBeCloseTo(9.98, 2);
    expect(SHIFT_2022).toBeCloseTo(0.72, 2);
    expect(SHIFT_2011).toBeCloseTo(-0.26, 2);
  });
  it("refuses a gap of more than a year", () => {
    expect(() => censusShift(midYear(2011), CENSUS_DAYS.S[2022])).toThrow(/more than a year/);
  });
});

describe("a cohort's mix", () => {
  it("reads two census ages, by count, and drops babies born after the base date", () => {
    const { shares } = cohortShares({ A: [100, 0, 50, 50, 50], B: [0, 100, 50, 50, 50] }, 0.75);
    expect(shares.A[0]).toBeCloseTo(0.25, 12);
    expect(shares.B[0]).toBeCloseTo(0.75, 12);
    expect(shares.A[1]).toBeCloseTo(37.5 / (25 + 75), 12);
  });
  it("adds to one at every age, for a census after or before the base date", () => {
    const counts = { A: AGES.map((a) => 1 + (a % 7)), B: AGES.map((a) => (a % 3)), C: AGES.map(() => 0) };
    for (const shift of [-1, -0.26, 0, 0.72, 1]) {
      const { shares } = cohortShares(counts, shift);
      for (const a of AGES) expect(shares.A[a] + shares.B[a] + shares.C[a]).toBeCloseTo(1, 12);
    }
  });
  it("changes nothing when the census fell on the base date", () => {
    const { shares } = cohortShares({ A: [3, 1, 4], B: [1, 1, 4] }, 0);
    expect(shares.A).toEqual([0.75, 0.5, 0.5]);
  });
  it("borrows the mix of the nearest ages for a cohort nobody was counted in, and says so", () => {
    const { shares, borrowed } = cohortShares({ A: [10, 0, 0, 0, 30, 5], B: [10, 0, 0, 0, 10, 5] }, 0);
    expect(borrowed).toEqual([{ age: 1, window: 1 }, { age: 2, window: 2 }, { age: 3, window: 1 }]);
    expect(shares.A[1]).toBeCloseTo(0.5, 12);
    expect(shares.A[3]).toBeCloseTo(0.75, 12);
  });
  it("refuses negative counts, uneven ages and an empty sex", () => {
    expect(() => cohortShares({ A: [1, -1, 2] }, 0)).toThrow(/negative/);
    expect(() => cohortShares({ A: [1, 1], B: [1] }, 0)).toThrow(/ages/);
    expect(() => cohortShares({ A: [0, 0, 0] }, 0)).toThrow(/no one/);
  });
});

describe("synthetic Scotland, gap changes shared evenly across groups", () => {
  // A large ageing group, and a small group whose births grow 6% a year.
  const groups = {
    big: { births: () => 1000, death },
    small: { births: (t) => 40 * Math.exp(0.06 * (t - 2000)), death },
  };
  const truth = at(groups, MID_2021);
  const moved = move(groups, MID_2021, SHIFT_2022);

  it("holds every sex and age cell to the mid-year estimate", () => {
    const est = estimateOf(truth);
    for (const sex of SEXES) for (const a of AGES) {
      expect(moved.areas.SYN.big[sex][a] + moved.areas.SYN.small[sex][a]).toBeCloseTo(est.SYN[sex][a], 8);
    }
    expect(moved.borrowed).toEqual([]);
  });
  it("returns the true mid-2021 count of the small group within 0.3 per cent at every age under 89", () => {
    // What is left is birthdays not being evenly spread: births grow through the
    // year and deaths rise with age inside a single year of age.
    const got = vec(moved.areas, "small");
    for (let a = 0; a <= 88; a++) expect(Math.abs(got[a] / truth.small[a] - 1), `age ${a}`).toBeLessThan(0.003);
  });
  it("gives the true ten-year ratios", () => {
    const start = move(groups, MID_2011, SHIFT_2011);
    const got = cohortRatios(vec(start.areas, "small"), vec(moved.areas, "small"), 10);
    const want = cohortRatios(at(groups, MID_2011).small, truth.small, 10);
    got.ratios.slice(0, 78).forEach((r, a) => expect(Math.abs(r / want.ratios[a] - 1), `age ${a}`).toBeLessThan(0.02));
    expect(asPop2011(start.areas, AGES).get("SYN|small|F|30")).toBe(start.areas.SYN.small.F[30]);
  });
});

/** The four ways of getting a ten-year ratio out of the synthetic censuses, beside the truth. */
const pair = (groups, extra = {}) => moveCensusPair({
  start: { census: areaOf(at(groups, MID_2011 + SHIFT_2011)), estimates: estimateOf(at(groups, MID_2011)), baseDate: midYear(2011), censusDay: CENSUS_DAYS.S[2011] },
  end: { census: areaOf(at(groups, MID_2021 + SHIFT_2022)), estimates: estimateOf(at(groups, MID_2021)), baseDate: midYear(2021), censusDay: CENSUS_DAYS.S[2022], ...extra },
  groups: Object.keys(groups), ages: AGES,
});
function options(groups, g) {
  const c11 = at(groups, MID_2011 + SHIFT_2011)[g], c22 = at(groups, MID_2021 + SHIFT_2022)[g];
  const interval = yearsBetween(CENSUS_DAYS.S[2011], CENSUS_DAYS.S[2022]);
  const line = pair(groups);
  return {
    truth: cohortRatios(at(groups, MID_2011)[g], at(groups, MID_2021)[g], 10).ratios,
    line: cohortRatios(vec(line.start, g), vec(line.end, g), 10).ratios,
    carried: cohortRatios(vec(move(groups, MID_2011, SHIFT_2011).areas, g), vec(move(groups, MID_2021, SHIFT_2022).areas, g), 10).ratios,
    converted: cohortRatios(c11, c22, 11).ratios.map((r) => steadyRateRatio(r, interval, 10)),
    ignored: cohortRatios(c11, c22, 10).ratios,
  };
}
const error = (o, key, a) => o[key][a] / o.truth[a] - 1;

describe("synthetic Scotland, one group gaining by migration at a steady rate", () => {
  // The small group grows 5% a year by migration at every age from 2010; the big one does not.
  const groups = {
    big: { births: () => 1000, death },
    small: { births: () => 20, death, migration: () => 0.05 },
  };
  const o = options(groups, "small");
  const middle = AGES.slice(5, 70);

  it("carrying the mix unchanged puts about eleven years of growth in a ten-year ratio", () => {
    for (const a of middle) expect(error(o, "carried", a), `age ${a}`).toBeGreaterThan(0.04);
  });
  it("reading the mix on the line between the censuses gives the ten-year ratio within 1 per cent", () => {
    for (const a of middle) expect(Math.abs(error(o, "line", a)), `age ${a}`).toBeLessThan(0.01);
  });
  it("still adds up to the mid-year estimates, with totals that match", () => {
    const { start, end, notes } = pair(groups);
    for (const [areas, t] of [[start, MID_2011], [end, MID_2021]]) {
      const est = estimateOf(at(groups, t)).SYN;
      for (const sex of SEXES) {
        for (const a of AGES) expect(areas.SYN.big[sex][a] + areas.SYN.small[sex][a]).toBeCloseTo(est[sex][a], 8);
        expect(areas.SYN.small[sex].total).toBeCloseTo(sum(AGES.map((a) => areas.SYN.small[sex][a])), 8);
      }
    }
    expect(notes.at0).toBeCloseTo(0.024, 3);
    expect(notes.at1).toBeCloseTo(0.934, 3);
  });
  it("refuses base dates that are not the step apart", () => {
    expect(() => moveCensusPair({
      start: { census: {}, estimates: {}, baseDate: midYear(2011), censusDay: CENSUS_DAYS.S[2011] },
      end: { census: {}, estimates: {}, baseDate: midYear(2022), censusDay: CENSUS_DAYS.S[2022] }, groups: ["big"], ages: AGES,
    })).toThrow(/years apart/);
  });
});
