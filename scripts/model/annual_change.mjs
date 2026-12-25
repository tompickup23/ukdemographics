/**
 * annualChangePp: a council's change in each group's share between the 2011 and 2021
 * Censuses, in percentage points a year. It is the 2021 share less the 2011 share, both as
 * the projection file holds them, divided by ten.
 *
 * The model run does not write this field: it carries over what an April 2026 transform
 * left there. That went stale twice. The eleven councils formed after 2011 kept the zeros
 * they had before their 2011 shares were built, and Barnsley and Sheffield kept a change
 * measured from an older 2011 share (Sheffield's was 84.03%, and is 80.85% in KS201EW).
 * annotate_withheld_years.mjs calls this after every publish, and
 * tests/annual-change.test.ts fails if the field and the shares ever part again.
 */
export const REPLACED = "docs/model/annual-change-replaced.json";

export const ANNUAL_CHANGE_NOTE = {
  rule: "areas.<code>.annualChangePp is the 2021 Census share (current.census_groups) less the 2011 Census share (baseline.groups), divided by ten, in percentage points a year, to two decimal places.",
  function: "scripts/model/annual_change.mjs annualChangeFor()",
};

/** Percentage points a year, by group, from the area's own Census shares. */
export function annualChangeFor(area) {
  const from = area.baseline;
  const to = area.current;
  if (from.year !== 2011 || to.year !== 2021) throw new Error(`${area.areaName}: expected 2011 and 2021 shares, found ${from.year} and ${to.year}`);
  const shares = to.census_groups ?? to.groups;
  return Object.fromEntries(
    Object.keys(area.annualChangePp).map((group) => {
      // Whole hundredths of a point first, so a floating point tail cannot decide the rounding.
      const hundredths = Math.round((shares[group] - from.groups[group]) * 100);
      if (!Number.isFinite(hundredths)) throw new Error(`${area.areaName}: no ${group} share`);
      return [group, Math.round(hundredths / 10) / 100 + 0];
    }),
  );
}
