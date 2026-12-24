#!/usr/bin/env node
/**
 * The publishing step for model v8.1: checks a finished `npm run model:v81` run and,
 * with --publish, writes its outputs into src/data/live.
 *
 *   node scripts/model/publish_v81.mjs [--from data/model/v81]            # check only
 *   node scripts/model/publish_v81.mjs [--from data/model/v81] --publish  # check, then write
 *
 * Nothing is copied by hand. Every file written is the run's own output, checked
 * against the sha256 the run recorded when the step that wrote it finished, so a file
 * edited after the run is refused. The back-test is published through
 * publish_out_of_sample.mjs's buildPublished(), with the withdrawn band's check and
 * the uncapped comparison with NEWETHPOP.
 *
 * Refuses (exit 1), before writing anything, unless:
 *   - the run finished every step, from a clean working tree;
 *   - the projection file is model 8.1 and projects every council with a profile
 *     (the 318 of the live file), each year 2031 to 2061, six groups within 0 to 100
 *     that add up to 100 (within the rounding of six two-place figures);
 *   - totals are within cell rounding of the control totals (the report step's count);
 *   - the ranges meet the contract (validateRangesFile in src/lib/projection-ranges.ts):
 *     2031 and 2041 only, low <= central <= high;
 *   - no area keeps the withdrawn simulation bands (stochastic, confidenceBand2051);
 *   - no published file names a path on the machine that made the run, or holds an
 *     en or em dash.
 *
 * Writes docs/model/v81-publish-record.json: the commit, every input's sha256 from
 * the run records, and every published file's sha256. Then annotate_withheld_years.mjs
 * adds the withheld-years flag to the projection file and records that step under
 * annotations.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { buildPublished, newethpopComparison } from "./publish_out_of_sample.mjs";

const argv = process.argv.slice(2);
const flag = (n, d) => {
  const i = argv.indexOf(n);
  return i >= 0 ? argv[i + 1] : d;
};
const root = process.cwd();
const DIR = flag("--from", "data/model/v81");
const PUBLISH = argv.includes("--publish");
const LIVE = "src/data/live";
const GROUPS = ["white_british", "white_other", "asian", "black", "mixed", "other"];
const YEARS = ["2031", "2041", "2051", "2061"];

/** A path on the machine that made the run, which a published file must never carry. */
const LOCAL_PATH = /"(?:\/Users\/|\/home\/|\/private\/|\/tmp\/|[A-Z]:\\\\)[^"]*"/;
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const errs = [];
const fail = (m) => errs.push(m);

// ---- The run ----
const runsDir = path.join(DIR, "runs");
const summary = readJson(path.join(runsDir, "summary.json"));
if (!summary.finished) fail("the run did not finish");
if (summary.workingTreeChanged) fail("the run was made from a working tree with uncommitted changes");
const records = readdirSync(runsDir).filter((f) => f.endsWith(".run.json")).sort().map((f) => readJson(path.join(runsDir, f)));
for (const r of records) if (r.exitStatus !== 0) fail(`step ${r.step} exited ${r.exitStatus}`);

/** The sha256 the run recorded for a file when the last step that wrote it finished. */
function recordedHash(file) {
  let h = null;
  for (const r of records) for (const w of r.writes ?? []) if (w.path === file) h = w.sha256;
  return h;
}

// The files published, from the candidate folder, under the same names.
const OUTPUTS = [
  "ethnic-projections.json",
  "school-validation.json",
  "language-projections.json",
  "nationality-ethnicity-map.json",
  "model-validation.json",
  "projection-scenarios.json",
];
for (const f of OUTPUTS) {
  const p = path.join(DIR, "live", f);
  if (!existsSync(p)) {
    fail(`${p} is missing`);
    continue;
  }
  const want = recordedHash(p);
  if (!want) fail(`${p}: no step of the run recorded writing it`);
  else if (want !== sha(p)) fail(`${p} has changed since the run wrote it`);
  const text = readFileSync(p, "utf8");
  const local = text.match(LOCAL_PATH);
  if (local) fail(`${p} names a path on this machine: ${local[0]}`);
  const dashes = (text.match(/[\u2013\u2014]/g) ?? []).length;
  if (dashes) fail(`${p} holds ${dashes} en or em dashes`);
}
const RAW = {
  outOfSample: path.join(DIR, "raw", "out-of-sample.json"),
  uncapped: path.join(DIR, "raw", "out-of-sample-uncapped.json"),
  bandCheck: path.join(DIR, "raw", "band-check-total.json"),
};
for (const p of Object.values(RAW)) {
  const want = recordedHash(p);
  if (!existsSync(p)) fail(`${p} is missing`);
  else if (!want) fail(`${p}: no step of the run recorded writing it`);
  else if (want !== sha(p)) fail(`${p} has changed since the run wrote it`);
}
if (errs.length) stop();

