#!/usr/bin/env node
/**
 * The UK release run, end to end (docs/model/UK_RELEASE_CONTRACT.md, section 4.1).
 *
 *   npm run model:uk                     # run every step into data/model/uk/
 *   npm run model:uk -- --check          # verify inputs and print the steps; run nothing
 *   npm run model:uk -- --from ni-base   # start at a step (earlier outputs must exist)
 *   npm run model:uk -- --out-dir data/model/uk-trial
 *
 * The steps are in scripts/model/lib/uk-steps.mjs. Nothing is written under src/ or docs/:
 * the script refuses to start if a step would write there or through a symlink. Every step
 * writes a run record to <out-dir>/runs/, with the commit, the sha256 of every file read and
 * written, and its exit status. The run stops at the first step that fails.
 *
 * SCOTLAND IS HELD until its proposal is approved AND its treatment is written into the
 * runner (lib/scotland-treatment.mjs). Until then its steps are listed, not run, and named
 * under `held` in runs/summary.json, and publish_uk.mjs refuses the run. No step makes a
 * back-test of Scotland or of Northern Ireland.
 *
 * The output is a candidate. Only publish_uk.mjs --publish writes to src/data/live.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { closeSync, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { linkInput, loadManifest, sha256File, verifyInput } from "./lib/inputs.mjs";
import { backTestDifferences, outputDifferences, scotlandReady } from "./lib/uk-checks.mjs";
import { FURTHER, furtherDifferences } from "./lib/further-year.mjs";
import { LIMITS_THROUGH } from "./lib/horizon-design.mjs";
import { LAST_YEAR, projectionYears } from "./lib/projection-years.mjs";
import { ukSteps, UK_OUT } from "./lib/uk-steps.mjs";
import { zeroNoiseMismatches } from "./lib/v81-steps.mjs";

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

/** Records left by a run whose steps were numbered another way. They would speak for this one. */
export const staleRecords = (names, steps) => {
  const now = new Set(steps.map((s, n) => recordName(n, s)));
  return names.filter((f) => f.endsWith(".run.json") && !now.has(f));
};
const recordName = (n, s) => `${String(n + 1).padStart(2, "0")}-${s.id}.run.json`;

/** Steps that would write where no step may, as sentences. */
export function badWrites(steps, root = process.cwd()) {
  const banned = ["src", "docs"].map((d) => path.resolve(root, d) + path.sep);
  return steps.flatMap((s) => s.writes.flatMap((w) => {
    const abs = path.resolve(root, w);
    if (banned.some((b) => abs.startsWith(b))) return [`step ${s.id} would write ${w}`];
    return existsSync(abs) && lstatSync(abs).isSymbolicLink() ? [`step ${s.id} would write through a symlink: ${w}`] : [];
  }));
}

/** The checks a step makes itself, with no script or after one. Returns the problems found. */
function checkStep(s) {
  if (s.compare) return zeroNoiseMismatches(...s.compare.map(readJson));
  if (s.sameScores) return backTestDifferences(...s.sameScores.map(readJson));
  if (s.sameToLast) return s.sameToLast.flatMap(([kind, own, longer]) => furtherDifferences(kind, readJson(own), readJson(longer)));
  if (s.sameOutputs) return outputDifferences(...s.sameOutputs.map(readJson));
  return [];
}

