#!/usr/bin/env node
/**
 * What can be tested about the ways of treating Mixed and Other in Scotland WITHOUT using
 * Scotland's 2011 to 2022 decade again. For docs/model/SCOTLAND_FORECAST_PROPOSAL.md.
 * Working figures, not for publication. Writes nothing.
 *
 *   node scripts/model/research/scotland_mixed_other_options.mjs --ni <folder with Northern Ireland's national census files>
 *
 * A. England and Wales, 318 councils: ratios fitted on 2001 to 2011, one step to 2021,
 *    capped by age and sex, as the published back-test. Then the same with only the Mixed
 *    and Other cohort ratios changed. Births, the other groups and the settings stay.
 * B. Scotland's EARLIER decade, 2001 to 2011, cohorts only (ages 10 and over in 2011).
 *    No births, no cap, nothing after 2011. The 2022 census is not read for this part.
 * C. The Mixed cohort ratio from 2011 to 2021 in England and Wales and in Northern Ireland,
 *    beside Scotland's (scotland_mixed_other_cohorts.mjs, table 5).
 *
 * D. The weight of Scotland's Mixed and Other in the United Kingdom, from census counts.
 *
 * --part a, b, c or d runs one part, so that they can be run side by side.
 *
 * The rules compared, for Mixed and Other cohorts only:
 *   fitted     the published rule
 *   everyone   the council's ratio for all people of that sex and age, so that each
 *              cohort keeps its make-up and gains and losses are those of everyone
 *   one        a ratio of 1: nobody dies, arrives or leaves
 *   Mixed only the "everyone" rule for Mixed alone, Other fitted
 *   second     the second figure (GM), then the same with Mixed on the "everyone" rule
 *   E&W        (B only) the England and Wales ratio for 2001 to 2011, by sex and age
 *
 * It never imports the nation runner's Scottish path and never makes a Scottish figure for
 * a year after the 2011 census. Needs the held England and Wales inputs (tests/held-census.mjs).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { load, groupList as EW_GROUPS } from "../../../tests/held-census.mjs";
import { asPop2011, midYear, moveCensusPair } from "../lib/census-interval.mjs";
import { computeRatios, newCapStats, prepareGrowth, projectArea } from "../lib/hp-core.mjs";
import { backTestNation, ENGLAND_AND_WALES } from "../lib/nation-config.mjs";
import { VARIANTS } from "../lib/growth-variants.mjs";
import { AGES } from "../lib/nation-inputs.mjs";
import { controlReader } from "../lib/nation-run.mjs";
import { buildCensus, readInputs } from "../build_scotland_base.mjs";
import { BACKTEST_GROUPS } from "../lib/scotland-base.mjs";

const SEXES = ["M", "F"], SETTINGS = { useShrinkage: true, shrinkK: 25, ceiling: 1.65, floor: 0.05 };
const sum = (a) => a.reduce((x, y) => x + y, 0), mean = (a) => sum(a) / a.length;
const row = (...c) => console.log(`| ${c.join(" | ")} |`), head = (...c) => { row(...c); row(...c.map(() => "---")); };
const f = (n) => Math.round(n).toLocaleString("en-GB"), n2 = (v) => v.toFixed(2), n3 = (v) => v.toFixed(3);
const ofBroad = (list, b) => list.filter((g) => g.broad === b).map((g) => g.code);
const people = (area, gs, s, lo, hi) => sum(gs.map((g) => { let t = 0; for (let a = lo; a <= hi; a++) t += area[g][s][a]; return t; }));

const only = process.argv.includes("--part") ? process.argv[process.argv.indexOf("--part") + 1] : null, wants = (p) => !only || only === p;

// --- A ----------------------------------------------------------------------------------
const { oos, start, base, actual } = only === "d" ? { oos: null, start: {}, base: {}, actual: {} } : load();
const codes = Object.keys(base), groups = EW_GROUPS.map((g) => g.code), BROAD = ["white_british", "white_other", "asian", "black", "mixed", "other"];
const nation = backTestNation({ ...ENGLAND_AND_WALES, roundCells: false, zeroBirthRatioIsMissing: false });
const prior = asPop2011(start, AGES);
const fitted = wants("a") ? computeRatios({ areas: base }, prior, codes, groups, SETTINGS, nation) : null;
const counted = Object.fromEntries(codes.map((c) => [c, Object.fromEntries(SEXES.map((s) => [s, { 2021: AGES.map((a) => sum(groups.map((g) => actual[c][g][s][a]))) }]))]));
const shares = (eth) => { const t = sum(Object.values(eth)); return Object.fromEntries(BROAD.map((b) => [b, (sum(ofBroad(EW_GROUPS, b).map((g) => eth[g])) / t) * 100])); };
const everyoneRatio = (c, s, a) => { const w = sum(groups.map((g) => start[c][g][s][a])), v = sum(groups.map((g) => base[c][g][s][a + 10])); return w > 0 ? v / w : 1; };
const MIXED = ofBroad(EW_GROUPS, "mixed"), OTHER = ofBroad(EW_GROUPS, "other");
/** held: groups whose cohorts are changed; to: "one" or "everyone"; second: on the second figure's rule. */
function run({ held = [], to = "everyone", second = false }) {
  const ccrs = new Map(fitted.ccrs);
  const growth = second ? prepareGrowth({ variant: VARIANTS.GM, base2021: { areas: base }, pop2011: prior, areaCodes: codes, groups, ccrs, nation, broadOf: Object.fromEntries(EW_GROUPS.map((g) => [g.code, g.broad])) }) : null;
  for (const c of codes) for (const s of SEXES) for (let a = 0; a <= 80; a++) {
    if (!held.length) continue;
    const r = to === "one" ? 1 : everyoneRatio(c, s, a);
    for (const g of held) { ccrs.set(`${c}|${g}|${s}|${a}`, r); growth?.gains.delete(`${c}|${g}|${s}|${a}`); }
  }
  const ctx = { base2021: { areas: base }, groups, ages: AGES, ccrs, cwrs: fitted.cwrs, control: controlReader(counted), capMode: "age-sex", capStats: newCapStats(), nation, growth };
  return Object.fromEntries(codes.map((c) => {
    const eth = projectArea(c, ctx)[2021].eth, seen = Object.fromEntries(groups.map((g) => [g, actual[c][g].M.total + actual[c][g].F.total]));
    const p = shares(eth), q = shares(seen), t = sum(Object.values(seen));
    return [c, Object.fromEntries(BROAD.map((b) => [b, { err: p[b] - q[b], still: Math.abs(shares(Object.fromEntries(groups.map((g) => [g, base[c][g].M.total + base[c][g].F.total])))[b] - q[b]), projected: (p[b] / 100) * t, counted: (q[b] / 100) * t }]))];
  }));
}
if (wants("a")) {
const London = (c) => c.startsWith("E09");
console.log("\nA. England and Wales, 2001 and 2011 to 2021: average miss in points, average lean, and the total in people against Census 2021\n");
const runs = {
  fitted: run({}), "everyone, both": run({ held: [...MIXED, ...OTHER] }), "one, both": run({ held: [...MIXED, ...OTHER], to: "one" }), "everyone, Mixed only": run({ held: MIXED }),
  "second figure": run({ second: true }), "second figure, Mixed on everyone": run({ held: MIXED, second: true }),
};
const gap = Math.max(...oos.areas.flatMap((r) => BROAD.map((b) => Math.abs(r.error[b] - runs.fitted[r.code][b].err))));
if (gap > 0.0101) throw new Error(`the fitted rule is not the published back-test: ${gap}`);
for (const [name, keep] of [["All 318", () => true], ["Outside London, 285", (c) => !London(c)]]) {
  head(name, "Rule for Mixed and Other cohorts", ...["White British", "White Other", "Asian", "Black", "Mixed", "Other"], "Mixed lean", "Other lean", "Mixed, people", "Other, people");
  const cs = codes.filter(keep);
  for (const [r, by] of Object.entries(runs)) {
    const tot = (b) => { const p = sum(cs.map((c) => by[c][b].projected)), q = sum(cs.map((c) => by[c][b].counted)); return `${(100 * (p - q) / q).toFixed(1)}%`; };
    row("", r, ...BROAD.map((b) => n3(mean(cs.map((c) => Math.abs(by[c][b].err))))), n2(mean(cs.map((c) => by[c].mixed.err))), n2(mean(cs.map((c) => by[c].other.err))), tot("mixed"), tot("other"));
  }
  row("", "no change", ...BROAD.map((b) => n3(mean(cs.map((c) => runs.fitted[c][b].still)))), "", "", "", "");
  console.log();
}
console.log(`(The fitted rule equals the published back-test in all 318 councils, to ${gap.toFixed(4)} points.)`);
{
  // As sets the size of Scotland: how often each rule would beat the fitted one on Mixed and on Other.
  let seed = 1; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pool = codes.filter((c) => !London(c)), wins = { mixed: 0, other: 0 }, N = 5000;
  for (let i = 0; i < N; i++) {
    const p = [...pool]; for (let k = 0; k < 32; k++) { const j = k + Math.floor(rnd() * (p.length - k)); [p[k], p[j]] = [p[j], p[k]]; }
    for (const b of ["mixed", "other"]) if (sum(p.slice(0, 32).map((c) => Math.abs(runs["everyone, both"][c][b].err) - Math.abs(runs.fitted[c][b].err))) < 0) wins[b]++;
  }
  console.log(`Of ${N} random sets of 32 councils outside London, "everyone" misses less than "fitted" in ${(100 * wins.mixed / N).toFixed(2)}% for Mixed and ${(100 * wins.other / N).toFixed(2)}% for Other.`);
}
}