// ---- The projection file ----
const cand = readJson(path.join(DIR, "live", "ethnic-projections.json"));
const live = readJson(path.join(LIVE, "ethnic-projections.json"));
if (String(cand.modelVersion) !== "8.1") fail(`modelVersion is ${cand.modelVersion}, not 8.1`);
const codes = Object.keys(cand.areas);
const liveCodes = Object.keys(live.areas);
const missing = liveCodes.filter((c) => !cand.areas[c]);
const extra = codes.filter((c) => !live.areas[c]);
if (missing.length) fail(`councils the live file holds and the run does not: ${missing.join(", ")}`);
if (extra.length) fail(`councils the run holds and the live file does not: ${extra.join(", ")}`);
let worstSum = 0;
for (const c of codes) {
  const a = cand.areas[c];
  if (!a.projections_detail) fail(`${c}: no projections_detail (not projected by this run)`);
  for (const y of YEARS) {
    const s = a.projections?.[y];
    if (!s) {
      fail(`${c} ${y}: no projection`);
      continue;
    }
    let sum = 0;
    for (const g of GROUPS) {
      const v = s[g];
      if (typeof v !== "number" || !(v >= 0 && v <= 100)) fail(`${c} ${y} ${g}: ${v} is not a share within 0 to 100`);
      else sum += v;
    }
    worstSum = Math.max(worstSum, Math.abs(sum - 100));
    // Six figures each rounded to two places can miss 100 by at most 0.03.
    if (Math.abs(sum - 100) > 0.03 + 1e-9) fail(`${c} ${y}: shares add up to ${sum.toFixed(2)}`);
  }
  if (a.stochastic !== undefined || a.confidenceBand2051 !== undefined) fail(`${c}: keeps a withdrawn simulation band`);
}

// ---- Totals against the control totals (the report step's count) ----
const report = readFileSync(path.join(DIR, "candidate-vs-v80.md"), "utf8");
const beyond = report.match(/Differences larger than the rounding could make \((\d+) people\): \*\*(\d+)\*\*/);
const outOfRange = report.match(/Six-group shares outside 0 to 100[^*]*\*\*(\d+)\*\*/);
if (!beyond) fail("the report gives no count of totals beyond rounding");
else if (beyond[2] !== "0") fail(`${beyond[2]} council-years differ from their control totals by more than rounding`);
if (!outOfRange || outOfRange[1] !== "0") fail("the report finds shares outside 0 to 100");
if (recordedHash(path.join(DIR, "candidate-vs-v80.md")) !== sha(path.join(DIR, "candidate-vs-v80.md"))) fail("the report has changed since the run wrote it");

// ---- Ranges ----
const { runnerImport } = await import(pathToFileURL(path.join(root, "node_modules/vite/dist/node/index.js")).href);
const { module: ranges } = await runnerImport(path.join(root, "src/lib/projection-ranges.ts"));
const central = Object.fromEntries(codes.map((c) => [c, cand.areas[c].projections]));
const rangeErrs = ranges.validateRangesFile({ rangesMeta: cand.rangesMeta, areas: cand.areas }, central);
for (const e of rangeErrs.slice(0, 20)) fail(`ranges: ${e}`);
const noRange = codes.filter((c) => !cand.areas[c].ranges);
if (noRange.length) fail(`councils with no range: ${noRange.join(", ")}`);
for (const c of codes) for (const y of Object.keys(cand.areas[c].ranges?.years ?? {})) if (Number(y) > 2041) fail(`${c}: a range for ${y}`);