async function main(argv) {
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--check") opt.check = true;
    else if (["--out-dir", "--from"].includes(argv[i]) && argv[i + 1]) opt[argv[i].slice(2)] = argv[++i];
    else throw new Error(`unknown argument "${argv[i]}" (flags: --check, --out-dir <folder>, --from <step>)`);
  }
  const outDir = opt["out-dir"] ?? UK_OUT;
  const steps = ukSteps({ outDir, scotland: scotlandReady() });
  const startAt = opt.from ? steps.findIndex((s) => s.id === opt.from) : 0;
  if (startAt < 0) throw new Error(`--from: no step "${opt.from}" (steps: ${steps.map((s) => s.id).join(", ")})`);
  if (LAST_YEAR > LIMITS_THROUGH) throw new Error(`Refusing: the last projected year is ${LAST_YEAR}, and the horizon design is approved to ${LIMITS_THROUGH}`);
  const bad = badWrites(steps);
  if (bad.length) throw new Error(`Refusing: ${bad.join("; ")}`);

  const live = steps.filter((s) => !s.heldUntil), held = steps.filter((s) => s.heldUntil);
  const manifest = loadManifest(), reads = new Set(live.flatMap((s) => s.reads));
  const needed = manifest.inputs.filter((i) => reads.has(i.path) || (i.models ?? []).includes("v8.1"));
  let failures = 0;
  for (const input of needed) {
    if (!opt.check) linkInput(manifest, input, process.cwd());
    const v = await verifyInput(input, process.cwd());
    if (!v.ok) { failures++; console.log(`  FAIL ${v.reason === "missing" ? "missing" : "sha256"}  ${input.id}: ${input.path}`); }
  }
  console.log(`Inputs: ${needed.length - failures} of ${needed.length} verified by sha256`);
  const listed = new Set(manifest.inputs.map((i) => i.path)), made = new Set();
  for (const s of live) {
    for (const r of s.reads) if (!listed.has(r) && !made.has(r) && !existsSync(r)) { failures++; console.log(`  FAIL ${s.id} reads ${r}, which no earlier step writes and is not on disk`); }
    if (steps.indexOf(s) >= startAt) for (const w of s.writes) made.add(w);
  }

  console.log(`\nSteps, into ${outDir}/`);
  steps.forEach((s, n) => console.log(`${s.heldUntil ? "HELD" : n < startAt ? "skip" : "    "} ${String(n + 1).padStart(2)}. [${s.runOrder}] ${s.id}\n        ${s.script ? `node ${s.script} ${s.args.join(" ")}` : `(runner) ${s.note}`}${s.stdout ? ` > ${s.stdout}` : ""}`));
  if (held.length) console.log(`\nHeld: ${held.length} steps. ${held[0].heldUntil}`);
  if (failures) throw new Error(`${failures} problem(s); nothing run`);
  if (opt.check) return;

  const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
  const commit = git("rev-parse", "HEAD"), dirty = git("status", "--porcelain", "--untracked-files=no") !== "" || git("status", "--porcelain", "--untracked-files=all", "--", "scripts", "src").includes("??");
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(HP_|CCR_|BREXIT_DAMP$|V2_OUTPUT$)/.test(k)));
  const hashes = async (files) => { const out = []; for (const f of files) out.push({ path: f, sha256: existsSync(f) ? await sha256File(f) : null }); return out; };
  const runs = path.join(outDir, "runs"), summaryFile = path.join(runs, "summary.json");
  mkdirSync(runs, { recursive: true });
  for (const f of staleRecords(readdirSync(runs), steps)) rmSync(path.join(runs, f));
  const done = [];
  const summarise = (finished) => writeFileSync(summaryFile, JSON.stringify({
    commit, workingTreeChanged: dirty, projectedYears: projectionYears(), furtherTotals: FURTHER.year, finished, startedFrom: steps[startAt].id, held: held.map((s) => ({ step: s.id, because: s.heldUntil })), steps: done,
  }, null, 2) + "\n");
  summarise(false);

  for (const [n, s] of steps.entries()) {
    const recordPath = path.join(runs, recordName(n, s));
    if (n >= startAt || s.heldUntil) rmSync(recordPath, { force: true }); // a record left by an earlier run would speak for this one
    if (n < startAt || s.heldUntil) continue;
    for (const w of s.writes) mkdirSync(path.dirname(w), { recursive: true });
    const read = await hashes(s.reads), started = Date.now();
    console.log(`\n== ${n + 1}. [${s.runOrder}] ${s.id}`);
    let status = 0;
    if (s.copy) for (const [a, b] of s.copy) copyFileSync(a, b);
    if (s.script) {
      const fd = s.stdout ? openSync(s.stdout, "w") : undefined;
      const r = spawnSync(process.execPath, ["--max-old-space-size=8192", s.script, ...s.args], { stdio: ["ignore", fd ?? "inherit", "inherit"], env });
      if (fd !== undefined) closeSync(fd);
      status = r.status ?? 1;
    }
    const problems = status === 0 ? checkStep(s) : [];
    if (problems.length) { status = 1; console.error(`  ${problems.length} difference(s): ${problems.slice(0, 5).join("; ")}`); }
    const record = {
      step: s.id, runOrder: s.runOrder, script: s.script, args: s.args, commit, workingTreeChanged: dirty, node: process.version,
      startedAt: new Date(started).toISOString(), seconds: Math.round((Date.now() - started) / 100) / 10, exitStatus: status, reads: read, writes: await hashes(s.writes),
      ...(s.scriptRecord ? { scriptRunRecord: s.scriptRecord } : {}), ...(s.note ? { note: s.note } : {}), ...(problems.length ? { problems: problems.slice(0, 50) } : {}),
    };
    writeFileSync(recordPath, JSON.stringify(record, null, 2) + "\n");
    done.push({ step: s.id, runOrder: s.runOrder, exitStatus: status, seconds: record.seconds, record: recordPath });
    if (status !== 0) { summarise(false); throw new Error(`Step ${s.id} failed; stopped. Record: ${recordPath}`); }
  }
  summarise(true);
  console.log(`\nDone: ${done.length} steps${held.length ? `, ${held.length} held` : ""}. A candidate, not for publication.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exitCode = 1; });
}
