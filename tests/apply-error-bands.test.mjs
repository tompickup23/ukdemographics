// Published projection ranges (scripts/model/apply_error_bands.mjs): the output
// contract in docs/product/ukd-v81-plan-2026-12-14.md, on a synthetic back-test
// that runs in CI, and on the held v8.1 candidate when it is on disk.
// Made-up numbers in the synthetic part; only the arithmetic and the rules are checked.
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  calibrateConformal, conformalCoverage, pooledFoldCoverage, rangeAround, floor2, ceil2, mulberry32, INNER_LONDON,
} from "../scripts/model/lib/error-bands.mjs";
import { applyErrorBands, GROUPS, HORIZON_RULE, SHELF_LIFE } from "../scripts/model/apply_error_bands.mjs";
import { median } from "../scripts/model/lib/error-bands.mjs";

/* ------------------------------------------------------------------------- *
 * The page side's contract checks, copied as assertions from
 * src/lib/projection-ranges.ts on branch claude/v81-ranges-page-715e0f (PR 232,
 * commit d1bcc6e): validateRangesMeta, validateAreaRanges, validateRangesFile and
 * expectedStratum. Not imported across branches; keep the two in step.
 * ------------------------------------------------------------------------- */
const RANGE_GROUPS = ["white_british", "white_other", "asian", "black", "mixed", "other"];
const expectedStratum = (code) => (code.startsWith("E09") ? "london" : "rest");
const DASHES = /[–—]| - /;
const twoPlaces = (v) => Math.abs(Math.round(v * 100) / 100 - v) < 1e-9;
const isPct = (v) => typeof v === "number" && Number.isFinite(v);

function validateRangesMeta(m) {
  const errs = [];
  if (!m || typeof m !== "object") return ["rangesMeta is missing"];
  if (typeof m.method !== "string" || !m.method) errs.push("rangesMeta.method is missing");
  const groups = Array.isArray(m.groups) ? m.groups : [];
  if (groups.length !== RANGE_GROUPS.length || RANGE_GROUPS.some((g) => !groups.includes(g))) errs.push("rangesMeta.groups must be the six groups");
  const years = Array.isArray(m.years) ? m.years : [];
  if (years.length !== 2 || years[0] !== 2031 || years[1] !== 2041) errs.push("rangesMeta.years must be [2031, 2041]");
  const rest = m.strata?.rest;
  const london = m.strata?.london;
  if (!rest || !isPct(rest.level) || rest.level <= 0 || rest.level >= 100) errs.push("rangesMeta.strata.rest.level must be a level between 0 and 100");
  if (!london || london.level !== null) errs.push("rangesMeta.strata.london.level must be null");
  for (const [name, s] of [["rest", rest], ["london", london]]) {
    if (s && !(Number.isInteger(s.areas) && s.areas > 0)) errs.push(`rangesMeta.strata.${name}.areas must be a count of areas`);
    if (s && (typeof s.calibratedOn !== "string" || !s.calibratedOn)) errs.push(`rangesMeta.strata.${name}.calibratedOn is missing`);
  }
  const yl = m.yearLevels;
  if (!yl || typeof yl !== "object") errs.push("rangesMeta.yearLevels is missing");
  else {
    const keys = Object.keys(yl);
    if (keys.length !== 2 || !keys.includes("2031") || !keys.includes("2041")) errs.push("rangesMeta.yearLevels must hold 2031 and 2041");
    const y31 = yl["2031"];
    const y41 = yl["2041"];
    if (y31 && (y31.basis !== "back-test" || y31.strata?.rest?.level !== rest?.level)) errs.push("rangesMeta.yearLevels.2031 must be the back-test year");
    if (y41 && (y41.basis !== "assumption" || y41.strata?.rest?.level !== null)) errs.push("rangesMeta.yearLevels.2041 must be an assumption with level null");
    for (const y of [y31, y41]) if (y && y.strata?.london?.level !== null) errs.push("rangesMeta.yearLevels: London's level must be null in every year");
  }
  for (const key of ["horizonRule", "shelfLife", "otherGroupNote"]) {
    const text = m[key];
    if (typeof text !== "string" || !text.trim()) errs.push(`rangesMeta.${key} is missing`);
    else if (DASHES.test(text)) errs.push(`rangesMeta.${key} carries a dash`);
  }
  if (m.source == null) errs.push("rangesMeta.source is missing");
  return errs;
}

