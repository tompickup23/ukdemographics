#!/usr/bin/env node
/**
 * Scores the growth variants on the 2001 to 2011 to 2021 back-test, by the rules
 * fixed in docs/model/GROWTH_STUDY_PLAN.md. Research only.
 *
 *   node scripts/model/score_growth_study.mjs --run     # make the back-test files, two at a time, then score
 *   node scripts/model/score_growth_study.mjs           # score the files already made
 *       [--dir data/model/growth-study/backtest]
 *
 * Working figures, not for publication.
 */
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { folds, mae, median, pairedBootstrapMaeDiff } from "./lib/error-bands.mjs";
import { VARIANTS } from "./lib/growth-variants.mjs";

export const GROUPS = ["white_british", "white_other", "asian", "black", "mixed", "other"];
export const SCOPES = { all: () => true, outsideLondon: (r) => r.type !== "London borough", london: (r) => r.type === "London borough" };
const REFERENCE = ["hauer", "ccd"];
const CAPS = ["age-sex", "none"];
const SMALLEST = 0.05; // of RO's average miss
const FLOOR = 1000, CHILD_FLOOR = 500;

/** Better, worse or no different, from a paired bootstrap against RO. */
export function verdict({ diff, lo, hi }, roMae) {
  if (hi < 0 && -diff >= SMALLEST * roMae) return "better";
  if (lo > 0 && diff >= SMALLEST * roMae) return "worse";
  return "no different";
}

/** Lean and typical miss in per cent, and the total over every row, from [projected, counted, start] triples. */
export function peopleError(triples, floor) {
  const use = triples.filter(([, , start]) => start >= floor), e = use.map(([p, c]) => 100 * (p / c - 1));
  const sum = (i) => triples.reduce((t, x) => t + x[i], 0);
  return { n: use.length, lean: use.length ? median(e) : null, typicalMiss: use.length ? median(e.map(Math.abs)) : null, projected: sum(0), counted: sum(1), totalPct: 100 * (sum(0) / sum(1) - 1) };
}

const six = (r) => GROUPS.reduce((t, g) => t + Math.abs(r.error[g]), 0) / GROUPS.length;

export function scoreCap(runs, names) {
  const ro = runs.RO.areas, out = { variants: {}, regions: {} };
  for (const v of names) {
    const A = runs[v].areas;
    if (A.map((r) => r.code).join() !== ro.map((r) => r.code).join()) throw new Error(`${v}: not the same councils as RO`);
    out.variants[v] = {};
    for (const [scope, keep] of Object.entries(SCOPES)) {
      const rows = A.filter(keep), was = ro.filter(keep), s = { n: rows.length, groups: {}, sixGroups: { mae: rows.reduce((t, r) => t + six(r), 0) / rows.length } };
      for (const g of GROUPS) {
        const e = rows.map((r) => r.error[g]), e0 = was.map((r) => r.error[g]);
        const boot = pairedBootstrapMaeDiff(e0, e, 2000, 1);
        s.groups[g] = { mae: mae(e), bias: e.reduce((a, b) => a + b, 0) / e.length, vsRO: boot, verdict: v === "RO" ? null : verdict(boot, mae(e0)), people: peopleError(rows.map((r) => [r.predictedCount[g], r.growth.people2021[g], r.growth.people2011[g]]), FLOOR) };
      }
      const boot = pairedBootstrapMaeDiff(was.map(six), rows.map(six), 2000, 1);
      s.sixGroups.vsRO = boot;
      s.sixGroups.verdict = v === "RO" ? null : verdict(boot, was.reduce((t, r) => t + six(r), 0) / was.length);
      s.mixedChildren = peopleError(rows.map((r) => [r.growth.mixedChildren.projected2021, r.growth.mixedChildren.counted2021, r.growth.mixedChildren.counted2011]), CHILD_FLOOR);
      out.variants[v][scope] = s;
    }
  }
  // Leave one region out: chosen on nine regions, scored on the tenth. Reference runs cannot be chosen.
  const can = names.filter((v) => VARIANTS[v]);
  for (const crit of [...GROUPS, "six groups"]) {
    const err = (v, i) => (crit === "six groups" ? six(runs[v].areas[i]) : Math.abs(runs[v].areas[i].error[crit]));
    const chosen = {};
    let cv = 0, pub = 0;
    for (const f of folds(ro, "region")) {
      const mean = (v) => f.train.reduce((t, i) => t + err(v, i), 0) / f.train.length;
      chosen[f.key] = can.reduce((best, v) => (mean(v) < mean(best) - 1e-12 ? v : best));
      for (const i of f.test) { cv += err(chosen[f.key], i); pub += err("RO", i); }
    }
    out.regions[crit] = { chosen, count: Object.values(chosen).reduce((t, v) => ({ ...t, [v]: (t[v] ?? 0) + 1 }), {}), mae: cv / ro.length, maeRO: pub / ro.length };
  }
  return out;
}

