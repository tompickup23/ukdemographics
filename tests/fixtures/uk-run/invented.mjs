// INVENTED VALUES, NOT A PROJECTION. A made-up United Kingdom in the shapes a UK run leaves
// behind, so that assembly and the publish checks can be tested with 32 councils standing in
// for Scotland. Every number comes from the seeded generator below. The council codes and
// names are the registry's, and nothing here was read from a model run, a census or ONS.
import { readFileSync } from "node:fs";
import { annualChangeFor } from "../../../scripts/model/annual_change.mjs";
import { annotateData } from "../../../scripts/model/annotate_withheld_years.mjs";
import { assemble, ENGLAND, NI, SCOTLAND, sharesOf, SIX, WALES } from "../../../scripts/model/build_uk_projections.mjs";
import { ENGLAND_AND_WALES_SCHEME } from "../../../scripts/model/lib/group-schemes.mjs";
import { FURTHER } from "../../../scripts/model/lib/further-year.mjs";
import { LIMITS, LIMITS_THROUGH, STARTS, TODAY } from "../../../scripts/model/lib/horizon-design.mjs";
import { groupsFile as niGroups } from "../../../scripts/model/lib/ni-base.mjs";
import { FORECAST_GROUPS, groupsFile } from "../../../scripts/model/lib/scotland-base.mjs";
import { LAST_YEAR, projectionYears } from "../../../scripts/model/lib/projection-years.mjs";
import { SCORED } from "../../../scripts/model/lib/uk-steps.mjs";

export const registry = JSON.parse(readFileSync("src/data/lookups/area-registry.json", "utf8"));
export const aliases = JSON.parse(readFileSync("src/data/lookups/area-code-aliases.json", "utf8")).aliases;
export const clone = (x) => structuredClone(x);

function rng(seed) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** People by the run's own groups for 2021 to 2061. `grow` is a decade's growth by broad group. */
function forecast(groupList, start, grow, decimals, YEARS) {
  const years = {};
  for (const [i, y] of ["2021", ...YEARS].entries()) {
    const eth = Object.fromEntries(groupList.map((g) => { const v = start[g.code] * grow(g.broad) ** i; return [g.code, decimals ? v : Math.round(v)]; }));
    years[y] = { total: Object.values(eth).reduce((a, b) => a + b, 0), eth };
  }
  return years;
}
const start = (groupList, total, mix) => { const n = {}; for (const g of groupList) n[g.broad] = (n[g.broad] ?? 0) + 1; return Object.fromEntries(groupList.map((g) => [g.code, Math.round((total * mix[g.broad]) / 100 / n[g.broad])])); };
const controlOf = (years) => Object.fromEntries(["M", "F"].map((s) => [s, Object.fromEntries(Object.keys(years).filter((y) => y !== "2021").map((y) => [y, [years[y].total / 2]]))]));
const slow = () => 1.05;

/**
 * @param {object} opts
 * @param {string[]|null} [opts.noFigure]  groups given no figure in Scotland by decision; null leaves Scotland out
 * @param {number} [opts.to]             the last projected year; the approved limits are then lent to it, in the test only
 * @param {string[]} [opts.bothStopped]    Scottish councils whose two figures are both stopped from 2041
 * @param {boolean} [opts.further]         the step past the last year for three totals, with one English council that has neither figure in it
 */
