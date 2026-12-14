#!/usr/bin/env node
/**
 * Published projection ranges from the 2011 to 2021 back-test errors (model v8.1).
 *
 *   node scripts/model/apply_error_bands.mjs
 *     [--file data/model/v81/live/ethnic-projections.json]   projections, read and rewritten
 *     [--errors data/model/v81/raw/out-of-sample.json]       validate_out_of_sample.mjs --band-inputs --json
 *     [--publish]                                            allow --file under src/
 *
 * Writes the fields of the output contract in docs/product/ukd-v81-plan-2026-12-14.md:
 * top-level `rangesMeta` and `areas[code].ranges`. Everything else in the file is
 * left as it was. The method is the one PRs 217 and 222 recommended and
 * docs/model/RANGES.md describes:
 *
 *   - Two strata: London boroughs (E09) and the rest of England and Wales.
 *   - In each stratum and for each of the six broad groups, a split conformal
 *     quantile q at 80 per cent of |error| / scale over every back-test area of the
 *     stratum, where error is predicted minus actual 2021 share and scale is the
 *     area's 2001 to 2011 change in share plus the stratum's median change. All
 *     areas of the stratum calibrate the published q; the leave-one-out coverage is
 *     reported in rangesMeta.evidence, never used as the quantile.
 *   - A published range is central +/- q x scale x (years since 2021) / 10. The
 *     scale is the larger of two: the back-test scale (the area's 2001 to 2011
 *     change plus the stratum median of it) and the same measure a decade on (its
 *     2011 to 2021 change plus the stratum median of that). Taking the larger means
 *     no published range is narrower than the band the back-test tested for that
 *     area, where change has since slowed. The Other group (Arab and any other
 *     ethnic group) takes the back-test scale only: its 2011 to 2021 change is
 *     several times its 2001 to 2011 change across councils, and on that scale its
 *     ranges ran about four times wider than its back-test errors
 *     (rangesMeta.otherGroupNote). Whether the 2021 Census classification explains
 *     the jump is not tested here. 2031 and 2041 only.
 *   - Clipped to 0 and 100, rounded outward to two decimal places.
 *   - Only 2031, ten years on, is the horizon the back-test measured, so only 2031
 *     outside London carries a stated level (rangesMeta.yearLevels). 2041 is the same
 *     rule taken twice as far, an assumption (rangesMeta.horizonRule) with level null
 *     in every stratum. London carries level null in both years: its 80 per cent
 *     quantile is read from 33 boroughs and did not hold across inner and outer
 *     London (PR 222), so no level is stated.
 *
 * Refuses (exit 2): --file under src/ without --publish, or through a symlink; a
 * back-test that is not the age-sex capped pure ratio run with --band-inputs; an
 * area with a central projection and no back-test row; a London code that the
 * back-test places outside London or the reverse. An area missing any of the
 * twelve central figures (six groups, 2031 and 2041) gets no ranges and is listed.
 *
 * Deterministic: no clock, no randomness. The same inputs give the same bytes.
 */
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { pathFlag } from "./lib/path-flag.mjs";
import {
  calibrateConformal, conformalCoverage, pooledFoldCoverage, clopperPearson, horizonFactor, median,
  rangeAround, INNER_LONDON,
} from "./lib/error-bands.mjs";

export const GROUPS = ["white_british", "white_other", "asian", "black", "mixed", "other"];
export const YEARS = [2031, 2041];
export const BASE_YEAR = 2021;
export const LEVEL = 0.8;
export const LONDON_REGION = "E12000007";
export const METHOD = "conformal-backtest-2011-2021";

/** Only the year the back-test measured carries a stated level. */
export const CALIBRATED_YEAR = 2031;

/** One sentence each. */
export const HORIZON_RULE =
  "The range for each year is assumed to widen in proportion to the years since 2021, so the 2041 range is twice as wide as the 2031 range and carries no stated level, because the back-test measured one ten-year step only and cannot show how error grows beyond it.";
