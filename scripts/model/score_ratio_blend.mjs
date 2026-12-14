#!/usr/bin/env node
/**
 * Cohort change ratios against differences and blends of the two (register row
 * R659), research only. Reads validate_out_of_sample.mjs runs made with
 * --band-inputs for a fixed set of variants chosen before any was scored:
 *
 *   ccr    pure ratios (the published model)        --ratio-mode ccr
 *   w075   0.75 ratio + 0.25 difference, cell by cell --ccr-weight 0.75
 *   w050   0.5 + 0.5                                 --ccr-weight 0.5
 *   w025   0.25 + 0.75                               --ccr-weight 0.25
 *   ccd    pure differences                          --ratio-mode ccd
 *   hauer  differences for growing groups, ratios for the rest (Hauer, 2019)
 *
 * For each cap mode in the input folder it reports share error for every group,
 * overall and in London, total population error (uncapped only), the index of
 * dissimilarity against the actual, a paired bootstrap of each variant's White
 * British error against pure ratios, and a leave-one-region-out choice: the
 * variant with the lowest error on the other nine regions is scored on the one
 * held out, so the choice never sees the data that scores it.
 *
 *   node scripts/model/score_ratio_blend.mjs [--dir data/model/r658] [--seed 1]
 *
 * Working figures, not for publication.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { pairedBootstrapMaeDiff, mae, folds } from "./lib/error-bands.mjs";

const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf(`--${n}`); return i < 0 ? d : argv[i + 1]; };
const DIR = path.resolve(flag("dir", "data/model/r658"));
const SEED = Number(flag("seed", "1"));
const VARIANTS = ["ccr", "w075", "w050", "w025", "ccd", "hauer"];
const GROUPS = ["white_british", "white_other", "asian", "black", "mixed", "other"];
const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100);
const isLondon = (r) => r.type === "London borough";

const t0 = Date.now();
const out = { note: "Working figures from the 2011 to 2021 back-test. Not for publication.", seed: SEED, caps: {} };
const md = [];
for (const cap of ["none", "age-sex"]) {
  const runs = {};
  for (const v of VARIANTS) {
    const f = path.join(DIR, `oos-${cap}-${v}.json`);
    if (!existsSync(f)) { console.error(`missing ${f}`); process.exit(2); }
    runs[v] = JSON.parse(readFileSync(f, "utf8"));
  }
  const codes = runs.ccr.areas.map((r) => r.code).join();
  for (const v of VARIANTS) if (runs[v].areas.map((r) => r.code).join() !== codes) throw new Error(`${cap} ${v}: area list differs from ccr`);
  const rows = runs.ccr.areas;

  const table = {};
  for (const v of VARIANTS) {
    const A = runs[v].areas;
    const L = A.filter(isLondon);
    table[v] = {
      mae: Object.fromEntries(GROUPS.map((g) => [g, r2(mae(A.map((r) => r.error[g])))])),
      maeLondon: Object.fromEntries(GROUPS.map((g) => [g, r2(mae(L.map((r) => r.error[g])))])),
      meanMaeSixGroups: r2(GROUPS.reduce((t, g) => t + mae(A.map((r) => r.error[g])), 0) / GROUPS.length),
      totalMedianAPE: cap === "none" ? runs[v].extended.counts.total.medianAPE : null,
      totalP90APE: cap === "none" ? runs[v].extended.counts.total.p90APE : null,
      dissimilarityDifference: Object.fromEntries(GROUPS.map((g) => [g, runs[v].extended.dissimilarity[g].difference])),
      meanAbsDissimilarityDifference: r2(GROUPS.reduce((t, g) => t + Math.abs(runs[v].extended.dissimilarity[g].difference), 0) / GROUPS.length),
    };
    if (v !== "ccr") {
      const base = runs.ccr.areas.map((r) => r.error.white_british);
      const alt = A.map((r) => r.error.white_british);
      table[v].wbiVsCcr = pairedBootstrapMaeDiff(base, alt, 2000, SEED);
      table[v].wbiVsCcrLondon = pairedBootstrapMaeDiff(runs.ccr.areas.filter(isLondon).map((r) => r.error.white_british), L.map((r) => r.error.white_british), 2000, SEED);
      const six = (rs) => rs.map((r) => GROUPS.reduce((t, g) => t + Math.abs(r.error[g]), 0) / GROUPS.length);
      table[v].sixGroupVsCcr = pairedBootstrapMaeDiff(six(runs.ccr.areas), six(A), 2000, SEED);
    }
  }

  // Leave one region out: choose on nine regions, score on the tenth.
  const cv = {};
  for (const crit of ["white_british", "six-group mean"]) {
    const errOf = (v, i) => (crit === "white_british" ? Math.abs(runs[v].areas[i].error.white_british)
      : GROUPS.reduce((t, g) => t + Math.abs(runs[v].areas[i].error[g]), 0) / GROUPS.length);
    const chosen = {};
    let cvSum = 0, ccrSum = 0;
    for (const f of folds(rows, "region")) {
      let best = null, bestErr = Infinity;
      for (const v of VARIANTS) {
        const e = f.train.reduce((t, i) => t + errOf(v, i), 0) / f.train.length;
        if (e < bestErr - 1e-12) { bestErr = e; best = v; }
      }
      chosen[f.key] = best;
      for (const i of f.test) { cvSum += errOf(best, i); ccrSum += errOf("ccr", i); }
    }
    cv[crit] = { chosen, cvMae: r2(cvSum / rows.length), ccrMae: r2(ccrSum / rows.length) };
  }
  out.caps[cap] = { table, crossValidated: cv };

  md.push(`### Cap ${cap}`, "", "| Variant | " + GROUPS.join(" | ") + " | six-group mean | WBI London | total median / p90 APE | dissimilarity diff WBI | mean abs dissimilarity diff |", "|---|" + GROUPS.map(() => "---|").join("") + "---|---|---|---|---|");
  for (const v of VARIANTS) {
    const t = table[v];
    md.push(`| ${v} | ${GROUPS.map((g) => t.mae[g]).join(" | ")} | ${t.meanMaeSixGroups} | ${t.maeLondon.white_british} | ${t.totalMedianAPE == null ? "capped" : `${t.totalMedianAPE} / ${t.totalP90APE}`} | ${t.dissimilarityDifference.white_british} | ${t.meanAbsDissimilarityDifference} |`);
  }
  md.push("", "Paired bootstrap, change in mean absolute error against pure ratios (negative is better), 95% interval:", "", "| Variant | WBI all | WBI London | six-group mean |", "|---|---|---|---|");
  const fmt = (b) => `${r2(b.diff)} (${r2(b.lo)} to ${r2(b.hi)})`;
  for (const v of VARIANTS.slice(1)) md.push(`| ${v} | ${fmt(table[v].wbiVsCcr)} | ${fmt(table[v].wbiVsCcrLondon)} | ${fmt(table[v].sixGroupVsCcr)} |`);
  md.push("", "Leave one region out:", "");
  for (const [crit, c] of Object.entries(cv)) md.push(`- ${crit}: chosen ${JSON.stringify(c.chosen)}; cross-validated MAE ${c.cvMae} against pure ratios ${c.ccrMae}`);
  md.push("");
}
out.seconds = (Date.now() - t0) / 1000;
writeFileSync(path.join(DIR, "ratio-blend-scores.json"), JSON.stringify(out, null, 2));
console.log(md.join("\n") + `\nSeconds: ${out.seconds}`);
