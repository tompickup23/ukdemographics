#!/usr/bin/env node
/**
 * The v8.1 candidate run, end to end, in docs/model/RUN_ORDER.md order.
 *
 *   npm run model:v81                       # run every step into data/model/v81/
 *   npm run model:v81 -- --check            # verify inputs and print the steps; run nothing
 *   npm run model:v81 -- --from forward     # start at a step (earlier outputs must exist)
 *   npm run model:v81 -- --with-stochastic  # add RUN_ORDER 3.2, over an hour
 *   npm run model:v81 -- --with-stochastic --simulations 50
 *   npm run model:v81 -- --out-dir data/model/v81-trial
 *   npm run model:v81 -- --nation northern-ireland --check   # another nation: scripts/model/run_nation.mjs
 *
 * The steps are listed in scripts/model/lib/v81-steps.mjs. The output folder is
 * git-ignored (data/model/*). Nothing is written under src/: the script refuses
 * to start if any step would write there or through a symlink. Files under
 * src/data/live are read only (the forward model's site input, the language
 * file it copies, the Home Office tables step 4.9 reads).
 *
 * Every step writes a run record to <out-dir>/runs/<nn>-<id>.run.json: the
 * script, its arguments, the commit, the sha256 of every file it read (taken
 * before it ran) and wrote (after), and its exit status. Scripts that keep their
 * own record (the forward model) still write it beside their output.
 *
 * The candidate is not a result. Its numbers are not for quoting until the
 * publishing run (wave 3 of docs/product/ukd-v81-plan-2026-12-14.md).
 */
import { spawnSync, execFileSync } from "node:child_process";
import { copyFileSync, existsSync, lstatSync, mkdirSync, openSync, closeSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadManifest, linkInput, verifyInput, sha256File } from "./lib/inputs.mjs";
import { SKIPPED, v81Steps, zeroNoiseMismatches } from "./lib/v81-steps.mjs";

const argv = process.argv.slice(2);
// Another nation has its own inputs and its own runner; England and Wales is everything below.
if (argv.includes("--nation")) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("./run_nation.mjs", import.meta.url)), ...argv], { stdio: "inherit" });
  process.exit(r.status ?? 1);
}
const flag = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const KNOWN = new Set(["--check", "--with-stochastic", "--simulations", "--out-dir", "--from"]);
for (let i = 0; i < argv.length; i++) {
  if (!KNOWN.has(argv[i])) {
    console.error(`unknown argument "${argv[i]}" (flags: ${[...KNOWN].join(", ")})`);
    process.exit(2);
  }
  if (["--simulations", "--out-dir", "--from"].includes(argv[i])) i++;
}

const CHECK = argv.includes("--check");
const outDir = flag("--out-dir") ?? "data/model/v81";
const simulations = flag("--simulations") ? Number(flag("--simulations")) : undefined;
if (simulations !== undefined && !(Number.isInteger(simulations) && simulations > 0)) {
  console.error("--simulations takes a whole number above 0");
  process.exit(2);
}
const steps = v81Steps({ outDir, withStochastic: argv.includes("--with-stochastic"), simulations });
const from = flag("--from");
const startAt = from ? steps.findIndex((s) => s.id === from) : 0;
if (startAt < 0) {
  console.error(`--from: no step "${from}" (steps: ${steps.map((s) => s.id).join(", ")})`);
  process.exit(2);
}

// ---- Guards: nothing under src/, nothing through a symlink ----
const SRC = path.resolve("src") + path.sep;
for (const s of steps) {
  for (const w of s.writes) {
    const abs = path.resolve(w);
    if (abs.startsWith(SRC)) {
      console.error(`Refusing: step ${s.id} would write ${w}, under src/`);
      process.exit(2);
    }
    if (existsSync(abs) && lstatSync(abs).isSymbolicLink()) {
      console.error(`Refusing: step ${s.id} would write through a symlink: ${w}`);
      process.exit(2);
    }
  }
}

// ---- Inputs ----
const manifest = loadManifest(path.resolve("data/model/INPUTS.json"));
const readPaths = new Set(steps.flatMap((s) => s.reads));
const needed = manifest.inputs.filter((i) => readPaths.has(i.path) || (i.models ?? []).includes("v8.1"));
let failures = 0;
console.log(`Inputs (${needed.length} from data/model/INPUTS.json)${CHECK ? ", verify only" : ""}`);
for (const input of needed) {
  if (!CHECK) {
    const res = linkInput(manifest, input, process.cwd());
    if (res.status === "held_missing") console.log(`  missing held copy  ${input.id}: ${res.target}`);
  }
  const v = await verifyInput(input, process.cwd());
  if (!v.ok) {
    failures++;
    console.log(`  FAIL ${v.reason === "missing" ? "missing" : "sha256"}  ${input.id}: ${input.path}`);
  }
}
console.log(`  ${needed.length - failures} of ${needed.length} verified`);

