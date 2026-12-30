/**
 * Moving a census to the model's base date, for a nation whose two censuses are
 * not ten years apart.
 *
 * England, Wales and Northern Ireland counted on 27 March 2011 and 21 March
 * 2021. Scotland counted on 27 March 2011 and 20 March 2022, so its cohorts are
 * eleven years apart and a ten-year model step cannot use them as they stand.
 * docs/model/UK_CENSUS_INTERVAL.md compares three ways round this and explains
 * the choice made here: move each census's ethnic shares to mid-year by birth
 * cohort, hold them to the publisher's mid-year estimate for the same sex and
 * single year of age, and take ratios over exactly ten years (mid-2011 to
 * mid-2021).
 *
 * What is moved is the ethnic MIX of a birth cohort, never its size. The size of
 * every sex and age cell is the publisher's mid-year estimate. The one assumption
 * is that a cohort's mix did not change between the two dates, that is, that
 * deaths and moves in the gap were spread across ethnic groups in proportion.
 * Where a table of people who arrived in the gap is held, pass it as `arrivals`
 * and they are taken out before the mix is read.
 *
 * Everything here is a pure function: no file is read or written.
 *
 * Shapes match the engine (hp-core.mjs): counts are
 *   areas[code][group][sex][age], ages 0 to `last`, `last` open-ended (90 is 90+)
 * and estimates are
 *   estimates[code][sex][age].
 */

export const SEXES = ["M", "F"];

/** Census days. Scotland's 2021 census was held a year late. */
export const CENSUS_DAYS = {
  E: { 2001: "2001-04-29", 2011: "2011-03-27", 2021: "2021-03-21" },
  W: { 2001: "2001-04-29", 2011: "2011-03-27", 2021: "2021-03-21" },
  N: { 2001: "2001-04-29", 2011: "2011-03-27", 2021: "2021-03-21" },
  S: { 2001: "2001-04-29", 2011: "2011-03-27", 2022: "2022-03-20" },
};

export const midYear = (year) => `${year}-06-30`;

/** Years from one ISO date to another, negative if the second is earlier. */
export function yearsBetween(from, to) {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) throw new Error(`not an ISO date: ${from} or ${to}`);
  return (b - a) / 86400000 / 365.25;
}

/**
 * The gap to move a census by: years from the base date to census day.
 * Positive where the census came after the base date (Scotland 2022 to mid-2021,
 * about 0.72), negative where it came before (2011 to mid-2011, about -0.26).
 * A gap of more than a year is refused: move the base date instead.
 */
export function censusShift(baseDate, censusDay) {
  const shift = yearsBetween(baseDate, censusDay);
  if (Math.abs(shift) > 1) throw new Error(`census ${censusDay} is more than a year from the base ${baseDate}`);
  return shift;
}

/**
 * The ethnic mix, by age on the base date, of one sex in one area.
 *
 * People aged a on the base date are, `shift` years later on census day, partly
 * still aged a (1 - shift of them) and partly aged a + 1 (shift of them), taking
 * birthdays as evenly spread. So the cohort is read from both census ages, by
 * count. Babies born between the base date and census day fall out of the mix,
 * because only 1 - shift of the census's age 0 is used.
 *
 * Two ages have no exact answer in a table that stops at an open-ended group:
 *   last      (90+): the census's own 90+ mix, whose members who were 89 on the
 *             base date cannot be told apart;
 *   last - 1  (89): the mixes of 89 and 90+ averaged by the same fractions,
 *             because the number aged exactly 90 is not published.
 *
 * With a negative shift (census before the base date) the cohort is read from a
 * and a - 1. Age 0 takes the census's age 0, since the newest babies were not
 * yet born, and 90+ gains the part of age 89 that had its birthday.
 *
 * @param {Record<string, number[]>} counts group -> census counts by age
 * @returns {{ shares: Record<string, number[]>, borrowed: {age:number, window:number}[] }}
 *   shares of each age add to 1 across groups. `borrowed` lists ages where the
 *   cohort held nobody and the mix came from the nearest ages that held someone.
 */
