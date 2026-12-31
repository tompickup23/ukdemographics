#!/usr/bin/env node
/**
 * Research for docs/model/UK_HORIZON_AMENDMENT_2071.md: the two growth rules of
 * docs/model/UK_HORIZON_DESIGN.md carried past 2061 for England and Wales. A proposal,
 * not approved. Working figures, not for publication.
 *
 *   node scripts/model/research/horizon-past-2061.mjs --control <none.json> --control-wales <npp-level.json>
 *       --base <base_single_year_2021_v81.json> --schools <school-validation.json> --held <growth-study folder>
 *
 * The two control files are build_control_totals.mjs --to 2081 --skip-3596, with
 * --wales-control none and npp-level, written to a scratch folder.
 *
 * It prints and writes nothing. It imports the engine and changes no setting: only the
 * list of projection years is longer. It stops unless its 2031 to 2061 equal the held
 * runs of both rules in every council and group. It never reads Scotland or Northern
 * Ireland and makes no back-test: section 9 reads errors already scored.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { loadBase2011 } from "../lib/census-2011-base.mjs";
import { aggregateSuccessors, extendRatios, growthRatios, range } from "../lib/control-totals-method.mjs";
import { loadControlTotals } from "../lib/control-totals.mjs";
import { listZip, readNppPopulation, readSnppSexCsv, readWelshProjections, unzipMember } from "../lib/control-totals-sources.mjs";
import { FLOOR } from "../lib/figure-floor.mjs";
import { successors2011, successors2023 } from "../lib/geography.mjs";
import { VARIANTS } from "../lib/growth-variants.mjs";
import { FIVE, forecastFails, LIMITS, SPAN, STARTS, TODAY } from "../lib/horizon-design.mjs";
import { applyBrexitDamp, applySchoolCalibration, CALIBRATION_GROUPS, computeRatios, newCapStats, prepareGrowth, projectArea, ratioSettings, SEXES } from "../lib/hp-core.mjs";
import { ENGLAND_AND_WALES } from "../lib/nation-config.mjs";

const flag = (n) => { const i = process.argv.indexOf(`--${n}`); if (i < 0) throw new Error(`--${n} is needed`); return process.argv[i + 1]; };
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const YEARS = [2021, 2031, 2041, 2051, 2061, 2071, 2081], LATER = YEARS.slice(1), NEW = [2071, 2081];
const SIX = ["white_british", ...FIVE], r2 = (x) => Math.round(x * 100) / 100, f2 = (x) => x.toFixed(2);
const add = (a) => a.reduce((x, y) => x + y, 0), med = (a, p = 0.5) => [...a].sort((x, y) => x - y)[Math.max(0, Math.ceil(p * a.length) - 1)];
const table = (title, head, rows) => console.log(["", `### ${title}`, "", `| ${head.join(" | ")} |`, `|${"---|".repeat(head.length)}`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n"));

// ------------------------------------------------------------------ inputs
const base = read(flag("base")), groups = base.ethnicGroups, schools = read(flag("schools"));
const live = read("src/data/live/ethnic-projections.json").areas, alias = read("src/data/lookups/area-code-aliases.json").aliases;
const name = (c) => live[alias[c] ?? c].areaName;
const { pop2011, areas2011 } = loadBase2011(base, groups, SEXES, { countries: ["E", "W"], successors: successors2011() });
const codes = Object.keys(base.areas).filter((c) => areas2011.has(c));
const nation = Object.freeze({ ...ENGLAND_AND_WALES, projectionYears: Object.freeze(LATER) });
const settings = ratioSettings({});

const nppOf = (zip, prefix) => readNppPopulation(unzipMember(zip, listZip(zip).find((m) => m.toLowerCase() === `${prefix}_ppp_machine_readable.xlsx`)), prefix);
const npp = { E: nppOf("data/raw/ons_npp_england/en1.zip", "en"), W: nppOf("data/raw/ons_npp_wales/wa2.zip", "wa") };

/** The proposed method: after 2061 every council keeps its 2061 share of its nation, by sex and age. */
function heldShare(control) {
  const cell = (c, s, a, y) => (y <= 2061 ? control.cell(c, s, a, y) : control.cell(c, s, a, 2061) * (npp[c[0]].population[s][y][a] / npp[c[0]].population[s][2061][a]));
  return { ...control, cell, total: (c, y) => (y <= 2061 ? control.total(c, y) : add(SEXES.flatMap((s) => base.ages.map((a) => cell(c, s, Number(a), y))))) };
}

