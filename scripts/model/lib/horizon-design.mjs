/**
 * What each projected year may show: docs/model/UK_HORIZON_DESIGN.md, approved by the
 * owner on 31 December 2026. The UK release run writes each area's withheld years from
 * forecastFails() (build_uk_projections.mjs and annotate_withheld_years.mjs), and
 * scripts/model/report_horizon_design.mjs prints the tables of the note.
 *
 * Two forecasts are read side by side: the published growth rule and a second one
 * (GM of growth-variants.mjs). Each forecast of an area is held to growth that was
 * counted, not to the model's own output. A year goes only when neither may be shown.
 *
 * The limits are frozen. tests/horizon-design.test.mjs works them out again from the
 * census shares held with the back-test.
 */
import { FLOOR } from "./figure-floor.mjs";

export const HORIZON_DESIGN = "docs/model/UK_HORIZON_DESIGN.md";
export const FIVE = Object.freeze(["white_other", "asian", "black", "mixed", "other"]);
export const YEARS = Object.freeze([2021, 2031, 2041, 2051, 2061]);
/** Growth is compared over twenty years, the longest span the three censuses give. */
export const SPAN = 20;
/** A group with fewer observed councils than this at a starting share is held to all five groups together. */
export const MIN_OBSERVED = 20;
/** Each limit covers its starting share (per cent) and anything above it, so a limit is never read from smaller groups. */
export const STARTS = Object.freeze([0, 0.5, 1, 2, 5, 10]);

/** The largest growth in share counted in any council of England and Wales, 2001 to 2021, by starting share. */
export const LIMITS = Object.freeze({
  white_other: Object.freeze([7.29, 7.29, 7.29, 4.24, 2.85, 2.32]),
  asian: Object.freeze([6.15, 6.15, 6.15, 6.15, 4.68, 2.32]),
  black: Object.freeze([10.36, 10.36, 10.24, 4.27, 3.07, 2.32]),
  mixed: Object.freeze([3.62, 3.62, 3.62, 2.48, 4.68, 2.32]),
  other: Object.freeze([12.52, 12.52, 5.23, 6.15, 4.68, 2.32]),
});

/** The site's rule today (src/lib/projection-plausibility.ts), kept. The test fails if the two differ. */
export const TODAY = Object.freeze({ ceilingPct: 25, multiple: 3 });

/**
 * Growth in share from 2001 to 2021 for every council and group with the floor's
 * number of people at both ends, from the back-test's rows (`growth` is on them).
 */
export function observedGrowth(rows, { floor = FLOOR, keep = () => true } = {}) {
  return rows.filter(keep).flatMap((r) => FIVE.flatMap((group) => {
    const from = r.start.share2001[group], to = r.actual[group];
    const people = [(from * r.start.total2001) / 100, r.growth.people2021[group]];
    return from > 0 && Math.min(...people) >= floor ? [{ group, code: r.code, name: r.areaName, from, multiple: to / from }] : [];
  }));
}

/** The limits those rows give, with the council that sets each and how many stand behind it. */
export function limitsFrom(observed, { minObserved = MIN_OBSERVED, at = 1, upTo = false } = {}) {
  return Object.fromEntries(FIVE.map((group) => [group, STARTS.map((start, i) => {
    const near = observed.filter((o) => o.from >= start && (!upTo || i === STARTS.length - 1 || o.from < STARTS[i + 1]));
    const own = near.filter((o) => o.group === group), use = (own.length >= minObserved ? own : near).sort((a, b) => a.multiple - b.multiple);
    const top = use[Math.ceil(at * use.length - 1e-9) - 1];
    return { limit: Math.ceil(top.multiple * 100 - 1e-9) / 100, name: top.name, group: top.group, own: own.length >= minObserved, councils: own.length, observed: use.length };
  })]));
}

const startRow = (share) => STARTS.findLastIndex((s) => share >= s);

/**
 * One forecast of one area against both rules.
 * @param {Record<number, Record<string, number>>} shares  per cent by year and group, to two decimals as published
 * @param {Record<string, number>} persons  people by group in 2021; a group under the floor is not held to the limits
 * @returns {{ from: number|null, reasons: { year: number, group: string, multiple: number, limit: number|null }[] }}
 *   the first year this forecast may not be shown (every later one goes with it); limit is null for the site's rule today
 */
export function forecastFails(shares, persons, limits = LIMITS) {
  const reasons = [];
  for (const group of FIVE) {
    const base = shares[2021]?.[group];
    if (base === undefined) continue; // not a group of this nation, or it has no figure
    if (!Number.isFinite(persons?.[group])) throw new Error(`the horizon design needs the number of people in ${group} in 2021`);
    for (const year of YEARS.slice(1)) {
      const share = shares[year]?.[group];
      if (!Number.isFinite(share)) throw new Error(`no ${year} share for ${group}`);
      if (share >= TODAY.ceilingPct && (base === 0 || share >= base * TODAY.multiple)) reasons.push({ year, group, multiple: base ? share / base : Infinity, limit: null });
      const start = shares[year - SPAN]?.[group];
      if (persons[group] < FLOOR || !(start > 0)) continue; // no twenty years behind 2031: the back-test judges it
      const limit = limits[group][startRow(start)], multiple = share / start;
      if (Math.round(multiple * 1e4) / 1e4 > limit) reasons.push({ year, group, multiple, limit });
    }
  }
  reasons.sort((a, b) => a.year - b.year);
  return { from: reasons[0]?.year ?? null, reasons };
}

/** What an area shows each year: "both", "published only", "second only" or "withheld". */
export function whatToShow(published, second, persons, limits = LIMITS) {
  const p = forecastFails(published, persons, limits), s = second ? forecastFails(second, persons, limits) : null;
  const open = (f, y) => f !== null && (f.from === null || y < f.from);
  return {
    published: p, second: s,
    years: Object.fromEntries(YEARS.slice(1).map((y) => [y, open(p, y) ? (open(s, y) ? "both" : "published only") : open(s, y) ? "second only" : "withheld"])),
  };
}
