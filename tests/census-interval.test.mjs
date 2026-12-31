/**
 * scripts/model/lib/census-interval.mjs on SYNTHETIC populations. Every number
 * here is made up so that the true answer is known by construction. None is an
 * estimate for Scotland or any other place, and none may be quoted.
 */
import { describe, expect, it } from "vitest";
import {
  agesFollowingAge, asPop2011, CENSUS_DAYS, CONVERSION_METHOD, censusShift, cohortRatios, cohortShares, midYear, moveCensusPair, moveCensusToBase, SEXES, steadyRateRatio, yearsBetween,
} from "../scripts/model/lib/census-interval.mjs";
import { computeRatios, newCapStats, projectArea, ratioSettings } from "../scripts/model/lib/hp-core.mjs";
import { SCOTLAND, withConvertedBase } from "../scripts/model/lib/nation-config.mjs";

const AGES = Array.from({ length: 91 }, (_, a) => a);
const MID_2011 = 2011.5;
const MID_2021 = 2021.5;
const SHIFT_2022 = censusShift(midYear(2021), CENSUS_DAYS.S[2022]);
const SHIFT_2011 = censusShift(midYear(2011), CENSUS_DAYS.S[2011]);

/**
 * A synthetic group: births per year at time t, and the log of the change by death
 * and by moving that someone aged exactly x at time t has been through. The number
 * aged x at time t is births(t - x) times the exponential of both.
 */
function population({ births, moved = () => 0 }, t, steps = 50) {
  const out = new Array(91).fill(0);
  for (let k = 0; k < 105 * steps; k++) {
    const x = (k + 0.5) / steps;
    out[Math.min(90, Math.floor(x))] += births(t - x) * Math.exp(moved(x, t) - DEATHS * (Math.exp(0.095 * x) - 1)) / steps;
  }
  return out;
}

const DEATHS = 0.00005 / 0.095; // a death rate of 0.00005 at birth rising 9.5 per cent with each year of age
const spent = (x, from, to) => Math.max(0, Math.min(x, to) - from); // years lived between two ages
/** Arrive to study at 18 and 19, leave at 22 and 23, every year. */
const studying = (x) => 0.6 * spent(x, 18, 20) - 0.6 * spent(x, 22, 24);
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
    big: { births: () => 1000 },
    small: { births: (t) => 40 * Math.exp(0.06 * (t - 2000)) },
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
  it("returns the true mid-2021 count of the small group within 0.4 per cent at every age under 89", () => {
    // What is left is birthdays not being evenly spread: births grow through the
    // year and deaths rise with age inside a single year of age.
    const got = vec(moved.areas, "small");
    for (let a = 0; a <= 88; a++) expect(Math.abs(got[a] / truth.small[a] - 1), `age ${a}`).toBeLessThan(0.004);
  });
  it("gives the true ten-year ratios", () => {
    const start = move(groups, MID_2011, SHIFT_2011);
    const got = cohortRatios(vec(start.areas, "small"), vec(moved.areas, "small"), 10);
    const want = cohortRatios(at(groups, MID_2011).small, truth.small, 10);
    got.ratios.slice(0, 78).forEach((r, a) => expect(Math.abs(r / want.ratios[a] - 1), `age ${a}`).toBeLessThan(0.02));
    expect(asPop2011(start.areas, AGES).get("SYN|small|F|30")).toBe(start.areas.SYN.small.F[30]);
  });
});

/** The ways of getting a ten-year ratio out of the synthetic censuses, beside the truth. */
const pair = (groups, { arrivals, ...opts } = {}) => moveCensusPair({
  start: { census: areaOf(at(groups, MID_2011 + SHIFT_2011)), estimates: estimateOf(at(groups, MID_2011)), baseDate: midYear(2011), censusDay: CENSUS_DAYS.S[2011] },
  end: { census: areaOf(at(groups, MID_2021 + SHIFT_2022)), estimates: estimateOf(at(groups, MID_2021)), baseDate: midYear(2021), censusDay: CENSUS_DAYS.S[2022], arrivals },
  groups: Object.keys(groups), ages: AGES, ...opts,
});
const ratiosOf = ({ start, end }, g) => cohortRatios(vec(start, g), vec(end, g), 10).ratios;
function options(groups, g) {
  const c11 = at(groups, MID_2011 + SHIFT_2011)[g], c22 = at(groups, MID_2021 + SHIFT_2022)[g];
  const interval = yearsBetween(CENSUS_DAYS.S[2011], CENSUS_DAYS.S[2022]);
  return {
    truth: cohortRatios(at(groups, MID_2011)[g], at(groups, MID_2021)[g], 10).ratios,
    used: ratiosOf(pair(groups), g),
    cohortOnly: ratiosOf(pair(groups, { followAge: [] }), g),
    carried: ratiosOf({ start: move(groups, MID_2011, SHIFT_2011).areas, end: move(groups, MID_2021, SHIFT_2022).areas }, g),
    converted: cohortRatios(c11, c22, 11).ratios.map((r) => steadyRateRatio(r, interval, 10)),
    ignored: cohortRatios(c11, c22, 10).ratios,
  };
}
const error = (o, key, a) => o[key][a] / o.truth[a] - 1;
const worst = (o, key, from, to) => Math.max(...AGES.slice(from, to + 1).map((a) => Math.abs(error(o, key, a))));

