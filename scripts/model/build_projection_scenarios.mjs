#!/usr/bin/env node
/**
 * Write the alternatives to the central projection (scripts/model/lib/projection-scenarios.mjs)
 * for the place page explorer.
 *
 *   node scripts/model/build_projection_scenarios.mjs \
 *     --candidate data/model/v81/live/ethnic-projections.json \
 *     --det-raw data/model/v81/raw/det-raw.json \
 *     --sensitivity data/model/v81/raw/sensitivity-3596.json \
 *     --total-cap data/model/v81/raw/total-cap.json \
 *     --control-totals data/model/v81/inputs/control_totals_v81.json \
 *     --control-totals-3596 data/model/v81/inputs/control_totals_3596.json \
 *     --out data/model/v81/live/projection-scenarios.json
 *
 * Every path is required: there are no defaults, so nothing is read from or written to
 * src/data/live by accident. Writing under src/ needs --publish as well (the publishing
 * run, wave 3 of docs/product/ukd-v81-plan-2026-12-14.md).
 *
 * Refuses to write if the central scenario differs from the candidate's central
 * projection in any council, year or group.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256File } from "./lib/inputs.mjs";
import { buildScenarios, centralMismatches } from "./lib/projection-scenarios.mjs";

const argv = process.argv.slice(2);
const NAMES = ["--candidate", "--det-raw", "--sensitivity", "--total-cap", "--control-totals", "--control-totals-3596", "--out"];
const KNOWN = new Set([...NAMES, "--publish"]);
const opts = {};
for (let i = 0; i < argv.length; i++) {
  if (!KNOWN.has(argv[i])) { console.error(`unknown argument "${argv[i]}"`); process.exit(2); }
  if (argv[i] === "--publish") continue;
  const v = argv[i + 1];
  if (!v || v.startsWith("--")) { console.error(`${argv[i]} needs a path`); process.exit(2); }
  opts[argv[i]] = v;
  i++;
}
const missing = NAMES.filter((n) => !opts[n]);
if (missing.length) { console.error(`missing ${missing.join(", ")}`); process.exit(2); }

const out = path.resolve(opts["--out"]);
if (out.startsWith(path.resolve("src") + path.sep) && !argv.includes("--publish")) {
  console.error(`Refusing: ${opts["--out"]} is under src/. Only the publishing run writes there, with --publish.`);
  process.exit(2);
}

const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const files = {
  candidate: opts["--candidate"], detRaw: opts["--det-raw"], sensitivity: opts["--sensitivity"], totalCap: opts["--total-cap"],
  controlTotals: opts["--control-totals"], controlTotals3596: opts["--control-totals-3596"],
};
const sources = {};
for (const [k, f] of Object.entries(files)) sources[k] = { path: f, sha256: await sha256File(f) };

const candidate = read(files.candidate);
const doc = buildScenarios({
  candidate,
  detRaw: read(files.detRaw),
  sensitivity: read(files.sensitivity),
  totalCap: read(files.totalCap),
  controlTotals: read(files.controlTotals),
  controlTotals3596: read(files.controlTotals3596),
  sources,
});
const bad = centralMismatches(doc, candidate);
if (bad.length) {
  console.error(`Refusing: the central scenario differs from the central projection in ${bad.length} places:\n  ${bad.slice(0, 20).join("\n  ")}`);
  process.exit(1);
}
writeFileSync(out, JSON.stringify(doc));
const n = Object.keys(doc.areas).length;
console.log(`Written ${opts["--out"]}: ${n} councils, ${doc.scenarios.length} scenarios; central equals the central projection in every council and year.`);