if (wants("b")) {
// --- B ----------------------------------------------------------------------------------
const { d } = readInputs();
const S = Object.fromEntries([2001, 2011].map((y) => [y, buildCensus(d, y).areasFor(BACKTEST_GROUPS).areas])), SG = BACKTEST_GROUPS.map((g) => g.code), SC = Object.keys(S[2001]);
const uk = JSON.parse(readFileSync("src/data/live/age-pyramids-uk.json", "utf8")), at = uk.years.indexOf(2011);
const est = { 2001: Object.fromEntries(SC.map((c) => { const r = d.estimates[2001].get(c); return [c, { M: r.M[2001], F: r.F[2001] }]; })), 2011: Object.fromEntries(SC.map((c) => [c, { M: uk.areas[c].M[at], F: uk.areas[c].F[at] }])) };
const pair = moveCensusPair({ start: { census: S[2001], estimates: est[2001], baseDate: midYear(2001), censusDay: "2001-04-29" }, end: { census: S[2011], estimates: est[2011], baseDate: midYear(2011), censusDay: "2011-03-27" }, groups: SG, ages: AGES });
const pooledEW = (gs, s, a) => sum(codes.map((c) => people(base[c], gs, s, a + 10, a + 10))) / sum(codes.map((c) => people(start[c], gs, s, a, a)));
console.log("\nB. Scotland, 2001 to 2011, people aged 10 and over in mid-2011 (ages fitted, not counted)\n");
head("Group", "Rule", "Expected", "In the 2011 base", "Difference", "Councils' misses added up", "Councils too low");
for (const b of ["mixed", "other"]) {
  const gs = ofBroad(BACKTEST_GROUPS, b), ew = ofBroad(EW_GROUPS, b);
  const seen = Object.fromEntries(SC.map((c) => [c, sum(SEXES.map((s) => people(pair.end[c], gs, s, 10, 90)))]));
  const rules = {
    everyone: (c, s, a) => people(pair.end[c], SG, s, a + 10, a + 10) / people(pair.start[c], SG, s, a, a),
    one: () => 1,
    "E&W": (c, s, a) => pooledEW(ew, s, a),
  };
  for (const [name, r] of Object.entries(rules)) {
    // Ages 81 to 89 are left out of the step, as in the model; the ratio from 80 is 90 and over against 80.
    const got = Object.fromEntries(SC.map((c) => [c, sum(SEXES.flatMap((s) => Array.from({ length: 80 }, (_, a) => people(pair.start[c], gs, s, a, a) * r(c, s, a))))]));
    const seen89 = Object.fromEntries(SC.map((c) => [c, sum(SEXES.map((s) => people(pair.end[c], gs, s, 10, 89)))]));
    const p = sum(Object.values(got)), q = sum(Object.values(seen89));
    row(b, name, f(p), f(q), `${(100 * (p - q) / q).toFixed(0)}%`, f(sum(SC.map((c) => Math.abs(got[c] - seen89[c])))), SC.filter((c) => got[c] < seen89[c]).length);
  }
}

}
if (wants("c")) {
// --- C ----------------------------------------------------------------------------------
console.log("\nC. The same cohort ten years on, 2011 to 2021, by age in 2011 (England and Wales: 2011 ages split from bands, 2021 counted; Northern Ireland: fitted)\n");
const BANDS = [[0, 9], [10, 19], [20, 29], [30, 39], [40, 54], [55, 90], [0, 90]];
head("Nation", "Group", "Decade", ...BANDS.map(([l, h]) => (h === 90 && l === 0 ? "All" : `${l} to ${h}`)));
const line = (name, b, dec, A, B, list) => { const gs = ofBroad(list, b); row(name, b, dec, ...BANDS.map(([l, h]) => { const t = (X, lo, hi) => sum(Object.values(X).map((x) => sum(SEXES.map((s) => people(x, gs, s, lo, hi))))); return n2(t(B, l + 10, Math.min(90, h + 10)) / t(A, l, h)); })); };
for (const b of ["mixed", "other"]) { line("England and Wales", b, "2001 to 2011", start, base, EW_GROUPS); line("England and Wales", b, "2011 to 2021", base, actual, EW_GROUPS); }
const i = process.argv.indexOf("--ni");
if (i > 0) {
  const N = Object.fromEntries([2001, 2011, 2021].map((y) => [y, JSON.parse(readFileSync(path.join(process.argv[i + 1], `census_${y}.json`), "utf8")).areas]));
  const list = JSON.parse(readFileSync(path.join(process.argv[i + 1], "groups.json"), "utf8")).groups;
  for (const b of ["mixed", "other", "asian", "black"]) { line("Northern Ireland", b, "2001 to 2011", N[2001], N[2011], list); line("Northern Ireland", b, "2011 to 2021", N[2011], N[2021], list); }
  for (const b of ["mixed", "other"]) row("Northern Ireland", b, "people, 2001, 2011, 2021", ...[2001, 2011, 2021].map((y) => f(sum(Object.values(N[y]).map((x) => sum(SEXES.map((s) => people(x, ofBroad(list, b), s, 0, 90))))))), "", "", "", "");
}
}
if (wants("d")) {
  const ew = Object.values(JSON.parse(readFileSync("src/data/live/ethnic-projections.json", "utf8")).areas), nrs = JSON.parse(readFileSync("docs/model/scotland-base-record.json", "utf8")).personsByPrintedCategory[2022];
  const pick = (re) => sum(Object.entries(nrs).filter(([k]) => re.test(k)).map(([, v]) => v));
  const NI = { mixed: 14386, other: 6919 }; // NISRA, Census 2021, table DT-0035, as in docs/model/NI_FORECAST_REVIEW.md
  console.log("\nD. People at the latest census (England and Wales and Northern Ireland 2021, Scotland 2022)\n");
  head("Group", "England and Wales", "Scotland", "Northern Ireland", "Added up", "Scotland, per cent");
  for (const [b, re] of [["mixed", /^Mixed/], ["other", /^Other ethnic groups/]]) { const e = sum(ew.map((x) => x.current.groups_absolute[b])), sc = pick(re), t = e + sc + NI[b]; row(b, f(e), f(sc), f(NI[b]), f(t), n2((100 * sc) / t)); }
}
