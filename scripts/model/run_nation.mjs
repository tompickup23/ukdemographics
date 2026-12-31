#!/usr/bin/env node
/**
 * The model run for Scotland or Northern Ireland. Reached through the v8.1 runner:
 *
 *   node scripts/model/run_v81.mjs --nation northern-ireland --check      # check the input files, write nothing
 *   node scripts/model/run_v81.mjs --nation northern-ireland              # forecast
 *   node scripts/model/run_v81.mjs --nation northern-ireland --back-test  # the one scored back-test
 *       [--national-control from-2026|after-2047] [--inputs <folder>] [--out-dir <folder>]
 *
 * Input files: docs/model/UK_NATION_INPUT_CONTRACT.md. The ratio settings are the
 * published ones and cannot be changed here. Everything is written to
 * data/model/nations/<id>/ (git-ignored); nothing is written under src/. A
 * forecast is a candidate and is not for publication: a nation needs its
 * back-test first (docs/model/UK_BACKTEST_CRITERIA.md).
 */
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { reportScore, scoreBackTest } from "./lib/backtest-score.mjs";
import { ratioSettings } from "./lib/hp-core.mjs";
import { nationConfig } from "./lib/nation-config.mjs";
import { ESTIMATES, NATIONAL_TOTALS, estimatesFor, nationInfo, nationPaths, readProjections, readStage, sha256 } from "./lib/nation-inputs.mjs";
import { addUp, backTest, controlReader, forecast, forecastBase, nationControlTotals, scotlandBackTestBase } from "./lib/nation-run.mjs";

export const CRITERIA = "docs/model/UK_BACKTEST_CRITERIA.md";
/** The limits are proposals until the note says otherwise, and no nation is scored before then. */
export const criteriaApproved = (text) => !/\*\*Status: proposed, not approved/.test(text);

/** Published settings only (rule 1), whatever the environment says. */
export const PUBLISHED_SETTINGS = ratioSettings({ CCR_SHRINKAGE: "1", CCR_SHRINK_K: "25" });

const byBroad = (counts, groups) => {
  const out = {};
  for (const g of groups) out[g.broad] = (out[g.broad] ?? 0) + counts[g.code];
  return out;
};

/** Pooled cells in all: each group, both sexes, every age that has a cohort ten years on. */
const pooledCells = (groups) => byBroad(Object.fromEntries(groups.map((g) => [g.code, 2 * 81])), groups);

