import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  conformalUpperStrict, signedBoundsStrict, stratumBounds, clopperPearson, mulberry32,
} from "../scripts/model/lib/error-bands.mjs";

/**
 * London treatments for the R658 band (check of PR 217). Made-up numbers; only
 * the arithmetic and the script's wiring are checked. Working figures only.
 */
const ONE_TO = (n) => Array.from({ length: n }, (_, i) => i + 1);
const asScores = (xs) => xs.map((x) => ({ abs: Math.abs(x), signed: x }));

describe("London band arithmetic", () => {
  it("strict conformal bound is unbounded when the rank is out of reach", () => {
    // n = 14, level 0.95: k = ceil(14.25) = 15 > 14.
    expect(conformalUpperStrict(ONE_TO(14), 0.95)).toBe(Infinity);
    // n = 33, level 0.95: k = ceil(32.3) = 33, the largest.
    expect(conformalUpperStrict(ONE_TO(33), 0.95)).toBe(33);
    // n = 32, level 0.8: k = ceil(26.4) = 27.
    expect(conformalUpperStrict(ONE_TO(32), 0.8)).toBe(27);
    expect(conformalUpperStrict([], 0.8)).toBe(Infinity);
  });

  it("strict signed bounds leave an unreachable side open", () => {
    // n = 32, level 0.95: kLo = floor(0.825) = 0, kHi = ceil(32.175) = 33 > 32.
    expect(signedBoundsStrict(ONE_TO(32), 0.95)).toEqual({ lower: -Infinity, upper: Infinity });
    // n = 32, level 0.8: kLo = floor(3.3) = 3, kHi = ceil(29.7) = 30.
    expect(signedBoundsStrict(ONE_TO(32), 0.8)).toEqual({ lower: 3, upper: 30 });
  });

  it("each treatment reads the scores it says it reads", () => {
    const london = asScores(ONE_TO(32).map((x) => x / 10)); // 0.1 .. 3.2, median 1.65
    const rest = asScores(ONE_TO(99).map((x) => x / 100)); // 0.01 .. 0.99, median 0.5
    // base: one quantile over all 131 scores; k = ceil(132 * 0.8) = 106.
    const all = [...london, ...rest].map((x) => x.abs).sort((a, b) => a - b);
    expect(stratumBounds("base", london, rest, 0.8)).toEqual({ lower: -all[105], upper: all[105] });
    // stratum: k = 27 of London alone.
    expect(stratumBounds("stratum", london, rest, 0.8).upper).toBeCloseTo(2.7, 12);
    // multiplier: rest quantile k = ceil(100 * 0.8) = 80, 0.80, times 1.65 / 0.5.
    expect(stratumBounds("multiplier", london, rest, 0.8).upper).toBeCloseTo(0.8 * 3.3, 12);
    // shrink: w = 32 / 62.
    expect(stratumBounds("shrink", london, rest, 0.8).upper).toBeCloseTo((32 / 62) * 2.7 + (30 / 62) * 0.8, 12);
    expect(stratumBounds("shrink", london, rest, 0.8, { n0: 0 }).upper).toBeCloseTo(2.7, 12);
    // asymmetric: signed ranks 3 and 30 within London.
    expect(stratumBounds("asymmetric", london, rest, 0.8)).toEqual({ lower: 0.3, upper: 3 });
    expect(() => stratumBounds("nope", london, rest, 0.8)).toThrow();
  });

  it("shrink falls back to the largest score when the stratum cannot reach the rank", () => {
    const small = asScores(ONE_TO(14));
    const rest = asScores(ONE_TO(99).map((x) => x / 100));
    // qS unreachable at 0.95 -> 14; rest k = ceil(95) = 95 -> 0.95; w = 14 / 44.
    expect(stratumBounds("shrink", small, rest, 0.95).upper).toBeCloseTo((14 / 44) * 14 + (30 / 44) * 0.95, 12);
    expect(stratumBounds("stratum", small, rest, 0.95).upper).toBe(Infinity);
  });

  it("Clopper-Pearson matches published values", () => {
    // R binom.test(27, 33): 0.6454 to 0.9302; binom.test(0, 10): 0 to 0.3085.
    const a = clopperPearson(27, 33);
    expect(a.lower).toBeCloseTo(64.54, 1);
    expect(a.upper).toBeCloseTo(93.02, 1);
    const b = clopperPearson(0, 10);
    expect(b.lower).toBe(0);
    expect(b.upper).toBeCloseTo(30.85, 1);
    expect(clopperPearson(33, 33).upper).toBe(100);
    expect(() => clopperPearson(4, 3)).toThrow();
  });
});

describe("score_london_bands.mjs on a synthetic back-test", () => {
  // 33 London boroughs (14 inner) and 60 other areas in two regions, errors
  // exchangeable within London. Leave one borough out with London's own
  // quantile then covers 27 of 33 at 80 per cent by rank, whatever the errors.
  const rand = mulberry32(7);
  const G = ["white_british", "white_other", "asian", "black", "mixed", "other"];
  const inner = ["E09000001", "E09000007", "E09000012", "E09000013", "E09000014", "E09000019", "E09000020",
    "E09000022", "E09000023", "E09000025", "E09000028", "E09000030", "E09000032", "E09000033"];
  const londonCodes = Array.from({ length: 33 }, (_, i) => `E090000${String(i + 1).padStart(2, "0")}`);
  const row = (code, region, spread) => {
    const share = () => Object.fromEntries(G.map((g) => [g, 10 + rand() * 20]));
    const share2001 = share(), share2011 = share();
    const predicted = share(), error = {}, actual = {};
    for (const g of G) { error[g] = (rand() - 0.5) * spread; actual[g] = predicted[g] - error[g]; }
    return { code, areaName: code, type: region === "E12000007" ? "London borough" : "Shire district", predicted, actual, error,
      start: { region, total2001: 1000, total2011: 1000, share2001, share2011 } };
  };
  const areas = [
    ...londonCodes.map((c) => row(c, "E12000007", 8)),
    ...Array.from({ length: 60 }, (_, i) => row(`E07${String(i).padStart(6, "0")}`, i < 30 ? "E12000008" : "E12000006", 2)),
  ];
  const dir = mkdtempSync(path.join(tmpdir(), "london-bands-"));
  const errors = path.join(dir, "oos.json"), out = path.join(dir, "london.json");
  writeFileSync(errors, JSON.stringify({ areas, extended: { capMode: "age-sex" } }));
  const md = execFileSync(process.execPath, ["scripts/model/score_london_bands.mjs", "--errors", errors, "--out", out], { encoding: "utf8" });
  const res = JSON.parse(readFileSync(out, "utf8"));

  it("counts boroughs and inner London from the codes", () => {
    expect(res.areas).toBe(93);
    expect(res.londonBoroughs).toBe(33);
    expect(res.innerLondon).toBe(inner.length);
    expect(md).toContain("not for publication");
    expect(res.note).toContain("Not for publication");
  });

  it("London's own quantile covers 27 of 33 at 80 and 32 of 33 at 95 leaving one borough out", () => {
    for (const g of G) {
      expect(res.london[g].stratum["0.8"].loo.covered).toBe(27);
      expect(res.london[g].stratum["0.95"].loo.covered).toBe(32);
    }
  });

  it("reports a 95 per cent band calibrated on 14 inner boroughs as unbounded", () => {
    const x = res.london.white_british.stratum["0.95"]["inner-to-outer"];
    expect(x.unbounded).toBe(19);
    expect(x.meanWidth).toBeNull();
    expect(x.ci[0]).toBeLessThan(x.coverage);
  });
});
