#!/usr/bin/env node
/**
 * Prediction bands from back-test errors (register row R658), research only.
 *
 * Reads the per area rows of a validate_out_of_sample.mjs run made with
 * --band-inputs (fit 2001 to 2011, project to 2021, score on Census 2021) and
 * builds bands for each broad group share from the distribution of those errors,
 * not from the model's own simulation. It writes nothing a reader sees: a JSON
 * file under the git-ignored data/model, and markdown tables on stdout.
 *
 * Methods, each scored in sample, leaving one area out and leaving one region out
 * (the nine English regions and Wales; London is one region):
 *
 *   pooled            signed error quantiles over every calibration area
 *   london-split      signed error quantiles within London or within the rest; a
 *                     held-out London has no London errors to read, so it falls
 *                     back to the pooled quantiles of the rest (counted)
 *   conformal         split conformal on |error| / scale, where scale is the area's
 *                     absolute change in the group's share over the fitting decade
 *                     plus the calibration areas' median change; symmetric band
 *   conformal-signed  the same scale, signed quantiles of error / scale, so the
 *                     band keeps the direction of past error
 *
 * Usage
 *   node scripts/model/build_error_bands.mjs                       # age-sex cap, ratios
 *   node scripts/model/build_error_bands.mjs --errors data/model/r658/oos-age-sex-hauer.json \
 *     --totals data/model/r658/oos-none-hauer.json --out data/model/r658/bands-hauer.json
 *
 * Inputs are made by the commands in the R658 and R659 pull request body.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  signedBounds, conformalUpper, bandFromSigned, bandFromScaled, changeScale, median,
  folds, coverage, meanWidth, horizonFactor, kth,
} from "./lib/error-bands.mjs";

const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf(`--${n}`); return i < 0 ? d : argv[i + 1]; };
const ERRORS = path.resolve(flag("errors", "data/model/r658/oos-age-sex-ccr.json"));
const TOTALS = path.resolve(flag("totals", "data/model/r658/oos-none-ccr.json"));
const OUT = path.resolve(flag("out", "data/model/r658/bands-age-sex-ccr.json"));
// The 2021 base the validator scored against, for actual area totals.
const BASE = path.resolve(flag("base", "data/model/base_single_year_2021_v81.json"));

const GROUPS = ["white_british", "white_other", "asian", "black", "mixed", "other"];
const LEVELS = [0.8, 0.95];
const METHODS = ["pooled", "london-split", "conformal", "conformal-signed"];
const isLondon = (r) => r.type === "London borough";

const doc = JSON.parse(readFileSync(ERRORS, "utf8"));
const rows = doc.areas;
if (!rows.every((r) => r.start && r.start.region)) {
  console.error(`${ERRORS}: every row needs start.region; rerun the validator with --band-inputs`);
  process.exit(2);
}

const err = (r, g) => r.error[g];
const pastChange = (r, g) => Math.abs(r.start.share2011[g] - r.start.share2001[g]);

/** Band for row `t` at `level`, calibrated on rows `train`. */
function band(method, g, level, train, t) {
  const pred = t.predicted[g];
  if (method === "pooled") return { band: bandFromSigned(pred, signedBounds(train.map((r) => err(r, g)), level)) };
  if (method === "london-split") {
    const same = train.filter((r) => isLondon(r) === isLondon(t));
    const fellBack = same.length < 10;
    const cal = fellBack ? train : same;
    return { band: bandFromSigned(pred, signedBounds(cal.map((r) => err(r, g)), level)), fellBack };
  }
  const offset = median(train.map((r) => pastChange(r, g)));
  const sc = (r) => changeScale(r.start.share2011[g], r.start.share2001[g], offset);
  if (method === "conformal") {
    const q = conformalUpper(train.map((r) => Math.abs(err(r, g)) / sc(r)), level).value;
    return { band: bandFromScaled(pred, q, sc(t)) };
  }
  if (method === "conformal-signed") {
    const b = signedBounds(train.map((r) => err(r, g) / sc(r)), level);
    const s = sc(t);
    return { band: bandFromSigned(pred, { lower: b.lower * s, upper: b.upper * s }) };
  }
  throw new Error(method);
}