function run(rule, control) {
  const { ccrs, cwrs } = computeRatios(base, pop2011, codes, groups, settings, nation);
  const growth = prepareGrowth({ variant: VARIANTS[rule], base2021: base, pop2011, areaCodes: codes, groups, ccrs, nation });
  applyBrexitDamp(ccrs, codes, nation, growth);
  applySchoolCalibration(ccrs, schools, base, settings, nation, growth);
  const capStats = newCapStats(), ctx = { base2021: base, groups, ages: base.ages, ccrs, cwrs, control, capMode: "age-sex", capStats, growth, nation };
  const raw = Object.fromEntries(codes.map((c) => [c, projectArea(c, ctx)]));
  return { capStats, raw, areas: Object.fromEntries(codes.map((c) => [c, Object.fromEntries(YEARS.map((y) => {
    const people = Object.fromEntries(SIX.map((g) => [g, add(CALIBRATION_GROUPS[g].map((e) => raw[c][y].eth[e] || 0))]));
    return [y, { total: raw[c][y].total, people, shares: Object.fromEntries(SIX.map((g) => [g, r2((100 * people[g]) / raw[c][y].total)])) }];
  }))])) };
}

const plain = loadControlTotals(flag("control")), wales = loadControlTotals(flag("control-wales"));
const CONTROLS = { "Design's settings, straight line": plain, "Welsh control on, straight line": wales, "Welsh control on, shares held": heldShare(wales) };
const MAIN = "Welsh control on, shares held";
const runs = {};
for (const [k, control] of Object.entries(CONTROLS)) runs[k] = { RO: run("RO", control), GM: run("GM", control) };

// ------------------------------------------------------------------ 0. the engine is the held one
const first = runs["Design's settings, straight line"], held = flag("held");
for (const rule of ["RO", "GM"]) {
  const doc = read(path.join(held, "forward", `${rule}.json`)).areas; let cells = 0;
  if (Object.keys(doc).length !== codes.length) throw new Error("not the same councils");
  for (const c of codes) for (const y of YEARS.slice(0, 5)) for (const g of groups) { cells++; if ((doc[c][y].eth[g] || 0) !== (first[rule].raw[c][y].eth[g] || 0)) throw new Error(`${rule} ${c} ${y} ${g} is not the held run`); }
  console.log(`${rule}: ${cells} counts (councils, years to 2061, groups) equal the held run; empty age and sex cells with a target, all six steps: ${first[rule].capStats.emptyCells}`);
}
for (const rule of ["RO", "GM"]) for (const c of codes) for (const y of YEARS.slice(0, 5)) if (JSON.stringify(runs[MAIN][rule].raw[c][y].eth) !== JSON.stringify(runs["Welsh control on, straight line"][rule].raw[c][y].eth)) throw new Error("the proposed method moved a year before 2071");
console.log("The proposed method moves no council, year or group to 2061.");

// ------------------------------------------------------------------ limits, on every twenty years of a longer forecast
/** forecastFails() of horizon-design.mjs with more years. Checked against it below. */
function fails(shares, persons, years) {
  const reasons = [];
  for (const g of FIVE) for (const y of years.filter((x) => x > 2021)) {
    const s = shares[y][g], b = shares[2021][g];
    if (s >= TODAY.ceilingPct && (b === 0 || s >= b * TODAY.multiple)) reasons.push({ year: y, group: g, multiple: s / b, limit: null });
    const start = shares[y - SPAN]?.[g];
    if (persons[g] < FLOOR || !(start > 0)) continue;
    const limit = LIMITS[g][STARTS.findLastIndex((x) => start >= x)];
    if (Math.round((s / start) * 1e4) / 1e4 > limit) reasons.push({ year: y, group: g, multiple: s / start, limit });
  }
  reasons.sort((a, b) => a.year - b.year);
  return { from: reasons[0]?.year ?? null, reasons };
}
const sharesOf = (area) => Object.fromEntries(YEARS.map((y) => [y, area[y].shares]));
const stopsOf = (pair) => Object.fromEntries(["RO", "GM"].map((rule) => [rule, Object.fromEntries(codes.map((c) => {
  const s = sharesOf(pair[rule].areas[c]), p = pair[rule].areas[c][2021].people, now = fails(s, p, YEARS.slice(0, 5)), check = forecastFails(s, p);
  if (now.from !== check.from) throw new Error(`limits: ${c} ${rule}`);
  return [c, fails(s, p, YEARS)];
}))]));
for (const r of Object.values(runs)) r.stops = stopsOf(r);