export function cohortShares(counts, shift) {
  const groups = Object.keys(counts);
  if (!groups.length) throw new Error("no groups");
  const n = counts[groups[0]].length;
  const last = n - 1;
  for (const g of groups) {
    if (counts[g].length !== n) throw new Error(`${g} has ${counts[g].length} ages, not ${n}`);
    if (counts[g].some((v) => !(v >= 0))) throw new Error(`${g} holds a negative or missing count`);
  }
  if (!(Math.abs(shift) <= 1)) throw new Error(`shift must be within one year, got ${shift}`);
  const s = Math.abs(shift);

  const cohort = Object.fromEntries(groups.map((g) => {
    const c = counts[g];
    const out = new Array(n).fill(0);
    for (let a = 0; a < n; a++) {
      if (a === last) out[a] = shift < 0 ? c[last] + s * c[last - 1] : c[last];
      else if (shift < 0) out[a] = a === 0 ? c[0] : (1 - s) * c[a] + s * c[a - 1];
      else out[a] = a === last - 1 ? c[a] : (1 - s) * c[a] + s * c[a + 1];
    }
    return [g, out];
  }));

  const total = (table, a) => groups.reduce((sum, g) => sum + table[g][a], 0);
  const shares = Object.fromEntries(groups.map((g) => [g, new Array(n).fill(0)]));
  const borrowed = [];
  for (let a = 0; a < n; a++) {
    if (total(cohort, a) > 0) {
      const t = total(cohort, a);
      for (const g of groups) shares[g][a] = cohort[g][a] / t;
      continue;
    }
    let window = 0, sum = 0;
    const pooled = Object.fromEntries(groups.map((g) => [g, 0]));
    while (sum === 0 && window < n) {
      window++;
      for (const b of [a - window, a + window]) {
        if (b < 0 || b > last) continue;
        for (const g of groups) { pooled[g] += cohort[g][b]; sum += cohort[g][b]; }
      }
    }
    if (sum === 0) throw new Error("no one of this sex was counted at any age");
    for (const g of groups) shares[g][a] = pooled[g] / sum;
    borrowed.push({ age: a, window });
  }

  if (shift > 0 && last >= 1 && total(counts, last) > 0) {
    const t = total(counts, last);
    for (const g of groups) shares[g][last - 1] = (1 - s) * shares[g][last - 1] + s * (counts[g][last] / t);
  }
  return { shares, borrowed };
}

/** One area and sex of a census as group -> counts by age, less any arrivals in the gap. */
function countsOf(census, arrivals, code, sex, groups, ages, aboveCount) {
  return Object.fromEntries(groups.map((g) => [g, ages.map((a) => {
    const v = census[code][g]?.[sex]?.[a] ?? 0;
    const gone = arrivals?.[code]?.[g]?.[sex]?.[a] ?? 0;
    if (gone > v) aboveCount.push({ code, group: g, sex, age: a });
    return Math.max(0, v - gone);
  })]));
}

function sizesOf(estimates, code, sex, ages) {
  return ages.map((a) => {
    const v = estimates[code][sex]?.[a];
    if (!(v >= 0)) throw new Error(`no estimate for ${code} ${sex} ${a}`);
    return v;
  });
}

function rowOf(mix, sizes, ages) {
  const row = {};
  let total = 0;
  ages.forEach((a, i) => { row[a] = mix[i] * sizes[i]; total += row[a]; });
  row.total = total;
  return row;
}

/**
 * A census moved to the base date and held to the mid-year estimates.
 *
 * @param {object} p
 * @param {object} p.census     areas[code][group][sex][age], counts on census day
 * @param {object} p.estimates  estimates[code][sex][age], the publisher's mid-year figure
 * @param {string[]} p.groups
 * @param {number[]} p.ages     0 to the open-ended age
 * @param {number} p.shift      from censusShift()
 * @param {object} [p.arrivals] same shape as census: people counted on census day
 *   who were not in the country on the base date, by age on census day. Only for a
 *   census after the base date.
 * @returns {{ areas: object, borrowed: object[], arrivalsAboveCount: object[] }}
 *   areas has the engine's shape, with `total` on each sex. Cells are not rounded:
 *   a small group spread over 182 cells would round away.
 */
export function moveCensusToBase({ census, estimates, groups, ages, shift, arrivals }) {
  if (arrivals && !(shift > 0)) throw new Error("arrivals apply only to a census after the base date");
  const areas = {};
  const borrowed = [];
  const arrivalsAboveCount = [];
  for (const code of Object.keys(census)) {
    if (!estimates[code]) throw new Error(`no mid-year estimate for ${code}`);
    areas[code] = Object.fromEntries(groups.map((g) => [g, {}]));
    for (const sex of SEXES) {
      const counts = countsOf(census, arrivals, code, sex, groups, ages, arrivalsAboveCount);
      const { shares, borrowed: b } = cohortShares(counts, shift);
      for (const x of b) borrowed.push({ code, sex, age: ages[x.age], window: x.window });
      const sizes = sizesOf(estimates, code, sex, ages);
      for (const g of groups) areas[code][g][sex] = rowOf(shares[g], sizes, ages);
    }
  }
  return { areas, borrowed, arrivalsAboveCount };
}