export function inventedUk({ noFigure = [], bothStopped = [], to = LAST_YEAR, through = Math.max(to, LIMITS_THROUGH), further = to === LAST_YEAR } = {}) {
  const YEARS = projectionYears(to).map(String);
  const r = rng(20261231), ew = ENGLAND_AND_WALES_SCHEME.categories, ewRuns = { published: { areas: {} }, second: { areas: {} }, controls: { areas: {} } }, areas = {};
  const codes = Object.values(registry.councils).filter((c) => /^[EW]/.test(c.code));
  for (const [n, c] of codes.entries()) {
    const site = aliases[c.code] ?? c.code, other = 0.5 + 2 * r(), mixed = 1 + 2 * r(), mix = { white_british: 100 - 8 - other - mixed, white_other: 3, asian: 3, black: 2, mixed, other };
    const from = start(ew, 60000 + Math.round(200000 * r()), mix);
    const fast = n === 0 ? (g) => (g === "mixed" ? 2.6 : 1.02) : n === 1 ? (g) => (g === "other" ? 3 : 1.02) : further && n === 2 ? (g) => (g === "asian" ? 1.7 : 1.02) : slow; // two councils stop, and a third in the further year only
    // One council is filed under its other code in the raw runs, as Barnsley and Sheffield are.
    const raw = c.code, published = (ewRuns.published.areas[raw] = forecast(ew, from, fast, false, YEARS)), second = (ewRuns.second.areas[raw] = forecast(ew, from, further && n === 2 ? (g) => (g === "asian" ? 1.69 : 1.02) : (g) => (g === "white_british" ? 1 : 1.04), false, YEARS));
    for (const y of YEARS) { second[y].total = published[y].total; }
    ewRuns.controls.areas[raw] = controlOf(published);
    const people = Object.fromEntries(SIX.map((g) => [g, ew.filter((x) => x.broad === g).reduce((t, x) => t + from[x.code], 0)])), before = Object.fromEntries(SIX.map((g) => [g, Math.round(people[g] * (g === "white_british" ? 1.02 : 0.8))]));
    const area = {
      areaName: c.name, baseline: { year: 2011, groups: sharesOf(before), groups_absolute: before }, current: { year: 2021, total_population: Object.values(people).reduce((a, b) => a + b, 0), groups: sharesOf(people), groups_absolute: people },
      annualChangePp: Object.fromEntries(SIX.map((g) => [g, 0])),
      projections: Object.fromEntries(YEARS.map((y) => [y, sharesOf(Object.fromEntries(SIX.map((g) => [g, ew.filter((x) => x.broad === g).reduce((t, x) => t + published[y].eth[x.code], 0)])))])),
      headlineStat: "invented", thresholds: { invented: true }, projections_detail: { invented: true }, ranges: { stratum: "rest", level: 80, years: { 2031: {}, 2041: {} } },
    };
    area.annualChangePp = annualChangeFor(area);
    areas[site] = area;
  }
  const candidate = { source: "invented", methodology: "invented 19 ethnic groups", lastUpdated: "2026-12-31", modelVersion: "8.2", knownLimitations: [], areas };
  const live = { ...clone(annotateData(candidate, null, { through }).data), modelVersion: "8.1" };

  const nation = (groupList, list, extra) => {
    const run = (areasOf) => ({ groups: groupList, workings: { areas: areasOf }, belowFloor: {}, nationalControl: "from-2026", ...clone(extra) });
    const out = { published: run({}), second: run({}), controls: { areas: {} } }, counts = {};
    for (const { code, total, mix, grow = slow, growSecond = () => 1.04 } of list) {
      const from = start(groupList, total, mix), p = forecast(groupList, from, grow, true, YEARS), s = forecast(groupList, from, growSecond, true, YEARS), broad = {};
      out.published.workings.areas[code] = p; out.second.workings.areas[code] = s; out.controls.areas[code] = controlOf(p);
      for (const g of groupList) broad[g.broad] = (broad[g.broad] ?? 0) + from[g.code];
      counts[code] = from;
      for (const d of [out.published, out.second]) d.belowFloor[code] = Object.keys(broad).filter((g) => broad[g] < 1000).sort();
    }
    return { out, counts };
  };
  /** The census as printed: the run's groups split back over the categories they hold. */
  const printed = (groupList, year, counts) => {
    const labels = groupList.flatMap((g) => g.from[year]);
    return { year, source: "INVENTED", table: "none", labels, areas: Object.fromEntries(Object.entries(counts).map(([c, byCode]) => { const list = groupList.flatMap((g) => g.from[year].map((_, i) => (i === 0 ? byCode[g.code] : 0))); return [c, { counts: list, total: list.reduce((a, b) => a + b, 0) }]; })) };
  };

  const niList = niGroups([2011, 2021]).groups;
  const ni = nation(niList, [{ code: NI, total: 1900000, mix: { white: 96, asian: 1.6, black: 0.8, mixed: 1, other: 0.6 }, grow: (g) => (g === "mixed" ? 2.1 : 1.03) }], {});
  const treatment = { id: "invented", noFigure: noFigure ?? [] }, scotList = groupsFile(FORECAST_GROUPS, [2011, 2022]).groups;
  const scots = Object.values(registry.councils).filter((c) => c.country === SCOTLAND).map((c, i) => {
    // The first three: every group large, one group alone under the floor, most groups under it.
    const total = i === 2 ? 20000 : 150000 + 5000 * i, mix = i === 1 ? { white_british: 90, white_other: 4, asian: 3, black: 1, mixed: 1.5, other: 0.5 } : { white_british: 87, white_other: 5, asian: 4, black: 1, mixed: 1.8, other: 1.2 };
    const fast = (g) => (g === "mixed" ? 2.6 : 1.02), both = bothStopped.includes(c.code);
    return { code: c.code, total, mix, ...(both || i === 0 ? { grow: fast } : {}), ...(both ? { growSecond: fast } : {}) };
  });
  const scot = nation(scotList, scots, { treatment, proposal: { path: "invented", sha256: "invented" } });

  const national = { years: Array.from({ length: to - 2023 }, (_, i) => 2024 + i), nations: {} };
  const of = (run, keep = () => true) => Object.fromEntries(YEARS.map((y) => [y, Object.entries(run.controls.areas).filter(([c]) => keep(c)).reduce((t, [, a]) => t + a.M[y][0] + a.F[y][0], 0)]));
  for (const [name, people] of Object.entries({ England: of(ewRuns, (c) => c[0] === "E"), Wales: of(ewRuns, (c) => c[0] === "W"), Scotland: of(scot.out), "Northern Ireland": of(ni.out) })) {
    national.nations[name] = Object.fromEntries(["M", "F"].map((s) => [s, Object.fromEntries(national.years.map((y) => [y, [(people[y] ?? people["2031"]) / 2]]))]));
  }
  /** The same people with one more step, in files of their own, as the run leaves them. */
  let longer = null;
  if (further) {
    const y = String(FURTHER.year), stretch = (run) => ({ areas: Object.fromEntries(Object.entries(run.areas).map(([c, a]) => { const eth = Object.fromEntries(Object.entries(a[2061].eth).map(([g, v]) => [g, Math.round((v * v) / (a[2051].eth[g] || 1))])); return [c, { ...clone(a), [y]: { total: Object.values(eth).reduce((t, v) => t + v, 0), eth } }]; })) });
    longer = { published: stretch(ewRuns.published), second: stretch(ewRuns.second), national: clone(national) };
    const control = clone(ewRuns.controls), nationOf = (c) => (c[0] === "E" ? "England" : "Wales");
    for (let k = to + 1; k <= FURTHER.year; k++) { longer.national.years.push(k); for (const n of Object.values(longer.national.nations)) for (const s of ["M", "F"]) n[s][k] = n[s][to].map((v) => v * 1.05); }
    for (const [c, a] of Object.entries(control.areas)) for (const s of ["M", "F"]) a[s][y] = a[s][to].map((v, i) => v * (longer.national.nations[nationOf(c)][s][y][i] / national.nations[nationOf(c)][s][to][i]));
    longer.controls = control;
  }
  const outcome = (result, id) => ({ status: "central-only", backTest: { result, record: "invented", recordSha256: id ? SCORED[id].sha256 : "invented", note: "invented" }, areasTested: 1 });
  const census = { [NI]: printed(niList, 2021, ni.counts), [SCOTLAND]: printed(scotList, 2022, scot.counts) };
  const parts = {
    to, through, further: longer, candidate, englandWales: ewRuns, scotland: noFigure === null ? null : scot.out, northernIreland: ni.out, national, census, registry, aliases,
    outcomes: { [ENGLAND]: outcome("benchmark"), [WALES]: outcome("benchmark"), [SCOTLAND]: outcome("pass-without-ranges", "scotland"), [NI]: outcome("pass", "northern-ireland") },
  };
  return { parts, live, limits: { ...TODAY, startingSharePct: STARTS, byGroup: LIMITS, through }, years: projectionYears(to), build: () => assemble(parts), scottish: scots.map((s) => s.code) };
}
