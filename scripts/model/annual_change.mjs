/**
 * annualChangePp: a council's change in each group's share between the 2011 and 2021
 * Censuses, in percentage points a year. It is the 2021 share less the 2011 share, both
 * worked from the Census counts the projection file holds, divided by ten and rounded once.
 *
 * The model run does not write this field: it carries over what an April 2026 transform
 * left there. That went stale twice. The eleven councils formed after 2011 kept the zeros
 * they had before their 2011 shares were built, and Barnsley and Sheffield kept a change
 * measured from an older 2011 share (Sheffield's was 84.03%, and is 80.85% in KS201EW).
 * The first repair, on 25 December 2026, subtracted shares already rounded to two decimals
 * and sent halves towards zero, which left 101 of the 1,908 values 0.01 out.
 * annotate_withheld_years.mjs calls this after every publish, and
 * tests/annual-change.test.ts fails if the field and the counts ever part again.
 */
export const REPLACED = "docs/model/annual-change-replaced.json";

export const ANNUAL_CHANGE_NOTE = {
  rule: "areas.<code>.annualChangePp is the 2021 Census share less the 2011 Census share, both worked from the counts in current.groups_absolute and baseline.groups_absolute, divided by ten, in percentage points a year. It is rounded once, to two decimal places, with halves away from zero.",
  function: "scripts/model/annual_change.mjs annualChangeFor()",
};

/** A group's share of a Census's residents, in per cent, from the counts. */
export function shareFromCounts(census, group) {
  const counts = census.groups_absolute;
  return (100 * counts[group]) / Object.values(counts).reduce((sum, n) => sum + n, 0);
}

/** Percentage points a year, by group, from the area's own Census counts. */
export function annualChangeFor(area) {
  const from = area.baseline;
  const to = area.current;
  if (from.year !== 2011 || to.year !== 2021) throw new Error(`${area.areaName}: expected 2011 and 2021 counts, found ${from.year} and ${to.year}`);
  return Object.fromEntries(
    Object.keys(area.annualChangePp).map((group) => {
      const pp = (shareFromCounts(to, group) - shareFromCounts(from, group)) / 10;
      if (!Number.isFinite(pp)) throw new Error(`${area.areaName}: no ${group} count`);
      // Math.round sends a negative half towards zero, so round the size and put the sign back.
      return [group, (Math.sign(pp) * Math.round(Math.abs(pp) * 100)) / 100 + 0];
    }),
  );
}