// ---- The back-test ----
const rawText = readFileSync(RAW.outOfSample, "utf8");
const uncText = readFileSync(RAW.uncapped, "utf8");
const relOf = (p) => path.relative(root, path.resolve(p));
const hashText = (t) => createHash("sha256").update(t).digest("hex");
let published = null;
try {
  const baseFile = path.join(DIR, "inputs", "base_single_year_2021_v81.json");
  const baseText = readFileSync(baseFile, "utf8");
  if (recordedHash(baseFile) && recordedHash(baseFile) !== hashText(baseText)) throw new Error(`${baseFile} has changed since the run read it`);
  const ne = newethpopComparison(JSON.parse(uncText), readJson(path.join(LIVE, "newethpop-validation.json")), { from: relOf(RAW.uncapped), sha256: hashText(uncText), base: JSON.parse(baseText), baseSha256: hashText(baseText) });
  published = buildPublished(JSON.parse(rawText), { bandCheck: readJson(RAW.bandCheck), newethpop: ne, from: relOf(RAW.outOfSample), sha256: hashText(rawText) });
} catch (e) {
  fail(`back-test: ${e.message}`);
}
if (published && published.areasScored !== codes.length) fail(`the back-test scores ${published.areasScored} councils, the run projects ${codes.length}`);

if (errs.length) stop();

console.error(`Checked ${DIR}: model ${cand.modelVersion}, ${codes.length} councils, every year 2031 to 2061 within 0 to 100 and adding to 100 (largest gap ${worstSum.toFixed(2)}), totals within rounding of the control totals, ranges valid for 2031 and 2041 only, no simulation band.`);

if (!PUBLISH) {
  console.error("Check only. Pass --publish to write src/data/live.");
  process.exit(0);
}

// ---- Write ----
const written = [];
for (const f of OUTPUTS) {
  const from = path.join(DIR, "live", f);
  const to = path.join(LIVE, f);
  writeFileSync(to, readFileSync(from));
  written.push({ path: to, from, sha256: sha(to) });
}
const oos = path.join(LIVE, "out-of-sample-validation.json");
writeFileSync(oos, JSON.stringify(published, null, 2) + "\n", "utf8");
written.push({ path: oos, from: `${RAW.outOfSample}, ${RAW.bandCheck}, ${RAW.uncapped}`, sha256: sha(oos) });

const inputs = new Map();
const internal = (p) => p.startsWith(DIR + "/");
for (const r of records) for (const i of r.reads ?? []) if (!internal(i.path) && !inputs.has(i.path)) inputs.set(i.path, i.sha256);
// The held inputs the run checked by sha256 before its first step (data/model/INPUTS.json):
// those any step read, and those declared for v8.1 (the control totals read them itself).
const manifest = readJson("data/model/INPUTS.json");
for (const i of manifest.inputs) {
  if ((inputs.has(i.path) || (i.models ?? []).includes("v8.1")) && i.sha256) inputs.set(i.path, i.sha256);
}
const record = {
  model: "8.1",
  commit: summary.commit,
  runFrom: DIR,
  steps: records.map((r) => r.step),
  inputs: [...inputs].sort(([a], [b]) => a.localeCompare(b)).map(([p, h]) => ({ path: p, sha256: h })),
  published: written,
};
writeFileSync("docs/model/v81-publish-record.json", JSON.stringify(record, null, 2) + "\n", "utf8");
console.error(`Wrote ${written.length} files to ${LIVE} and docs/model/v81-publish-record.json.`);

// The withheld-years flag (src/lib/projection-plausibility.ts), added to the projection
// file after the run's bytes are recorded; it adds fields only and records itself.
const { annotate } = await import("./annotate_withheld_years.mjs");
const ann = await annotate({ root, write: true });
console.error(`Annotated withheld years: ${Object.entries(ann.counts).map(([y, n]) => `${n} at ${y}`).join(", ") || "none"}.`);

function stop() {
  console.error(`Refusing to publish ${DIR}:\n  ${errs.join("\n  ")}`);
  process.exit(1);
}
