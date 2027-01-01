/**
 * The model run for a nation other than England and Wales, as pure functions:
 * control totals, forecast and back-test. scripts/model/run_nation.mjs reads the
 * files and writes the results. The projection step is hp-core.mjs, the engine
 * England and Wales runs on, with the published ratio settings.
 */
import { asPop2011, CENSUS_DAYS, CONVERSION_METHOD, censusShift, midYear, moveCensusPair, moveCensusToBase, SEXES } from "./census-interval.mjs";
import { applyRatios, extendRatios, growthRatios, range, rescaleToNational } from "./control-totals-method.mjs";
import { applyFloor, belowFloor, FLOOR } from "./figure-floor.mjs";
import { PUBLISHED } from "./growth-variants.mjs";
import { computeRatios, newCapStats, prepareGrowth, projectArea } from "./hp-core.mjs";
import { backTestNation, censusInterval, withConvertedBase } from "./nation-config.mjs";
import { AGES } from "./nation-inputs.mjs";
import { LAST_YEAR } from "./projection-years.mjs";

const ANCHOR = 2025, SOURCE_END = 2047;
export const NATIONAL_CONTROLS = ["from-2026", "after-2047"];

/** England's rule for council totals (build_control_totals.mjs), for one nation. */
export function nationControlTotals({ projections, estimates2025, national, nationalControl = "from-2026", to = LAST_YEAR }) {
  if (!NATIONAL_CONTROLS.includes(nationalControl)) throw new Error(`--national-control: ${NATIONAL_CONTROLS.join(" or ")}, not "${nationalControl}"`);
  const years = range(ANCHOR + 1, to);
  const counts = { growthFallbackCells: 0, extensionHeldCells: 0, rescaleEmptyCells: 0 };
  const areas = {};
  for (const [code, est] of Object.entries(estimates2025)) {
    areas[code] = {};
    for (const s of SEXES) {
      const series = projections.areas[code][s];
      const { ratios, fallbacks } = growthRatios(series, ANCHOR, range(ANCHOR + 1, SOURCE_END));
      counts.growthFallbackCells += fallbacks;
      counts.extensionHeldCells += extendRatios(ratios, SOURCE_END, to);
      areas[code][s] = applyRatios(est[s], ratios, years);
      if (nationalControl === "after-2047") for (const y of range(ANCHOR + 1, SOURCE_END)) areas[code][s][y] = [...series[y]];
    }
  }
  const scaled = nationalControl === "after-2047" ? range(SOURCE_END + 1, to) : years;
  counts.rescaleEmptyCells = rescaleToNational(areas, national, scaled).emptyCells;
  for (const [code, est] of Object.entries(estimates2025)) for (const s of SEXES) areas[code][s][ANCHOR] = est[s];
  return { years: [ANCHOR, ...years], ages: AGES, areas, counts, nationalControl };
}

/** The reader projectArea() needs, over { areas[code][sex][year][age] }. */
export function controlReader(areas) {
  const sum = (row) => row.reduce((a, b) => a + b, 0);
  return {
    total: (code, year) => (areas[code]?.M?.[year] ? sum(areas[code].M[year]) + sum(areas[code].F[year]) : undefined),
    cell: (code, sex, age, year) => areas[code]?.[sex]?.[year]?.[age],
  };
}

/** Persons by council and group added up to a coarser list ("broad" or "uk"). */
export function addUp(eth, groups, level) {
  const out = {};
  for (const g of groups) out[g[level]] = (out[g[level]] ?? 0) + eth[g.code];
  return out;
}

/** Every area of a base added into one, under the nation's code. Counts only: nothing is refitted. */
export function asOneArea(areas, groups, code) {
  const one = {};
  for (const g of groups) {
    one[g] = {};
    for (const s of SEXES) {
      const row = Object.fromEntries([...AGES, "total"].map((a) => [a, 0]));
      for (const area of Object.values(areas)) for (const a of [...AGES, "total"]) row[a] += area[g][s][a];
      one[g][s] = row;
    }
  }
  return { [code]: one };
}