describe("synthetic Scotland, one group gaining by migration at a steady rate", () => {
  // The small group gains 5 per cent a year by migration at every age from 2010.
  const groups = {
    big: { births: () => 1000 },
    small: { births: () => 20, moved: (x, t) => 0.05 * Math.max(0, Math.min(x, t - 2010)) },
  };
  const o = options(groups, "small");

  it("carrying the mix unchanged puts about eleven years of growth in a ten-year ratio", () => {
    for (let a = 5; a < 70; a++) {
      expect(error(o, "carried", a), `age ${a}`).toBeGreaterThan(0.045);
      expect(error(o, "carried", a), `age ${a}`).toBeLessThan(0.055);
    }
  });
  it("the line between the censuses gives the ten-year ratio within 1 per cent from age 4, 3 per cent below", () => {
    expect(worst(o, "used", 4, 78)).toBeLessThan(0.01);
    // Ages 0 to 3 at the start are 10 to 13 at the end, which are read by age here,
    // and at a fixed age this group's gain stops once its whole life falls after 2010.
    expect(worst(o, "used", 0, 3)).toBeLessThan(0.03);
  });
  it("still adds up to the mid-year estimates, with totals that match", () => {
    const { start, end, notes } = pair(groups);
    for (const [areas, t] of [[start, MID_2011], [end, MID_2021]]) {
      const est = estimateOf(at(groups, t)).SYN;
      for (const sex of SEXES) {
        for (const a of AGES) expect(areas.SYN.big[sex][a] + areas.SYN.small[sex][a]).toBeCloseTo(est[sex][a], 8);
        expect(areas.SYN.small[sex].total).toBeCloseTo(sum(vec(areas, "small", sex)), 8);
      }
    }
    expect(notes.at0).toBeCloseTo(0.024, 3);
    expect(notes.at1).toBeCloseTo(0.934, 3);
    expect(notes.borrowed).toEqual([]);
  });
  it("refuses base dates that are not the step apart, and censuses of different areas", () => {
    const side = (year, censusYear, census = {}) => ({ census, estimates: {}, baseDate: midYear(year), censusDay: CENSUS_DAYS.S[censusYear] });
    expect(() => moveCensusPair({ start: side(2011, 2011), end: side(2022, 2022), groups: ["big"], ages: AGES })).toThrow(/years apart/);
    expect(() => moveCensusPair({ start: side(2011, 2011, { SYN: {} }), end: side(2021, 2022), groups: ["big"], ages: AGES })).toThrow(/different areas/);
  });
});

describe("synthetic Scotland, a group that comes to study and leaves again", () => {
  const groups = { big: { births: () => 1000 }, small: { births: () => 100, moved: studying } };
  const o = options(groups, "small");

  it("finds the student ages from the two censuses and lists no settled age", () => {
    const { followAge } = pair(groups).notes;
    for (const a of [18, 19, 20, 21, 22]) expect(followAge).toContain(a);
    expect(followAge.every((a) => a >= 17 && a <= 34)).toBe(true);
  });
  it("following the age there gives the true ratio; following the cohort does not", () => {
    expect(worst(o, "used", 0, 78)).toBeLessThan(0.01);
    expect(worst(o, "cohortOnly", 7, 13)).toBeGreaterThan(0.2);
  });
});

describe("synthetic Scotland, students, growing cohorts and steady gains together", () => {
  const groups = {
    big: { births: () => 1000, moved: (x) => 0.1 * studying(x) },
    small: { births: (t) => 40 * Math.exp(0.03 * (t - 2000)), moved: (x, t) => studying(x) + 0.03 * Math.max(0, Math.min(x, t - 2005)) },
  };
  const o = options(groups, "small");
  const total = (areas) => sum(vec(areas, "small"));
  const truth = sum(at(groups, MID_2021).small);

  it("keeps every ten-year ratio within 2 per cent, where the other readings miss by a fifth or more", () => {
    expect(worst(o, "used", 0, 78)).toBeLessThan(0.02);
    for (const other of ["cohortOnly", "carried", "converted"]) expect(worst(o, other, 0, 78), other).toBeGreaterThan(0.2);
  });
  it("keeps the group's mid-2021 total within 1 per cent, where carrying the mix adds 2", () => {
    expect(Math.abs(total(pair(groups).end) / truth - 1)).toBeLessThan(0.01);
    expect(total(move(groups, MID_2021, SHIFT_2022).areas) / truth - 1).toBeGreaterThan(0.02);
  });
});