function validateAreaRanges(code, r, central) {
  const errs = [];
  if (!r || typeof r !== "object") return [`${code}: ranges is not an object`];
  if (r.stratum !== "rest" && r.stratum !== "london") errs.push(`${code}: stratum must be "rest" or "london"`);
  else if (r.stratum !== expectedStratum(code)) errs.push(`${code}: stratum is "${r.stratum}", expected "${expectedStratum(code)}"`);
  const years = r.years && typeof r.years === "object" ? Object.keys(r.years) : [];
  if (years.length === 0) errs.push(`${code}: no years`);
  for (const year of years) {
    if (year !== "2031" && year !== "2041") { errs.push(`${code}: ${year} is not 2031 or 2041`); continue; }
    const groups = r.years[year] ?? {};
    const keys = Object.keys(groups);
    if (keys.length !== RANGE_GROUPS.length || RANGE_GROUPS.some((g) => !keys.includes(g))) errs.push(`${code} ${year}: must hold the six groups and no others`);
    for (const g of RANGE_GROUPS) {
      const b = groups[g];
      if (!b) continue;
      const c = central?.[year]?.[g];
      if (!isPct(c)) { errs.push(`${code} ${year} ${g}: a range with no central projection`); continue; }
      for (const side of ["low", "high"]) {
        const v = b[side];
        if (!isPct(v)) errs.push(`${code} ${year} ${g}: ${side} is not a number`);
        else {
          if (!twoPlaces(v)) errs.push(`${code} ${year} ${g}: ${side} ${v} is not to two decimal places`);
          if (v < 0 || v > 100) errs.push(`${code} ${year} ${g}: ${side} ${v} is outside 0 to 100`);
        }
      }
      if (isPct(b.low) && isPct(b.high) && !(b.low <= c && c <= b.high)) errs.push(`${code} ${year} ${g}: low ${b.low}, central ${c}, high ${b.high} are out of order`);
    }
  }
  return errs;
}

function validateRangesFile(file) {
  const central = Object.fromEntries(Object.entries(file.areas).map(([code, a]) => [code, a.projections]));
  const errs = validateRangesMeta(file.rangesMeta);
  for (const [code, area] of Object.entries(file.areas ?? {})) {
    if (area?.ranges === undefined) continue;
    errs.push(...validateAreaRanges(code, area.ranges, central[code]));
  }
  return errs;
}

/* ------------------------------------------------------------------------- *
 * Synthetic back-test and projections.
 * ------------------------------------------------------------------------- */
const LONDON_REGION = "E12000007";
const REST_REGIONS = ["E12000001", "E12000002", "E12000008", "W92000004"];
const share6 = (rand, wbi) => {
  const rest = 100 - wbi;
  const w = [0.3, 0.3, 0.15, 0.15, 0.1].map((x) => x * (0.5 + rand()));
  const t = w.reduce((a, b) => a + b, 0);
  const parts = w.map((x) => Math.round((x / t) * rest * 100) / 100);
  return { white_british: wbi, white_other: parts[0], asian: parts[1], black: parts[2], mixed: parts[3], other: parts[4] };
};