// ------------------------------------------------------------------ national shares
const AREAS = { "England and Wales": () => true, England: (c) => c[0] === "E", Wales: (c) => c[0] === "W" };
const FIGURES = {
  "Published rule in every council": () => "RO",
  "Published figure under the design": (r, c, y) => { const f = r.stops.RO[c].from; return f && y >= f ? "GM" : "RO"; },
  "Second figure": () => "GM",
};
/** National people by group. weight2021 weights each council by its 2021 population, as the home page does now. */
function national(r, keep, pick, y, weight2021 = false) {
  let total = 0; const t = Object.fromEntries(SIX.map((g) => [g, 0]));
  for (const c of codes.filter(keep)) {
    const a = r[pick(r, c, y)].areas[c], k = weight2021 ? a[2021].total / a[y].total : 1;
    total += a[y].total * k; for (const g of SIX) t[g] += a[y].people[g] * k;
  }
  return { total, share: Object.fromEntries(SIX.map((g) => [g, (100 * t[g]) / total])) };
}
const crossing = (series) => { const i = YEARS.findIndex((y, k) => k && series[k] < 50 && series[k - 1] >= 50); return i < 0 ? { decade: "not by 2081" } : { decade: `${YEARS[i - 1]} to ${YEARS[i]}`, line: YEARS[i - 1] + (10 * (series[i - 1] - 50)) / (series[i - 1] - series[i]) }; };
const wbi = (r, keep, pick, w) => YEARS.map((y) => national(r, keep, pick, y, w).share.white_british);

table("1. White British share of the projected population, per cent", ["Area", "Figure", "Control totals", ...YEARS, "Below half", "Straight line between"], Object.entries(AREAS).flatMap(([a, keep]) => Object.entries(FIGURES).flatMap(([f, pick]) => Object.entries(runs).map(([k, r]) => {
  const s = wbi(r, keep, pick), x = crossing(s); return [a, f, k, ...s.map(f2), x.decade, x.line ? x.line.toFixed(1) : ""];
}))));
table("1b. The same, each council weighted by its 2021 population (the home page's way)", ["Area", "Figure", ...YEARS, "Below half", "Straight line between"], ["England and Wales", "England"].flatMap((a) => Object.entries(FIGURES).map(([f, pick]) => { const s = wbi(runs[MAIN], AREAS[a], pick, true), x = crossing(s); return [a, f, ...s.map(f2), x.decade, x.line ? x.line.toFixed(1) : ""]; })));
table(`2. Every group, ${MAIN}`, ["Area", "Figure", "Year", ...SIX, "All White", "People"], ["England and Wales", "England"].flatMap((a) => Object.entries(FIGURES).flatMap(([f, pick]) => YEARS.map((y) => { const n = national(runs[MAIN], AREAS[a], pick, y); return [a, f, y, ...SIX.map((g) => f2(n.share[g])), f2(n.share.white_british + n.share.white_other), Math.round(n.total).toLocaleString("en-GB")]; }))));

