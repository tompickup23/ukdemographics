#!/usr/bin/env node
/**
 * The publishing step for the v8.1 back-test.
 *
 * Reads the extended out-of-sample test a candidate run writes
 * (`npm run model:v81` -> data/model/v81/raw/out-of-sample.json, from
 * validate_out_of_sample.mjs with --countries E,W --successors on --actual <v8.1 base>
 * --cap-mode age-sex --band-inputs) and writes it in the shape of
 * src/data/live/out-of-sample-validation.json, extended with the breakdowns the v8.1
 * methodology page reads: coverage, cap, by authority type, London apart, outside
 * London, dissimilarity and, when given, the v8.0 band rerun on the back-test.
 *
 * Every v8.0 field keeps its name and meaning (about.astro and the v8.0 methodology
 * page read them). Area rows keep code, name, type and the predicted, actual and
 * error shares; the counts and start values used to build the ranges stay in the
 * candidate folder.
 *
 * The script refuses to write unless it recomputes the summary and every authority
 * type from the area rows exactly as validate_out_of_sample.mjs did, and London plus
 * outside London add up to every area.
 *
 *   node scripts/model/publish_out_of_sample.mjs [--from <raw out-of-sample.json>]
 *        [--band-check <validator output with --simulations>]
 *        [--newethpop-check <validator output with --cap-mode none> [--base <2021 base>]]
 *        [--out <file>] [--publish]
 *
 * --newethpop-check adds the comparison with NEWETHPOP: the same back-test with no
 * population cap (NEWETHPOP knew no 2021 population either), scored on the units
 * src/data/live/newethpop-validation.json scores, beside NEWETHPOP's own error on
 * them. The two are not on the same measure (see newethpopComparison).
 *
 * Writes <candidate folder>/out-of-sample-validation.json by default (the folder two
 * levels above --from, so data/model/v81/), and src/data/live/out-of-sample-validation.json
 * only with --publish.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";

export const GROUPS = ["white_british", "white_other", "asian", "black", "mixed", "other"];
/** Fixed order, never by value: London first, then the other English types, then Wales. */
export const TYPE_ORDER = ["London borough", "Metropolitan borough", "Unitary authority", "Shire district", "Welsh authority"];
export const LONDON = "London borough";

/** validate_out_of_sample.mjs's stats(), on the rounded errors the rows hold. */
export function stats(rows, key) {
  const errs = rows.map((r) => r.error[key]).filter((e) => e != null);
  if (!errs.length) return null;
  const n = errs.length;
  const mae = errs.reduce((t, e) => t + Math.abs(e), 0) / n;
  const bias = errs.reduce((t, e) => t + e, 0) / n;
  const rmse = Math.sqrt(errs.reduce((t, e) => t + e * e, 0) / n);
  const over = errs.filter((e) => e > 0).length;
  const sorted = [...errs].sort((a, b) => a - b);
  const q = (p) => sorted[Math.min(n - 1, Math.floor(p * n))];
  return {
    n,
    mae: +mae.toFixed(3),
    bias: +bias.toFixed(3),
    rmse: +rmse.toFixed(3),
    overPredict: over,
    underPredict: n - over,
    p10: +q(0.1).toFixed(2),
    median: +q(0.5).toFixed(2),
    p90: +q(0.9).toFixed(2),
  };
}