/**
 * What the back-test measured about total population, and what it does not say about
 * the share ranges. The two figures are the 80th percentile of the absolute
 * percentage error in each council's total population, ten years on, in the
 * back-test run with no population cap (validate_out_of_sample.mjs --cap-mode none
 * --extended; PR 217, build_error_bands.mjs shelfLife.totals): 6.10 outside London
 * (285 councils) and 13.36 in London (33), re-read from that run on 14 December 2026.
 * PR 217 extended them in a straight line to 16 and 7.5 years; that extension is not
 * repeated here, because it concerns the population count, not the shares.
 */
export const SHELF_LIFE =
  "The back-test also projected total population with no cap, and ten years on 80 per cent of councils were within 6.1 per cent of their Census 2021 total outside London and within 13.4 per cent in London, which describes the population count rather than the ethnic shares these ranges are built from, so it sets no date by which the ranges lapse; the shares were measured at ten years only, which is why only the 2031 range outside London carries a stated level.";

/** The groups scaled on the back-test decade only (see otherGroupNote). */
export const BACKTEST_SCALE_ONLY = new Set(["other"]);

const isLondonCode = (code) => code.startsWith("E09");
const r4 = (x) => Math.round(x * 1e4) / 1e4;
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);

/** Fail with exit 2 when run as a script; throw when called from a test. */
class Refusal extends Error {}
const refuse = (msg) => { throw new Refusal(msg); };

/** The 2011 to 2021 change in share. */
const publishedChange = (row, g) => Math.abs(row.actual[g] - row.start.share2011[g]);
/** The 2001 to 2011 change in share: the back-test scale. */
const backTestChange = (row, g) => Math.abs(row.start.share2011[g] - row.start.share2001[g]);

/** p80 of |x| with the conformal rank rule, the same rule the quantile q uses. */
const absP80 = (xs) => {
  const s = xs.map(Math.abs).sort((a, b) => a - b);
  const k = Math.min(s.length, Math.ceil((s.length + 1) * LEVEL - 1e-9));
  return s[k - 1];
};
const r2 = (x) => Math.round(x * 100) / 100;

/**
 * Build rangesMeta and every area's ranges from a projections document and a
 * back-test document. Pure apart from what it is given; returns the new
 * document (the input is not changed) and a summary.
 */
