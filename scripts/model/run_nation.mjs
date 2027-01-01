#!/usr/bin/env node
/**
 * The model run for Scotland or Northern Ireland. Reached through the v8.1 runner:
 *
 *   node scripts/model/run_v81.mjs --nation northern-ireland --check      # check the input files, write nothing
 *   node scripts/model/run_v81.mjs --nation northern-ireland              # forecast
 *   node scripts/model/run_v81.mjs --nation northern-ireland --back-test  # the one scored back-test
 *   node scripts/model/run_v81.mjs --nation northern-ireland --horizon-check  # read the forecast already made and say which years the proposed rule would withhold
 *       [--national-control from-2026|after-2047] [--national-totals <file>] [--inputs <folder>] [--out-dir <folder>]
 *
 * Scotland is run on its councils. Northern Ireland is run as one area, with no
 * districts. Each has had its one scored back-test, on 31 December 2026: the results are
 * docs/model/SCOTLAND_BACKTEST_RESULT.md and docs/model/NI_BACKTEST_RESULT.md, and neither
 * is made again. The locks that guarded them stay (docs/model/NI_NATIONAL_PROPOSAL.md and
 * docs/model/SCOTLAND_PRE_RUN_CHECKLIST.md).
 * A group under 1,000 people in an area at the latest census
 * gets no figure there (lib/figure-floor.mjs).
 *
 * --movement and --births (docs/model/GROWTH_STUDY_PLAN.md) run a forecast under
 * another growth rule: the second figure of the UK release, or research. They are refused
 * for a back-test, because a nation has one scored run on the published rules. For Scotland
 * the second figure's rule is the only one allowed. The file is named after the rule.
 *
 * --comparisons (Scotland only) makes the two labelled comparisons that go beside the
 * scored run: GM, and a model with nothing fitted. With --back-test they are made after
 * the scored run has been written; alone, they need that run to be there. They have
 * files of their own, and the scored files are only read. No other variant can be run.
 *
 * A forecast of Scotland is refused until docs/model/SCOTLAND_BACKTEST_RESULT.md is there.
 * It is also refused until docs/model/SCOTLAND_FORECAST_PROPOSAL.md is there, its one status
 * line says it is approved, and the treatment it settles is the one written into
 * lib/scotland-treatment.mjs. It is made from committed code, and only as a step of the UK run
 * (npm run model:uk), which names the folders: a bare command, with no --inputs and --out-dir,
 * is refused.
 *
 *   node scripts/model/run_v81.mjs --nation scotland --back-test --comparisons
 *
 * Input files: docs/model/UK_NATION_INPUT_CONTRACT.md. The ratio settings are the
 * published ones and cannot be changed here. Everything is written to
 * data/model/nations/<id>/ (git-ignored); nothing is written under src/. A
 * forecast is a candidate: only scripts/model/publish_uk.mjs publishes one, after its own
 * checks (docs/model/UK_RELEASE_CONTRACT.md, section 4).
 */