/** @returns {any} */
const groupSummary = (rows) => ({ n: rows.length, ...Object.fromEntries(GROUPS.map((g) => [g, stats(rows, g)])) });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The comparison with NEWETHPOP. The same back-test with no cap (NEWETHPOP knew no 2021
 * population either), scored on the units src/data/live/newethpop-validation.json scores:
 * one per council, except that City of London with Westminster and Cornwall with the
 * Isles of Scilly are one unit each, as NEWETHPOP projects them. A pair is scored on the
 * two councils' summed predicted and Census counts.
 *
 * The two errors are not on the same measure. This model's back-test scores the White
 * British share; NEWETHPOP's WBI group is White British, White Irish and White Gypsy or
 * Irish Traveller together, and the back-test output does not split White Irish or
 * Gypsy or Irish Traveller from White Other, so it cannot be scored on WBI without a new
 * run. The output says so in `measures`.
 *
 * The model's side is scored against the run's own 2021 actual, as every other back-test
 * figure is: for a single council that is the run's own error; for a pair, both councils'
 * White British and total counts in the run's 2021 base (`base`, the file the run names in
 * coverage.actual) are summed.
 *
 * Throws unless the uncapped run is the same test with no cap, scores every council in
 * every unit, the base reproduces the run's actual share for every pair member, and
 * NEWETHPOP's error recomputes from the file's own unit rows.
 *
 * @param {any} uncapped validator output with --cap-mode none
 * @param {any} newethpop src/data/live/newethpop-validation.json
 * @param {{ from?: string, sha256?: string, base?: any, baseSha256?: string }} [options]
 */
export function newethpopComparison(uncapped, newethpop, { from = "", sha256 = "", base = null, baseSha256 = "" } = {}) {
  const mode = uncapped?.extended?.capMode ?? "none";
  if (mode !== "none") throw new Error(`--newethpop-check: the run is capped (${mode}); the comparison needs --cap-mode none`);
  const units = Object.values(newethpop?.units ?? {});
  if (!units.length) throw new Error("--newethpop-check: newethpop-validation.json has no units");
  const byCode = new Map(uncapped.areas.map((r) => [r.code, r]));
  const missing = units.flatMap((u) => u.members).filter((c) => !byCode.has(c));
  if (missing.length) throw new Error(`--newethpop-check: the uncapped run does not score ${missing.join(", ")}`);
  const modelErrors = units.map((u) => {
    if (u.members.length === 1) return byCode.get(u.members[0]).error.white_british;
    if (!base?.areas) throw new Error(`--newethpop-check: ${u.id} is a pair; pass the run's 2021 base to score it`);
    let wb = 0;
    let tot = 0;
    let actWb = 0;
    let actTot = 0;
    for (const c of u.members) {
      const r = byCode.get(c);
      if (r.predictedCount?.white_british == null || !(r.predictedTotal > 0)) throw new Error(`--newethpop-check: ${c} has no predicted counts`);
      wb += r.predictedCount.white_british;
      tot += r.predictedTotal;
      const b = baseCounts(base, c);
      if (Math.abs((b.whiteBritish / b.total) * 100 - r.actual.white_british) > 0.006) {
        throw new Error(`--newethpop-check: the base gives ${c} ${((b.whiteBritish / b.total) * 100).toFixed(3)}, the run ${r.actual.white_british}`);
      }
      actWb += b.whiteBritish;
      actTot += b.total;
    }
    return (wb / tot) * 100 - (actWb / actTot) * 100;
  });
  const ne = units.map((u) => u.errorWBI);
  if (ne.some((e) => typeof e !== "number")) throw new Error("--newethpop-check: a NEWETHPOP unit has no errorWBI");
  const mean = (xs) => xs.reduce((t, e) => t + e, 0) / xs.length;
  const neMae = mean(ne.map(Math.abs));
  if (Math.abs(neMae - newethpop.summary.meanAbsoluteErrorWBI) > 0.006) {
    throw new Error(`--newethpop-check: NEWETHPOP's MAE recomputed as ${neMae.toFixed(3)}, its file says ${newethpop.summary.meanAbsoluteErrorWBI}`);
  }
  const r3 = (n) => +n.toFixed(3);
  return {
    capMode: "none",
    areas: units.length,
    councils: units.reduce((t, u) => t + u.members.length, 0),
    measures: {
      model: "white_british",
      newethpop: "WBI: White British, White Irish and White Gypsy or Irish Traveller",
      same: false,
    },
    model: { mae: r3(mean(modelErrors.map(Math.abs))), bias: r3(mean(modelErrors)), overPredict: modelErrors.filter((e) => e > 0).length },
    newethpop: { mae: r3(neMae), bias: r3(mean(ne)), overPredict: ne.filter((e) => e > 0).length, source: "src/data/live/newethpop-validation.json" },
    allCouncils: { n: uncapped.areas.length, mae: uncapped.summary.white_british.mae, bias: uncapped.summary.white_british.bias },
    source: { from, sha256, ...(baseSha256 ? { base: uncapped.coverage?.actual ?? "", baseSha256 } : {}) },
  };
}

