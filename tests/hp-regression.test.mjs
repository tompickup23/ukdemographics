import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { V80_STOCHASTIC_SENTENCE } from "../scripts/model/lib/hp-methodology.mjs";
import { v81Steps } from "../scripts/model/lib/v81-steps.mjs";

/**
 * The forward model's run options must not change the published numbers.
 *
 * Two runs written to scratch files have to reproduce, value for value, every
 * field run_hp_single_year.mjs writes for the areas it models:
 *   v8.0  every option at its default, against the last v8.0 file. The live file
 *         has been v8.1 since 14 December 2026, so the v8.0 one and the School
 *         Census file of the same date are read from git at V80_COMMIT.
 *   v8.1  the options in scripts/model/lib/v81-steps.mjs, against the live file.
 *
 * Both need gitignored inputs, so each is skipped where they are absent, which
 * includes CI:
 *   v8.0  node scripts/model/link_inputs.mjs --model v8.0, and a full clone
 *   v8.1  npm run model:v81 (its first steps write the base and control totals)
 */
const INPUTS = [
  "data/model/base_single_year_2021.json",
  "data/raw/census_2011_ethnicity_age/dc2101ew_ethnicity_sex_age_la.csv",
  "data/raw/newethpop/extracted/2DataArchive/OutputData/Population/Population2011_LEEDS2.csv",
  "data/raw/snpp/2022 SNPP Population persons.csv",
];
/** The last commit whose ethnic-projections.json is model v8.0. */
const V80_COMMIT = "8f08de5";
const fromGit = (file) => {
  try {
    return execFileSync("git", ["show", `${V80_COMMIT}:${file}`], { encoding: "utf8", maxBuffer: 2 ** 28, stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
};
const haveInputs = INPUTS.every((p) => existsSync(p));
const v80Site = haveInputs ? fromGit("src/data/live/ethnic-projections.json") : null;
const v80School = haveInputs ? fromGit("src/data/live/school-validation.json") : null;

const forward = v81Steps().find((step) => step.id === "forward");
const haveV81 = forward.reads.every((p) => existsSync(p));

const FIELDS = [
  ["current", "groups"],
  ["current", "groups_detail"],
  ["current", "groups_absolute_detail"],
  ["projections"],
  ["projections_detail"],
  ["thresholds"],
  ["headlineStat"],
];
const get = (o, keys) => keys.reduce((x, k) => (x == null ? undefined : x[k]), o);

function run(extraArgs) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "ukd-hp-"));
  const out = path.join(dir, "out.json");
  // Run with none of the model's own environment variables set, so a shell that
  // has one exported cannot make the default run differ.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^(HP_|CCR_|BREXIT_DAMP$)/.test(k)),
  );
  execFileSync(process.execPath, ["scripts/model/run_hp_single_year.mjs", "--output", out, ...extraArgs], {
    stdio: "ignore",
    env,
  });
  return JSON.parse(readFileSync(out, "utf8"));
}

function differences(published, candidate) {
  const modelled = Object.keys(published.areas).filter((c) => published.areas[c].projections_detail);
  const diffs = [];
  for (const code of modelled) {
    for (const f of FIELDS) {
      const a = JSON.stringify(get(published.areas[code], f));
      const b = JSON.stringify(get(candidate.areas[code], f));
      if (a !== b) diffs.push(`${code} ${f.join(".")}`);
    }
  }
  return { modelled: modelled.length, diffs };
}

describe.skipIf(!v80Site || !v80School)("forward model regression against the published v8.0 run", () => {
  const published = v80Site ? JSON.parse(v80Site) : null;
  const defaults = () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "ukd-v80-"));
    writeFileSync(path.join(dir, "site.json"), v80Site);
    writeFileSync(path.join(dir, "school.json"), v80School);
    return ["--site-input", path.join(dir, "site.json"), "--school-validation", path.join(dir, "school.json")];
  };

  it("reproduces every modelled area exactly with default options", () => {
    const candidate = run(defaults());
    const { modelled, diffs } = differences(published, candidate);
    expect(modelled).toBeGreaterThan(250);
    expect(diffs).toEqual([]);
    expect(candidate.modelVersion).toBe(published.modelVersion);
    // The forward model writes the v8.0 text byte for byte; the published string
    // is that text with the stochastic run's sentence appended.
    expect(candidate.methodology + V80_STOCHASTIC_SENTENCE).toBe(published.methodology);
  }, 120_000);

  it("detects a changed setting (the comparison can fail)", () => {
    const candidate = run([...defaults(), "--brexit-damp", "off"]);
    expect(differences(published, candidate).diffs.length).toBeGreaterThan(0);
  }, 120_000);
});

describe.skipIf(!haveV81)("forward model regression against the live v8.1 file", () => {
  const published = JSON.parse(readFileSync("src/data/live/ethnic-projections.json", "utf8"));
  // The run's own arguments, less the output path that run() sets.
  const args = forward.args.slice(0, forward.args.indexOf("--output"));

  it("reproduces all 318 councils exactly with the v8.1 options", () => {
    expect(published.modelVersion).toBe("8.1");
    const { modelled, diffs } = differences(published, run(args));
    expect(modelled).toBe(318);
    expect(diffs).toEqual([]);
  }, 120_000);
});