import { execFileSync } from "node:child_process";
import { existsSync, linkSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { reportScore, scoreBackTest } from "./lib/backtest-score.mjs";
import { FLOOR } from "./lib/figure-floor.mjs";
import { horizonOfForecast, reportHorizon } from "./lib/horizon-rule.mjs";
import { growthVariant, isPublished, VARIANTS } from "./lib/growth-variants.mjs";
import { ratioSettings } from "./lib/hp-core.mjs";
import { nationConfig } from "./lib/nation-config.mjs";
import { ESTIMATES, NATIONAL_TOTALS, estimatesFor, nationInfo, nationPaths, readProjections, readStage, sha256 } from "./lib/nation-inputs.mjs";
import { nextVersion, reportNextVersion } from "./lib/next-version-rule.mjs";
import { asOneArea, assertSound, backTest, controlAsOneArea, controlReader, forecast, forecastBase, forecastFigures, nationControlTotals, personsByGroup, scotlandBackTestBase } from "./lib/nation-run.mjs";
import { PROPOSAL, reportOneArea, requireApproved, scoreOneArea } from "./lib/one-area-score.mjs";
import { CHECKLIST, requireChecklist, requireChecklistInputs } from "./lib/pre-run-checklist.mjs";
import { SCOTLAND_TREATMENT, treatmentOf } from "./lib/scotland-treatment.mjs";

export const CRITERIA = "docs/model/UK_BACKTEST_CRITERIA.md";
/** No nation is scored while the note is marked as proposed. */
export const criteriaApproved = (text) => { const s = text.match(/^\*\*Status: .*$/gm) ?? []; return s.length === 1 && /^\*\*Status: (limits )?approved\.\*\*/.test(s[0]); };

/** The result note. Once it is written, the scored run has been made, whatever is on this disk. */
export const SCOTLAND_RESULT = "docs/model/SCOTLAND_BACKTEST_RESULT.md";

/** The note on how Scotland's Mixed and Other are treated. No forecast of Scotland is made until the owner has approved it. */
export const SCOTLAND_FORECAST_PROPOSAL = "docs/model/SCOTLAND_FORECAST_PROPOSAL.md";
/** One status line, and it starts with the word approved. "Proposal, not approved" does not. */
export const forecastApproved = (text) => { const s = text.match(/^\*\*Status: .*$/gm) ?? []; return s.length === 1 && /^\*\*Status: approved\b/i.test(s[0]); };

/** On every forecast made here. */
const CANDIDATE = "A candidate. It is published only by scripts/model/publish_uk.mjs, on the owner's yes.";

/** Which version of Scotland's 2021 mix decides. The plain one is printed beside it (docs/model/SCOTLAND_PRE_RUN_CHECKLIST.md). */
export const SCORED_ON = "corrected";

/** The only two models run beside Scotland's scored run (docs/model/SCOTLAND_PRE_RUN_CHECKLIST.md). */
export const COMPARISONS = Object.freeze({
  gm: Object.freeze({ label: "GM: cohorts that grew gain the same number of people, and Mixed births come from a rate shared across Asian, Black, Mixed and Other women", how: Object.freeze({ variant: VARIANTS.GM }) }),
  unfitted: Object.freeze({ label: "Nothing fitted: every cohort ratio is 1.0, with births and the cap as published", how: Object.freeze({ unfitted: true }) }),
});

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
  const value = new Set(["--nation", "--national-control", "--national-totals", "--inputs", "--out-dir", "--movement", "--births"]), on = new Set(["--check", "--back-test", "--comparisons", "--horizon-check"]);
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    if (on.has(argv[i])) opt[argv[i]] = true;
    else if (value.has(argv[i]) && argv[i + 1] && !argv[i + 1].startsWith("--")) opt[argv[i]] = argv[++i];
    else throw new Error(`unknown argument, or no value for it: "${argv[i]}" (flags with --nation: ${[...value, ...on].join(", ")})`);
  }
  const id = opt["--nation"], nation = nationConfig(id), { latest, code: whole } = nationInfo(id);
  const oneArea = nation.unit === "nation";
  const variant = growthVariant({ movement: opt["--movement"], births: opt["--births"] });
  if (!isPublished(variant)) {
    if (opt["--back-test"] || opt["--comparisons"] || opt["--check"] || opt["--horizon-check"]) throw new Error("--movement and --births go with a forecast only: a nation is scored once, on the published rules");
    if (id === "scotland" && !(variant.movement === VARIANTS.GM.movement && variant.births === VARIANTS.GM.births)) throw new Error("for Scotland the only other rule is the second figure's: --movement gain --births shared");
  }
  if (opt["--comparisons"] && (id !== "scotland" || opt["--check"] || opt["--horizon-check"])) throw new Error("--comparisons goes with Scotland's back-test only");
  const scoring = opt["--back-test"] || opt["--comparisons"];
  const nationalTotals = opt["--national-totals"] ?? NATIONAL_TOTALS;
  const root = opt["--inputs"] ?? "data/model/nations";
  const outBase = path.join(opt["--out-dir"] ?? root, id);
  if (path.resolve(outBase).startsWith(path.resolve("src") + path.sep)) throw new Error("nothing is written under src/");
  if (opt["--horizon-check"]) {
    if (opt["--check"] || opt["--back-test"]) throw new Error("--horizon-check only reads a forecast that has been made: use it on its own");
    const made = path.join(outBase, "run", "forecast.json");
    if (!existsSync(made)) throw new Error(`${made}: no forecast to read`);
    const doc = JSON.parse(readFileSync(made, "utf8"));
    if (!doc.nation?.[2021] || !doc.areas) throw new Error(`${made} is not a forecast`);
    console.log(reportHorizon(horizonOfForecast(doc), nation.name));
    return 0;
  }
  if (id === "scotland" && !scoring && !opt["--check"] && !existsSync(SCOTLAND_RESULT)) throw new Error(`No forecast of Scotland is made before its back-test result is written up in ${SCOTLAND_RESULT}. To check the input files, add --check.`);
  const scottish = id === "scotland" && !scoring && !opt["--check"];
  if (scottish) {
    const proposal = existsSync(SCOTLAND_FORECAST_PROPOSAL) ? readFileSync(SCOTLAND_FORECAST_PROPOSAL, "utf8") : "";
    if (!forecastApproved(proposal)) throw new Error(`No forecast of Scotland is made until ${SCOTLAND_FORECAST_PROPOSAL} is there and marked as approved. To check the input files, add --check.`);
    if (!SCOTLAND_TREATMENT || treatmentOf(proposal) !== SCOTLAND_TREATMENT.id) throw new Error(`${SCOTLAND_FORECAST_PROPOSAL} settles the treatment "${treatmentOf(proposal) ?? "none"}", and the one in the runner is "${SCOTLAND_TREATMENT?.id ?? "none"}"`);
    if (!opt["--inputs"] || !opt["--out-dir"]) throw new Error("A forecast of Scotland is made only as a step of the UK run: npm run model:uk");
  }
  // Before any file is read, so that nothing about Scotland's past is worked out while the list is open.
  const checklist = scoring && id === "scotland" ? (existsSync(CHECKLIST) ? readFileSync(CHECKLIST, "utf8") : "") : null;
  if (checklist !== null) {
    requireChecklist(checklist);
    if (opt["--inputs"] || opt["--out-dir"]) throw new Error("Scotland's scored run is made once and kept in one place: --inputs and --out-dir are refused");
    const own = "scripts/model/run_nation.mjs";
    if (!existsSync(own) || realpathSync(own) !== realpathSync(fileURLToPath(import.meta.url))) throw new Error("Scotland's scored run is made from the top of the checkout its code is in");
    if (opt["--back-test"] && existsSync(SCOTLAND_RESULT)) throw new Error(`${SCOTLAND_RESULT} is there already. Scotland has had its one scored run.`);
  }
  const estimates = JSON.parse(readFileSync(ESTIMATES, "utf8"));
  const wanted = opt["--check"] ? ["forecast", "backtest"] : [scoring ? "backtest" : "forecast"];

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
    if (existsSync(nationalTotals)) files.push(nationalTotals);
    else problems.push(`${nationalTotals}: missing (node scripts/model/build_uk_national_totals.mjs)`);
  }
  files.push(ESTIMATES);
  console.log(`${nation.name}: ${files.length} files read, ${problems.length} problem(s)`);
  for (const p of problems) console.log(`  ${p}`);
  const b = stages.backtest;
  if (oneArea) console.log("  note: projected as one area, with no district figures");
  else if (b?.docs[2001]?.coverage === "nation") {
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
  if (scottish && record.workingTreeChanged) throw new Error("A forecast of Scotland is made from committed code: there are uncommitted changes");
  if (checklist !== null && record.workingTreeChanged) throw new Error("Scotland's scored run is made from committed code: there are uncommitted changes");
  if (checklist !== null) {
    const strays = execFileSync("git", ["status", "--porcelain", "--untracked-files=all", "--", "scripts"], { encoding: "utf8" }).split("\n").filter((l) => l.startsWith("??")).map((l) => l.slice(3));
    if (strays.length) throw new Error(`Scotland's scored run is made from committed code: ${strays.join(", ")} not committed`);
  }
  /** once: the file appears whole or not at all, and one that is there is never replaced. */
  const write = (file, doc, { once = false } = {}) => {
    if (existsSync(file) && lstatSync(file).isSymbolicLink()) throw new Error(`refusing to write through a symlink: ${file}`);
    mkdirSync(path.dirname(file), { recursive: true });
    const text = typeof doc === "string" ? doc : JSON.stringify(doc) + "\n";
    if (once) {
      const part = `${file}.part-${process.pid}`;
      writeFileSync(part, text);
      try { linkSync(part, file); } finally { rmSync(part); }
    } else writeFileSync(file, text);
    console.log(`Written ${file}`);
  };
  /** A census as the runner uses it: on its councils, or added into the one area. */
  const one = (doc, groups) => (oneArea && doc.coverage !== "nation" ? { ...doc, areas: asOneArea(doc.areas, groups, whole) } : doc);
  if (!scoring) return runForecast();
  if (oneArea) return runOneAreaBackTest();
  if (!criteriaApproved(readFileSync(CRITERIA, "utf8"))) throw new Error(`${CRITERIA} is still marked as proposed. The limits have to be approved before a nation is scored.`);
  const scoredFile = path.join(outBase, "run", "back-test.json"), comparisonFile = (k) => path.join(outBase, "run", `comparison-${k}.json`);
  if (opt["--back-test"] && existsSync(scoredFile)) throw new Error(`${scoredFile} is there already. One scored run is kept for each nation, pass or fail.`);
  if (opt["--comparisons"]) for (const k of Object.keys(COMPARISONS)) if (existsSync(comparisonFile(k))) throw new Error(`${comparisonFile(k)} is there already. Each comparison is run once and kept.`);
  const councilRun = councilBackTest();
  if (opt["--back-test"]) runBackTest(councilRun);
  if (opt["--comparisons"]) runComparisons(councilRun);
  return 0;

  function runOneAreaBackTest() {
    const { docs, files: read } = stages.backtest;
    const named = Object.fromEntries(read.map((f) => [path.relative(path.join(root, id), f), sha256(f)]));
    requireApproved(existsSync(PROPOSAL) ? readFileSync(PROPOSAL, "utf8") : "", named);
    const out = path.join(outBase, "run", "back-test.json");
    if (existsSync(out)) throw new Error(`${out} is there already. One scored run is kept for each nation, pass or fail.`);
    const groupList = docs.groups.groups, groups = groupList.map((g) => g.code);
    const start = one(docs[2001], groups).areas, base = one(docs[2011], groups).areas, actual = one(docs[latest], groups).areas;
    const run = (capMode) => backTest({ nation, start, base, actual, groupList, settings: PUBLISHED_SETTINGS, capMode });
    const runs = { capped: run("age-sex"), uncapped: run("none") };
    const persons = personsByGroup(actual, groupList)[whole];
    const scores = Object.fromEntries(Object.entries(runs).map(([k, r]) => [k, scoreOneArea(r.areas[0], persons)]));
    const defaults = byBroad(runs.capped.pooledDefaults, groupList), cells = pooledCells(groupList);
    const text = [
      reportOneArea(scores.capped, `${nation.name} as one area, back-test, capped by age and sex to the 2021 population (the scored run, a best case)`),
      `Cells set to 1.0 because 2001 held five people or fewer: ${Object.entries(defaults).map(([g, n]) => `${g} ${n} of ${cells[g]}`).join(", ")}`,
      "", reportOneArea(scores.uncapped, `${nation.name} as one area, the same run with no cap (reported beside it, not scored)`),
    ].join("\n");
    write(out, { ...record, proposal: { path: PROPOSAL, sha256: sha256(PROPOSAL) }, scores, runs });
    write(path.join(outBase, "run", "back-test.txt"), text + "\n");
    console.log(`\n${text}`);
    return 0;
  }

  function runForecast() {
    const { docs } = stages.forecast, groupList = docs.groups.groups, groups = groupList.map((g) => g.code);
    const nationalControl = opt["--national-control"] ?? "from-2026";
    const national = JSON.parse(readFileSync(nationalTotals, "utf8")).nations[nation.name];
    const totals = nationControlTotals({ projections, estimates2025: estimatesFor(id, estimates, 2025), national, nationalControl, to: nation.projectionYears.at(-1) });
    if (oneArea) totals.areas = controlAsOneArea(totals.areas, whole);
    const base = forecastBase(nation, {
      prior: one(docs[2011], groups), latest: one(docs[latest], groups), groups,
      estimates2011: estimatesFor(id, estimates, 2011), estimates2021: estimatesFor(id, estimates, 2021),
    });
    const run = forecast({ ...base, groups, control: controlReader(totals.areas), settings: PUBLISHED_SETTINGS, ...(isPublished(variant) ? {} : { variant, groupList }), ...(id === "scotland" ? { hold: SCOTLAND_TREATMENT.hold } : {}) });
    const defaults = byBroad(run.pooledDefaults, groupList);
    write(path.join(outBase, "control_totals.json"), { label: `${nation.name} control totals (${nationalControl})`, meta: { ...record, construction: "the site's own, from the publisher's council projections and ONS's national projection; neither publisher's own series" }, ...totals });
    write(path.join(outBase, "run", isPublished(variant) ? "forecast.json" : `forecast-${variant.movement}-${variant.births}.json`), {
      ...record, ...(isPublished(variant) ? {} : { growthVariant: variant }), candidate: CANDIDATE, nationalControl,
      ...(id === "scotland" ? { proposal: { path: SCOTLAND_FORECAST_PROPOSAL, sha256: sha256(SCOTLAND_FORECAST_PROPOSAL) }, treatment: SCOTLAND_TREATMENT, held: run.held } : {}),
      conversion: base.nation.conversion, conversionNotes: base.notes, groups: groupList, pooledDefaults: run.pooledDefaults, capStats: run.capStats,
      figures: `A group under ${FLOOR} people in an area at the ${latest} census has no figure there and is in all_other. Each area and the nation are held to this on their own counts.`,
      ...forecastFigures({ areas: run.areas, latestCensus: one(docs[latest], groups).areas, groupList }),
      workings: { note: "The model's own groups in every area, with no floor. For adding up only, never for publication.", areas: run.areas },
    });
    console.log(`  pooled cells set to 1.0: ${Object.entries(defaults).map(([g, n]) => `${g} ${n} of ${pooledCells(groupList)[g]}`).join(", ")}`);
    console.log(`  ${run.held ? `held to everyone's ratio: ${JSON.stringify(run.held)}; ` : ""}cap: ${JSON.stringify(run.capStats)}; control totals: ${JSON.stringify(totals.counts)}`);
    return 0;
  }

  /** The back-test on councils, ready to run for the scored model or a comparison. */
  function councilBackTest() {
    const { docs, councils } = stages.backtest, groupList = docs.groups.groups, groups = groupList.map((g) => g.code);
    if (checklist !== null) requireChecklistInputs(checklist, Object.fromEntries([...stages.backtest.files.map((f) => [path.relative(path.join(root, id), f), sha256(f)]), [ESTIMATES, sha256(ESTIMATES)]]));
    const wholeNation = docs[2001].coverage === "nation"; // nothing but the councils' own ratios can pass (rule 5)
    let start = docs[2001].areas, base = docs[2011].areas, actuals = { "2021 census": docs[latest].areas }, intervalNotes = null;
    if (id === "scotland") {
      if (wholeNation) throw new Error("Scotland's 2001 census has to be on councils to be moved to mid-year");
      const moved = scotlandBackTestBase({
        c2001: docs[2001], c2011: docs[2011], c2022: docs[2022], groups, estimates2001: docs.estimates2001.areas,
        estimates2011: estimatesFor(id, estimates, 2011), estimates2021: estimatesFor(id, estimates, 2021),
      });
      ({ start, base } = moved);
      actuals = moved.actual;
      intervalNotes = moved.notes;
    }
    const run = (capMode, how) => Object.fromEntries(Object.entries(actuals).map(([v, actual]) => [v, backTest({ nation, start, wholeNation, startTotals: docs[2001].councilTotals, base, actual, groupList, settings: PUBLISHED_SETTINGS, capMode, ...how })]));
    const score = (runs) => scoreBackTest({
      versions: Object.fromEntries(Object.entries(runs).map(([v, r]) => [v, r.areas])),
      codes: councils, pooledDefaults: byBroad(Object.values(runs)[0].pooledDefaults, groupList), pooledCells: pooledCells(groupList), pastTables: !wholeNation,
      persons: personsByGroup(docs[latest].areas, groupList), ...(id === "scotland" ? { scoredOn: SCORED_ON } : {}),
    });
    /** Both cap modes, scored. With no argument it is the published model. */
    return (how = {}) => {
      const runs = { capped: run("age-sex", how), uncapped: run("none", how) };
      assertSound(runs, councils.length);
      return { scores: { capped: score(runs.capped), uncapped: score(runs.uncapped) }, runs, ...(intervalNotes ? { intervalNotes } : {}) };
    };
  }

  function runBackTest(councilRun) {
    const { scores, runs, intervalNotes } = councilRun();
    const empty = Object.values(runs).flatMap((r) => Object.values(r)).reduce((t, r) => t + r.capStats.emptyCells, 0);
    const text = [
      reportScore(scores.capped, `${nation.name}, back-test, capped by age and sex to the 2021 population (the scored run, a best case)`),
      ...(id === "scotland" ? ["The 2021 mix scored against is an estimate carried back from the 2022 census, not a count."] : []),
      `Empty cells (people to place and nobody modelled to carry them): ${empty}`,
      "", reportScore(scores.uncapped, `${nation.name}, the same run with no cap (reported beside it, not scored)`, { unscored: "Not scored. The result is the capped run's alone." }),
    ].join("\n");
    write(scoredFile, { ...record, criteria: { path: CRITERIA, sha256: sha256(CRITERIA) }, ...(checklist !== null ? { checklist: { path: CHECKLIST, sha256: sha256(CHECKLIST) } } : {}), ...(intervalNotes ? { intervalNotes } : {}), scores, runs }, { once: true });
    write(path.join(outBase, "run", "back-test.txt"), text + "\n", { once: true });
    console.log(`\n${text}`);
  }

  /** The two labelled comparisons. The scored record is read, never opened for writing, and checked again at the end. */
  function runComparisons(councilRun) {
    if (!existsSync(scoredFile)) throw new Error(`${scoredFile}: no scored run to set a comparison beside. The scored run comes first.`);
    const before = sha256(scoredFile), scored = JSON.parse(readFileSync(scoredFile, "utf8"));
    if (scored.commit !== record.commit || JSON.stringify(scored.inputs) !== JSON.stringify(record.inputs) || scored.checklist?.sha256 !== sha256(CHECKLIST)) throw new Error("a comparison is made from the same commit, checklist and input files as the scored run, and these are not");
    const unscored = "A comparison and not a test. It does not change the result of the scored run, whatever it shows.";
    const rows = (runs) => Object.fromEntries(Object.entries(runs.capped).map(([v, r]) => [v, r.areas]));
    for (const [k, { label, how }] of Object.entries(COMPARISONS)) {
      const { scores, runs } = councilRun(how);
      // No outcome is kept: nothing here is a pass or a fail.
      const kept = Object.fromEntries(Object.entries(scores).map(([c, s]) => [c, { councils: s.councils, scoredOn: s.scoredOn, groups: s.groups, figures: s.figures }]));
      const next = k === "gm" ? nextVersion(rows(scored.runs), rows(runs)) : null;
      const text = [
        reportScore(scores.capped, `COMPARISON, NOT A TEST. ${nation.name}, ${label}. Capped by age and sex to the 2021 population`, { unscored }),
        "", reportScore(scores.uncapped, `COMPARISON, NOT A TEST. ${nation.name}, the same with no cap`, { unscored }),
        ...(next ? ["", reportNextVersion(next)] : []),
      ].join("\n");
      write(comparisonFile(k), { comparison: k, label, note: "A comparison and not a test. The result is the scored run's alone. In the scores, pass: true means only that a figure is within the limit.", scoredRun: { path: scoredFile, sha256: before }, ...record, checklist: { path: CHECKLIST, sha256: sha256(CHECKLIST) }, ...(next ? { nextVersion: next } : {}), scores: kept, runs }, { once: true });
      write(comparisonFile(k).replace(/json$/, "txt"), text + "\n", { once: true });
      console.log(`\n${text}`);
    }
    if (sha256(scoredFile) !== before) throw new Error(`${scoredFile} changed while the comparisons ran`);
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