/** Parts 1 to 4 of the plan's rule for a recommendation; part 5 is read from the totals test. */
export function recommend(capped) {
  const picks = Object.values(capped.regions["six groups"].chosen);
  return Object.fromEntries(Object.keys(VARIANTS).filter((v) => v !== "RO" && capped.variants[v]).map((v) => {
    const s = capped.variants[v], of = (scope, what) => GROUPS.filter((g) => s[scope].groups[g].verdict === what);
    const sameRule = picks.filter((p) => VARIANTS[p].movement === VARIANTS[v].movement).length;
    const parts = {
      1: of("all", "worse").length === 0 && of("outsideLondon", "worse").length === 0,
      2: of("all", "better").filter((g) => g !== "white_british").length >= 2,
      3: s.all.mixedChildren.typicalMiss <= capped.variants.RO.all.mixedChildren.typicalMiss,
      4: sameRule >= 6,
    };
    return [v, { parts, regionsPicked: sameRule, better: of("all", "better"), worse: of("all", "worse"), worseOutsideLondon: of("outsideLondon", "worse"), worseLondon: of("london", "worse"), passes1to4: Object.values(parts).every(Boolean) }];
  }));
}

const BASE = "data/model/v81/inputs/base_single_year_2021_v81.json";
function makeRuns(dir) {
  const jobs = CAPS.flatMap((cap) => [...Object.entries(VARIANTS).map(([k, v]) => [cap, k, [...(v.movement === "ratio" ? [] : ["--ratio-mode", v.movement]), "--births", v.births]]), ...REFERENCE.map((k) => [cap, k, ["--ratio-mode", k]])]);
  const one = async () => {
    for (let j = jobs.shift(); j; j = jobs.shift()) {
      const [cap, name, extra] = j;
      const text = await new Promise((ok, no) => execFile(process.execPath, ["scripts/model/validate_out_of_sample.mjs", "--countries", "E,W", "--successors", "on", "--actual", BASE, "--cap-mode", cap, "--band-inputs", "--growth-detail", "--json", ...extra], { maxBuffer: 2 ** 27 }, (e, stdout) => (e ? no(e) : ok(stdout))));
      writeFileSync(path.join(dir, `${cap}-${name}.json`), text);
    }
  };
  return Promise.all([one(), one()]);
}

