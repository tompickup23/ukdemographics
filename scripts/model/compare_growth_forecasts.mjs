#!/usr/bin/env node
/**
 * The growth variants run forward to 2061, for review only, and set against the
 * live v8.1 file (docs/model/GROWTH_STUDY_PLAN.md, "The forecasts").
 *
 *   node scripts/model/compare_growth_forecasts.mjs --run --ni-inputs <folder with northern-ireland/>
 *   node scripts/model/compare_growth_forecasts.mjs            # compare the runs already made
 *
 * England and Wales runs on the v8.1 options and inputs, Northern Ireland as one
 * area. Nothing is run for Scotland. Everything is written to
 * data/model/growth-study/ (git-ignored). The first check is that the published
 * rules (RO) give the live file's shares in all 318 councils.
 */
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { withheldYearsFor } from "../../src/lib/projection-plausibility.ts";
import { calibrateConformal, median } from "./lib/error-bands.mjs";
import { VARIANTS } from "./lib/growth-variants.mjs";
import { horizonFor, horizonOfForecast } from "./lib/horizon-rule.mjs";
import { CALIBRATION_GROUPS } from "./lib/hp-core.mjs";
import { v81Steps } from "./lib/v81-steps.mjs";

const GROUPS = Object.keys(CALIBRATION_GROUPS), YEARS = [2031, 2041, 2051, 2061];
const argv = process.argv.slice(2), flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const DIR = "data/model/growth-study", names = Object.keys(VARIANTS);
const ewFile = (v) => path.join(DIR, "forward", `${v}.json`);
const niFile = (v) => path.join(DIR, "nations", "northern-ireland", "run", v === "RO" ? "forecast.json" : `forecast-${VARIANTS[v].movement}-${VARIANTS[v].births}.json`);

if (argv.includes("--run")) {
  mkdirSync(path.join(DIR, "forward"), { recursive: true });
  const args = v81Steps().find((s) => s.id === "det-raw").args, options = args.slice(0, args.indexOf("--output"));
  const inputs = flag("--ni-inputs");
  if (!inputs) throw new Error("--run needs --ni-inputs");
  const rules = (v) => ["--movement", VARIANTS[v].movement, "--births", VARIANTS[v].births];
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(HP_|CCR_|BREXIT_DAMP$)/.test(k)));
  const jobs = names.flatMap((v) => [
    ["scripts/model/run_hp_single_year.mjs", ...options, "--output", ewFile(v), ...rules(v)],
    ["scripts/model/run_nation.mjs", "--nation", "northern-ireland", "--inputs", inputs, "--out-dir", path.join(DIR, "nations"), ...rules(v)],
  ]);
  const one = async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await new Promise((ok, no) => execFile(process.execPath, j, { env, maxBuffer: 2 ** 26 }, (e, _o, err) => (e ? no(new Error(`${j.join(" ")}\n${err}`)) : ok()))); };
  await Promise.all([one(), one()]);
}

const r2 = (x) => Math.round(x * 100) / 100;
const live = JSON.parse(readFileSync("src/data/live/ethnic-projections.json", "utf8"));
const alias = JSON.parse(readFileSync("src/data/lookups/area-code-aliases.json", "utf8")).aliases;
const sixOf = (eth) => Object.fromEntries(GROUPS.map((g) => [g, CALIBRATION_GROUPS[g].reduce((t, e) => t + (eth[e] || 0), 0)]));
const sharesOf = (six, total) => Object.fromEntries(GROUPS.map((g) => [g, r2((100 * six[g]) / total)]));
/** Shares by council and year, rounded as the site publishes them, with the 2021 counts and the national sums. */
function readVariant(v) {
  const doc = JSON.parse(readFileSync(ewFile(v), "utf8")), councils = {}, national = {};
  for (const [code, t] of Object.entries(doc.areas)) {
    const c = (councils[alias[code] ?? code] = { shares: {}, people2021: sixOf(t[2021].eth) });
    for (const y of [2021, ...YEARS]) {
      const six = sixOf(t[y].eth), n = (national[y] ??= { total: 0, ...Object.fromEntries(GROUPS.map((g) => [g, 0])) });
      c.shares[y] = sharesOf(six, t[y].total);
      n.total += t[y].total;
      for (const g of GROUPS) n[g] += six[g];
    }
  }
  return { councils, national };
}