function syntheticBacktest(seed = 7) {
  const rand = mulberry32(seed);
  const rows = [];
  const add = (code, region) => {
    const wbi01 = 60 + rand() * 38;
    const s01 = share6(rand, Math.round(wbi01 * 100) / 100);
    const s11 = share6(rand, Math.round((wbi01 - rand() * 8) * 100) / 100);
    const actual = share6(rand, Math.round((s11.white_british - rand() * 8) * 100) / 100);
    const error = {}, predicted = {};
    for (const g of GROUPS) {
      error[g] = Math.round((rand() - 0.5) * 6 * 100) / 100;
      predicted[g] = Math.round((actual[g] + error[g]) * 100) / 100;
    }
    rows.push({ code, areaName: code, predicted, actual, error, type: region === LONDON_REGION ? "London borough" : "Non-metropolitan district", start: { region, share2001: s01, share2011: s11 } });
  };
  // 40 rest areas in four regions; 14 London boroughs, 7 inner and 7 outer.
  for (let i = 0; i < 40; i++) add(`E07${String(i).padStart(6, "0")}`, REST_REGIONS[i % 4]);
  const innerCodes = [...INNER_LONDON].slice(0, 7);
  const outerCodes = ["E09000002", "E09000003", "E09000004", "E09000005", "E09000006", "E09000008", "E09000009"];
  for (const c of [...innerCodes, ...outerCodes]) add(c, LONDON_REGION);
  return { variant: "synthetic", extended: { capMode: "age-sex" }, areas: rows };
}

function syntheticProjections(bt) {
  const areas = {};
  for (const r of bt.areas) {
    const p = (y, d) => Object.fromEntries(GROUPS.map((g) => [g, Math.max(0, Math.round((r.actual[g] + (g === "white_british" ? -d : d / 5)) * 100) / 100)]));
    areas[r.code] = { areaName: r.code, projections: { 2031: p(2031, 4), 2041: p(2041, 8), 2051: p(2051, 12) }, stochastic: { kept: true } };
  }
  return { source: "synthetic", modelVersion: "8.1", areas };
}

const clone = (x) => JSON.parse(JSON.stringify(x));

describe("ranges arithmetic", () => {
  it("rounds bounds outward to two places", () => {
    expect(floor2(31.826)).toBe(31.82);
    expect(ceil2(34.294)).toBe(34.3);
    expect(floor2(1.1)).toBe(1.1);
    expect(ceil2(0.29)).toBe(0.29);
    expect(rangeAround(33.06, 1.234)).toEqual({ low: 31.82, high: 34.3, clippedLow: false, clippedHigh: false });
  });

  it("clips at 0 and 100, reports it, and keeps the central value inside", () => {
    expect(rangeAround(0.2, 1)).toEqual({ low: 0, high: 1.2, clippedLow: true, clippedHigh: false });
    expect(rangeAround(99.5, 2)).toEqual({ low: 97.5, high: 100, clippedLow: false, clippedHigh: true });
    expect(rangeAround(0, 0)).toEqual({ low: 0, high: 0, clippedLow: false, clippedHigh: false });
  });

  it("refuses a central value outside 0 to 100 or a negative half-width", () => {
    expect(() => rangeAround(-0.01, 1)).toThrow(/central/);
    expect(() => rangeAround(100.01, 1)).toThrow(/central/);
    expect(() => rangeAround(50, -1)).toThrow(/half-width/);
    expect(() => rangeAround(50, NaN)).toThrow(/half-width/);
  });

  it("calibrates on every row: median offset, scaled scores, rank ceil((n + 1) level)", () => {
    // Past changes 1..9 (median 5) and |errors| 1..9, so the scores are i / (i + 5), rising with i.
    const rows = Array.from({ length: 9 }, (_, k) => ({ error: { g: -(k + 1) }, start: { share2001: { g: 50 }, share2011: { g: 50 - (k + 1) } } }));
    const c = calibrateConformal(rows, "g", 0.8);
    expect(c.offset).toBe(5);
    expect(c.k).toBe(8); // ceil(10 x 0.8)
    expect(c.q).toBeCloseTo(8 / 13, 12);
  });

  it("refuses a quantile the sample cannot reach", () => {
    const rows = Array.from({ length: 3 }, (_, i) => ({ error: { g: 1 }, start: { share2001: { g: 50 }, share2011: { g: 51 + i } } }));
    expect(() => calibrateConformal(rows, "g", 0.8)).toThrow(/cannot give/); // k = ceil(3.2) = 4 > 3
  });

  it("scores coverage on the back-test scale and pools folds", () => {
    const mk = (err, change) => ({ predicted: { g: 50 + err }, actual: { g: 50 }, error: { g: err }, start: { share2001: { g: 50 }, share2011: { g: 50 + change } } });
    const cal = Array.from({ length: 9 }, (_, i) => mk(i + 1, 1)); // offset 1, scores (i + 1)/2, q = 8/2 = 4
    expect(conformalCoverage(cal, [mk(7.9, 1), mk(8.1, 1)], "g", 0.8)).toEqual({ covered: 1, n: 2, unbounded: false });
    const pooled = pooledFoldCoverage([{ cal, test: [mk(1, 1)] }, { cal: cal.slice(0, 3), test: [mk(100, 1)] }], "g", 0.8);
    expect(pooled).toEqual({ covered: 2, n: 2, pct: 100, unboundedFolds: 1 });
  });
});

