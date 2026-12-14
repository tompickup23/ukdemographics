import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, copyFileSync, existsSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { GROUPS, TYPE_ORDER, buildPublished, coverageEntry, newethpopComparison, stats } from "../scripts/model/publish_out_of_sample.mjs";
import { validatePublishedBacktest } from "../src/lib/model-evidence";

// tests/fixtures/model-v81/out-of-sample-raw.json: eight councils in the shape
// validate_out_of_sample.mjs writes with --countries E,W --successors on --cap-mode
// age-sex, summaries recomputed for the eight. Not a result.
const RAW_FILE = resolve("tests/fixtures/model-v81/out-of-sample-raw.json");
const raw = () => JSON.parse(readFileSync(RAW_FILE, "utf8"));
const live = JSON.parse(readFileSync(resolve("src/data/live/out-of-sample-validation.json"), "utf8"));

describe("publish_out_of_sample", () => {
  const out = buildPublished(raw(), { from: "fixture", sha256: "x" });

  it("keeps every field of the published file", () => {
    for (const key of Object.keys(live)) expect(out, key).toHaveProperty(key);
    for (const key of Object.keys(live.areas[0])) expect(out.areas[0], key).toHaveProperty(key);
    expect(Object.keys(out.summary)).toEqual(GROUPS);
  });

  it("adds what the v8.1 page reads, and the page's check accepts it", () => {
    expect(validatePublishedBacktest(out)).toEqual([]);
    expect(out.types).toEqual(TYPE_ORDER);
    expect(out.london.n).toBe(2);
    expect(out.outsideLondon.n).toBe(6);
    expect(out.coverage.byCountry).toEqual({ E: 6, W: 2 });
    expect(out.coverage.successorsSummed).toEqual(["E06000060"]);
    expect(out.capMode).toBe("age-sex");
    expect(out.bandCheck).toBeNull();
  });

  it("splits London from the rest by the rows' own errors", () => {
    const rows = raw().areas;
    expect(out.london.white_british).toEqual(stats(rows.filter((r: { code: string }) => r.code.startsWith("E09")), "white_british"));
    expect(out.outsideLondon.asian).toEqual(stats(rows.filter((r: { code: string }) => !r.code.startsWith("E09")), "asian"));
  });

  it("drops the counts and start values from the area rows", () => {
    const withExtras = raw();
    withExtras.areas[0].predictedCount = { white_british: 1 };
    withExtras.areas[0].start = { region: "E12000001" };
    const row = buildPublished(withExtras).areas.find((a: { code: string }) => a.code === withExtras.areas[0].code);
    expect(Object.keys(row)).toEqual(["code", "areaName", "type", "predicted", "actual", "error"]);
  });

  it("refuses a summary that does not recompute from the rows", () => {
    const bad = raw();
    bad.summary.white_british.mae += 0.01;
    expect(() => buildPublished(bad)).toThrow(/summary.white_british does not recompute/);
  });

  it("refuses an authority type that does not recompute, and a London code typed otherwise", () => {
    const bad = raw();
    bad.extended.byType["Welsh authority"].black.bias = 9;
    expect(() => buildPublished(bad)).toThrow(/Welsh authority/);
    const mistyped = raw();
    mistyped.areas.find((a: { code: string }) => a.code === "E09000030").type = "Metropolitan borough";
    expect(() => buildPublished(mistyped)).toThrow();
  });

  it("refuses a test with no coverage or extended block, as the v8.0 test had", () => {
    const { coverage: _c, extended: _e, ...v80 } = raw();
    expect(() => buildPublished(v80)).toThrow(/no coverage block/);
  });

  it("carries the v8.0 band rerun when given", () => {
    const calibration = {
      group: "white_british", simulations: 200, seed: 1, noiseRule: "fixture",
      all: { n: 8, inside80: 37.5, inside95: 50, medianWidth80: 1, medianWidth95: 2 },
      byType: { "London borough": { n: 2, inside80: 0, inside95: 50, medianWidth80: 1, medianWidth95: 2 } },
    };
    const b = buildPublished(raw(), { bandCheck: { extended: { capMode: "total", calibration } } }).bandCheck;
    expect(b).toMatchObject({ simulations: 200, seed: 1, capMode: "total", all: { inside80: 37.5, inside95: 50 } });
    expect(() => buildPublished(raw(), { bandCheck: { extended: {} } })).toThrow(/--simulations/);
  });

  it("gives the dataset-coverage line", () => {
    expect(coverageEntry(out)).toMatchObject({ level: "council", extent: "K04000001", councils: "all", count: 8 });
  });

  it("writes to the candidate folder by default and never to src/data/live", () => {
    const dir = mkdtempSync(join(tmpdir(), "oos-"));
    mkdirSync(join(dir, "raw"));
    copyFileSync(RAW_FILE, join(dir, "raw", "out-of-sample.json"));
    const liveFile = resolve("src/data/live/out-of-sample-validation.json");
    const before = statSync(liveFile).mtimeMs;
    execFileSync("node", ["scripts/model/publish_out_of_sample.mjs", "--from", join(dir, "raw", "out-of-sample.json")], { stdio: "pipe" });
    expect(existsSync(join(dir, "out-of-sample-validation.json"))).toBe(true);
    expect(statSync(liveFile).mtimeMs).toBe(before);
    const written = JSON.parse(readFileSync(join(dir, "out-of-sample-validation.json"), "utf8"));
    expect(written.source.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(written.areasScored).toBe(8);
  });
});

describe("publish_out_of_sample: the comparison with NEWETHPOP", () => {
  const uncapped = () => {
    const r = raw();
    r.extended = { ...r.extended, capMode: "none" };
    return r;
  };
  const codes = raw().areas.slice(0, 3).map((a: { code: string }) => a.code);
  const unit = (c: string, errorWBI: number) => ({ id: c, members: [c], errorWBI, census2021: { whiteBritish: 0, total: 1 } });
  const ne = {
    summary: { meanAbsoluteErrorWBI: 2 },
    units: Object.fromEntries(codes.map((c: string, i: number) => [c, unit(c, [1, -2, 3][i])])),
  };

  it("scores the uncapped run on NEWETHPOP's units only, beside NEWETHPOP's own error, and says the measures differ", () => {
    const out = newethpopComparison(uncapped(), ne);
    const rows = raw().areas.filter((a: { code: string }) => codes.includes(a.code));
    expect(out.areas).toBe(3);
    expect(out.councils).toBe(3);
    expect(out.model.mae).toBe(stats(rows, "white_british")!.mae);
    expect(out.newethpop.mae).toBe(2);
    expect(out.newethpop.overPredict).toBe(2);
    expect(out.capMode).toBe("none");
    expect(out.measures.same).toBe(false);
  });

  it("scores a pair once, on the summed predicted counts and the summed counts in the run's 2021 base", () => {
    const run = uncapped();
    const pair = ["E09000001", "E09000030"];
    const [a, b] = pair.map((c) => run.areas.find((r: { code: string }) => r.code === c));
    a.predictedCount = { white_british: 400 };
    a.predictedTotal = 1000;
    b.predictedCount = { white_british: 300 };
    b.predictedTotal = 1000;
    // Base counts whose shares equal the run's actual shares, as the run reads them.
    const persons = (n: number) => ({ M: { "0": n / 2 }, F: { "0": n / 2 } });
    const baseArea = (share: number, total: number) => ({ WBI: persons((share / 100) * total), OTH: persons(total - (share / 100) * total) });
    a.actual.white_british = 40;
    b.actual.white_british = 20;
    const base = { areas: { E09000001: baseArea(40, 1000), E09000030: baseArea(20, 3000) } };
    const pairNe = { summary: { meanAbsoluteErrorWBI: 1 }, units: { "E09000001+E09000030": { id: "E09000001+E09000030", members: pair, errorWBI: 1, census2021: {} } } };
    const out = newethpopComparison(run, pairNe, { base });
    expect(out.areas).toBe(1);
    expect(out.councils).toBe(2);
    // Predicted 700 of 2000 = 35%; actual (400 + 600) of 4000 = 25%.
    expect(out.model.mae).toBeCloseTo(10, 6);
    expect(() => newethpopComparison(run, pairNe)).toThrow(/pair/);
  });

  it("refuses a capped run, a council the run does not score, and a summary that does not recompute", () => {
    expect(() => newethpopComparison(raw(), ne)).toThrow(/capped/);
    expect(() => newethpopComparison(uncapped(), { ...ne, units: { ...ne.units, E99999999: unit("E99999999", 1) } })).toThrow(/does not score/);
    expect(() => newethpopComparison(uncapped(), { ...ne, summary: { meanAbsoluteErrorWBI: 3 } })).toThrow(/recomputed/);
  });
});