/**
 * The ages where the mix belongs to the age and not to the cohort, read from the
 * two censuses themselves.
 *
 * At most ages the people of 2022 look like the same people in 2011. Where people
 * arrive to study and leave again they do not: 19 year olds in 2022 look like 19
 * year olds in 2011, not like the 8 year olds they were. So for each age with a
 * cohort in both censuses, the 2022 mix is compared with the 2011 mix at the same
 * age and with the 2011 mix of the same cohort, and the age is listed where the
 * first is nearer (sum of absolute differences across groups).
 *
 * All areas and both sexes are pooled, because one council's cells are too small
 * to choose on. Ages under `lag` have no earlier observation and are never listed.
 */
export function agesFollowingAge({ start, end, groups, ages, lag }) {
  const last = ages.length - 1;
  const mix = (census) => {
    const byGroup = groups.map((g) => ages.map((a) => Object.values(census).reduce((x, area) => x + SEXES.reduce((y, sex) => y + (area[g]?.[sex]?.[a] ?? 0), 0), 0)));
    return ages.map((_, i) => {
      const t = byGroup.reduce((x, row) => x + row[i], 0);
      return t > 0 ? byGroup.map((row) => row[i] / t) : null;
    });
  };
  const before = mix(start), after = mix(end);
  const distance = (x, y) => x.reduce((d, v, k) => d + Math.abs(v - y[k]), 0);
  const listed = [];
  for (let i = lag; i < last; i++) {
    if (!after[i] || !before[i] || !before[i - lag]) continue;
    const sameAge = distance(after[i], before[i]);
    const sameCohort = distance(after[i], before[i - lag]);
    if (sameAge < sameCohort - 1e-9) listed.push(ages[i]);
  }
  return listed;
}

/**
 * Both censuses moved to mid-year, each mix read on the straight line between its
 * two census observations. This is the version to use.
 *
 * Carrying the mix across the gap unchanged (moveCensusToBase alone) leaves the
 * whole change in mix between the two census days, 10.98 years for Scotland,
 * inside a ratio labelled ten years, so a growing group grows about a tenth too
 * fast at every step. Here the mid-2021 mix gives back the part of that change
 * that fell after mid-2021 (0.72 / 10.98 of it) and the mid-2011 mix takes on the
 * part that fell before mid-2011 (0.26 / 10.98), which leaves ten years' worth.
 *
 * Which two observations make the line:
 *   the same birth cohort, at age a - step and age a, where it was counted twice at
 *   settled ages; otherwise
 *   the same age in both censuses. That covers the student ages (`followAge`, see
 *   agesFollowingAge) and any age reading from one, children born after the first
 *   base date, and the oldest ages, where the open-ended group hides the cohort.
 *
 * A mix on the line always lies between the two observed ones, so it adds to one,
 * cannot go negative and needs no rule for zeros.
 *
 * @param {object} p
 * @param {{census: object, estimates: object, baseDate: string, censusDay: string}} p.start
 * @param {{census: object, estimates: object, baseDate: string, censusDay: string, arrivals?: object}} p.end
 *   With `arrivals` (see moveCensusToBase) the end mix is taken as the base date's
 *   own: it is followed by cohort at every age and not moved along the line.
 * @param {string[]} p.groups
 * @param {number[]} p.ages
 * @param {number} [p.step] whole years between the two base dates
 * @param {number[]} [p.followAge] default: agesFollowingAge() on these censuses, or
 *   none where arrivals are given. Pass [] to follow the cohort everywhere.
 * @returns {{ start: object, end: object, notes: object }} start and end in the engine's shape
 */
