#!/usr/bin/env node
/**
 * Which published sentences move with a model run.
 *
 * Reads the projection figures ledger (src/data/lookups/projection-claims.json), works
 * out every figure from the live model outputs and from a candidate run, and prints a
 * table: the figure as printed, what the live data gives, what the candidate gives, and
 * whether the sentence would need to change. The rules are the ones the test uses
 * (src/lib/projection-claims.ts), loaded through Vite so this needs no build.
 *
 * Usage:
 *   node scripts/check/projection-claims-report.mjs --candidate <ethnic-projections.json>
 *     [--out-of-sample <out-of-sample-validation.json>]
 *     [--school <school-validation.json>]
 *     [--uk <uk-projections.json>]
 *     [--changed]   only the rows whose sentence needs to change, or that cannot be worked out
 *     [--json]      machine-readable rows instead of the table
 *
 * Without --out-of-sample or --school, the live copy of that file is used for the
 * candidate too. Exit code 0 when no current sentence needs to change, 1 when at least
 * one does, 2 on bad arguments. Historical figures (the release diary, superseded runs)
 * never change and are listed as such; unreproduced figures need checking by hand.
 * A figure whose rule reads a field the candidate carried over unchanged from the live
 * file (religion, the cohort-component endpoint, the stochastic bands: steps a model run
 * may not have reached) is listed as "check by hand", with the field, because comparing
 * it would compare the live run with itself.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const candidatePath = opt("--candidate");
if (!candidatePath) {
  console.error("Usage: node scripts/check/projection-claims-report.mjs --candidate <ethnic-projections.json> [--out-of-sample <file>] [--school <file>] [--changed] [--json]");
  process.exit(2);
}

const readJson = (p) => JSON.parse(fs.readFileSync(path.resolve(root, p), "utf8"));
const live = (f) => readJson(path.join("src/data/live", f));

const { runnerImport } = await import(pathToFileURL(path.join(root, "node_modules/vite/dist/node/index.js")).href);
const { module: rules } = await runnerImport(path.join(root, "src/lib/projection-claims.ts"));

const current = {
  projections: live("ethnic-projections.json"),
  outOfSample: live("out-of-sample-validation.json"),
  schoolValidation: live("school-validation.json"),
  newethpop: live("newethpop-validation.json"),
  uk: live("uk-projections.json"),
};
const candidate = {
  projections: readJson(candidatePath),
  outOfSample: opt("--out-of-sample") ? readJson(opt("--out-of-sample")) : current.outOfSample,
  schoolValidation: opt("--school") ? readJson(opt("--school")) : current.schoolValidation,
  newethpop: current.newethpop,
  uk: opt("--uk") ? readJson(opt("--uk")) : current.uk,
};

const { claims } = readJson("src/data/lookups/projection-claims.json");

const attempt = (m, d) => {
  try {
    return { value: rules.derive(m, d) };
  } catch (e) {
    return { value: null, error: e.message };
  }
};
const show = (v, decimals) => (v == null ? "none" : rules.roundHalfUp(v, decimals).toFixed(decimals));

const rows = claims.map((c) => {
  const row = { id: c.id, file: c.file, quote: c.quote, printed: c.printed, of: c.of, status: c.status, live: "", candidate: "", change: "" };
  if (c.status === "historical") {
    return { ...row, live: "-", candidate: "-", change: "no (history)" };
  }
  if (!c.derivation) {
    return { ...row, live: "?", candidate: "?", change: "check by hand" };
  }
  const now = attempt(current, c.derivation);
  const next = attempt(candidate, c.derivation);
  row.live = show(now.value, c.decimals);
  row.candidate = next.error ? `error: ${next.error}` : show(next.value, c.decimals);
  // A field the candidate did not write (religion, the second model, the stochastic
  // bands) holds the live run's figure: comparing it says nothing about the candidate.
  const carried = rules.carriedField(current, candidate, c.derivation);
  if (carried) {
    row.candidate = "carried";
    row.carried = carried;
    row.change = "check by hand";
  } else if (next.value == null) row.change = "check by hand";
  else row.change = rules.supports(c, next.value) ? "no" : "yes";
  if (c.status === "unreproduced" && row.change === "no") row.change = "check by hand";
  return row;
});

const shown = args.includes("--changed") ? rows.filter((r) => r.change === "yes" || r.change === "check by hand") : rows;

if (args.includes("--json")) {
  console.log(JSON.stringify(shown, null, 2));
} else {
  const cols = [
    ["id", 44],
    ["printed", 9],
    ["live", 8],
    ["candidate", 10],
    ["change", 14],
    ["quote", 0],
  ];
  const cell = (s, w) => (w ? String(s).slice(0, w).padEnd(w) : String(s));
  console.log(cols.map(([k, w]) => cell(k, w)).join(" "));
  let file = "";
  for (const r of shown) {
    if (r.file !== file) {
      file = r.file;
      console.log(`\n${file}`);
    }
    const full = r.carried ? `[${r.carried} not rewritten] ${r.quote}` : r.quote;
    const quote = full.length > 90 ? `${full.slice(0, 87)}...` : full;
    console.log(cols.map(([k, w]) => cell(k === "quote" ? quote : r[k], w)).join(" "));
  }
  const tally = (s) => rows.filter((r) => r.change === s).length;
  console.log(
    `\n${rows.length} figures: ${tally("yes")} need the sentence changed, ${tally("no")} unchanged, ` +
      `${tally("check by hand")} to check by hand, ${tally("no (history)")} historical.`,
  );
}

process.exit(rows.some((r) => r.change === "yes") ? 1 : 0);