const f2 = (x) => (x == null ? "none" : x.toFixed(2)), f0 = (x) => (x == null ? "none" : `${x > 0 ? "+" : ""}${x.toFixed(0)}`);
const s2 = (x) => `${x > 0 ? "+" : ""}${x.toFixed(2)}`;
function tables(cap, s, names) {
  const md = [`## ${cap === "none" ? "Uncapped" : "Capped by age and sex"}`];
  for (const scope of Object.keys(SCOPES)) {
    const n = s.variants.RO[scope].n;
    md.push("", `### ${scope} (${n}): average miss, then lean, in points`, "", `| Variant | ${GROUPS.join(" | ")} | six groups | Mixed children: lean, typical miss, total % |`, `|---|${"---|".repeat(GROUPS.length + 2)}`);
    for (const v of names) { const x = s.variants[v][scope]; md.push(`| ${v} | ${GROUPS.map((g) => `${f2(x.groups[g].mae)}, ${s2(x.groups[g].bias)}${v === "RO" ? "" : ` ${x.groups[g].verdict}`}`).join(" | ")} | ${x.sixGroups.mae.toFixed(3)}${v === "RO" ? "" : ` ${x.sixGroups.verdict}`} | ${f0(x.mixedChildren.lean)}, ${f0(x.mixedChildren.typicalMiss)}, ${s2(x.mixedChildren.totalPct)} |`); }
    md.push("", `${scope}: people, per cent of the group: lean, typical miss, total`, "", `| Variant | ${GROUPS.map((g) => `${g} (${s.variants.RO[scope].groups[g].people.n})`).join(" | ")} |`, `|---|${"---|".repeat(GROUPS.length)}`);
    for (const v of names) md.push(`| ${v} | ${GROUPS.map((g) => { const p = s.variants[v][scope].groups[g].people; return `${f0(p.lean)}, ${f0(p.typicalMiss)}, ${s2(p.totalPct)}`; }).join(" | ")} |`);
    md.push("", `${scope}: change in average miss against RO, 95 per cent interval`, "", `| Variant | ${GROUPS.join(" | ")} | six groups |`, `|---|${"---|".repeat(GROUPS.length + 1)}`);
    for (const v of names.filter((x) => x !== "RO")) md.push(`| ${v} | ${[...GROUPS.map((g) => s.variants[v][scope].groups[g].vsRO), s.variants[v][scope].sixGroups.vsRO].map((b) => `${b.diff.toFixed(3)} (${b.lo.toFixed(3)} to ${b.hi.toFixed(3)})`).join(" | ")} |`);
  }
  md.push("", "Leave one region out: regions picking each variant, and the miss on the region left out", "");
  for (const [k, r] of Object.entries(s.regions)) md.push(`* ${k}: ${Object.entries(r.count).map(([v, n]) => `${v} ${n}`).join(", ")}; ${r.mae.toFixed(3)} against RO ${r.maeRO.toFixed(3)}`);
  return md.join("\n");
}

async function main(argv) {
  const i = argv.indexOf("--dir"), dir = path.resolve(i >= 0 ? argv[i + 1] : "data/model/growth-study/backtest");
  if (dir.startsWith(path.resolve("src") + path.sep)) throw new Error("nothing is written under src/");
  mkdirSync(dir, { recursive: true });
  if (argv.includes("--run")) await makeRuns(dir);
  const names = [...Object.keys(VARIANTS), ...REFERENCE], out = { note: "Working figures, not for publication.", caps: {} }, md = [];
  for (const cap of CAPS) {
    const runs = Object.fromEntries(names.map((v) => { const f = path.join(dir, `${cap}-${v}.json`); if (!existsSync(f)) throw new Error(`missing ${f}: use --run`); return [v, JSON.parse(readFileSync(f, "utf8"))]; }));
    out.caps[cap] = scoreCap(runs, names);
    md.push(tables(cap, out.caps[cap], names));
  }
  out.recommendation = recommend(out.caps["age-sex"]);
  md.push("## The plan's rule, parts 1 to 4", "", "```", ...Object.entries(out.recommendation).map(([v, r]) => `${v} ${JSON.stringify(r)}`), "```");
  writeFileSync(path.join(dir, "..", "scores.json"), JSON.stringify(out, null, 1) + "\n");
  writeFileSync(path.join(dir, "..", "scores.md"), md.join("\n\n") + "\n");
  console.log(md.join("\n\n"));
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