export function moveCensusPair({ start, end, groups, ages, step = 10, followAge }) {
  const between = yearsBetween(start.baseDate, end.baseDate);
  if (Math.abs(between - step) > 0.01) throw new Error(`base dates are ${between.toFixed(2)} years apart, not ${step}`);
  const shift0 = censusShift(start.baseDate, start.censusDay);
  const shift1 = censusShift(end.baseDate, end.censusDay);
  // With arrivals taken out, the second observation stands at the base date itself.
  const gap = yearsBetween(start.censusDay, end.arrivals ? end.baseDate : end.censusDay);
  const codes = Object.keys(start.census);
  if (codes.length !== Object.keys(end.census).length || codes.some((c) => !end.census[c])) throw new Error("the two censuses cover different areas");
  // Where each base date falls on the line from the first observation (0) to the second (1).
  // A base date outside the two censuses (mid-2011 after a 2001 and 2011 pair) is
  // held at the nearer one: carrying the line on could take a mix below zero.
  const within = (x) => Math.min(1, Math.max(0, x));
  const at0 = within(-shift0 / gap);
  const at1 = end.arrivals ? 1 : within(1 - shift1 / gap);
  const listed = followAge ?? (end.arrivals ? [] : agesFollowingAge({ start: start.census, end: end.census, groups, ages, lag: Math.round(gap) }));

  const last = ages.length - 1;
  // An age on the base date reads two census ages, so it is settled only if both
  // are. The ages either side of a listed one count as unsettled too: at the first
  // and last year of study only some of the cohort have moved, and the comparison
  // that makes the list can miss them.
  const unsettled = new Set(listed.flatMap((a) => [ages.indexOf(a) - 1, ages.indexOf(a), ages.indexOf(a) + 1]));
  const settled = (i, shift) => !unsettled.has(i) && !unsettled.has(i + Math.sign(shift));
  const byCohort = ages.map((_, i) => i + step + 1 < last && settled(i, shift0) && settled(i + step, shift1));
  const line = (from, to, at) => from + at * (to - from);

  const notes = { at0, at1, gap, followAge: listed, borrowed: [], arrivalsAboveCount: [] };
  const out = { start: {}, end: {} };
  for (const code of codes) {
    if (!start.estimates[code] || !end.estimates[code]) throw new Error(`no mid-year estimate for ${code}`);
    for (const key of ["start", "end"]) out[key][code] = Object.fromEntries(groups.map((g) => [g, {}]));
    for (const sex of SEXES) {
      const c0 = countsOf(start.census, undefined, code, sex, groups, ages, notes.arrivalsAboveCount);
      const c1 = countsOf(end.census, end.arrivals, code, sex, groups, ages, notes.arrivalsAboveCount);
      const cohort0 = cohortShares(c0, shift0), cohort1 = cohortShares(c1, shift1);
      const same0 = cohortShares(c0, 0), same1 = end.arrivals ? cohort1 : cohortShares(c1, 0);
      for (const [at, { borrowed }] of [["start", same0], ["end", same1]]) {
        for (const b of borrowed) notes.borrowed.push({ at, code, sex, age: ages[b.age], window: b.window });
      }
      const size0 = sizesOf(start.estimates, code, sex, ages), size1 = sizesOf(end.estimates, code, sex, ages);
      for (const g of groups) {
        const [m0, m1, a0, a1] = [cohort0, cohort1, same0, same1].map((x) => x.shares[g]);
        const mix0 = ages.map((_, i) => (byCohort[i] ? line(m0[i], m1[i + step], at0) : line(a0[i], a1[i], at0)));
        const mix1 = ages.map((_, i) => (byCohort[i - step] ? line(m0[i - step], m1[i], at1) : line(a0[i], a1[i], at1)));
        out.start[code][g][sex] = rowOf(mix0, size0, ages);
        out.end[code][g][sex] = rowOf(mix1, size1, ages);
      }
    }
  }
  return { ...out, notes };
}

/** What moveCensusPair() did, in words, for withConvertedBase() in nation-config.mjs. */
export const CONVERSION_METHOD =
  "both censuses moved to mid-year: sizes from the mid-year estimates by sex and single year of age, ethnic mix from the straight line between the two censuses (docs/model/UK_CENSUS_INTERVAL.md)";

/** The moved start-year census in the form computeRatios() reads: "code|group|sex|age" -> count. */
export function asPop2011(areas, ages) {
  const map = new Map();
  for (const [code, byGroup] of Object.entries(areas)) {
    for (const [g, bySex] of Object.entries(byGroup)) {
      for (const sex of SEXES) for (const age of ages) map.set(`${code}|${g}|${sex}|${age}`, bySex[sex]?.[age] ?? 0);
    }
  }
  return map;
}

/**
 * Cohort change ratios between two populations `step` years apart, by age at the
 * start. The open-ended group at the end is divided by everyone who could be in
 * it: with step 10, 90+ over 80+. A ratio with nobody at the start is null.
 */
export function cohortRatios(start, end, step) {
  const last = start.length - 1;
  if (end.length !== start.length) throw new Error("start and end cover different ages");
  if (!Number.isInteger(step) || step < 1 || step >= last) throw new Error(`step must be whole years, got ${step}`);
  const ratios = [];
  for (let a = 0; a + step < last; a++) ratios.push(start[a] > 0 ? end[a + step] / start[a] : null);
  const survivorsOf = start.slice(last - step).reduce((x, y) => x + y, 0);
  return { ratios, open: survivorsOf > 0 ? end[last] / survivorsOf : null };
}

/**
 * Option (b), kept so the comparison in the note can be re-run: a ratio over
 * `fromYears` turned into one over `toYears` as if change ran at one steady rate.
 * NOT used by the model. It misplaces change that happens at one age.
 */
export const steadyRateRatio = (ratio, fromYears, toYears) => ratio ** (toYears / fromYears);