/**
 * White British and all persons for one council in a 2021 base file (areas -> 20 groups ->
 * M and F -> single years of age). WBI in the base is Census White British alone.
 */
export function baseCounts(base, code) {
  const a = base.areas?.[code];
  if (!a) throw new Error(`the 2021 base has no ${code}`);
  const persons = (g) => ["M", "F"].reduce((t, s) => t + Object.entries(g?.[s] ?? {}).filter(([k]) => /^\d+$/.test(k)).reduce((u, [, v]) => u + v, 0), 0);
  let total = 0;
  for (const g of Object.values(a)) total += persons(g);
  return { whiteBritish: persons(a.WBI), total };
}

/**
 * The published file from the raw test. Throws when the raw file is not the extended
 * v8.1 test or the recomputed figures differ from the validator's.
 *
 * @param {any} raw
 * @param {{ bandCheck?: any, newethpop?: any, from?: string, sha256?: string }} [options]
 * @returns {any}
 */
export function buildPublished(raw, { bandCheck = null, newethpop = null, from = "", sha256 = "" } = {}) {
  const errs = [];
  if (!Array.isArray(raw?.areas) || raw.areas.length === 0) throw new Error("no area rows");
  if (!raw.coverage) errs.push("no coverage block: run the validator with --countries E,W --successors on");
  if (!raw.extended?.byType) errs.push("no extended block: run the validator with --cap-mode age-sex (or --extended)");
  if (raw.areasScored !== raw.areas.length) errs.push(`areasScored ${raw.areasScored} but ${raw.areas.length} rows`);
  const untyped = raw.areas.filter((a) => !TYPE_ORDER.includes(a.type));
  if (untyped.length) errs.push(`rows with no known authority type: ${untyped.map((a) => a.code).slice(0, 5).join(", ")}`);
  if (errs.length) throw new Error(errs.join("\n"));

  const rows = raw.areas;
  for (const g of GROUPS) {
    if (!same(stats(rows, g), raw.summary[g])) errs.push(`summary.${g} does not recompute from the rows`);
  }
  const types = TYPE_ORDER.filter((t) => rows.some((r) => r.type === t));
  const byType = {};
  for (const t of types) {
    byType[t] = groupSummary(rows.filter((r) => r.type === t));
    const theirs = raw.extended.byType[t];
    for (const g of GROUPS) if (!same(byType[t][g], theirs?.[g])) errs.push(`byType "${t}".${g} does not recompute from the rows`);
  }
  if (Object.keys(raw.extended.byType).length !== types.length) errs.push("the validator's authority types differ from the rows'");
  const london = groupSummary(rows.filter((r) => r.type === LONDON));
  const outsideLondon = groupSummary(rows.filter((r) => r.type !== LONDON));
  if (london.n + outsideLondon.n !== rows.length) errs.push("London and outside London do not add up");
  if (rows.some((r) => (r.type === LONDON) !== r.code.startsWith("E09"))) errs.push("London borough type and E09 codes disagree");
  if (errs.length) throw new Error(errs.join("\n"));

  let band = null;
  if (bandCheck) {
    const c = bandCheck.extended?.calibration;
    if (!c?.all) throw new Error("--band-check file has no extended.calibration: run the validator with --simulations");
    band = {
      group: c.group,
      simulations: c.simulations,
      seed: c.seed,
      capMode: bandCheck.extended.capMode,
      noiseRule: c.noiseRule,
      all: c.all,
      byType: Object.fromEntries(TYPE_ORDER.filter((t) => c.byType?.[t]).map((t) => [t, c.byType[t]])),
    };
  }

  return {
    generatedAt: raw.generatedAt ?? null,
    edition: "v8.1",
    variant: raw.variant,
    grouping: raw.grouping,
    settings: raw.settings,
    design: raw.design,
    areasScored: rows.length,
    summary: Object.fromEntries(GROUPS.map((g) => [g, raw.summary[g]])),
    coverage: {
      countries: raw.coverage.countries,
      byCountry: raw.coverage.byCountry,
      successorsSummed: (raw.coverage.successorsSummed ?? []).map((s) => s.code),
      successorGaps: raw.coverage.successorGaps ?? [],
      estimatedActual: raw.coverage.estimatedActual ?? [],
      actual: raw.coverage.actual,
    },
    capMode: raw.extended.capMode,
    capControl: raw.extended.capControl,
    types,
    byType,
    london,
    outsideLondon,
    dissimilarity: raw.extended.dissimilarity,
    bandCheck: band,
    newethpopComparison: newethpop,
    source: {
      script: "scripts/model/validate_out_of_sample.mjs, published by scripts/model/publish_out_of_sample.mjs",
      from,
      sha256,
    },
    areas: rows.map((r) => ({
      code: r.code,
      areaName: r.areaName,
      type: r.type,
      predicted: r.predicted,
      actual: r.actual,
      error: r.error,
    })),
  };
}