const out = { note: "Working figures from forecasts made for review only. Not for publication.", englandAndWales: {}, northernIreland: {} };
const liveCodes = Object.keys(live.areas).filter((c) => live.areas[c].projections_detail);
const crossing = (s) => YEARS.find((y) => s[y].white_british < 50) ?? null;
const back = (v) => JSON.parse(readFileSync(path.join(DIR, "backtest", `age-sex-${v}.json`), "utf8")).areas;
const strata = { rest: (r) => !r.code.startsWith("E09"), london: (r) => r.code.startsWith("E09") };
const published = Object.fromEntries(Object.entries(strata).map(([s, keep]) => [s, Object.fromEntries(GROUPS.map((g) => [g, calibrateConformal(back("RO").filter(keep), g, 0.8)]))]));

for (const v of names) {
  const { councils, national } = readVariant(v), codes = Object.keys(councils);
  if (codes.length !== 318 || liveCodes.some((c) => !councils[c])) throw new Error(`${v}: not the 318 councils of the live file`);
  const r = { national: {}, moves: {}, withheld: { today: { councils: 0, years: 0, byYear: {} }, proposed: { councils: 0, years: 0, byYear: {} } }, outsidePublishedRange: {}, belowHalf: {}, ranges: {} };
  for (const y of [2021, ...YEARS]) r.national[y] = Object.fromEntries(GROUPS.map((g) => [g, r2((100 * national[y][g]) / national[y].total)]));
  for (const y of YEARS) {
    r.moves[y] = {}; r.outsidePublishedRange[y] = {};
    const biggest = codes.map((c) => Math.max(...GROUPS.map((g) => Math.abs(councils[c].shares[y][g] - live.areas[c].projections[y][g]))));
    r.moves[y].anyGroup = { median: r2(median(biggest)), largest: r2(Math.max(...biggest)), aPointOrMore: biggest.filter((x) => x >= 0.995).length };
    for (const g of GROUPS) {
      const d = codes.map((c) => r2(councils[c].shares[y][g] - live.areas[c].projections[y][g])), big = d.reduce((m, x, i) => (Math.abs(x) > Math.abs(d[m]) ? i : m), 0);
      r.moves[y][g] = { median: r2(median(d.map(Math.abs))), middle: r2(median(d)), largest: d[big], where: live.areas[codes[big]].areaName, aPointOrMore: d.filter((x) => Math.abs(x) >= 1).length };
      if (y <= 2041) {
        const miss = (keep) => codes.filter((c) => keep({ code: c }) && (councils[c].shares[y][g] < live.areas[c].ranges.years[y][g].low || councils[c].shares[y][g] > live.areas[c].ranges.years[y][g].high)).length;
        r.outsidePublishedRange[y][g] = { rest: miss(strata.rest), london: miss(strata.london) };
      }
    }
    r.belowHalf[y] = codes.filter((c) => councils[c].shares[y].white_british < 50).length;
  }
  r.crossingDecadeChanged = codes.filter((c) => crossing(councils[c].shares) !== crossing(live.areas[c].projections)).length;
  for (const c of codes) {
    const s = councils[c].shares;
    const today = withheldYearsFor({ projections: s, current: { groups: s[2021] } }).years, h = horizonFor(s, councils[c].people2021), proposed = h.from ? YEARS.filter((y) => y >= h.from) : [];
    for (const [k, ys] of [["today", today], ["proposed", proposed]]) if (ys.length) { r.withheld[k].councils++; r.withheld[k].years += ys.length; for (const y of ys) r.withheld[k].byYear[y] = (r.withheld[k].byYear[y] ?? 0) + 1; }
  }
  // The ranges: width if rebuilt on this variant's own errors, and whether today's width would have held them.
  const rows = back(v);
  for (const [s, keep] of Object.entries(strata)) r.ranges[s] = Object.fromEntries(GROUPS.map((g) => {
    const set = rows.filter(keep), was = published[s][g];
    const half = (x) => was.q * (Math.abs(x.start.share2011[g] - x.start.share2001[g]) + was.offset);
    return [g, { widthRatio: r2(calibrateConformal(set, g, 0.8).q / was.q), heldByPublishedWidth: set.filter((x) => Math.abs(x.error[g]) <= half(x)).length, n: set.length }];
  }));
  if (v === "RO") {
    const worst = Math.max(...YEARS.map((y) => r.moves[y].anyGroup.largest));
    if (worst !== 0) throw new Error(`RO does not give the live file's shares: largest gap ${worst}`);
  }
  out.englandAndWales[v] = r;

  if (!existsSync(niFile(v))) throw new Error(`missing ${niFile(v)}: use --run`);
  const doc = JSON.parse(readFileSync(niFile(v), "utf8")), ni = {};
  const base = doc.nation[2021];
  for (const [y, t] of Object.entries(doc.nation)) ni[y] = { shares: Object.fromEntries(Object.entries(t.broad).map(([g, n]) => [g, r2((100 * n) / t.total)])), multiples: Object.fromEntries(Object.entries(t.broad).map(([g, n]) => [g, r2(n / t.total / (base.broad[g] / base.total))])) };
  out.northernIreland[v] = { years: ni, proposedRuleWithholdsFrom: horizonOfForecast(doc).nation.from };
}
writeFileSync(path.join(DIR, "forecasts.json"), JSON.stringify(out, null, 1) + "\n");