export function applyErrorBands(projections, backtest, { source = {} } = {}) {
  const rows = backtest?.areas;
  if (!Array.isArray(rows) || !rows.length) refuse("the back-test file has no areas");
  if (!rows.every((r) => r.start && r.start.region && r.start.share2001 && r.start.share2011)) {
    refuse("every back-test row needs start.region, start.share2001 and start.share2011: rerun validate_out_of_sample.mjs with --band-inputs");
  }
  const capMode = backtest.extended?.capMode ?? null;
  const ratioMode = backtest.extended?.ratioMode ?? "ccr";
  if (capMode !== "age-sex") refuse(`the back-test cap mode is ${capMode}; the published ranges use the age-sex capped run (--cap-mode age-sex --extended)`);
  if (ratioMode !== "ccr") refuse(`the back-test ratio mode is ${ratioMode}; the published ranges use pure ratios (no Hauer blend)`);
  const seen = new Set();
  for (const r of rows) {
    if (seen.has(r.code)) refuse(`back-test row ${r.code} appears twice`);
    seen.add(r.code);
    for (const g of GROUPS) {
      for (const v of [r.predicted?.[g], r.actual?.[g], r.error?.[g], r.start.share2001[g], r.start.share2011[g]]) {
        if (!(typeof v === "number" && Number.isFinite(v))) refuse(`back-test row ${r.code} has no ${g} figure`);
      }
    }
    if (isLondonCode(r.code) !== (r.start.region === LONDON_REGION)) refuse(`back-test row ${r.code} is in region ${r.start.region}: code and region disagree on London`);
  }

  const strata = {
    rest: rows.filter((r) => !isLondonCode(r.code)),
    london: rows.filter((r) => isLondonCode(r.code)),
  };
  for (const [name, s] of Object.entries(strata)) if (!s.length) refuse(`the back-test has no ${name} areas`);

  // ---- Calibration: every area of the stratum ----
  const calibration = {};
  for (const [name, s] of Object.entries(strata)) {
    calibration[name] = {};
    for (const g of GROUPS) {
      const c = calibrateConformal(s, g, LEVEL);
      const pub = median(s.map((r) => publishedChange(r, g)));
      calibration[name][g] = {
        n: c.n, rank: c.k, q: r4(c.q), backTestOffset: r4(c.offset),
        publishedOffset: r4(pub),
        scale: BACKTEST_SCALE_ONLY.has(g) ? "back-test" : "larger",
      };
      calibration[name][g]._q = c.q; // full precision, dropped before writing
      calibration[name][g]._bt = c.offset;
      calibration[name][g]._pub = pub;
    }
  }

  // ---- Evidence: coverage the published quantile is not fitted on ----
  const restRegions = [...new Set(strata.rest.map((r) => r.start.region))].sort();
  const london = strata.london;
  const inner = london.filter((r) => INNER_LONDON.has(r.code));
  const outer = london.filter((r) => !INNER_LONDON.has(r.code));
  const cell = (c) => {
    const ci = c.n ? clopperPearson(c.covered, c.n) : null;
    return { covered: c.covered, n: c.n, pct: r1(c.n ? (c.covered / c.n) * 100 : null), ci95: ci ? [r1(ci.lower), r1(ci.upper)] : null, ...(c.unboundedFolds || c.unbounded ? { unbounded: true } : {}) };
  };
  const evidence = { level: LEVEL * 100, rest: {}, london: {} };
  for (const g of GROUPS) {
    evidence.rest[g] = {
      leaveOneRegionOut: cell(pooledFoldCoverage(restRegions.map((reg) => ({
        cal: strata.rest.filter((r) => r.start.region !== reg), test: strata.rest.filter((r) => r.start.region === reg),
      })), g, LEVEL)),
      leaveOneAreaOut: cell(pooledFoldCoverage(strata.rest.map((t) => ({ cal: strata.rest.filter((r) => r !== t), test: [t] })), g, LEVEL)),
      inSample: cell(conformalCoverage(strata.rest, strata.rest, g, LEVEL)),
    };
    evidence.london[g] = {
      leaveOneBoroughOut: cell(pooledFoldCoverage(london.map((t) => ({ cal: london.filter((r) => r !== t), test: [t] })), g, LEVEL)),
      innerCalibratesOuter: inner.length && outer.length ? cell(conformalCoverage(inner, outer, g, LEVEL)) : null,
      outerCalibratesInner: inner.length && outer.length ? cell(conformalCoverage(outer, inner, g, LEVEL)) : null,
      inSample: cell(conformalCoverage(london, london, g, LEVEL)),
    };
  }
  evidence.note =
    "Coverage of the actual Census 2021 share by bands built the same way on the back-test scale. The published quantile uses every area of its stratum; these splits hold areas out to show how it does on areas it was not fitted on. inSamplePublishedWidth scores the same back-test errors against the published 2031 width, which is never narrower than the back-test band. London leave one borough out holds close to 80 per cent by construction; the inner and outer splits are the test.";
  evidence.restRegions = restRegions;

  // ---- Scale ----
  // The larger of the back-test scale and the same measure a decade on, so that no
  // area's range is narrower than the band the back-test tested for it. Other: the
  // back-test scale only.
  const scaleOf = (row, g, c) => {
    const bt = backTestChange(row, g) + c._bt;
    if (BACKTEST_SCALE_ONLY.has(g)) return bt;
    return Math.max(bt, publishedChange(row, g) + c._pub);
  };

  // ---- Ranges ----
  const byCode = new Map(rows.map((r) => [r.code, r]));
  const out = { ...projections, areas: { ...projections.areas } };
  const noCentral = [];
  const noBacktest = [];
  const clipped = [];
  let rangesWritten = { rest: 0, london: 0 };
  for (const [code, area] of Object.entries(projections.areas ?? {})) {
    const { ranges: _old, ...rest } = area;
    const hasCentral = YEARS.every((y) => GROUPS.every((g) => typeof area.projections?.[y]?.[g] === "number" && Number.isFinite(area.projections[y][g])));
    if (!hasCentral) {
      noCentral.push(code);
      out.areas[code] = rest;
      continue;
    }
    const row = byCode.get(code);
    if (!row) { noBacktest.push(code); continue; }
    const stratum = isLondonCode(code) ? "london" : "rest";
    const years = {};
    for (const y of YEARS) {
      const f = horizonFactor(y - BASE_YEAR, "linear");
      years[String(y)] = {};
      for (const g of GROUPS) {
        const c = calibration[stratum][g];
        const half = c._q * scaleOf(row, g, c) * f;
        // Never narrower than the band the back-test tested for this area.
        if (y === CALIBRATED_YEAR && half + 1e-12 < c._q * (backTestChange(row, g) + c._bt)) {
          refuse(`${code} ${g}: the 2031 half-width is narrower than the back-test band`);
        }
        const r = rangeAround(area.projections[y][g], half);
        if (r.clippedLow || r.clippedHigh) clipped.push({ code, year: y, group: g, side: r.clippedLow ? "low" : "high" });
        years[String(y)][g] = { low: r.low, high: r.high };
      }
    }
    rangesWritten[stratum]++;
    out.areas[code] = { ...rest, ranges: { stratum, years } };
  }
  if (noBacktest.length) refuse(`${noBacktest.length} area(s) have a central projection and no back-test row: ${noBacktest.slice(0, 10).join(", ")}`);

  // ---- Check: the median published 2031 half-width beside what the back-test measured ----
  // Diagnostics, written so a reader of the file can see how wide the ranges run
  // against the back-test's own errors on the same areas.
  for (const [name, s] of Object.entries(strata)) {
    for (const g of GROUPS) {
      const c = calibration[name][g];
      const halves = s.map((r) => c._q * scaleOf(r, g, c));
      const btHalves = s.map((r) => c._q * (backTestChange(r, g) + c._bt));
      const p80 = absP80(s.map((r) => r.error[g]));
      c.check2031 = {
        medianHalfWidth: r2(median(halves)),
        medianBackTestHalfWidth: r2(median(btHalves)),
        backTestAbsErrorP80: r2(p80),
        areasBelowBackTestBand: halves.filter((h, i) => h + 1e-12 < btHalves[i]).length,
      };
      // Coverage on the tested decade at the published 2031 width: the back-test's
      // error against q x the published scale. Never below inSample, because the
      // published scale is never below the back-test scale.
      const coveredPublished = s.filter((r, i) => Math.abs(r.predicted[g] - r.actual[g]) <= halves[i]).length;
      evidence[name][g].inSamplePublishedWidth = cell({ covered: coveredPublished, n: s.length });
      if (coveredPublished < evidence[name][g].inSample.covered) refuse(`${name} ${g}: the published width covers fewer back-test areas than the back-test band`);
    }
  }
  // The stated level: in sample, the band as calibrated covers at least that share of
  // the areas outside London, in every group.
  for (const g of GROUPS) {
    const c = evidence.rest[g].inSample;
    if (c.covered < LEVEL * c.n) refuse(`rest ${g}: the calibrated band covers ${c.covered} of ${c.n} back-test areas, below the stated ${LEVEL * 100} per cent`);
  }

  for (const s of Object.values(calibration)) for (const g of GROUPS) { delete s[g]._q; delete s[g]._bt; delete s[g]._pub; }

  // The Other group's two decades, as measured across every back-test area.
  const otherBt = median(rows.map((r) => backTestChange(r, "other")));
  const otherPub = median(rows.map((r) => publishedChange(r, "other")));
  const otherGroupNote =
    `The Other group (Arab and any other ethnic group) is scaled on its 2001 to 2011 change only, the scale the back-test tested, because its median change across councils from 2011 to 2021 was ${r2(otherPub).toFixed(2)} points against ${r2(otherBt).toFixed(2)} in the decade before, which would make its ranges several times wider than the back-test errors support.`;

  const rangesMeta = {
    method: METHOD,
    groups: [...GROUPS],
    years: [...YEARS],
    strata: {
      rest: { level: LEVEL * 100, areas: rangesWritten.rest, calibratedOn: "England and Wales outside London" },
      london: { level: null, areas: rangesWritten.london, calibratedOn: "London boroughs" },
    },
    yearLevels: Object.fromEntries(YEARS.map((y) => [String(y), y === CALIBRATED_YEAR
      ? { basis: "back-test", strata: { rest: { level: LEVEL * 100 }, london: { level: null } } }
      : { basis: "assumption", strata: { rest: { level: null }, london: { level: null } } }])),
    horizonRule: HORIZON_RULE,
    shelfLife: SHELF_LIFE,
    otherGroupNote,
    source: {
      ...source,
      backTest: { capMode, ratioMode, areas: rows.length, rest: strata.rest.length, london: strata.london.length, fit: "2001 to 2011", target: "Census 2021" },
      scale: "back-test: |share 2011 minus share 2001| plus the stratum median of the same; published: the larger of the back-test scale and |share 2021 minus share 2011| plus the stratum median of the same, except the Other group, which takes the back-test scale; shares from the back-test rows (2011 from DC2101EW, 2021 from the v8.1 base)",
      horizon: { rule: "linear", baseYear: BASE_YEAR, calibratedYears: 10 },
      rounding: "outward to two decimal places, after clipping to 0 and 100",
      clippedBounds: clipped.length,
      areasWithoutCentral: noCentral,
    },
    calibration,
    evidence,
  };

  // rangesMeta goes straight after modelVersion; every other key keeps its place.
  const ordered = {};
  for (const [k, v] of Object.entries(out)) {
    if (k === "rangesMeta") continue;
    ordered[k] = v;
    if (k === "modelVersion") ordered.rangesMeta = rangesMeta;
  }
  if (!("rangesMeta" in ordered)) ordered.rangesMeta = rangesMeta;
  return { doc: ordered, summary: { rest: rangesWritten.rest, london: rangesWritten.london, noCentral, clipped } };
}

