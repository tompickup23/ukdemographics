#!/usr/bin/env node
/**
 * London treatments for the conformal error band (check of PR 217, R658),
 * research only. Opt-in: nothing else reads it, and it changes no other
 * script's output. Writes JSON under the git-ignored data/model and markdown
 * tables on stdout. Working figures, not for publication.
 *
 * The band is PR 217's: |predicted minus actual| / scale, scale = the area's
 * absolute change in the group's share over the fitting decade plus the
 * median change of the calibration areas. Outside London every treatment
 * keeps PR 217's band. In London, treatments fixed before scoring:
 *
 *   base        PR 217: one quantile over every calibration area
 *   stratum     London's own conformal quantile
 *   multiplier  the rest's quantile times London's median score over the rest's
 *   shrink      London's quantile pulled to the rest's, weight n / (n + 30)
 *   asymmetric  signed conformal bounds within London
 *
 * Splits for London: leave one borough out (calibrate on the other 32), inner
 * to outer and outer to inner (calibrate on one half, score the other; ONS
 * statistical Inner London, 14 boroughs with the City). A band the finite
 * sample rank rule cannot bound is reported as unbounded, not as the largest
 * score. Every London coverage figure carries a Clopper-Pearson 95 per cent
 * interval.
 *
 *   node scripts/model/score_london_bands.mjs [--errors data/model/r658/oos-age-sex-ccr.json] \
 *     [--out data/model/r658/london-bands.json]
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { stratumBounds, conformalUpperStrict, clopperPearson, median, clampBand } from "./lib/error-bands.mjs";

const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf(`--${n}`); return i < 0 ? d : argv[i + 1]; };
const ERRORS = path.resolve(flag("errors", "data/model/r658/oos-age-sex-ccr.json"));
const OUT = path.resolve(flag("out", "data/model/r658/london-bands.json"));

export const GROUPS = ["white_british", "white_other", "asian", "black", "mixed", "other"];
export const LEVELS = [0.8, 0.95];
export const TREATMENTS = ["base", "stratum", "multiplier", "shrink", "asymmetric"];
export const LONDON = "E12000007";
// ONS statistical Inner London (Census output definition), 14 with the City.
export const INNER_LONDON = new Set([
  "E09000001", "E09000007", "E09000012", "E09000013", "E09000014", "E09000019", "E09000020",
  "E09000022", "E09000023", "E09000025", "E09000028", "E09000030", "E09000032", "E09000033",
]);

const doc = JSON.parse(readFileSync(ERRORS, "utf8"));
const rows = doc.areas;
if (!rows.every((r) => r.start && r.start.region)) {
  console.error(`${ERRORS}: every row needs start.region; rerun the validator with --band-inputs`);
  process.exit(2);
}
const isLondon = (r) => r.start.region === LONDON;
const past = (r, g) => Math.abs(r.start.share2011[g] - r.start.share2001[g]);

/** Scores of rows `cal` for group g with the offset fitted on `offsetRows`. */
function scoresOf(cal, g, offset) {
  return cal.map((r) => { const s = past(r, g) + offset; return { abs: Math.abs(r.error[g]) / s, signed: r.error[g] / s }; });
}

function bandFor(t, g, b, offset) {
  const s = past(t, g) + offset;
  const pred = t.predicted[g];
  return clampBand([pred - b.upper * s, pred - b.lower * s]);
}

/** Score London test boroughs under one split. */
function scoreLondon(g, level, treatment, split) {
  const L = rows.filter(isLondon), R = rows.filter((r) => !isLondon(r));
  const parts = split === "loo"
    ? L.map((t) => ({ test: [t], cal: L.filter((x) => x !== t) }))
    : split === "inner-to-outer"
      ? [{ test: L.filter((r) => !INNER_LONDON.has(r.code)), cal: L.filter((r) => INNER_LONDON.has(r.code)) }]
      : [{ test: L.filter((r) => INNER_LONDON.has(r.code)), cal: L.filter((r) => !INNER_LONDON.has(r.code)) }];
  let k = 0, n = 0, widthSum = 0, unbounded = 0, below = 0, above = 0;
  const widths = [];
  for (const { test, cal } of parts) {
    // Offset over every calibration area of the fold, as PR 217 fits it.
    const offset = median([...cal, ...R].map((r) => past(r, g)));
    const b = stratumBounds(treatment, scoresOf(cal, g, offset), scoresOf(R, g, offset), level);
    for (const t of test) {
      const band = bandFor(t, g, b, offset);
      const a = t.actual[g];
      n++;
      if (a < band[0]) below++; else if (a > band[1]) above++; else k++;
      const w = band[1] - band[0];
      if (Number.isFinite(b.lower) && Number.isFinite(b.upper)) { widthSum += w; widths.push(w); } else unbounded++;
    }
  }
  const ci = clopperPearson(k, n);
  return {
    covered: k, n, coverage: r1((k / n) * 100), ci: [r1(ci.lower), r1(ci.upper)],
    actualBelowBand: below, actualAboveBand: above,
    meanWidth: unbounded ? null : r2(widthSum / n), medianWidth: unbounded ? null : r2(median(widths)), unbounded,
  };
}

/**
 * Outside London: PR 217's band (calibrated on every other area, London included)
 * and a rest-only one (London as its own stratum, so the rest calibrates without it).
 */