// ------------------------------------------------------------------ stops
for (const [k, r] of Object.entries(runs)) {
  const by = (rule, y) => codes.filter((c) => r.stops[rule][c].from && r.stops[rule][c].from <= y);
  table(`3. Councils stopped, ${k}`, ["", ...LATER], [
    ["Published figure stopped", ...LATER.map((y) => by("RO", y).length)], ["Second figure stopped", ...LATER.map((y) => by("GM", y).length)],
    ["Neither figure", ...LATER.map((y) => by("RO", y).filter((c) => by("GM", y).includes(c)).length)],
    ["Published figure stopped, London", ...LATER.map((y) => by("RO", y).filter((c) => c.startsWith("E09")).length)],
    ["People in councils where the published figure is stopped, per cent", ...LATER.map((y) => { const n = add(codes.map((c) => r.RO.areas[c][y].total)); return ((100 * add(by("RO", y).map((c) => r.RO.areas[c][y].total))) / n).toFixed(1); })],
  ]);
}
const why = (s, y) => s.reasons.filter((x) => x.year === y).map((x) => `${x.group} ${x.multiple.toFixed(3)}${x.limit === null ? " (25 per cent rule)" : ` over ${f2(x.limit)}`}`).join("; ");
for (const rule of ["RO", "GM"]) table(`3b. First stopped in 2071 or 2081, ${rule}, ${MAIN}`, ["Council", "From", "Why"], codes.filter((c) => runs[MAIN].stops[rule][c].from >= 2071).map((c) => [name(c), runs[MAIN].stops[rule][c].from, why(runs[MAIN].stops[rule][c], runs[MAIN].stops[rule][c].from)]));
{ const n = {}; for (const c of codes) { const s = runs[MAIN].stops.RO[c]; if (s.from) for (const x of s.reasons.filter((q) => q.year === s.from)) { const k = `${s.from} ${x.group} ${x.limit === null ? "25 per cent rule" : "counted growth"}`; n[k] = (n[k] ?? 0) + 1; } } console.log("\nPublished figure, what stops it first:", JSON.stringify(n)); }
for (const rule of ["RO", "GM"]) { const s = Object.fromEntries(YEARS.map((y) => [y, Object.fromEntries(SIX.map((g) => [g, r2(national(runs[MAIN], () => true, () => rule, y).share[g])]))])); const x = fails(s, Object.fromEntries(FIVE.map((g) => [g, 1e6])), YEARS); console.log(`England and Wales as one area, ${rule}: ${x.from ? `stopped from ${x.from}: ${why(x, x.from)}` : "never over a limit"}`); }
table(`3c. Councils under half White British, ${MAIN} (shown councils, all councils)`, ["Figure", ...LATER], ["RO", "GM"].map((rule) => [rule, ...LATER.map((y) => { const u = codes.filter((c) => runs[MAIN][rule].areas[c][y].shares.white_british < 50), open = (c) => { const f = runs[MAIN].stops[rule][c].from; return !f || y < f; }; return `${u.filter(open).length} of ${codes.filter(open).length}, ${u.length} of 318`; })]));
table(`3d. Gap between the two rules, White British, points: middle, 9th in 10, largest, ${MAIN}`, LATER, [LATER.map((y) => { const g = codes.map((c) => Math.abs(runs[MAIN].RO.areas[c][y].shares.white_british - runs[MAIN].GM.areas[c][y].shares.white_british)); return `${f2(med(g))}, ${f2(med(g, 0.9))}, ${f2(Math.max(...g))}`; })]);

// ------------------------------------------------------------------ 3e. councils with neither figure, and the total
table(`3e. Published figure under the design with the councils that have neither figure left out, ${MAIN}`, ["Area", "Year", "Councils", "People in them, per cent", "White British, those left out", "White British, all councils in"], ["England and Wales", "England"].flatMap((a) => NEW.map((y) => {
  const r = runs[MAIN], none = (c) => ["RO", "GM"].every((k) => r.stops[k][c].from && r.stops[k][c].from <= y), all = national(r, AREAS[a], FIGURES["Published figure under the design"], y), some = national(r, (c) => AREAS[a](c) && !none(c), FIGURES["Published figure under the design"], y);
  return [a, y, codes.filter((c) => AREAS[a](c) && !none(c)).length, f2((100 * some.total) / all.total), f2(some.share.white_british), f2(all.share.white_british)];
})));