/** Control totals by area, sex, year and age added into one area. */
export function controlAsOneArea(areas, code) {
  const all = Object.values(areas);
  return { [code]: Object.fromEntries(SEXES.map((s) => [s, Object.fromEntries(Object.keys(all[0][s]).map((y) => [y, AGES.map((a) => all.reduce((t, x) => t + x[s][y][a], 0))]))])) };
}

/** Persons by area and broad (or UK) group in a census: what the floor is applied to. */
export const personsByGroup = (areas, groupList, level = "broad") => Object.fromEntries(Object.entries(areas).map(([c, area]) => [c, addUp(totalsOf(area, groupList), groupList, level)]));

/**
 * What a forecast gives: figures for each area and for the nation, with the floor
 * applied to each on its own census counts. The model's own groups are kept apart,
 * because they are what a later sum has to start from.
 */
export function forecastFigures({ areas, latestCensus, groupList }) {
  const counts = personsByGroup(latestCensus, groupList), out = { floor: FLOOR, belowFloor: {}, areas: {}, nation: {} };
  const add = (rows, level) => rows.reduce((t, r) => { for (const [g, v] of Object.entries(addUp(r.eth, groupList, level))) t[g] = (t[g] ?? 0) + v; return t; }, {});
  for (const [c, years] of Object.entries(areas)) {
    out.belowFloor[c] = belowFloor(counts[c]);
    out.areas[c] = Object.fromEntries(Object.entries(years).map(([y, v]) => [y, { total: v.total, broad: applyFloor(addUp(v.eth, groupList, "broad"), counts[c]) }]));
  }
  const all = Object.values(areas);
  for (const y of Object.keys(all[0])) {
    const rows = all.map((a) => a[y]);
    out.nation[y] = { total: rows.reduce((t, r) => t + r.total, 0) };
    for (const level of ["broad", "uk"]) {
      const people = Object.values(personsByGroup(latestCensus, groupList, level)).reduce((t, r) => { for (const [g, v] of Object.entries(r)) t[g] = (t[g] ?? 0) + v; return t; }, {});
      out.nation[y][level] = applyFloor(add(rows, level), people);
    }
  }
  return out;
}

const side = (doc, estimates, year) => ({ census: doc.areas, estimates, baseDate: midYear(year), censusDay: doc.censusDay });

/**
 * The two populations a forecast is fitted on, one step apart. Northern Ireland's
 * censuses are, and are used as counted. Scotland's are eleven years apart and
 * both are moved to mid-year (docs/model/UK_CENSUS_INTERVAL.md).
 */
export function forecastBase(nation, { prior, latest, estimates2011, estimates2021, groups }) {
  if (censusInterval(nation) === nation.step) return { nation, prior: prior.areas, base: latest.areas, notes: null };
  const moved = moveCensusPair({ start: side(prior, estimates2011, 2011), end: side(latest, estimates2021, 2021), groups, ages: AGES });
  return { nation: withConvertedBase(nation, { baseYear: 2021, method: CONVERSION_METHOD }), prior: moved.start, base: moved.end, notes: moved.notes };
}

const growthFor = (variant, { base, prior, codes, groupList, ccrs, nation }) => prepareGrowth({
  variant, base2021: { areas: base }, pop2011: prior, areaCodes: codes, groups: groupList.map((g) => g.code), ccrs, nation,
  broadOf: Object.fromEntries(groupList.map((g) => [g.code, g.broad])),
});

/**
 * Puts the cohorts of some groups on the ratio of everyone of the same area, sex and age:
 * all the people there in the base over all the people ten years younger in the prior
 * population. Each such cohort then gains and loses as everyone does. The ratio is the counted
 * one, with no shrinkage and no floor or ceiling, as the options were tested
 * (research/scotland_mixed_other_options.mjs). A held cohort has no gain of its own under the
 * second rule either. Births are not touched. Changes ccrs and growth, and returns what it did.
 */
