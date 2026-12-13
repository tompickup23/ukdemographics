import { describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * validate_out_of_sample.mjs ratio and difference variants (R659) and band
 * inputs (R658). Synthetic fixture as in out-of-sample-extended.test.mjs; the
 * counts are made up and only the arithmetic and the flags are checked.
 */
const ETH01 = Array.from({ length: 16 }, (_, i) => i + 1);
const ETH11 = [2, 3, 4, 5, 7, 8, 9, 10, 12, 13, 14, 15, 16, 18, 19, 20, 22, 23];
const CODES = ["E07000117", "W06000015"];

// 2011 counts are 2001 counts plus a positive amount, so no cohort difference
// takes a cell below zero and the blend is exactly linear in the weight.
function rows(code, eths, bands, seed, plus) {
  const out = [];
  let s = seed;
  for (const e of eths) for (const sex of [1, 2]) for (let b = 1; b <= bands; b++) {
    s = (s * 1103515245 + 12345) % 2147483648;
    out.push(`"${code}","x","${e}","x","${sex}","x","${b}","x",${(s % 50) + (e <= 2 ? 200 : 20) + plus}`);
  }
  return out;
}

function fixture() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "ukd-oos-ratio-"));
  const header = '"GEOGRAPHY_CODE","GEOGRAPHY_NAME","C_ETH","N","C_SEX","N","C_AGE","N","OBS_VALUE"';
  writeFileSync(path.join(dir, "st101.csv"), [header, ...CODES.flatMap((c, i) => rows(c, ETH01, 22, i + 1, 0))].join("\n"));
  writeFileSync(path.join(dir, "dc.csv"), [header, ...CODES.flatMap((c, i) => rows(c, ETH11, 21, i + 1, 60))].join("\n"));
  const groups = { white_british: 80, white_other: 5, asian: 8, black: 3, mixed: 3, other: 1 };
  writeFileSync(path.join(dir, "site.json"), JSON.stringify({ areas: Object.fromEntries(CODES.map((c) => [c, { areaName: c, current: { groups } }])) }));
  return dir;
}

const dir = fixture();
const f = (n) => path.join(dir, n);
const ARGS = ["scripts/model/validate_out_of_sample.mjs", "--json", "--countries", "E,W", "--st101", f("st101.csv"), "--dc2101ew", f("dc.csv"), "--site-input", f("site.json")];
const run = (extra) => JSON.parse(execFileSync(process.execPath, [...ARGS, ...extra], { stdio: ["ignore", "pipe", "ignore"] }).toString());
const fails = (extra) => spawnSync(process.execPath, [...ARGS, ...extra], { encoding: "utf8" });

describe("out-of-sample ratio modes and band inputs", { timeout: 60_000 }, () => {
  it("adds the start of the step and the region, and changes no prediction", () => {
    const plain = run([]);
    const b = run(["--band-inputs"]);
    expect(b.areas.map((a) => a.predicted)).toEqual(plain.areas.map((a) => a.predicted));
    expect(b.areas.map((a) => a.start.region)).toEqual(["E12000002", "W92000004"]);
    const s = b.areas[0].start;
    expect(s.total2011).toBeGreaterThan(s.total2001);
    const sum = Object.values(s.share2011).reduce((t, x) => t + x, 0);
    expect(sum).toBeCloseTo(100, 0);
    expect(b.extended.ratioMode).toBeUndefined();
  });

  it("weight 1 is pure ratios and weight 0 is pure differences", () => {
    const ccr = run(["--band-inputs"]);
    expect(run(["--band-inputs", "--ccr-weight", "1"]).areas).toEqual(ccr.areas);
    const ccd = run(["--band-inputs", "--ratio-mode", "ccd"]);
    const w0 = run(["--band-inputs", "--ccr-weight", "0"]);
    expect(w0.areas.map((a) => a.predictedCount)).toEqual(ccd.areas.map((a) => a.predictedCount));
    expect(ccd.extended.ratioMode).toBe("ccd");
  });

  it("a half weight lands halfway between ratios and differences", () => {
    const ccr = run(["--band-inputs"]);
    const ccd = run(["--band-inputs", "--ratio-mode", "ccd"]);
    const half = run(["--band-inputs", "--ccr-weight", "0.5"]);
    half.areas.forEach((a, i) => {
      // Rounded counts, so within one person.
      expect(Math.abs(a.predictedTotal - (ccr.areas[i].predictedTotal + ccd.areas[i].predictedTotal) / 2)).toBeLessThanOrEqual(1);
    });
  });

  it("Hauer mode takes differences for groups that grew and ratios for one that fell", () => {
    // In the fixture White Irish falls from 2001 to 2011 (2001 codes 1 and 2 carry
    // the large counts, 2011 only code 2) and every other fitted group grows.
    const ccr = run(["--band-inputs"]);
    const ccd = run(["--band-inputs", "--ratio-mode", "ccd"]);
    const hauer = run(["--band-inputs", "--ratio-mode", "hauer"]);
    hauer.areas.forEach((a, i) => {
      for (const g of ["white_british", "asian", "black", "mixed", "other"]) expect(a.predictedCount[g]).toBe(ccd.areas[i].predictedCount[g]);
      expect(a.predictedCount.white_other).not.toBe(ccd.areas[i].predictedCount.white_other);
      expect(a.predictedCount.white_other).not.toBe(ccr.areas[i].predictedCount.white_other);
    });
  });

  it("refuses combinations that mean nothing", () => {
    expect(fails(["--ratio-mode", "blend"]).status).toBe(2);
    expect(fails(["--ccr-weight", "1.5"]).status).toBe(2);
    expect(fails(["--ratio-mode", "ccd", "--ccr-weight", "0.5"]).status).toBe(2);
    expect(fails(["--ratio-mode", "ccd", "--simulations", "5"]).stderr).toMatch(/perturbs ratios only/);
  });
});