function score(method, g, split) {
  const out = {};
  for (const level of LEVELS) {
    const cases = [];
    let fallbacks = 0;
    const parts = split === "in-sample" ? [{ test: rows.map((_, i) => i), train: rows.map((_, i) => i) }] : folds(rows, split);
    for (const f of parts) {
      const train = f.train.map((i) => rows[i]);
      for (const i of f.test) {
        const t = rows[i];
        const b = band(method, g, level, train, t);
        if (b.fellBack) fallbacks++;
        cases.push({ london: isLondon(t), actual: t.actual[g], band: b.band });
      }
    }
    const L = cases.filter((c) => c.london), O = cases.filter((c) => !c.london);
    out[level] = {
      coverage: r1(coverage(cases)), coverageLondon: r1(coverage(L)), coverageRest: r1(coverage(O)),
      meanWidth: r2(meanWidth(cases)), meanWidthLondon: r2(meanWidth(L)),
      medianWidth: r2(median(cases.map((c) => c.band[1] - c.band[0]))),
      ...(fallbacks ? { londonFallbacks: fallbacks } : {}),
    };
  }
  return out;
}
const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100);

const t0 = Date.now();
const results = {};
for (const m of METHODS) {
  results[m] = {};
  for (const g of GROUPS) {
    results[m][g] = {};
    for (const split of ["in-sample", "area", "region"]) results[m][g][split] = score(m, g, split);
  }
}

// Error structure: |error| against what is known in advance (Spearman), for the
// choice of grouping.
const rank = (xs) => { const o = xs.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]); const r = new Array(xs.length); o.forEach(([, i], k) => (r[i] = k)); return r; };
const pearson = (x, y) => { const n = x.length, mx = x.reduce((a, b) => a + b) / n, my = y.reduce((a, b) => a + b) / n; let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { a += (x[i] - mx) * (y[i] - my); b += (x[i] - mx) ** 2; c += (y[i] - my) ** 2; } return a / Math.sqrt(b * c); };
const spearman = (x, y) => pearson(rank(x), rank(y));
const structure = {};
for (const g of GROUPS) {
  const ae = rows.map((r) => Math.abs(err(r, g)));
  structure[g] = {
    pastChange: r2(spearman(ae, rows.map((r) => pastChange(r, g)))),
    startShareSpread: r2(spearman(ae, rows.map((r) => Math.sqrt(r.start.share2011[g] * (100 - r.start.share2011[g]))))),
    logPopulation2011: r2(spearman(ae, rows.map((r) => Math.log(r.start.total2011)))),
    absGrowth2001to2011: r2(spearman(ae, rows.map((r) => Math.abs(r.start.total2011 / r.start.total2001 - 1)))),
    london: r2(spearman(ae, rows.map((r) => (isLondon(r) ? 1 : 0)))),
  };
}

// Horizon and shelf life, White British, under the conformal method fitted on
// every area. The scale a published band would use is the 2011 to 2021 change
// (the row's actual 2021 share against its 2011 share), the analogue of the
// 2001 to 2011 change used in the back-test.
const HORIZONS = [10, 20, 30, 40];
const g = "white_british";
const offAll = median(rows.map((r) => pastChange(r, g)));
const qAll = Object.fromEntries(LEVELS.map((l) => [l, conformalUpper(rows.map((r) => Math.abs(err(r, g)) / changeScale(r.start.share2011[g], r.start.share2001[g], offAll)), l).value]));
const publishScale = rows.map((r) => ({ london: isLondon(r), s: Math.abs(r.actual[g] - r.start.share2011[g]) + median(rows.map((x) => Math.abs(x.actual[g] - x.start.share2011[g]))) }));
const horizon = {};
for (const rule of ["linear", "sqrt"]) {
  horizon[rule] = HORIZONS.map((h) => {
    const f = horizonFactor(h, rule);
    const half80 = publishScale.map((p) => qAll[0.8] * p.s * f);
    const half95 = publishScale.map((p) => qAll[0.95] * p.s * f);
    const lon = publishScale.map((p, i) => (p.london ? half80[i] : null)).filter((x) => x != null);
    return {
      year: 2021 + h, horizon: h,
      medianHalfWidth80: r2(median(half80)), medianHalfWidth95: r2(median(half95)),
      p90HalfWidth80: r2(kth(half80, Math.ceil(0.9 * half80.length))),
      medianHalfWidth80London: r2(median(lon)),
      areasHalf80Over2: half80.filter((x) => x > 2).length, areasHalf80Over5: half80.filter((x) => x > 5).length,
    };
  });
}