export function holdToEveryone({ hold, prior, base, groups, ccrs, growth, nation, settings }) {
  const unknown = hold.filter((g) => !groups.includes(g));
  if (unknown.length) throw new Error(`cannot hold ${unknown.join(", ")}: not a group of this run (${groups.join(", ")})`);
  const { step, openAge } = nation, done = { groups: [...hold], ratios: 0, aboveCeiling: 0, belowFloor: 0, nobodyBefore: 0 };
  for (const c of Object.keys(base)) for (const s of SEXES) for (let a = 0; a <= openAge - step; a++) {
    let before = 0, after = 0;
    for (const g of groups) { before += prior[c][g][s][a]; after += base[c][g][s][a + step]; }
    const ratio = before > 0 ? after / before : 1;
    done.ratios++;
    if (!(before > 0)) done.nobodyBefore++;
    if (ratio > settings.ceiling) done.aboveCeiling++;
    if (ratio < settings.floor) done.belowFloor++;
    for (const g of hold) { const key = `${c}|${g}|${s}|${a}`; ccrs.set(key, ratio); growth?.gains?.delete(key); }
  }
  return done;
}

/**
 * variant and groupList are for the second figure and the growth study (growth-variants.mjs);
 * without them the run is the published model. hold is Scotland's treatment
 * (scotland-treatment.mjs) and is refused for any other nation; without it nothing changes.
 */
export function forecast({ nation, prior, base, groups, control, settings, variant = PUBLISHED, groupList, hold = [] }) {
  const codes = Object.keys(base), priorPop = asPop2011(prior, AGES);
  const { ccrs, cwrs, pooledDefaults } = computeRatios({ areas: base }, priorPop, codes, groups, settings, nation);
  const growth = groupList ? growthFor(variant, { base, prior: priorPop, codes, groupList, ccrs, nation }) : null;
  if (hold.length && nation.id !== "scotland") throw new Error(`only Scotland has groups held to everyone's ratio, not ${nation.name}`);
  const held = hold.length ? holdToEveryone({ hold, prior, base, groups, ccrs, growth, nation, settings }) : null;
  const capStats = newCapStats();
  const ctx = { base2021: { areas: base }, groups, ages: AGES, ccrs, cwrs, control, capMode: "age-sex", capStats, ageSex: true, nation, growth };
  return { areas: Object.fromEntries(codes.map((c) => [c, projectArea(c, ctx)])), capStats, pooledDefaults, ...(held ? { held } : {}) };
}

/** Ratios for councils when the start population is held for the whole nation only: each council takes the nation's. */
function nationalRatios({ wholeStart, base, groups, settings, nation }) {
  const whole = Object.fromEntries(groups.map((g) => [g, Object.fromEntries(SEXES.map((s) => {
    const row = Object.fromEntries(AGES.map((a) => [a, Object.values(base).reduce((t, area) => t + area[g][s][a], 0)]));
    return [s, row];
  }))]));
  const [code] = Object.keys(wholeStart);
  const { nationalCCRs, pooledDefaults } = computeRatios({ areas: { [code]: whole } }, asPop2011(wholeStart, AGES), [code], groups, settings, nation);
  const codes = Object.keys(base);
  const { cwrs } = computeRatios({ areas: base }, new Map(), codes, groups, settings, nation);
  const ccrs = new Map();
  for (const c of codes) for (const [k, v] of nationalCCRs) ccrs.set(`${c}|${k}`, v);
  return { ccrs, cwrs, pooledDefaults };
}

const r2 = (v) => Math.round(v * 100) / 100;
const totalsOf = (area, groups) => Object.fromEntries(groups.map((g) => [g.code, area[g.code].M.total + area[g.code].F.total]));
const sharesOf = (byCode, groups) => {
  const broad = addUp(byCode, groups, "broad");
  const t = Object.values(broad).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(broad).map(([g, v]) => [g, (v / t) * 100]));
};

