/**
 * Which projected years may be shown: docs/model/UK_HORIZON_RULE.md, proposed and
 * not approved. Nothing here withholds anything. run_nation.mjs --horizon-check
 * prints what the rule would withhold, and no other run calls it.
 *
 * The limits are frozen at model v8.1. tests/horizon-rule.test.mjs works them out
 * again from src/data/live/ethnic-projections.json.
 */
import { FLOOR } from "./figure-floor.mjs";

export const HORIZON_RULE = "docs/model/UK_HORIZON_RULE.md";
export const BASE_YEAR = 2021;
/** The one step a back-test covers. It is judged by the back-test, not by this rule. */
export const TESTED_YEAR = 2031;
export const LATER_YEARS = Object.freeze([2041, 2051, 2061]);

/** The largest share, as a multiple of the 2021 share, among the councils the site shows. */
export const LIMITS = Object.freeze({
  white_other: Object.freeze({ 2041: 2.03, 2051: 3.16, 2061: 5.12 }),
  asian: Object.freeze({ 2041: 1.96, 2051: 2.56, 2061: 2.82 }),
  black: Object.freeze({ 2041: 2.52, 2051: 3.76, 2061: 5.31 }),
  mixed: Object.freeze({ 2041: 2.5, 2051: 4.22, 2061: 7.32 }),
  other: Object.freeze({ 2041: 3.69, 2051: 6.62, 2061: 10.92 }),
});

/** The site's rule today, in src/lib/projection-plausibility.ts. The test fails if the two differ. */
export const TODAY = Object.freeze({ ceilingPct: 25, multiple: 3 });

/**
 * @param {Record<string, Record<string, number>>} shares  per cent by year and group, 2021 included, two decimals as published
 * @param {Record<string, number>} persons  persons by group in the base year; a group under the floor has no figure and is not tested
 * @returns {{ from: number|null, reasons: { year: number, group: string, multiple: number, limit: number|null, rule: "today"|"limit" }[] }}
 *   the first year withheld (every later one goes with it) and everything that tripped
 */
export function horizonFor(shares, persons) {
  const beyond = Object.keys(shares).map(Number).filter((y) => y > LATER_YEARS.at(-1));
  if (beyond.length) throw new Error(`the horizon rule has no limit for ${beyond.join(", ")}`);
  const reasons = [];
  for (const [group, limits] of Object.entries(LIMITS)) {
    const start = shares[BASE_YEAR]?.[group];
    if (start === undefined) continue; // not a group of this nation, or under the floor
    if (!Number.isFinite(persons?.[group])) throw new Error(`the horizon rule needs the number of people in ${group} in ${BASE_YEAR}`);
    for (const year of [TESTED_YEAR, ...LATER_YEARS]) {
      const share = shares[year]?.[group];
      if (!Number.isFinite(share)) throw new Error(`no ${year} share for ${group}`);
      const multiple = start > 0 ? share / start : share > 0 ? Infinity : 1;
      // Today's rule reads every group, whatever its size, and every year.
      if (share >= TODAY.ceilingPct && (start === 0 || share >= start * TODAY.multiple)) reasons.push({ year, group, multiple, limit: null, rule: "today" });
      if (persons[group] >= FLOOR && multiple > limits[year]) reasons.push({ year, group, multiple, limit: limits[year], rule: "limit" });
    }
  }
  reasons.sort((a, b) => a.year - b.year);
  return { from: reasons[0]?.year ?? null, reasons };
}

const NOT_TESTED = new Set(["white", "white_british", "all_other"]);
const r2 = (v) => Math.round(v * 100) / 100;

/** The rule over a forecast file of run_nation.mjs: each area, and the nation on its own shares. */
export function horizonOfForecast(doc) {
  const one = (years) => {
    const shares = Object.fromEntries(Object.entries(years).map(([y, v]) => [y, Object.fromEntries(Object.entries(v.broad).filter(([g]) => !NOT_TESTED.has(g)).map(([g, n]) => [g, r2((100 * n) / v.total)]))]));
    // The floor has been applied: a group that is still here has a figure, so it is tested.
    return horizonFor(shares, Object.fromEntries(Object.keys(shares[BASE_YEAR]).map((g) => [g, FLOOR])));
  };
  const areas = Object.fromEntries(Object.entries(doc.areas).map(([c, years]) => [c, one(years)]));
  return { areas, nation: one(doc.nation) };
}

/** What the rule would withhold, in words. */
export function reportHorizon({ areas, nation }, name) {
  const why = (h) => h.reasons.map((r) => `${r.year} ${r.group.replace("_", " ")} ${r.multiple.toFixed(2)} times its ${BASE_YEAR} share${r.rule === "limit" ? `, limit ${r.limit.toFixed(2)}` : `, and ${TODAY.ceilingPct} per cent or more (the site's rule today)`}`);
  const says = (h) => (h.from ? `${h.from} and every later year withheld` : "nothing withheld");
  const codes = Object.keys(areas), hit = codes.filter((c) => areas[c].from);
  const lines = [`${name}: what ${HORIZON_RULE} would withhold`, "Dry run of a proposed rule. Nothing is withheld and no file is written.", "", `${name} as a whole: ${says(nation)}`, ...why(nation).map((w) => `  ${w}`)];
  if (codes.length > 1) {
    lines.push("", `Councils: ${hit.length} of ${codes.length} lose a year`);
    for (const y of [TESTED_YEAR, ...LATER_YEARS]) lines.push(`  ${y}: ${codes.filter((c) => areas[c].from && areas[c].from <= y).length} withheld`);
    for (const c of hit) lines.push(`  ${c}: ${says(areas[c])}`, ...why(areas[c]).map((w) => `    ${w}`));
  }
  lines.push("", `${TESTED_YEAR} is held to the site's rule today and to the back-test, not to the limits.`);
  return lines.join("\n");
}