// ------------------------------------------------------------------ 4. control totals: the straight line by age
const snppZip = "data/raw/snpp/snpp_z1.zip", snpp = {};
for (const [s, re] of [["M", /population males\.csv$/i], ["F", /females\.csv$/i]]) { const m = listZip(snppZip).find((x) => re.test(x)); snpp[s] = aggregateSuccessors(readSnppSexCsv(unzipMember(snppZip, m).toString(), m).areas, successors2023()); }
const wg = readWelshProjections("data/raw/wg_lapp/wg_lapp_2022based_036507d7_raw_extended.csv", "Principal").areas;
const spans = { SNPP: Object.keys(snpp.M.values().next().value.years).map(Number), "Welsh Government": Object.keys(wg.values().next().value.M).map(Number), "ONS national, England": npp.E.years, "ONS national, Wales": npp.W.years };
for (const [k, v] of Object.entries(spans)) console.log(`${k}: mid-${Math.min(...v)} to mid-${Math.max(...v)}`);
const seriesOf = (c, s) => (c[0] === "E" ? snpp[s].get(c).years : wg.get(c)[s]);
/** What the council lines add up to before any national control, by nation, sex, year and age. */
const YS = [2041, 2051, 2061, 2071, 2081], lines = { E: {}, W: {} }, heldCells = { E: {}, W: {} };
for (const n of ["E", "W"]) for (const s of SEXES) {
  lines[n][s] = Object.fromEntries(YS.map((y) => [y, new Array(91).fill(0)]));
  for (const c of codes.filter((x) => x[0] === n)) {
    const { ratios } = growthRatios(seriesOf(c, s), 2025, range(2026, 2047)); extendRatios(ratios, 2047, 2081);
    for (const y of YS) for (let a = 0; a < 91; a++) {
      lines[n][s][y][a] += plain.cell(c, s, a, 2025) * ratios[y][a];
      if (y > 2047 && ratios[2047][a] + ((ratios[2047][a] - ratios[2043][a]) / 4) * (y - 2047) < 0) heldCells[n][y] = (heldCells[n][y] ?? 0) + 1;
    }
  }
}
const factor = (n, s, y, a) => npp[n].population[s][y][a] / lines[n][s][y][a];
table("4. What the straight line gives against ONS, before any control", ["Nation", "Year", "Line, people", "ONS, people", "Line minus ONS, per cent", "Ages 0 to 89 by sex where ONS is over 1.25 or under 0.8 times the line, of 180", "Most ONS exceeds the line", "Most the line exceeds ONS", "Cells held because the line went below nought"], ["E", "W"].flatMap((n) => YS.map((y) => {
  const l = add(SEXES.map((s) => add(lines[n][s][y]))), o = add(SEXES.map((s) => add(npp[n].population[s][y])));
  const f = SEXES.flatMap((s) => range(0, 89).map((a) => ({ s, a, f: factor(n, s, y, a) }))).sort((p, q) => p.f - q.f), say = (x) => `${x.s === "F" ? "women" : "men"} ${x.a}: ${f2(x.f)}`;
  return [n === "E" ? "England" : "Wales", y, Math.round(l).toLocaleString("en-GB"), Math.round(o).toLocaleString("en-GB"), f2((100 * (l - o)) / o), f.filter((x) => x.f > 1.25 || x.f < 0.8).length, say(f.at(-1)), say(f[0]), heldCells[n][y] ?? 0];
})));
table("4b. ONS over the line for women, by age", ["Nation", "Year", 72, 83, 60, 75, 85, 90], ["E", "W"].flatMap((n) => YS.map((y) => [n, y, ...[72, 83, 60, 75, 85, 90].map((a) => f2(factor(n, "F", y, a)))])));
const straight = wales, share = CONTROLS[MAIN];
table("4c. Council totals after 2061, change in ten years, per cent: smallest, middle, largest", ["Step", "Straight line", "Shares held"], [[2061, 2071], [2071, 2081]].map(([a, b]) => [`${a} to ${b}`, ...[straight, share].map((k) => { const v = codes.map((c) => ({ c, v: 100 * (k.total(c, b) / k.total(c, a) - 1) })).sort((x, y) => x.v - y.v); return `${f2(v[0].v)} (${name(v[0].c)}), ${f2(med(v.map((x) => x.v)))}, ${f2(v.at(-1).v)} (${name(v.at(-1).c)})`; })]));
table("4d. The two methods against each other: White British share, points of difference across 318 councils", ["Rule", "Year", "Middle", "9th in 10", "Largest", "England and Wales"], ["RO", "GM"].flatMap((rule) => NEW.map((y) => { const A = runs["Welsh control on, straight line"], B = runs[MAIN], d = codes.map((c) => ({ c, d: Math.abs(A[rule].areas[c][y].shares.white_british - B[rule].areas[c][y].shares.white_british) })).sort((p, q) => p.d - q.d); return [rule, y, f2(med(d.map((x) => x.d))), f2(med(d.map((x) => x.d), 0.9)), `${f2(d.at(-1).d)} (${name(d.at(-1).c)})`, f2(national(B, () => true, () => rule, y).share.white_british - national(A, () => true, () => rule, y).share.white_british)]; })));
table("4e. People not yet born at the 2021 Census, per cent of ONS's projected population of England and Wales", LATER, [LATER.map((y) => { const all = add(["E", "W"].flatMap((n) => SEXES.map((s) => add(npp[n].population[s][y])))), young = add(["E", "W"].flatMap((n) => SEXES.map((s) => add(npp[n].population[s][y].slice(0, y - 2021))))); return ((100 * young) / all).toFixed(1); })]);

