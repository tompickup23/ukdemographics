#!/usr/bin/env node
/**
 * The two-decade totals test of docs/model/GROWTH_STUDY_PLAN.md: was growth from
 * 2011 to 2021 more like the 2001 to 2011 ratio repeated, or the same number of
 * people again? And is Mixed children per woman a steady rate? England and Wales.
 *
 *   node scripts/model/growth_totals_check.mjs [--out data/model/growth-study/totals.json]
 *
 * It uses no model code: it reads ST101 (2001), DC2101EW (2011) and RM032 (2021)
 * as ONS published them, in their own age bands, and the v8.1 base only for the
 * 2021 children and women, which RM032's bands cannot give. Working figures, not
 * for publication.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { successors2011 } from "./lib/geography.mjs";

const GROUPS = ["white_british", "white_other", "asian", "black", "mixed", "other"];
const NOT_WHITE = ["asian", "black", "mixed", "other"];
const BROAD01 = { 1: "white_british", 2: "white_other", 3: "white_other", 4: "mixed", 5: "mixed", 6: "mixed", 7: "mixed", 8: "asian", 9: "asian", 10: "asian", 11: "asian", 12: "black", 13: "black", 14: "black", 15: "asian", 16: "other" };
const BROAD11 = { 2: "white_british", 3: "white_other", 4: "white_other", 5: "white_other", 7: "mixed", 8: "mixed", 9: "mixed", 10: "mixed", 12: "asian", 13: "asian", 14: "asian", 15: "asian", 16: "asian", 18: "black", 19: "black", 20: "black", 22: "other", 23: "other" };
const BASE = { WBI: "white_british", WIR: "white_other", WGT: "white_other", WRO: "white_other", WHO: "white_other", MWA: "mixed", MWF: "mixed", MWC: "mixed", MOM: "mixed", IND: "asian", PAK: "asian", BAN: "asian", CHI: "asian", OAS: "asian", BAF: "black", BCA: "black", OBL: "black", ARB: "other", OOT: "other" };
const cells = (line) => [...line.matchAll(/"([^"]*)"|([^,"]+)/g)].map((m) => m[1] ?? m[2]);
const rows = (file) => readFileSync(file, "utf8").trim().split(/\r?\n/).slice(1).map(cells);
const blank = () => ({ people: Object.fromEntries(GROUPS.map((g) => [g, 0])), kids: 0, women: Object.fromEntries(GROUPS.map((g) => [g, 0])) });

/** ST101 and DC2101EW: age codes 1 to 3 are 0 to 4, 5 to 7 and 8 to 9; 5 to 12 are 15 to 44; the last is the open band. */
function older(file, broad, last) {
  const out = {};
  for (const [code, , eth, , sex, , age, , n] of rows(file)) {
    const g = broad[eth], a = Number(age), v = Number(n);
    if (!g || !/^[EW]0/.test(code) || !(sex === "1" || sex === "2") || a < 1 || a > last) continue;
    const c = (out[code] ??= blank());
    c.people[g] += v;
    if (g === "mixed" && a <= 3) c.kids += v;
    if (sex === "2" && a >= 5 && a <= 12) c.women[g] += v;
  }
  for (const [now, then] of Object.entries(successors2011())) {
    if (out[now] || !then.length || then.some((p) => !out[p])) continue;
    out[now] = then.map((p) => out[p]).reduce((t, x) => { t.kids += x.kids; for (const g of GROUPS) { t.people[g] += x.people[g]; t.women[g] += x.women[g]; } return t; }, blank());
  }
  return out;
}
function broadOfLabel(l) {
  if (l.startsWith("White: English")) return "white_british";
  return l.startsWith("White") ? "white_other" : l.startsWith("Asian") ? "asian" : l.startsWith("Black") ? "black" : l.startsWith("Mixed") ? "mixed" : "other";
}

const c01 = older("data/raw/census_2001_ethnicity_age/st101_ethnicity_sex_age_la.csv", BROAD01, 22);
const c11 = older("data/raw/census_2011_ethnicity_age/dc2101ew_ethnicity_sex_age_la.csv", BROAD11, 21);
const c21 = {};
for (const [code, , label, , , n] of rows("data/raw/census_base/rm032_ethnic_age_sex.csv")) (c21[code] ??= blank()).people[broadOfLabel(label)] += Number(n);
const base = JSON.parse(readFileSync("data/model/v81/inputs/base_single_year_2021_v81.json", "utf8")).areas;
for (const [code, area] of Object.entries(base)) for (const [e, by] of Object.entries(area)) {
  const g = BASE[e];
  if (!g) continue;
  if (g === "mixed") for (const s of ["M", "F"]) for (let a = 0; a <= 9; a++) c21[code].kids += Number(by[s]?.[a]) || 0;
  for (let a = 15; a <= 44; a++) c21[code].women[g] += Number(by.F?.[a]) || 0;
}
const codes = Object.keys(c21).filter((c) => c01[c] && c11[c]).sort();
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const r1 = (x) => Math.round(x * 10) / 10, sum = (c, f) => codes.reduce((t, k) => t + f(c[k]), 0);