/**
 * Persons for the scorer's report: what was counted, and the projected shares of
 * the same population. An uncapped run has another total, and holding both to the
 * population counted keeps its miss in the groups apart from its miss in the total.
 */
export function peopleFrom(predictedShares, actual) {
  const total = Object.values(actual).reduce((a, b) => a + b, 0);
  return { actual, predicted: Object.fromEntries(Object.keys(actual).map((g) => [g, (predictedShares[g] / 100) * total])) };
}

/**
 * The back-test: ratios fitted on 2001 to 2011, one step to 2021, scored on the
 * latest census. The same arithmetic as validate_out_of_sample.mjs, which
 * tests/nation-run.test.mjs holds it to on England and Wales.
 *
 * @param {object} p
 * @param {object} p.start   areas for 2001 (councils, or one whole nation)
 * @param {object} p.base    areas for 2011
 * @param {object} p.actual  areas for 2021
 * @param {object[]} p.groupList  groups.json's groups
 * @param {"age-sex"|"none"} p.capMode
 * @param {object} [p.startTotals]  2001 persons by council and group, where start is the whole nation
 * @param {object} [p.variant]  a growth variant, for the check that this path and
 *   validate_out_of_sample.mjs agree, and for the labelled comparison beside Scotland's scored run.
 *   The scored run itself never has one: a nation is scored on the published rules only.
 * @param {boolean} [p.unfitted]  every cohort ratio 1.0, with births and the cap as published. A comparison, never the scored run.
 */
export function backTest({ nation, start, wholeNation = false, startTotals, base, actual, groupList, settings, capMode, variant = PUBLISHED, unfitted = false }) {
  const bt = backTestNation(nation);
  const groups = groupList.map((g) => g.code), codes = Object.keys(base).sort();
  if (wholeNation && variant !== PUBLISHED) throw new Error("a growth variant needs the start population on councils");
  if (unfitted && variant !== PUBLISHED) throw new Error("the unfitted model has no growth variant");
  const fit = wholeNation
    ? nationalRatios({ wholeStart: start, base, groups, settings, nation: bt })
    : computeRatios({ areas: base }, asPop2011(start, AGES), codes, groups, settings, bt);
  if (unfitted) {
    for (const k of fit.ccrs.keys()) fit.ccrs.set(k, 1);
    fit.pooledDefaults = Object.fromEntries(groups.map((g) => [g, fit.ccrs.size / codes.length / groups.length])); // every cell
  }
  const mixed = groupList.filter((g) => g.broad === "mixed").map((g) => g.code);
  const mixedChildren = (areaOf) => mixed.reduce((t, g) => t + SEXES.reduce((u, s) => { for (let a = 0; a < bt.step; a++) u += areaOf[g][s][a]; return u; }, 0), 0);
  const persons = Object.fromEntries(codes.map((c) => [c, Object.fromEntries(SEXES.map((s) => [s, { 2021: AGES.map((a) => groups.reduce((t, g) => t + (actual[c][g]?.[s]?.[a] || 0), 0)) }]))]));
  const capStats = newCapStats();
  const ctx = { base2021: { areas: base }, groups, ages: AGES, ccrs: fit.ccrs, cwrs: fit.cwrs, control: capMode === "none" ? null : controlReader(persons), capMode: "age-sex", capStats, children: true, nation: bt, growth: variant === PUBLISHED ? null : growthFor(variant, { base, prior: asPop2011(start, AGES), codes, groupList, ccrs: fit.ccrs, nation: bt }) };
  const areas = codes.map((code) => {
    const out = projectArea(code, ctx)[2021];
    const predicted = sharesOf(out.eth, groupList), seen = sharesOf(totalsOf(actual[code], groupList), groupList);
    const was = wholeNation ? startTotals?.[code] : totalsOf(start[code], groupList);
    const row = { code, predicted: {}, actual: {}, error: {}, start: { share2001: was ? sharesOf(was, groupList) : null, share2011: sharesOf(totalsOf(base[code], groupList), groupList) } };
    for (const g of Object.keys(predicted)) {
      row.actual[g] = r2(seen[g]);
      row.predicted[g] = r2(predicted[g]);
      row.error[g] = r2(predicted[g] - row.actual[g]);
    }
    row.people = peopleFrom(predicted, addUp(totalsOf(actual[code], groupList), groupList, "broad"));
    row.total = { projected: out.total, counted: Object.values(totalsOf(actual[code], groupList)).reduce((a, b) => a + b, 0) };
    if (mixed.length) row.mixedChildren = { counted2011: mixedChildren(base[code]), projected2021: mixed.reduce((t, g) => t + out.children[g], 0), counted2021: mixedChildren(actual[code]) };
    return row;
  });
  return { capMode, ratioBasis: wholeNation ? "nation" : "councils", settings, pooledDefaults: fit.pooledDefaults, capStats, areas };
}