function scoreRest(g, level) {
  const R = rows.filter((r) => !isLondon(r));
  const out = {};
  for (const [name, calOf] of [
    ["pr217-leave-one-area-out", (t) => rows.filter((x) => x !== t)],
    ["pr217-leave-one-region-out", (t) => rows.filter((x) => x.start.region !== t.start.region)],
    ["rest-only-leave-one-area-out", (t) => R.filter((x) => x !== t)],
    ["rest-only-leave-one-region-out", (t) => R.filter((x) => x.start.region !== t.start.region)],
  ]) {
    let k = 0, w = 0;
    for (const t of R) {
      const cal = calOf(t);
      const offset = median(cal.map((r) => past(r, g)));
      const q = conformalUpperStrict(scoresOf(cal, g, offset).map((x) => x.abs), level);
      const band = bandFor(t, g, { lower: -q, upper: q }, offset);
      if (t.actual[g] >= band[0] && t.actual[g] <= band[1]) k++;
      w += band[1] - band[0];
    }
    out[name] = { covered: k, n: R.length, coverage: r1((k / R.length) * 100), meanWidth: r2(w / R.length) };
  }
  return out;
}

/**
 * Half-widths a 2031 band would have in London: each treatment calibrated on
 * all 33 boroughs' back-test scores and the rest, applied to the 2011 to 2021
 * change (offset: the median 2011 to 2021 change over every area), as PR 217's
 * horizon table does. Ten years, so no horizon factor.
 */
function london2031(g, level, treatment) {
  const L = rows.filter(isLondon), R = rows.filter((r) => !isLondon(r));
  const offsetFit = median(rows.map((r) => past(r, g)));
  const b = stratumBounds(treatment, scoresOf(L, g, offsetFit), scoresOf(R, g, offsetFit), level);
  const offsetPub = median(rows.map((r) => Math.abs(r.actual[g] - r.start.share2011[g])));
  const scale = L.map((r) => Math.abs(r.actual[g] - r.start.share2011[g]) + offsetPub);
  if (treatment === "asymmetric") {
    return { medianBelow: r2(median(scale.map((s) => b.upper * s))), medianAbove: r2(median(scale.map((s) => -b.lower * s))) };
  }
  return { medianHalfWidth: Number.isFinite(b.upper) ? r2(median(scale.map((s) => b.upper * s))) : null };
}

const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100);

const SPLITS = ["loo", "inner-to-outer", "outer-to-inner"];
const london = {}, rest = {}, halfWidth2031 = {};
for (const g of GROUPS) {
  london[g] = {}; rest[g] = {}; halfWidth2031[g] = {};
  for (const level of LEVELS) {
    rest[g][level] = scoreRest(g, level);
    for (const tr of TREATMENTS) {
      london[g][tr] ??= {};
      london[g][tr][level] = Object.fromEntries(SPLITS.map((s) => [s, scoreLondon(g, level, tr, s)]));
      halfWidth2031[g][tr] ??= {};
      halfWidth2031[g][tr][level] = london2031(g, level, tr);
    }
  }
}

const out = {
  note: "Working figures from the 2011 to 2021 back-test. Not for publication.",
  errorsFile: path.relative(process.cwd(), ERRORS),
  capMode: doc.extended?.capMode ?? null,
  areas: rows.length,
  londonBoroughs: rows.filter(isLondon).length,
  innerLondon: rows.filter((r) => INNER_LONDON.has(r.code)).length,
  london, rest, halfWidth2031,
};
writeFileSync(OUT, JSON.stringify(out, null, 2));

const md = [];
const cell = (x) => `${x.covered}/${x.n} ${x.coverage} (${x.ci[0]} to ${x.ci[1]})`;
const wid = (x) => (x.unbounded ? `unbounded ${x.unbounded}` : x.meanWidth);
md.push(`Errors: ${out.errorsFile} (cap ${out.capMode}), ${rows.length} areas, ${out.londonBoroughs} London, ${out.innerLondon} inner. Working figures, not for publication.`, "");
for (const g of GROUPS) {
  md.push(`### ${g}`, "", "| Treatment | Level | London, leave one borough out | width | inner calibrates outer | width | outer calibrates inner | width | actual below / above band (loo) |", "|---|---|---|---|---|---|---|---|---|");
  for (const tr of TREATMENTS) for (const level of LEVELS) {
    const x = london[g][tr][level];
    md.push(`| ${tr} | ${level * 100} | ${cell(x.loo)} | ${wid(x.loo)} | ${cell(x["inner-to-outer"])} | ${wid(x["inner-to-outer"])} | ${cell(x["outer-to-inner"])} | ${wid(x["outer-to-inner"])} | ${x.loo.actualBelowBand} / ${x.loo.actualAboveBand} |`);
  }
  md.push("", "Outside London (285 areas), coverage and mean width:", "");
  for (const level of LEVELS) {
    const x = rest[g][level];
    md.push(`- ${level * 100}: ` + Object.entries(x).map(([k, v]) => `${k} ${v.coverage} (w ${v.meanWidth})`).join("; "));
  }
  md.push("", "London 2031 median half-width (80 / 95): " + TREATMENTS.map((tr) => {
    const a = halfWidth2031[g][tr][0.8], b = halfWidth2031[g][tr][0.95];
    return tr === "asymmetric" ? `${tr} below ${a.medianBelow} / ${b.medianBelow}, above ${a.medianAbove} / ${b.medianAbove}` : `${tr} ${a.medianHalfWidth} / ${b.medianHalfWidth}`;
  }).join("; "), "");
}
console.log(md.join("\n"));