const sg = (x) => `${x > 0 ? "+" : ""}${x.toFixed(2)}`, ew = out.englandAndWales, md = ["RO gives the live file's shares in all 318 councils."];
const table = (head, body) => md.push("", `| ${head.join(" | ")} |`, `|${"---|".repeat(head.length)}`, ...body.map((b) => `| ${b.join(" | ")} |`));
table(["England and Wales share", "Year", ...names], GROUPS.flatMap((g) => YEARS.map((y) => [`${g} (${ew.RO.national[2021][g]})`, y, ...names.map((v) => ew[v].national[y][g].toFixed(2))])));
table(["Move from live: median, largest, councils by a point", "Year", ...names.slice(1)], ["anyGroup", ...GROUPS].flatMap((g) => YEARS.map((y) => [g, y, ...names.slice(1).map((v) => { const m = ew[v].moves[y][g]; return `${m.median.toFixed(2)}, ${g === "anyGroup" ? m.largest.toFixed(2) : `${sg(m.largest)} ${m.where}`}, ${m.aPointOrMore}`; })])));
table(["Withheld council-years (councils)", ...names], ["today", "proposed"].map((k) => [k, ...names.map((v) => `${ew[v].withheld[k].years} (${ew[v].withheld[k].councils}) ${JSON.stringify(ew[v].withheld[k].byYear)}`)]));
table(["Councils under 50% White British", ...names], [...YEARS.map((y) => [y, ...names.map((v) => ew[v].belowHalf[y])]), ["crossing decade changed", ...names.map((v) => ew[v].crossingDecadeChanged)]]);
table(["Outside published range: rest (285), London (33)", "Year", ...names.slice(1)], GROUPS.flatMap((g) => [2031, 2041].map((y) => [g, y, ...names.slice(1).map((v) => `${ew[v].outsidePublishedRange[y][g].rest}, ${ew[v].outsidePublishedRange[y][g].london}`)])));
table(["Range width rebuilt / published; back-test held by today's width", "Stratum", ...names], GROUPS.flatMap((g) => ["rest", "london"].map((s) => [g, s, ...names.map((v) => { const x = ew[v].ranges[s][g]; return `${x.widthRatio.toFixed(2)}; ${x.heldByPublishedWidth}/${x.n}`; })])));
table(["Northern Ireland: share, multiple of 2021", "Year", ...names], Object.keys(out.northernIreland.RO.years[2021].shares).flatMap((g) => YEARS.map((y) => [`${g} (${out.northernIreland.RO.years[2021].shares[g]})`, y, ...names.map((v) => { const n = out.northernIreland[v].years[y]; return `${n.shares[g].toFixed(2)}, ${n.multiples[g].toFixed(2)}`; })])));
table(["Northern Ireland", ...names], [["proposed rule withholds from", ...names.map((v) => out.northernIreland[v].proposedRuleWithholdsFrom ?? "nothing")]]);
writeFileSync(path.join(DIR, "forecasts.md"), md.join("\n") + "\n");
console.log(md.join("\n"));
