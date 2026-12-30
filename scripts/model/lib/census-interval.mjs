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

const vector = (row, ages) => ages.map((a) => row?.[a] ?? 0);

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
      const counts = Object.fromEntries(groups.map((g) => {
        const row = vector(census[code][g]?.[sex], ages);
        if (!arrivals) return [g, row];
        const gone = vector(arrivals[code]?.[g]?.[sex], ages);
        return [g, row.map((v, i) => {
          if (gone[i] > v) arrivalsAboveCount.push({ code, group: g, sex, age: ages[i] });
          return Math.max(0, v - gone[i]);
        })];
      }));
      const { shares, borrowed: b } = cohortShares(counts, shift);
      for (const x of b) borrowed.push({ code, sex, ...x, age: ages[x.age] });
      for (const g of groups) {
        const row = {};
        let total = 0;
        ages.forEach((age, i) => {
          const target = estimates[code][sex]?.[age];
          if (!(target >= 0)) throw new Error(`no estimate for ${code} ${sex} ${age}`);
          row[age] = shares[g][i] * target;
          total += row[age];
        });
        row.total = total;
        areas[code][g][sex] = row;
      }
    }
  }
  return { areas, borrowed, arrivalsAboveCount };
}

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
