// Path options added to the model scripts for the v8.1 candidate run
// (scripts/model/run_v81.mjs). With no flag, each script must read and write
// exactly what it did before. Three checks:
//   1. pathFlag resolves the default as path.resolve did;
//   2. each script's default is the fixed path it had before (read from source);
//   3. where the inputs are on disk, a run with no flags (in a scratch copy of the
//      repository layout) writes the same bytes as a run given the flag.
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();
const LIVE = "src/data/live/ethnic-projections.json";

// script -> [flag, the fixed path it used before the flag existed]
const DEFAULTS = {
  "project_religion_nativity.mjs": [["--file", LIVE]],
  "apply_methodology_fixes.mjs": [["--file", LIVE]],
  "integrate_socioeconomic.mjs": [["--file", LIVE]],
  "integrate_supplementary.mjs": [["--file", LIVE]],
  "sync_english_proficiency.mjs": [["--file", LIVE], ["--language", "src/data/live/language-projections.json"]],
  "improve_mixing.mjs": [["--file", LIVE]],
  "build_nationality_ethnicity_map.mjs": [["--out-site", "src/data/live/nationality-ethnicity-map.json"], ["--out-model", "data/model/nationality_ethnicity_lookup.json"]],
  "integrate_asylum_ethnicity.mjs": [["--file", LIVE], ["--lookup", "data/model/nationality_ethnicity_lookup.json"]],
  "integrate_schools_compare.mjs": [["--file", LIVE], ["--dfe", "/tmp/data/spc_pupils_ethnicity_and_language.csv"]],
  "apply_spatial_smoothing.mjs": [["--file", LIVE]],
  "canonicalise_area_codes.mjs": [["--dir", "src/data/live"]],
  "reconcile_derived.mjs": [["--file", LIVE]],
  "run_projection_v2.mjs": [["--file", LIVE]],
  "validate_backcast.mjs": [["--base", "data/model/base_single_year_2021.json"], ["--site-input", LIVE], ["--output", "src/data/live/model-validation.json"]],
};

describe("pathFlag", async () => {
  const { pathFlag } = await import("../scripts/model/lib/path-flag.mjs");
  it("resolves the default against the working directory when the flag is absent", () => {
    expect(pathFlag("--file", LIVE, [])).toBe(path.resolve(LIVE));
    expect(pathFlag("--file", "/tmp/data/x.csv", ["--other", "y"])).toBe("/tmp/data/x.csv");
  });
  it("takes the flag's value when given", () => {
    expect(pathFlag("--file", LIVE, ["--file", "a/b.json"])).toBe(path.resolve("a/b.json"));
  });
});

describe("model scripts keep their fixed paths as defaults", () => {
  for (const [script, flags] of Object.entries(DEFAULTS)) {
    it(script, () => {
      const src = readFileSync(path.join("scripts/model", script), "utf8");
      expect(src).toContain('import { pathFlag } from "./lib/path-flag.mjs";');
      for (const [flag, fallback] of flags) expect(src).toContain(`pathFlag("${flag}", "${fallback}")`);
      // No second, hard-coded copy of a path that now has a flag.
      for (const [, fallback] of flags) {
        const bare = new RegExp(`(path\\.resolve\\(|= )"${fallback.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}"`);
        expect(bare.test(src), `${script} still hard-codes ${fallback}`).toBe(false);
      }
    });
  }
});

// Behaviour: run with no flags in a scratch layout (cwd = A, the live file at
// A/src/data/live) and with --file in another (cwd = B); the outputs must match.
// data/ is a symlink to this checkout's data/, so the raw inputs are the held
// ones; scripts whose default writes under data/ are not run this way.
const RUN_BOTH = [
  ["reconcile_derived.mjs", []],
  ["compute_shift_share.mjs", []],
  ["apply_spatial_smoothing.mjs", ["data/model/region_groups.json"]],
  ["integrate_supplementary.mjs", ["data/raw/census_base/ts029_english_proficiency_2021.csv"]],
  ["improve_mixing.mjs", ["data/raw/census_base/ts023_multi_ethnic_2021.csv"]],
  ["apply_methodology_fixes.mjs", ["data/raw/census_base/ts004_cob_2021.csv", "data/raw/census_base/ks204_cob_2011.csv"]],
];

function layout(dir) {
  mkdirSync(path.join(dir, "src/data/live"), { recursive: true });
  mkdirSync(path.join(dir, "src/data"), { recursive: true });
  symlinkSync(path.join(ROOT, "src/data/lookups"), path.join(dir, "src/data/lookups"));
  symlinkSync(path.join(ROOT, "data"), path.join(dir, "data"));
  copyFileSync(path.join(ROOT, LIVE), path.join(dir, LIVE));
}

describe("a run with no flags writes what a run with --file writes", () => {
  for (const [script, needs] of RUN_BOTH) {
    const have = needs.every((f) => existsSync(f));
    it.skipIf(!have)(script, () => {
      const base = mkdtempSync(path.join(os.tmpdir(), "ukd-pathflag-"));
      const a = path.join(base, "a");
      const b = path.join(base, "b");
      layout(a);
      layout(b);
      const scriptPath = path.join(ROOT, "scripts/model", script);
      const env = { ...process.env };
      execFileSync(process.execPath, [scriptPath], { cwd: a, stdio: "ignore", env });
      const elsewhere = path.join(b, "candidate.json");
      copyFileSync(path.join(b, LIVE), elsewhere);
      execFileSync(process.execPath, [scriptPath, "--file", elsewhere], { cwd: b, stdio: "ignore", env });
      const original = readFileSync(path.join(ROOT, LIVE));
      const viaDefault = readFileSync(path.join(a, LIVE));
      const viaFlag = readFileSync(elsewhere);
      expect(viaDefault.equals(viaFlag)).toBe(true);
      // With the flag, the file at the default path is untouched.
      expect(readFileSync(path.join(b, LIVE)).equals(original)).toBe(true);
      writeFileSync(path.join(base, "done"), "");
    }, 60_000);
  }
});