const RULES = { ratio: (a, b) => (b * b) / a, gain: (a, b) => 2 * b - a, "half the log growth": (a, b) => b * Math.sqrt(b / a), "no change": (a, b) => b };
const out = { note: "Working figures, not for publication.", councils: codes.length, national: {}, councilTest: {}, children: {}, childrenTest: {} };
for (const g of GROUPS) {
  const [a, b, z] = [c01, c11, c21].map((c) => sum(c, (x) => x.people[g]));
  out.national[g] = { 2001: a, 2011: b, 2021: z, ratioFirst: b / a, ratioSecond: z / b, gainFirst: b - a, gainSecond: z - b, missPct: Object.fromEntries(Object.entries(RULES).map(([k, f]) => [k, r1(100 * (f(a, b) / z - 1))])) };
}
for (const [scope, keep] of [["all", () => true], ["outside London", (c) => !c.startsWith("E09")], ["London", (c) => c.startsWith("E09")]]) {
  out.councilTest[scope] = {};
  for (const g of GROUPS) {
    const use = codes.filter((c) => keep(c) && c11[c].people[g] >= 1000 && c01[c].people[g] > 0);
    out.councilTest[scope][g] = { n: use.length, ...Object.fromEntries(Object.entries(RULES).map(([k, f]) => { const e = use.map((c) => 100 * (f(c01[c].people[g], c11[c].people[g]) / c21[c].people[g] - 1)); return [k, { lean: r1(median(e)), typicalMiss: r1(median(e.map(Math.abs))) }]; })) };
  }
}
const nw = (x) => NOT_WHITE.reduce((t, g) => t + x.women[g], 0);
for (const [y, c] of [[2001, c01], [2011, c11], [2021, c21]]) {
  const k = sum(c, (x) => x.kids), m = sum(c, (x) => x.women.mixed), w = sum(c, nw);
  out.children[y] = { mixedChildren: Math.round(k), perMixedWoman: Math.round((1000 * k) / m) / 1000, perSharedWoman: Math.round((1000 * k) / w) / 1000 };
}
const use = codes.filter((c) => c11[c].kids >= 500);
for (const [k, f] of Object.entries({ "per Mixed woman": (c) => (c11[c].kids / c11[c].women.mixed) * c21[c].women.mixed, "per Asian, Black, Mixed or Other woman": (c) => (c11[c].kids / nw(c11[c])) * nw(c21[c]) })) {
  const e = use.map((c) => 100 * (f(c) / c21[c].kids - 1));
  out.childrenTest[k] = { n: use.length, lean: r1(median(e)), typicalMiss: r1(median(e.map(Math.abs))) };
}

const i = process.argv.indexOf("--out"), file = path.resolve(i > 0 ? process.argv[i + 1] : "data/model/growth-study/totals.json");
if (file.startsWith(path.resolve("src") + path.sep)) throw new Error("nothing is written under src/");
mkdirSync(path.dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify(out, null, 1) + "\n");
const sg = (x) => `${x > 0 ? "+" : ""}${x}`;
console.log(`${codes.length} councils\n\n| Group | Growth, 2001 to 2011 | 2011 to 2021 | People gained | Then | Ratio repeated | Gain repeated |\n|---|---|---|---|---|---|---|`);
for (const [g, v] of Object.entries(out.national)) console.log(`| ${g} | ${v.ratioFirst.toFixed(2)} | ${v.ratioSecond.toFixed(2)} | ${v.gainFirst.toLocaleString("en-GB")} | ${v.gainSecond.toLocaleString("en-GB")} | ${sg(v.missPct.ratio)}% | ${sg(v.missPct.gain)}% |`);
for (const [scope, t] of Object.entries(out.councilTest)) {
  console.log(`\n${scope}: lean and typical miss, per cent\n\n| Group | Councils | ${Object.keys(RULES).join(" | ")} |\n|---|---|---|---|---|---|`);
  for (const [g, v] of Object.entries(t)) console.log(`| ${g} | ${v.n} | ${Object.keys(RULES).map((k) => (v.n ? `${sg(v[k].lean)}, ${v[k].typicalMiss}` : "none")).join(" | ")} |`);
}
console.log("\n", out.children, out.childrenTest);
