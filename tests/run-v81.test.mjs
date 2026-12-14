// The v8.1 candidate run (scripts/model/run_v81.mjs): step order, what each
// step reads and writes, and the --check mode. Nothing here runs the model.
import { describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { v81Paths, v81Steps, zeroNoiseMismatches, SKIPPED } from "../scripts/model/lib/v81-steps.mjs";

const manifest = JSON.parse(readFileSync("data/model/INPUTS.json", "utf8"));
const manifestPaths = new Set(manifest.inputs.map((i) => i.path));
const ids = (steps) => steps.map((s) => s.id);

describe("v8.1 run: step order", () => {
  const steps = v81Steps();

  it("runs RUN_ORDER.md in order", () => {
    expect(ids(steps)).toEqual([
      "base", "control-totals", "copy-live", "school-validation",
      "forward", "sensitivity-3596", "det-raw", "total-cap", "zero-noise", "zero-noise-compare",
      "backcast", "projection-v2",
      "religion-nativity", "methodology-fixes", "socioeconomic", "supplementary", "english-proficiency",
      "shift-share", "mixing", "nationality-map", "asylum-ethnicity", "schools-compare", "spatial-smoothing",
      "canonicalise", "reconcile", "scenarios",
      "out-of-sample", "out-of-sample-uncapped", "band-check", "ranges", "report",
    ]);
  });

  it("numbers the enrichment steps 4.1 to 4.11 in sequence", () => {
    const four = steps.filter((s) => s.runOrder.startsWith("4.")).map((s) => s.runOrder);
    expect(four).toEqual(["4.1", "4.2", "4.3", "4.4", "4.5", "4.6", "4.7", "4.8", "4.9", "4.10", "4.11"]);
  });

  it("keeps the orderings RUN_ORDER.md calls out", () => {
    const at = (id) => ids(steps).indexOf(id);
    expect(at("school-validation")).toBeLessThan(at("forward"));
    expect(at("supplementary")).toBeLessThan(at("english-proficiency"));
    expect(at("nationality-map")).toBeLessThan(at("asylum-ethnicity"));
    expect(at("spatial-smoothing")).toBeLessThan(at("canonicalise"));
    expect(at("canonicalise")).toBeLessThan(at("reconcile"));
    expect(at("reconcile")).toBeLessThan(at("out-of-sample"));
  });

  it("leaves out the stochastic run unless asked, and puts it after the zero-noise check", () => {
    expect(ids(steps)).not.toContain("stochastic");
    const withS = ids(v81Steps({ withStochastic: true, simulations: 5 }));
    expect(withS.indexOf("stochastic")).toBe(withS.indexOf("zero-noise-compare") + 1);
    expect(withS.indexOf("stochastic")).toBeLessThan(withS.indexOf("projection-v2"));
    const s = v81Steps({ withStochastic: true, simulations: 5 }).find((x) => x.id === "stochastic");
    expect(s.args.join(" ")).toContain("--simulations 5");
  });

  it("leaves out step 6.1 with its reason", () => {
    expect(SKIPPED.map((s) => s.runOrder)).toEqual(["6.1"]);
    expect(steps.some((s) => s.script === SKIPPED[0].script)).toBe(false);
  });

  it("runs the forward model with the v8.1 options", () => {
    const f = steps.find((s) => s.id === "forward").args.join(" ");
    for (const a of ["--cap-mode age-sex", "--model-version 8.1", "--countries-2011 E,W", "--successors-2011 on"]) expect(f).toContain(a);
    expect(f).toContain(`--base ${v81Paths().base}`);
    expect(f).toContain(`--control-totals ${v81Paths().controlTotals}`);
    expect(f).toContain("--site-input src/data/live/ethnic-projections.json");
    expect(f).toContain(`--output ${v81Paths().candidate}`);
    const s = steps.find((x) => x.id === "sensitivity-3596").args.join(" ");
    expect(s).toContain(`--control-totals ${v81Paths().controlTotals3596}`);
    expect(s).toContain("--format raw");
  });

  it("runs the explorer's alternatives from the same model, after reconcile", () => {
    const t = steps.find((s) => s.id === "total-cap").args.join(" ");
    expect(t).toContain("--cap-mode total");
    expect(t).toContain(`--control-totals ${v81Paths().controlTotals}`);
    expect(t).toContain(`--output ${v81Paths().totalCap}`);
    const f = steps.find((s) => s.id === "forward").args;
    // Everything but the cap mode and the output format is the forward model's.
    const strip = (a) => a.join(" ").replace(/--cap-mode \S+/, "").replace(/ --(model-version|site-input|output|format) \S+/g, "");
    expect(strip(steps.find((s) => s.id === "total-cap").args)).toBe(strip(f));
    const at = (id) => ids(steps).indexOf(id);
    expect(at("scenarios")).toBe(at("reconcile") + 1);
    const sc = steps.find((s) => s.id === "scenarios");
    expect(sc.writes).toEqual([v81Paths().scenarios]);
    expect(sc.args).not.toContain("--publish");
    for (const r of [v81Paths().candidate, v81Paths().detRaw, v81Paths().sensitivity, v81Paths().totalCap]) expect(sc.reads).toContain(r);
  });

  it("runs the extended out-of-sample test as the plan specifies", () => {
    const o = steps.find((s) => s.id === "out-of-sample");
    expect(o.args.join(" ")).toContain(`--countries E,W --successors on --actual ${v81Paths().base} --cap-mode age-sex --extended --band-inputs`);
    expect(o.args).toContain("--json");
    expect(o.stdout).toBe(v81Paths().outOfSample);
  });

  it("runs the uncapped back-test and the withdrawn band's check from the same options", () => {
    const u = steps.find((s) => s.id === "out-of-sample-uncapped");
    expect(u.args.join(" ")).toContain(`--countries E,W --successors on --actual ${v81Paths().base} --cap-mode none --extended`);
    expect(u.stdout).toBe(v81Paths().outOfSampleUncapped);
    const b = steps.find((s) => s.id === "band-check");
    expect(b.args.join(" ")).toContain("--cap-mode total --simulations 200 --seed 1");
    expect(b.stdout).toBe(v81Paths().bandCheck);
  });

  it("writes the ranges into the candidate from the back-test, after it and before the report", () => {
    const at = (id) => ids(steps).indexOf(id);
    expect(at("ranges")).toBe(at("band-check") + 1);
    expect(at("band-check")).toBe(at("out-of-sample") + 2);
    expect(at("ranges")).toBeLessThan(at("report"));
    const r = steps.find((s) => s.id === "ranges");
    expect(r.script).toBe("scripts/model/apply_error_bands.mjs");
    expect(r.args).toEqual(["--file", v81Paths().candidate, "--errors", v81Paths().outOfSample]);
    expect(r.args).not.toContain("--publish");
    expect(r.writes).toEqual([v81Paths().candidate]);
  });

  it("writes nothing under src/ and only into the output folder", () => {
    for (const s of v81Steps({ withStochastic: true })) {
      for (const w of s.writes) {
        expect(w.startsWith("src/"), `${s.id} writes ${w}`).toBe(false);
        expect(w.startsWith("data/model/v81/"), `${s.id} writes ${w}`).toBe(true);
      }
    }
  });

  it("points every enrichment and reconcile step at the candidate, never the live file", () => {
    const cand = v81Paths().candidate;
    for (const s of steps.filter((x) => /^[45]\./.test(x.runOrder) || x.runOrder === "3.3")) {
      if (s.id === "nationality-map" || s.id === "canonicalise") continue;
      expect(s.args.slice(0, 2), s.id).toEqual(["--file", cand]);
    }
    expect(steps.find((s) => s.id === "canonicalise").args).toEqual(["--dir", "data/model/v81/live"]);
  });

  it("reads only held inputs, committed files or what an earlier step wrote", () => {
    const written = new Set();
    for (const s of steps) {
      for (const r of s.reads) {
        const ok = manifestPaths.has(r) || written.has(r) || r.startsWith("src/");
        expect(ok, `${s.id} reads ${r}`).toBe(true);
      }
      for (const w of s.writes) written.add(w);
    }
  });

  it("follows --out-dir", () => {
    for (const s of v81Steps({ outDir: "data/model/v81-trial" })) {
      for (const w of s.writes) expect(w.startsWith("data/model/v81-trial/"), `${s.id} writes ${w}`).toBe(true);
    }
  });
});

describe("v8.1 run: zero-noise comparison", () => {
  const eth = { WBI: 10, PAK: 2 };
  const year = (n) => ({ total: n, eth });
  const det = { areas: { E1: { 2021: year(9), 2031: year(12), 2041: year(12), 2051: year(12), 2061: year(12) } } };
  it("ignores the 2021 base year, which the stochastic run does not simulate", () => {
    const sto = { firstSimulation: { E1: { 2031: year(12), 2041: year(12), 2051: year(12), 2061: year(12) } } };
    expect(zeroNoiseMismatches(det, sto)).toEqual([]);
  });
  it("reports a differing year and an area only one side has", () => {
    const sto = { firstSimulation: { E1: { 2031: year(12), 2041: year(13), 2051: year(12), 2061: year(12) }, E2: {} } };
    expect(zeroNoiseMismatches(det, sto)).toEqual(["E1 2041", "E2 only in the stochastic run"]);
  });
});

describe("v8.1 run: command line", () => {
  const run = (args) => spawnSync(process.execPath, ["scripts/model/run_v81.mjs", ...args], { encoding: "utf8" });

  it("--check prints every step and writes nothing", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "ukd-v81-check-"));
    const out = path.join(dir, "v81");
    const r = run(["--check", "--out-dir", out]);
    // Exit 1 where the held inputs are not linked (CI); 0 where they are.
    expect([0, 1]).toContain(r.status);
    for (const s of v81Steps({ outDir: out })) expect(r.stdout).toContain(`] ${s.id}\n`);
    expect(r.stdout).toContain("not run [6.1]");
    expect(r.stdout).toContain("not run [3.2]");
    expect(existsSync(out)).toBe(false);
    expect(readdirSync(dir)).toEqual([]);
  }, 120_000); // hashes every held input where they are linked

  it("refuses an output folder under src/", () => {
    const r = run(["--check", "--out-dir", "src/data/live/v81"]);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("under src/");
  });

  it("refuses unknown flags and steps", () => {
    expect(run(["--nope"]).status).toBe(2);
    expect(run(["--check", "--from", "nope"]).status).toBe(2);
  });

  it("is wired as npm run model:v81", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    expect(pkg.scripts["model:v81"]).toBe("node scripts/model/run_v81.mjs");
  });

  it("keeps data/model/v81 out of git", () => {
    expect(execFileSync("git", ["check-ignore", "data/model/v81/live/ethnic-projections.json"], { encoding: "utf8" }).trim()).toBe(
      "data/model/v81/live/ethnic-projections.json",
    );
  });
});