describe("apply_error_bands on a synthetic back-test", () => {
  const bt = syntheticBacktest();
  const proj = syntheticProjections(bt);
  const { doc, summary } = applyErrorBands(proj, bt, { source: { script: "test" } });

  it("keeps the page side's contract (PR 232 validation)", () => {
    expect(validateRangesFile(doc)).toEqual([]);
  });

  it("writes every area, London with no level and the rest at 80", () => {
    expect(summary).toMatchObject({ rest: 40, london: 14 });
    expect(doc.rangesMeta.strata.rest).toEqual({ level: 80, areas: 40, calibratedOn: "England and Wales outside London" });
    expect(doc.rangesMeta.strata.london).toEqual({ level: null, areas: 14, calibratedOn: "London boroughs" });
    for (const [code, a] of Object.entries(doc.areas)) expect(a.ranges.stratum).toBe(code.startsWith("E09") ? "london" : "rest");
  });

  it("gives only 2031 and 2041, six groups each, to two places, low <= central <= high, within 0 to 100", () => {
    expect(doc.rangesMeta.years).toEqual([2031, 2041]);
    expect(doc.rangesMeta.groups).toEqual(GROUPS);
    for (const [code, a] of Object.entries(doc.areas)) {
      expect(Object.keys(a.ranges.years)).toEqual(["2031", "2041"]);
      for (const y of ["2031", "2041"]) {
        expect(Object.keys(a.ranges.years[y])).toEqual(GROUPS);
        for (const g of GROUPS) {
          const { low, high } = a.ranges.years[y][g];
          const c = a.projections[y][g];
          expect(twoPlaces(low) && twoPlaces(high), `${code} ${y} ${g}`).toBe(true);
          expect(low <= c && c <= high, `${code} ${y} ${g}`).toBe(true);
          expect(low >= 0 && high <= 100).toBe(true);
        }
      }
    }
  });

  it("doubles the half-width from 2031 to 2041 where nothing is clipped (linear horizon)", () => {
    let checked = 0;
    for (const a of Object.values(doc.areas)) {
      for (const g of GROUPS) {
        const r31 = a.ranges.years["2031"][g], r41 = a.ranges.years["2041"][g];
        const c31 = a.projections[2031][g], c41 = a.projections[2041][g];
        if (r31.low === 0 || r41.low === 0 || r41.high === 100) continue;
        // Outward rounding moves each bound by under 0.01.
        expect(Math.abs((c41 - r41.low) - 2 * (c31 - r31.low))).toBeLessThan(0.04);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it("calibrates each stratum on all its own areas and reports held-out coverage as evidence", () => {
    const rest = bt.areas.filter((r) => !r.code.startsWith("E09"));
    const lon = bt.areas.filter((r) => r.code.startsWith("E09"));
    for (const g of GROUPS) {
      expect(doc.rangesMeta.calibration.rest[g].q).toBeCloseTo(calibrateConformal(rest, g, 0.8).q, 4);
      expect(doc.rangesMeta.calibration.london[g].q).toBeCloseTo(calibrateConformal(lon, g, 0.8).q, 4);
      expect(doc.rangesMeta.calibration.london[g].n).toBe(14);
      const ev = doc.rangesMeta.evidence;
      expect(ev.rest[g].leaveOneRegionOut.n).toBe(40);
      expect(ev.london[g].leaveOneBoroughOut.n).toBe(14);
      expect(ev.london[g].innerCalibratesOuter.n).toBe(7);
      expect(ev.london[g].outerCalibratesInner.n).toBe(7);
    }
    expect(doc.rangesMeta.evidence.restRegions).toEqual([...REST_REGIONS].sort());
  });

  it("never makes a 2031 half-width narrower than the band the back-test tested for that area", () => {
    // Back-test band: q x (2001 to 2011 change + its stratum median). Published 2031: q x the larger scale.
    let checked = 0;
    for (const [name, sel] of [["rest", (c) => !c.startsWith("E09")], ["london", (c) => c.startsWith("E09")]]) {
      const rows = bt.areas.filter((r) => sel(r.code));
      for (const g of GROUPS) {
        const cal = doc.rangesMeta.calibration[name][g];
        const c = calibrateConformal(rows, g, 0.8);
        expect(cal.check2031.areasBelowBackTestBand).toBe(0);
        for (const r of rows) {
          const tested = c.q * (Math.abs(r.start.share2011[g] - r.start.share2001[g]) + c.offset);
          const { low, high } = doc.areas[r.code].ranges.years["2031"][g];
          const central = doc.areas[r.code].projections[2031][g];
          // Clipping at 0 or 100 can only cut a side short; the other side carries the full width.
          if (low > 0) expect(central - low + 1e-9, `${r.code} ${g}`).toBeGreaterThanOrEqual(Math.floor(tested * 100) / 100);
          if (high < 100) expect(high - central + 1e-9, `${r.code} ${g}`).toBeGreaterThanOrEqual(Math.floor(tested * 100) / 100);
          checked++;
        }
      }
    }
    expect(checked).toBe(54 * 6);
  });

  it("covers at least the stated level of back-test areas outside London in sample, and the published width covers no fewer", () => {
    const ev = doc.rangesMeta.evidence;
    for (const g of GROUPS) {
      expect(ev.rest[g].inSample.covered, g).toBeGreaterThanOrEqual(0.8 * ev.rest[g].inSample.n);
      expect(ev.rest[g].leaveOneRegionOut.n, g).toBe(ev.rest[g].inSample.n);
      for (const s of ["rest", "london"]) {
        expect(ev[s][g].inSamplePublishedWidth.n, `${s} ${g}`).toBe(ev[s][g].inSample.n);
        expect(ev[s][g].inSamplePublishedWidth.covered, `${s} ${g}`).toBeGreaterThanOrEqual(ev[s][g].inSample.covered);
      }
    }
  });

  it("scales Other on the back-test decade only, and every other group on the larger of the two", () => {
    for (const s of ["rest", "london"]) {
      for (const g of GROUPS) expect(doc.rangesMeta.calibration[s][g].scale).toBe(g === "other" ? "back-test" : "larger");
    }
    // Moving Other's 2021 share moves its 2011 to 2021 change: Other's ranges must not follow.
    const moved = clone(bt);
    for (const r of moved.areas) {
      r.actual.other = Math.round((r.actual.other + 5) * 100) / 100;
      r.predicted.other = Math.round((r.predicted.other + 5) * 100) / 100; // error unchanged
    }
    const again = applyErrorBands(proj, moved).doc;
    for (const code of Object.keys(doc.areas)) {
      expect(again.areas[code].ranges.years["2031"].other).toEqual(doc.areas[code].ranges.years["2031"].other);
    }
    expect(doc.rangesMeta.otherGroupNote).toMatch(/^The Other group \(Arab and any other ethnic group\) is scaled on its 2001 to 2011 change only/);
    expect(doc.rangesMeta.otherGroupNote.split(/\.\s/).length).toBe(1);
  });

  it("states a level for 2031 outside London only: 2041 an assumption, London none in either year", () => {
    expect(doc.rangesMeta.yearLevels).toEqual({
      2031: { basis: "back-test", strata: { rest: { level: 80 }, london: { level: null } } },
      2041: { basis: "assumption", strata: { rest: { level: null }, london: { level: null } } },
    });
    expect(DASHES.test(HORIZON_RULE)).toBe(false);
    expect(HORIZON_RULE).toMatch(/2041 range .* carries no stated level/);
    // Says what the totals measured and sets no date by which the ranges lapse.
    expect(SHELF_LIFE).toMatch(/total population/);
    expect(SHELF_LIFE).not.toMatch(/\b(2037|2028)\b|up to about|before then|rebuilt/);
  });

  it("states the horizon rule and shelf life as one plain sentence each, with no dash", () => {
    for (const s of [HORIZON_RULE, SHELF_LIFE]) {
      expect(s.split(/\.\s/).length).toBe(1);
      expect(s.endsWith(".")).toBe(true);
      expect(DASHES.test(s)).toBe(false);
    }
    expect(DASHES.test(JSON.stringify(doc.rangesMeta))).toBe(false);
  });

  it("puts rangesMeta after modelVersion and leaves every other field alone", () => {
    const keys = Object.keys(doc);
    expect(keys.indexOf("rangesMeta")).toBe(keys.indexOf("modelVersion") + 1);
    for (const [code, a] of Object.entries(proj.areas)) {
      const { ranges, ...restOf } = doc.areas[code];
      expect(restOf).toEqual(a);
    }
    expect(proj.rangesMeta).toBeUndefined(); // the input is not changed
  });

  it("is deterministic", () => {
    expect(JSON.stringify(applyErrorBands(clone(proj), clone(bt)).doc)).toBe(JSON.stringify(applyErrorBands(clone(proj), clone(bt)).doc));
  });

  it("gives no ranges to an area with no central projection, and drops a stale one", () => {
    const p = clone(proj);
    const [a, b] = Object.keys(p.areas);
    delete p.areas[a].projections;
    delete p.areas[b].projections[2041].mixed;
    p.areas[a].ranges = { stratum: "rest", years: {} };
    const r = applyErrorBands(p, bt);
    expect(r.doc.areas[a].ranges).toBeUndefined();
    expect(r.doc.areas[b].ranges).toBeUndefined();
    expect(r.doc.rangesMeta.source.areasWithoutCentral).toEqual([a, b]);
    expect(r.doc.rangesMeta.strata.rest.areas).toBe(38);
    expect(validateRangesFile(r.doc)).toEqual([]);
  });

  it("refuses an area with a central projection and no back-test row", () => {
    const p = clone(proj);
    p.areas.E06999999 = clone(Object.values(proj.areas)[0]);
    expect(() => applyErrorBands(p, bt)).toThrow(/no back-test row/);
  });

  it("refuses a back-test that is not the age-sex pure ratio run with band inputs", () => {
    expect(() => applyErrorBands(proj, { ...bt, extended: { capMode: "none" } })).toThrow(/age-sex/);
    expect(() => applyErrorBands(proj, { ...bt, extended: { capMode: "age-sex", ratioMode: "hauer" } })).toThrow(/pure ratios/);
    const noStart = clone(bt);
    delete noStart.areas[0].start;
    expect(() => applyErrorBands(proj, noStart)).toThrow(/band-inputs/);
  });

  it("refuses a London code the back-test places outside London", () => {
    const b = clone(bt);
    b.areas.find((r) => r.code.startsWith("E09")).start.region = "E12000008";
    expect(() => applyErrorBands(proj, b)).toThrow(/disagree on London/);
  });

  it("would be caught by the page side if a London borough carried a level", () => {
    const bad = clone(doc);
    bad.rangesMeta.strata.london.level = 80;
    expect(validateRangesFile(bad)).toContain("rangesMeta.strata.london.level must be null");
  });
});

describe("apply_error_bands command line", () => {
  const SCRIPT = "scripts/model/apply_error_bands.mjs";
  const run = (args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  const bt = syntheticBacktest();
  const tmp = () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "ukd-ranges-"));
    const file = path.join(dir, "ethnic-projections.json");
    const errors = path.join(dir, "out-of-sample.json");
    writeFileSync(file, JSON.stringify(syntheticProjections(bt), null, 2));
    writeFileSync(errors, JSON.stringify(bt));
    return { dir, file, errors };
  };
  const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");

  it("writes the contract fields in place and records its inputs' sha256", () => {
    const { file, errors } = tmp();
    const before = sha(file);
    const errSha = sha(errors);
    const r = run(["--file", file, "--errors", errors]);
    expect(r.status, r.stderr).toBe(0);
    const doc = JSON.parse(readFileSync(file, "utf8"));
    expect(validateRangesFile(doc)).toEqual([]);
    expect(doc.rangesMeta.source.script).toBe(SCRIPT);
    expect(doc.rangesMeta.source.options).toMatchObject({ level: 0.8, years: [2031, 2041], horizonRule: "linear", publish: false });
    expect(doc.rangesMeta.source.inputs.map((i) => i.sha256)).toEqual([errSha, before]);
  });

  it("gives the same bytes on a second run from the same inputs", () => {
    const a = tmp(), b = tmp();
    run(["--file", a.file, "--errors", a.errors]);
    run(["--file", b.file, "--errors", b.errors]);
    const strip = (f) => { const d = JSON.parse(readFileSync(f, "utf8")); d.rangesMeta.source.inputs.forEach((i) => delete i.path); return JSON.stringify(d); };
    expect(strip(a.file)).toBe(strip(b.file));
  });

  it("refuses to write under src/ without --publish and leaves the file alone", () => {
    const live = "src/data/live/ethnic-projections.json";
    const before = sha(live);
    const { errors } = tmp();
    const r = run(["--file", live, "--errors", errors]);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("under src/");
    expect(sha(live)).toBe(before);
  });

  it("refuses to write through a symlink", () => {
    const { dir, file, errors } = tmp();
    const link = path.join(dir, "link.json");
    symlinkSync(file, link);
    const before = sha(file);
    const r = run(["--file", link, "--errors", errors]);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("symlink");
    expect(sha(file)).toBe(before);
  });

  it("refuses unknown flags", () => {
    expect(run(["--nope"]).status).toBe(2);
  });
});

/* ------------------------------------------------------------------------- *
 * The held v8.1 candidate (data/model/v81, made by npm run model:v81). Skipped
 * where it is not on disk, as in CI.
 * ------------------------------------------------------------------------- */
const HELD = { file: "data/model/v81/live/ethnic-projections.json", errors: "data/model/v81/raw/out-of-sample.json" };
const held = existsSync(HELD.file) && existsSync(HELD.errors);

describe.skipIf(!held)("apply_error_bands on the held v8.1 candidate", () => {
  const proj = held ? JSON.parse(readFileSync(HELD.file, "utf8")) : null;
  const bt = held ? JSON.parse(readFileSync(HELD.errors, "utf8")) : null;
  const { doc } = held ? applyErrorBands(proj, bt) : { doc: null };

  it("gives ranges to every one of the 318 councils, 33 of them London", () => {
    const codes = Object.keys(doc.areas);
    expect(codes.length).toBe(318);
    expect(codes.filter((c) => doc.areas[c].ranges).length).toBe(318);
    expect(codes.filter((c) => doc.areas[c].ranges?.stratum === "london").length).toBe(33);
    expect(doc.rangesMeta.strata).toMatchObject({ rest: { level: 80, areas: 285 }, london: { level: null, areas: 33 } });
  });

  it("passes the page side's validation", () => {
    expect(validateRangesFile(doc)).toEqual([]);
  });

  it("makes no 2031 range narrower than the back-test band for its area, in any stratum or group", () => {
    for (const s of ["rest", "london"]) for (const g of GROUPS) {
      expect(doc.rangesMeta.calibration[s][g].check2031.areasBelowBackTestBand, `${s} ${g}`).toBe(0);
    }
  });

  it("covers at least 80 per cent of back-test areas outside London in sample for every group, and reports leave one region out beside it", () => {
    for (const g of GROUPS) {
      const ev = doc.rangesMeta.evidence.rest[g];
      expect(ev.inSample.pct, g).toBeGreaterThanOrEqual(80);
      expect(ev.inSamplePublishedWidth.covered, g).toBeGreaterThanOrEqual(ev.inSample.covered);
      expect(ev.leaveOneRegionOut.n, g).toBe(285);
    }
  });

  it("matches what the run wrote, if the ranges step has run", () => {
    if (!proj.rangesMeta) return;
    const strip = (d) => { const c = clone(d); delete c.rangesMeta.source; return c; };
    expect(strip(proj)).toEqual(strip(doc));
  });
});