// Shelf life in the form Simpson, Wilson and Shalley (2020) use for totals: the
// furthest horizon at which at least 80 per cent of areas are within 10 per cent
// of the outcome. Read from the uncapped run's total population errors at ten
// years and extended on each horizon rule.
const tot = JSON.parse(readFileSync(TOTALS, "utf8"));
const baseCounts = JSON.parse(readFileSync(BASE, "utf8"));
function actualTotal(code) {
  const a = baseCounts.areas?.[code];
  if (!a || !baseCounts.ethnicGroups) return null;
  let t = 0;
  for (const e of baseCounts.ethnicGroups) t += (a[e]?.M?.total || 0) + (a[e]?.F?.total || 0);
  return t;
}
const apes = tot.areas.map((r) => ({ london: isLondon(r), ape: Math.abs(r.predictedTotal - actualTotal(r.code)) / actualTotal(r.code) * 100 }));
const p80 = (xs) => kth(xs, Math.ceil(0.8 * xs.length));
const shelf = (xs) => {
  const p = p80(xs);
  return { p80APEat10: r2(p), linearYears: r1(10 * 10 / p), sqrtYears: r1(10 * (10 / p) ** 2) };
};
const shareShelf = (sel, X) => {
  const ae = rows.filter(sel).map((r) => Math.abs(err(r, g)));
  const p = p80(ae);
  return { threshold: X, p80AbsErrorAt10: r2(p), linearYears: r1(10 * X / p), sqrtYears: r1(10 * (X / p) ** 2) };
};
const shelfLife = {
  totals: { all: shelf(apes.map((x) => x.ape)), london: shelf(apes.filter((x) => x.london).map((x) => x.ape)), rest: shelf(apes.filter((x) => !x.london).map((x) => x.ape)) },
  whiteBritishShare: [2, 5].map((X) => ({ all: shareShelf(() => true, X), london: shareShelf(isLondon, X), rest: shareShelf((r) => !isLondon(r), X) })),
};

const out = {
  note: "Working figures from the 2011 to 2021 back-test. Not for publication.",
  errorsFile: path.relative(process.cwd(), ERRORS),
  totalsFile: path.relative(process.cwd(), TOTALS),
  capMode: doc.extended?.capMode ?? null,
  ratioMode: doc.extended?.ratioMode ?? "ccr",
  areas: rows.length,
  structure,
  methods: results,
  conformalQuantileAllAreas: { white_british: { q80: r2(qAll[0.8]), q95: r2(qAll[0.95]), offset: r2(offAll) } },
  horizon,
  shelfLife,
  seconds: (Date.now() - t0) / 1000,
};
writeFileSync(OUT, JSON.stringify(out, null, 2));

// Markdown for the pull request body.
const lines = [];
lines.push(`Errors: ${out.errorsFile} (cap ${out.capMode}, ${out.ratioMode}), ${rows.length} areas. Working figures, not for publication.`, "");
lines.push("| Method | Split | WBI 80% all | WBI 80% London | WBI 95% all | WBI 95% London | WBI mean width 80 / 95 |", "|---|---|---|---|---|---|---|");
for (const m of METHODS) for (const s of ["in-sample", "area", "region"]) {
  const x = results[m].white_british[s];
  lines.push(`| ${m} | ${s} | ${x[0.8].coverage} | ${x[0.8].coverageLondon} | ${x[0.95].coverage} | ${x[0.95].coverageLondon} | ${x[0.8].meanWidth} / ${x[0.95].meanWidth} |`);
}
lines.push("", "Leave one region out, every group (coverage 80 / 95 all; London 80 / 95; mean width 80 / 95):", "");
lines.push("| Group | " + METHODS.join(" | ") + " |", "|---|" + METHODS.map(() => "---|").join(""));
for (const gg of GROUPS) {
  lines.push(`| ${gg} | ` + METHODS.map((m) => { const x = results[m][gg].region; return `${x[0.8].coverage} / ${x[0.95].coverage}; L ${x[0.8].coverageLondon} / ${x[0.95].coverageLondon}; w ${x[0.8].meanWidth} / ${x[0.95].meanWidth}`; }).join(" | ") + " |");
}
lines.push("", "| Group | past change | share spread | log size | abs growth | London |", "|---|---|---|---|---|---|");
for (const gg of GROUPS) { const s = structure[gg]; lines.push(`| ${gg} | ${s.pastChange} | ${s.startShareSpread} | ${s.logPopulation2011} | ${s.absGrowth2001to2011} | ${s.london} |`); }
lines.push("", "Horizon (White British, conformal on all areas, scale from the 2011 to 2021 change):", "", "| Rule | Year | median half-width 80 | median half-width 95 | 90th pct half-width 80 | London median half-width 80 | areas over 2 / 5 points (80) |", "|---|---|---|---|---|---|---|");
for (const rule of ["linear", "sqrt"]) for (const h of horizon[rule]) lines.push(`| ${rule} | ${h.year} | ${h.medianHalfWidth80} | ${h.medianHalfWidth95} | ${h.p90HalfWidth80} | ${h.medianHalfWidth80London} | ${h.areasHalf80Over2} / ${h.areasHalf80Over5} |`);
lines.push("", `Shelf life (totals, Simpson et al. form): ${JSON.stringify(shelfLife.totals)}`, `Shelf life (WBI share): ${JSON.stringify(shelfLife.whiteBritishShare)}`, `Seconds: ${out.seconds}`);
console.log(lines.join("\n"));