function main(argv) {
  const value = new Set(["--nation", "--national-control", "--inputs", "--out-dir"]), on = new Set(["--check", "--back-test"]);
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    if (on.has(argv[i])) opt[argv[i]] = true;
    else if (value.has(argv[i]) && argv[i + 1] && !argv[i + 1].startsWith("--")) opt[argv[i]] = argv[++i];
    else throw new Error(`unknown argument, or no value for it: "${argv[i]}" (flags with --nation: ${[...value, ...on].join(", ")})`);
  }
  const id = opt["--nation"], nation = nationConfig(id), { latest } = nationInfo(id);
  const root = opt["--inputs"] ?? "data/model/nations";
  const outBase = path.join(opt["--out-dir"] ?? root, id);
  if (path.resolve(outBase).startsWith(path.resolve("src") + path.sep)) throw new Error("nothing is written under src/");
  const estimates = JSON.parse(readFileSync(ESTIMATES, "utf8"));
  const wanted = opt["--check"] ? ["forecast", "backtest"] : [opt["--back-test"] ? "backtest" : "forecast"];

  const problems = [], stages = {};
  for (const s of wanted) {
    stages[s] = readStage(id, s, { root, estimates });
    problems.push(...stages[s].problems);
  }
  const files = wanted.flatMap((s) => stages[s].files);
  let projections = null;
  if (wanted.includes("forecast")) {
    const p = readProjections(id, { root, estimates });
    problems.push(...p.problems);
    projections = p.doc;
    if (p.doc) files.push(p.file);
    if (existsSync(NATIONAL_TOTALS)) files.push(NATIONAL_TOTALS);
    else problems.push(`${NATIONAL_TOTALS}: missing (node scripts/model/build_uk_national_totals.mjs)`);
  }
  files.push(ESTIMATES);
  console.log(`${nation.name}: ${files.length} files read, ${problems.length} problem(s)`);
  for (const p of problems) console.log(`  ${p}`);
  const b = stages.backtest;
  if (b?.docs[2001]?.coverage === "nation") {
    console.log("  note: 2001 is held for the whole nation only, so rule 5 of the back-test criteria is not met and the back-test cannot be a pass");
    if (!b.docs[2001].councilTotals) console.log("  note: no councilTotals for 2001, so test 4 cannot be applied");
  }
  if (problems.length || opt["--check"]) return problems.length ? 1 : 0;

  const record = {
    nation: id,
    commit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    workingTreeChanged: execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], { encoding: "utf8" }).trim() !== "",
    startedAt: new Date().toISOString(),
    settings: PUBLISHED_SETTINGS,
    inputs: files.map((f) => ({ path: f, sha256: sha256(f) })),
  };
  const write = (file, doc) => {
    if (existsSync(file) && lstatSync(file).isSymbolicLink()) throw new Error(`refusing to write through a symlink: ${file}`);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, typeof doc === "string" ? doc : JSON.stringify(doc) + "\n");
    console.log(`Written ${file}`);
  };
  return opt["--back-test"] ? runBackTest() : runForecast();

  function runForecast() {
    const { docs } = stages.forecast, groupList = docs.groups.groups, groups = groupList.map((g) => g.code);
    const nationalControl = opt["--national-control"] ?? "from-2026";
    const national = JSON.parse(readFileSync(NATIONAL_TOTALS, "utf8")).nations[nation.name];
    const totals = nationControlTotals({ projections, estimates2025: estimatesFor(id, estimates, 2025), national, nationalControl });
    const base = forecastBase(nation, {
      prior: docs[2011], latest: docs[latest], groups,
      estimates2011: estimatesFor(id, estimates, 2011), estimates2021: estimatesFor(id, estimates, 2021),
    });
    const run = forecast({ ...base, groups, control: controlReader(totals.areas), settings: PUBLISHED_SETTINGS });
    const defaults = byBroad(run.pooledDefaults, groupList);
    write(path.join(outBase, "control_totals.json"), { label: `${nation.name} control totals (${nationalControl})`, meta: { ...record, construction: "the site's own, from the publisher's council projections and ONS's national projection; neither publisher's own series" }, ...totals });
    write(path.join(outBase, "run", "forecast.json"), {
      ...record, candidate: "Not for publication: the nation has no approved back-test.", nationalControl,
      conversion: base.nation.conversion, conversionNotes: base.notes, groups: groupList, pooledDefaults: run.pooledDefaults, capStats: run.capStats,
      areas: Object.fromEntries(Object.entries(run.areas).map(([c, years]) => [c, Object.fromEntries(Object.entries(years).map(([y, v]) => [y, { total: v.total, eth: v.eth, broad: addUp(v.eth, groupList, "broad"), uk: addUp(v.eth, groupList, "uk") }]))])),
    });
    console.log(`  pooled cells set to 1.0: ${Object.entries(defaults).map(([g, n]) => `${g} ${n} of ${pooledCells(groupList)[g]}`).join(", ")}`);
    console.log(`  cap: ${JSON.stringify(run.capStats)}; control totals: ${JSON.stringify(totals.counts)}`);
    return 0;
  }

  function runBackTest() {
    if (!criteriaApproved(readFileSync(CRITERIA, "utf8"))) throw new Error(`${CRITERIA} is still marked as proposed. The limits have to be approved before a nation is scored.`);
    const out = path.join(outBase, "run", "back-test.json");
    if (existsSync(out)) throw new Error(`${out} is there already. One scored run is kept for each nation, pass or fail.`);
    const { docs, councils } = stages.backtest, groupList = docs.groups.groups, groups = groupList.map((g) => g.code);
    const wholeNation = docs[2001].coverage === "nation";
    let start = docs[2001].areas, base = docs[2011].areas, actuals = { "2021 census": docs[latest].areas };
    if (id === "scotland") {
      if (wholeNation) throw new Error("Scotland's 2001 census has to be on councils to be moved to mid-year");
      const moved = scotlandBackTestBase({
        c2001: docs[2001], c2011: docs[2011], c2022: docs[2022], groups, estimates2001: docs.estimates2001.areas,
        estimates2011: estimatesFor(id, estimates, 2011), estimates2021: estimatesFor(id, estimates, 2021),
      });
      ({ start, base } = moved);
      actuals = moved.actual;
    }
    const run = (capMode) => Object.fromEntries(Object.entries(actuals).map(([v, actual]) => [v, backTest({ nation, start, wholeNation, startTotals: docs[2001].councilTotals, base, actual, groupList, settings: PUBLISHED_SETTINGS, capMode })]));
    const score = (runs) => scoreBackTest({
      versions: Object.fromEntries(Object.entries(runs).map(([v, r]) => [v, r.areas])),
      codes: councils, pooledDefaults: byBroad(Object.values(runs)[0].pooledDefaults, groupList), pooledCells: pooledCells(groupList), pastTables: !wholeNation,
    });
    const capped = run("age-sex"), uncapped = run("none");
    const scores = { capped: score(capped), uncapped: score(uncapped) };
    const text = [
      reportScore(scores.capped, `${nation.name}, back-test, capped by age and sex to the 2021 population (the scored run, a best case)`),
      ...(id === "scotland" ? ["The 2021 mix scored against is an estimate carried back from the 2022 census, not a count."] : []),
      "", reportScore(scores.uncapped, `${nation.name}, the same run with no cap (reported beside it, not scored)`),
    ].join("\n");
    write(out, { ...record, criteria: { path: CRITERIA, sha256: sha256(CRITERIA) }, scores, runs: { capped, uncapped } });
    write(path.join(outBase, "run", "back-test.txt"), text + "\n");
    console.log(`\n${text}`);
    return 0;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    console.error(err.message);
    process.exitCode = 2;
  }
}