async function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

async function main(argv) {
  const KNOWN = new Set(["--file", "--errors", "--publish"]);
  for (let i = 0; i < argv.length; i++) {
    if (!KNOWN.has(argv[i])) refuse(`unknown argument "${argv[i]}" (flags: ${[...KNOWN].join(", ")})`);
    if (argv[i] !== "--publish") i++;
  }
  const FILE = pathFlag("--file", "data/model/v81/live/ethnic-projections.json", argv);
  const ERRORS = pathFlag("--errors", "data/model/v81/raw/out-of-sample.json", argv);
  const publish = argv.includes("--publish");
  const SRC = path.resolve("src") + path.sep;
  if (FILE.startsWith(SRC) && !publish) refuse(`refusing to write ${path.relative(process.cwd(), FILE)}, under src/: pass --publish for the publishing run`);
  if (!existsSync(FILE)) refuse(`no projections file at ${FILE}`);
  if (lstatSync(FILE).isSymbolicLink()) refuse(`refusing to write through a symlink: ${FILE}`);
  if (!existsSync(ERRORS)) refuse(`no back-test file at ${ERRORS}`);

  const rel = (f) => path.relative(process.cwd(), f);
  const source = {
    script: "scripts/model/apply_error_bands.mjs",
    options: { level: LEVEL, years: YEARS, horizonRule: "linear", strata: ["rest", "london"], publish },
    inputs: [
      { role: "back-test errors", path: rel(ERRORS), sha256: await sha256(ERRORS) },
      { role: "projections (before ranges)", path: rel(FILE), sha256: await sha256(FILE) },
    ],
  };
  const projections = JSON.parse(readFileSync(FILE, "utf8"));
  const backtest = JSON.parse(readFileSync(ERRORS, "utf8"));
  const { doc, summary } = applyErrorBands(projections, backtest, { source });
  writeFileSync(FILE, JSON.stringify(doc, null, 2), "utf8");
  console.log(
    `Ranges written to ${rel(FILE)}: ${summary.rest} rest, ${summary.london} London; ${summary.noCentral.length} area(s) with no central projection; ${summary.clipped.length} bound(s) clipped at 0 or 100. Scratch until the publishing run.`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e instanceof Refusal ? `Refusing: ${e.message}` : e);
    process.exit(e instanceof Refusal ? 2 : 1);
  });
}