/**
 * Stops a run that cannot be right before anything is written or printed: a value that is
 * not a number, a cell with people to place and nobody modelled to carry them, or totals
 * that do not add up. It names the check and never a share, so that a stopped run shows no result.
 */
export function assertSound(runs, councils) {
  const bad = (why) => { throw new Error(`stopped, nothing written: ${why}`); };
  const numbers = (v, at) => {
    if (typeof v === "number" ? !Number.isFinite(v) : v === undefined || v === null) bad(`${at} is not a number`);
    if (typeof v === "object") for (const [k, x] of Object.entries(v)) numbers(x, `${at} ${k}`);
  };
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0), near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
  for (const [cap, versions] of Object.entries(runs)) for (const [v, run] of Object.entries(versions)) {
    const at = `${cap}, ${v}`;
    if (run.areas.length !== councils || new Set(run.areas.map((r) => r.code)).size !== councils) bad(`${at}: not ${councils} councils`);
    if (run.capStats.emptyCells) bad(`${at}: ${run.capStats.emptyCells} empty cells, with people to place and nobody modelled`);
    for (const { code, ...row } of run.areas) {
      numbers(row, `${at}: ${code}`);
      for (const k of ["predicted", "actual"]) if (Math.abs(sum(row[k]) - 100) > 0.05) bad(`${at}: the ${k} shares of ${code} do not add to 100`);
      if (!near(sum(row.people.predicted), sum(row.people.actual)) || !near(sum(row.people.actual), row.total.counted)) bad(`${at}: the people of ${code} do not add up`);
      if (run.capMode !== "none" && !near(row.total.projected, row.total.counted)) bad(`${at}: ${code} was not held to its population`);
      if (!(row.total.projected > 0)) bad(`${at}: nobody projected in ${code}`);
    }
  }
}

/**
 * Scotland's back-test populations. 2001 and 2011 are moved to mid-year as one
 * pair. The 2021 mix scored against has itself been moved, two ways. The corrected one is
 * scored; the plain one is worked out beside it. notes says what each move did: which ages
 * were followed by age and which cells took the mix of the ages around them.
 */
export function scotlandBackTestBase({ c2001, c2011, c2022, estimates2001, estimates2011, estimates2021, groups }) {
  const fit = moveCensusPair({ start: side(c2001, estimates2001, 2001), end: side(c2011, estimates2011, 2011), groups, ages: AGES });
  const line = moveCensusPair({ start: side(c2011, estimates2011, 2011), end: side(c2022, estimates2021, 2021), groups, ages: AGES });
  const plain = moveCensusToBase({ census: c2022.areas, estimates: estimates2021, groups, ages: AGES, shift: censusShift(midYear(2021), CENSUS_DAYS.S[2022]) });
  return { start: fit.start, base: fit.end, actual: { corrected: line.end, plain: plain.areas }, notes: { "2001 and 2011": fit.notes, "2011 and 2022, corrected": line.notes, "2022, plain": { borrowed: plain.borrowed, arrivalsAboveCount: plain.arrivalsAboveCount } } };
}