// ------------------------------------------------------------------ 5. the two methods, where the ONS council projection itself can judge
/** Cut the 2022-based SNPP at an earlier year, extend by each method, scale to the SNPP's own England total by age and sex, compare with its later years. */
const english = codes.filter((c) => c[0] === "E");
table("5. Two ways of extending, judged by the later years of ONS's own council projection (England, 296 councils)", ["Cut at", "Judged at", "Method", "Average miss by council, sex and age, per cent of people", "Council total, average miss, per cent", "Council total, largest miss, per cent"], [[2037, 2047], [2033, 2047], [2029, 2047]].flatMap(([cut, end]) => {
  const got = { "Straight line": {}, "Shares held": {} };
  for (const s of SEXES) for (const c of english) {
    const y = snpp[s].get(c).years, { ratios } = growthRatios(y, 2025, range(2025, cut)); extendRatios(ratios, cut, end);
    (got["Straight line"][c] ??= {})[s] = y[2025].map((v, a) => v * ratios[end][a]); (got["Shares held"][c] ??= {})[s] = [...y[cut]];
  }
  return Object.entries(got).map(([m, t]) => {
    let miss = 0, all = 0; const totals = english.map((c) => ({ c, got: 0, is: 0 }));
    for (const s of SEXES) for (let a = 0; a < 91; a++) {
      const is = add(english.map((c) => snpp[s].get(c).years[end][a])), f = is / add(english.map((c) => t[c][s][a]));
      english.forEach((c, i) => { const g = t[c][s][a] * f, v = snpp[s].get(c).years[end][a]; miss += Math.abs(g - v); all += v; totals[i].got += g; totals[i].is += v; });
    }
    const d = totals.map((x) => ({ c: x.c, d: Math.abs((100 * (x.got - x.is)) / x.is) })).sort((p, q) => p.d - q.d);
    return [cut, end, m, f2((100 * miss) / all), f2(add(d.map((x) => x.d)) / d.length), `${f2(d.at(-1).d)} (${name(d.at(-1).c)})`];
  });
}));

// ------------------------------------------------------------------ 9. counted change, and errors already scored
const scored = { RO: read(path.join(held, "backtest/age-sex-RO.json")).areas, GM: read(path.join(held, "backtest/age-sex-GM.json")).areas };
const w = (f, t) => add(scored.RO.map((r) => f(r) * t(r))) / add(scored.RO.map(t));
const counted = [w((r) => r.start.share2001.white_british, (r) => r.start.total2001), w((r) => r.start.share2011.white_british, (r) => r.start.total2011), wbi(first, () => true, () => "RO")[0]];
console.log(`\nWhite British share counted, ${scored.RO.length} councils: 2001 ${f2(counted[0])}, 2011 ${f2(counted[1])}, 2021 ${f2(counted[2])}. Fall by decade: ${f2(counted[0] - counted[1])}, ${f2(counted[1] - counted[2])}.`);
for (const rule of ["RO", "GM"]) { const s = wbi(runs[MAIN], () => true, () => rule); console.log(`Fall by decade, ${rule}: ${s.slice(1).map((v, i) => f2(s[i] - v)).join(", ")}`); }
for (const rule of ["RO", "GM"]) { const p = (100 * add(scored[rule].map((r) => r.predictedCount.white_british))) / add(scored[rule].map((r) => r.predictedTotal)), a = (100 * add(scored[rule].map((r) => r.growth.people2021.white_british))) / add(scored[rule].map((r) => add(Object.values(r.growth.people2021)))); console.log(`National White British share for 2021 from the one scored decade, ${rule}: projected ${f2(p)}, counted ${f2(a)}, miss ${f2(p - a)}.`); }