/** The line for src/data/lookups/dataset-coverage.json once the v8.1 file is published. */
export function coverageEntry(published) {
  const e = published.coverage.byCountry?.E ?? 0;
  const w = published.coverage.byCountry?.W ?? 0;
  return {
    level: "council",
    extent: w ? "K04000001" : "E92000001",
    councils: "all",
    count: published.areasScored,
    note: `Every council with a profile: ${e} in England and ${w} in Wales. Councils whose code changed after 2011 are scored on the sums of their 2011 districts.`,
  };
}

function main(argv) {
  const flag = (name, dflt) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : dflt;
  };
  const from = path.resolve(flag("from", "data/model/v81/raw/out-of-sample.json"));
  if (!existsSync(from)) {
    console.error(`${from} is missing: run npm run model:v81 first, or pass --from`);
    process.exit(1);
  }
  const text = readFileSync(from, "utf8");
  const raw = JSON.parse(text);
  const bandFile = flag("band-check", null);
  const bandCheck = bandFile ? JSON.parse(readFileSync(path.resolve(bandFile), "utf8")) : null;
  const relOf = (f) => {
    const r = path.relative(process.cwd(), f);
    return r.startsWith("..") ? path.basename(f) : r;
  };
  const hash = (t) => createHash("sha256").update(t).digest("hex");
  const neFile = flag("newethpop-check", null);
  let newethpop = null;
  if (neFile) {
    const t = readFileSync(path.resolve(neFile), "utf8");
    const ne = JSON.parse(readFileSync(path.resolve("src/data/live/newethpop-validation.json"), "utf8"));
    const baseText = readFileSync(path.resolve(flag("base", path.join(path.dirname(path.dirname(from)), "inputs", "base_single_year_2021_v81.json"))), "utf8");
    newethpop = newethpopComparison(JSON.parse(t), ne, { from: relOf(path.resolve(neFile)), sha256: hash(t), base: JSON.parse(baseText), baseSha256: hash(baseText) });
  }
  const published = buildPublished(raw, { bandCheck, newethpop, from: relOf(from), sha256: hash(text) });
  const out = argv.includes("--publish")
    ? path.resolve("src/data/live/out-of-sample-validation.json")
    : path.resolve(flag("out", path.join(path.dirname(path.dirname(from)), "out-of-sample-validation.json")));
  writeFileSync(out, JSON.stringify(published, null, 2) + "\n", "utf8");
  console.error(`Wrote ${out}: ${published.areasScored} councils, ${published.types.length} authority types${published.bandCheck ? ", with the band check" : ", no band check"}${published.newethpopComparison ? ", with the NEWETHPOP comparison" : ""}`);
  console.error(`dataset-coverage.json "out-of-sample-validation": ${JSON.stringify(coverageEntry(published))}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main(process.argv.slice(2));