describe("option (b), a converted eleven-year ratio, when everyone moves alike", () => {
  // Both groups come and go to study in the same way, so the mix never changes.
  const groups = { big: { births: () => 1000, moved: studying }, small: { births: () => 100, moved: studying } };
  const o = options(groups, "small");

  it("puts the student years at the wrong ages and too much death into old age", () => {
    expect(worst(o, "converted", 7, 13)).toBeGreaterThan(0.3);
    expect(error(o, "converted", 78)).toBeLessThan(-0.05);
  });
  it("is avoided by taking sizes from the mid-year estimates", () => {
    expect(worst(o, "used", 0, 78)).toBeLessThan(0.001);
  });
});

describe("a wave of arrivals between mid-2021 and census day", () => {
  // A quarter of a log point at ages 20 to 34, all of it after the base date.
  const wave = (x, t) => (t > MID_2021 && x - (t - MID_2021) >= 20 && x - (t - MID_2021) < 35 ? 0.25 : 0);
  const groups = { big: { births: () => 1000 }, small: { births: () => 100, moved: wave } };
  const truth = at(groups, MID_2021).small;
  const without = at({ small: { births: () => 100 } }, MID_2021 + SHIFT_2022).small;
  const arrived = at(groups, MID_2021 + SHIFT_2022).small.map((v, a) => v - without[a]);

  it("is read as already here at mid-2021, a known fault of the method", () => {
    const got = vec(pair(groups).end, "small");
    expect(got[27] / truth[27] - 1).toBeGreaterThan(0.15);
  });
  it("comes out exactly where a table of the arrivals is given", () => {
    const { end, notes } = pair(groups, { arrivals: areaOf({ small: arrived }) });
    const got = vec(end, "small");
    for (let a = 0; a <= 88; a++) expect(Math.abs(got[a] / truth[a] - 1), `age ${a}`).toBeLessThan(0.001);
    expect(notes.arrivalsAboveCount).toEqual([]);
    expect(notes.followAge).toEqual([]);
  });
});

describe("a 2001 and 2011 pair, for a back-test", () => {
  // The small group all but disappears, so carrying the line past 2011 would go below zero.
  const groups = { big: { births: () => 1000 }, small: { births: () => 50, moved: (x, t) => -0.8 * Math.max(0, Math.min(x, t - 2001)) } };
  const side = (year) => {
    const shift = censusShift(midYear(year), CENSUS_DAYS.S[year]);
    return { census: areaOf(at(groups, year + 0.5 + shift)), estimates: estimateOf(at(groups, year + 0.5)), baseDate: midYear(year), censusDay: CENSUS_DAYS.S[year] };
  };
  it("stops at the later census, reads no later one and stays above zero", () => {
    const { end, notes } = moveCensusPair({ start: side(2001), end: side(2011), groups: ["big", "small"], ages: AGES });
    expect(notes.at1).toBe(1);
    expect(notes.at0).toBeCloseTo(0.017, 3);
    for (const g of ["big", "small"]) expect(vec(end, g).every((v) => v >= 0)).toBe(true);
  });
});

describe("the moved pair in the engine, as Scotland", () => {
  const groups = { big: { births: () => 1000 }, small: { births: () => 200, moved: (x, t) => 0.02 * Math.max(0, Math.min(x, t - 2005)) } };
  const names = Object.keys(groups);
  const { start, end } = pair(groups);
  const nation = withConvertedBase(SCOTLAND, { baseYear: 2021, method: CONVERSION_METHOD });
  const base2021 = { areas: end };
  const { ccrs, cwrs } = computeRatios(base2021, asPop2011(start, AGES), ["SYN"], names, ratioSettings({}), nation);

  it("gives the engine the true ten-year ratios", () => {
    const { truth } = options(groups, "small");
    for (let a = 4; a <= 78; a++) expect(Math.abs(ccrs.get(`SYN|small|F|${a}`) / truth[a] - 1), `age ${a}`).toBeLessThan(0.01);
  });
  it("runs to 2061 in the same years as the rest of the UK", () => {
    const run = projectArea("SYN", { base2021, groups: names, ages: AGES, ccrs, cwrs, control: null, capMode: "total", capStats: newCapStats(), nation });
    expect(Object.keys(run)).toEqual(["2021", "2031", "2041", "2051", "2061"]);
    for (const { total } of Object.values(run)) expect(total).toBeGreaterThan(0);
  });
});

describe("agesFollowingAge", () => {
  it("lists nothing where cohorts keep their mix and each new cohort differs", () => {
    const groups = { big: { births: () => 1000 }, small: { births: (t) => 40 * Math.exp(0.06 * (t - 2000)) } };
    const [start, end] = [MID_2011 + SHIFT_2011, MID_2021 + SHIFT_2022].map((t) => areaOf(at(groups, t)));
    expect(agesFollowingAge({ start, end, groups: ["big", "small"], ages: AGES, lag: 11 })).toEqual([]);
  });
});