const manifestPaths = new Set(manifest.inputs.map((i) => i.path));
const madeBy = new Map();
const unmet = [];
steps.forEach((s, n) => {
  for (const r of s.reads) {
    if (manifestPaths.has(r) || madeBy.has(r)) continue;
    // Before --from, earlier steps' outputs must already be on disk.
    if (!existsSync(r)) unmet.push(`${s.id} reads ${r}, which no earlier step writes and is not on disk`);
  }
  if (n >= startAt) for (const w of s.writes) madeBy.set(w, s.id);
});
for (const u of unmet) console.log(`  FAIL ${u}`);
failures += unmet.length;

// ---- Steps ----
console.log(`\nSteps, into ${outDir}/`);
steps.forEach((s, n) => {
  const mark = n < startAt ? "skip" : "    ";
  const cmd = s.script ? `node ${s.script} ${s.args.join(" ")}` : `(orchestrator) ${s.note}`;
  console.log(`${mark} ${String(n + 1).padStart(2)}. [${s.runOrder}] ${s.id}\n        ${cmd}${s.stdout ? ` > ${s.stdout}` : ""}`);
});
for (const s of SKIPPED) console.log(`  not run [${s.runOrder}] ${s.script}: ${s.reason}`);
if (!argv.includes("--with-stochastic")) console.log("  not run [3.2] run_stochastic_hp.mjs (full run, over an hour): add --with-stochastic");

if (CHECK || failures) {
  if (failures) console.error(`\n${failures} problem(s); nothing run`);
  process.exit(failures ? 1 : 0);
}

// ---- Run ----
const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const dirty = execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], { encoding: "utf8" }).trim() !== "";
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(HP_|CCR_|BREXIT_DAMP$|V2_OUTPUT$)/.test(k)));
const hashes = async (files) => {
  const out = [];
  for (const f of files) out.push({ path: f, sha256: existsSync(f) ? await sha256File(f) : null });
  return out;
};
mkdirSync(path.join(outDir, "runs"), { recursive: true });
const summary = [];

for (let n = startAt; n < steps.length; n++) {
  const s = steps[n];
  for (const w of s.writes) mkdirSync(path.dirname(w), { recursive: true });
  const reads = await hashes(s.reads);
  const started = Date.now();
  console.log(`\n== ${n + 1}. [${s.runOrder}] ${s.id}`);
  let status = 0;
  let detail;
  if (s.copy) {
    for (const [a, b] of s.copy) copyFileSync(a, b);
  } else if (s.compare) {
    const [det, sto] = s.compare.map((f) => JSON.parse(readFileSync(f, "utf8")));
    const bad = zeroNoiseMismatches(det, sto);
    detail = { areas: Object.keys(det.areas ?? {}).length, mismatches: bad.length, first: bad.slice(0, 10) };
    console.log(`  zero-noise check: ${detail.areas} areas, ${bad.length} mismatches`);
    if (bad.length) status = 1;
  } else {
    let fd;
    if (s.stdout) fd = openSync(s.stdout, "w");
    const r = spawnSync(process.execPath, [s.script, ...s.args], { stdio: ["ignore", fd ?? "inherit", "inherit"], env });
    if (fd !== undefined) closeSync(fd);
    status = r.status ?? 1;
  }
  const record = {
    step: s.id, runOrder: s.runOrder, script: s.script, args: s.args,
    commit, workingTreeChanged: dirty, node: process.version,
    startedAt: new Date(started).toISOString(), seconds: Math.round((Date.now() - started) / 100) / 10,
    exitStatus: status, reads, writes: await hashes(s.writes),
    ...(s.scriptRecord ? { scriptRunRecord: s.scriptRecord } : {}),
    ...(s.note ? { note: s.note } : {}),
    ...(detail ? { detail } : {}),
  };
  const recordPath = path.join(outDir, "runs", `${String(n + 1).padStart(2, "0")}-${s.id}.run.json`);
  writeFileSync(recordPath, JSON.stringify(record, null, 2) + "\n", "utf8");
  summary.push({ step: s.id, runOrder: s.runOrder, exitStatus: status, seconds: record.seconds, record: recordPath });
  if (status !== 0) {
    console.error(`Step ${s.id} failed (exit ${status}); stopped. Record: ${recordPath}`);
    writeFileSync(path.join(outDir, "runs", "summary.json"), JSON.stringify({ commit, finished: false, steps: summary }, null, 2) + "\n");
    process.exit(1);
  }
}
writeFileSync(path.join(outDir, "runs", "summary.json"), JSON.stringify({ commit, workingTreeChanged: dirty, finished: true, steps: summary }, null, 2) + "\n");
console.log(`\nDone: ${summary.length} steps. Candidate ${path.join(outDir, "live", "ethnic-projections.json")} (scratch, not for publication)`);
