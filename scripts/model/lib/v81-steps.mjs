/**
 * The v8.1 candidate run as a list of steps, in docs/model/RUN_ORDER.md order.
 *
 * Read by scripts/model/run_v81.mjs (which runs or prints them) and by
 * tests/run-v81.test.mjs (which checks the order). Every step writes under the
 * output folder (default data/model/v81, git-ignored); nothing writes to
 * src/data/live. Steps that read a file under src/data/live only read it.
 *
 * Each step has:
 *   id        short name, unique
 *   runOrder  the step number in RUN_ORDER.md (or V81_READINESS.md "Commands")
 *   script    the script run, relative to the repository root (null for a step
 *             the orchestrator does itself)
 *   args      the arguments passed
 *   reads     files read (hashed into the run record before the step runs)
 *   writes    files written (hashed into the run record after it)
 *   stdout    a file the step's standard output is written to, if any
 */
import { projectionYears } from "./projection-years.mjs";
import path from "node:path";
import { loadManifest } from "./inputs.mjs";
import { declaredSchoolCensus } from "./school-census.mjs";

export const V81_FORWARD_OPTIONS = Object.freeze({
  countries2011: "E,W",
  successors2011: "on",
  capMode: "age-sex",
  modelVersion: "8.1",
});

/** RUN_ORDER.md step 6.1 is left out; the reason is printed with the steps. */
export const SKIPPED = Object.freeze([
  {
    runOrder: "6.1",
    script: "scripts/model/generate_national_dashboards.mjs",
    reason:
      "RUN_ORDER.md: do not run for v8.1 until health-demand.json, crime-correlation.json and language-projections.json are decided",
  },
]);

export function v81Paths(outDir = "data/model/v81") {
  const o = (...p) => path.join(outDir, ...p);
  return {
    outDir,
    base: o("inputs", "base_single_year_2021_v81.json"),
    base12: o("inputs", "base_single_year_2021_v81_12group.json"),
    controlTotals: o("inputs", "control_totals_v81.json"),
    controlTotals3596: o("inputs", "control_totals_3596.json"),
    candidate: o("live", "ethnic-projections.json"),
    schoolValidation: o("live", "school-validation.json"),
    language: o("live", "language-projections.json"),
    nationalityMap: o("live", "nationality-ethnicity-map.json"),
    modelValidation: o("live", "model-validation.json"),
    nationalityLookup: o("model", "nationality_ethnicity_lookup.json"),
    sensitivity: o("raw", "sensitivity-3596.json"),
    detRaw: o("raw", "det-raw.json"),
    totalCap: o("raw", "total-cap.json"),
    scenarios: o("live", "projection-scenarios.json"),
    zeroNoise: o("raw", "zero-noise.json"),
    outOfSample: o("raw", "out-of-sample.json"),
    outOfSampleUncapped: o("raw", "out-of-sample-uncapped.json"),
    bandCheck: o("raw", "band-check-total.json"),
    report: o("candidate-vs-v80.md"),
    runs: o("runs"),
  };
}

const LIVE = "src/data/live/ethnic-projections.json";
const DC2101EW = "data/raw/census_2011_ethnicity_age/dc2101ew_ethnicity_sex_age_la.csv";
const NEWETHPOP_2011 = "data/raw/newethpop/extracted/2DataArchive/OutputData/Population/Population2011_LEEDS2.csv";
const NEWETHPOP_2021 = "data/raw/newethpop/extracted/2DataArchive/OutputData/Population/Population2021_LEEDS2.csv";
// The School Census edition is declared once, in data/model/INPUTS.json
// (editions.schoolCensus). Steps 2.1 and 4.10 get its path and its edition; a file of
// another edition stops them, and run_v81.mjs checks its sha256 before any step runs.
const SCHOOL_CENSUS = declaredSchoolCensus(loadManifest(path.resolve(import.meta.dirname, "../../../data/model/INPUTS.json")));
const DFE = SCHOOL_CENSUS.path;
export const SCHOOL_CENSUS_EDITION = SCHOOL_CENSUS.edition;
const CB = (f) => `data/raw/census_base/${f}`;

/**
 * @param {object} opts
 * @param {string} [opts.outDir]        default data/model/v81
 * @param {boolean} [opts.withStochastic] add RUN_ORDER 3.2, the hour-long run
 * @param {number} [opts.simulations]   for the stochastic run (default its own, 1000)
 */
export function v81Steps({ outDir = "data/model/v81", withStochastic = false, simulations } = {}) {
  const p = v81Paths(outDir);
  const forward = (controlTotals, capMode = V81_FORWARD_OPTIONS.capMode) => [
    "--base", p.base,
    "--countries-2011", V81_FORWARD_OPTIONS.countries2011,
    "--successors-2011", V81_FORWARD_OPTIONS.successors2011,
    "--control-totals", controlTotals,
    "--cap-mode", capMode,
    "--school-validation", p.schoolValidation,
  ];
  const forwardReads = [p.base, p.controlTotals, p.schoolValidation, DC2101EW, NEWETHPOP_2011];
  const enrich = (id, runOrder, script, reads, extra = []) => ({
    id, runOrder, script: `scripts/model/${script}`,
    args: ["--file", p.candidate, ...extra],
    reads: [p.candidate, ...reads], writes: [p.candidate],
  });

  const steps = [
    {
      id: "base", runOrder: "1.1", script: "scripts/model/build_single_year_base.mjs",
      args: ["--include-wales", "--geography", "2023", "--fallback", "rm032", "--out", p.base, "--out-12", p.base12],
      reads: ["data/raw/census_single_year/census2021_ethnic_age_sex_la_singleyear.csv", CB("rm032_ethnic_age_sex.csv"), CB("ts009_single_year_age_sex.csv")],
      writes: [p.base, p.base12],
    },
    {
      id: "control-totals", runOrder: "1.2", script: "scripts/model/build_control_totals.mjs",
      args: ["--out", p.controlTotals, "--out-3596", p.controlTotals3596],
      reads: [], writes: [p.controlTotals, p.controlTotals3596],
      note: "reads the v8.1 inputs in data/model/INPUTS.json (MYE2, MYEB1, SNPP, NPP, Welsh Government, 3596)",
    },
    {
      id: "copy-live", runOrder: "prep", script: null,
      copy: [["src/data/live/language-projections.json", p.language]],
      args: [], reads: ["src/data/live/language-projections.json"], writes: [p.language],
      note: "copies the live language-projections.json so step 4.5 rewrites the copy",
    },
    {
      id: "school-validation", runOrder: "2.1", script: "scripts/model/validate_schools.mjs",
      args: ["--base", p.base, "--dfe", DFE, "--edition", SCHOOL_CENSUS.edition, "--projections", LIVE, "--output", p.schoolValidation],
      reads: [p.base, DFE, LIVE], writes: [p.schoolValidation],
    },
    {
      id: "forward", runOrder: "3.1", script: "scripts/model/run_hp_single_year.mjs",
      args: [...forward(p.controlTotals), "--model-version", V81_FORWARD_OPTIONS.modelVersion, "--site-input", LIVE, "--output", p.candidate],
      reads: [...forwardReads, LIVE], writes: [p.candidate, `${p.candidate}.run.json`], scriptRecord: `${p.candidate}.run.json`,
    },
    {
      id: "sensitivity-3596", runOrder: "V81 7", script: "scripts/model/run_hp_single_year.mjs",
      args: [...forward(p.controlTotals3596), "--format", "raw", "--output", p.sensitivity],
      reads: [p.base, p.controlTotals3596, p.schoolValidation, DC2101EW, NEWETHPOP_2011], writes: [p.sensitivity],
      scriptRecord: `${p.sensitivity}.run.json`,
    },
    {
      id: "det-raw", runOrder: "V81 9", script: "scripts/model/run_hp_single_year.mjs",
      args: [...forward(p.controlTotals), "--format", "raw", "--output", p.detRaw],
      reads: forwardReads, writes: [p.detRaw], scriptRecord: `${p.detRaw}.run.json`,
    },
    {
      id: "total-cap", runOrder: "scenarios", script: "scripts/model/run_hp_single_year.mjs",
      args: [...forward(p.controlTotals, "total"), "--format", "raw", "--output", p.totalCap],
      reads: forwardReads, writes: [p.totalCap], scriptRecord: `${p.totalCap}.run.json`,
      note: "the central run with one cap factor per council and year (model 8.0's cap), for the explorer",
    },
    {
      id: "zero-noise", runOrder: "V81 9", script: "scripts/model/run_stochastic_hp.mjs",
      args: [...forward(p.controlTotals), "--simulations", "1", "--noise", "off", "--format", "raw", "--output", p.zeroNoise],
      reads: forwardReads, writes: [p.zeroNoise],
    },
    {
      id: "zero-noise-compare", runOrder: "V81 9", script: null, compare: [p.detRaw, p.zeroNoise],
      args: [], reads: [p.detRaw, p.zeroNoise], writes: [],
      note: "every count of the one noise-free simulation must equal the forward model's",
    },
  ];

  if (withStochastic) {
    steps.push({
      id: "stochastic", runOrder: "3.2", script: "scripts/model/run_stochastic_hp.mjs",
      args: [...forward(p.controlTotals), ...(simulations ? ["--simulations", String(simulations)] : []), "--site-input", p.candidate, "--output", p.candidate],
      reads: [...forwardReads, p.candidate], writes: [p.candidate],
    });
  }

  steps.push(
    {
      id: "backcast", runOrder: "7.2", script: "scripts/model/validate_backcast.mjs",
      args: ["--base", p.base, "--site-input", p.candidate, "--output", p.modelValidation],
      reads: [p.base, p.candidate, DC2101EW, NEWETHPOP_2011, NEWETHPOP_2021], writes: [p.modelValidation],
      note: "runs before step 3.3, which reads this file (it prints the NEWETHPOP error as a bias correction but does not apply it), so the second model reads the file the run publishes",
    },
    {
      id: "projection-v2", runOrder: "3.3", script: "scripts/model/run_projection_v2.mjs",
      args: ["--file", p.candidate, "--validation", p.modelValidation],
      reads: [p.candidate, "data/model/base_population_2021.json", "data/model/net_migration_rates.json", "data/raw/snpp/2022 SNPP Population persons.csv", p.modelValidation],
      writes: [p.candidate],
    },
    enrich("religion-nativity", "4.1", "project_religion_nativity.mjs", [CB("ks204_cob_2011.csv"), CB("ks209_religion_2011.csv"), CB("ts004_cob_2021.csv"), CB("ts030_religion_2021.csv")]),
    enrich("methodology-fixes", "4.2", "apply_methodology_fixes.mjs", [CB("ks204_cob_2011.csv"), CB("ts004_cob_2021.csv")]),
    enrich("socioeconomic", "4.3", "integrate_socioeconomic.mjs", [CB("rm018_econ_ethnicity_2021.csv"), CB("rm043_health_ethnicity_2021.csv"), CB("rm049_qualification_ethnicity_2021.csv"), CB("rm134_tenure_ethnicity_2021.csv")]),
    enrich("supplementary", "4.4", "integrate_supplementary.mjs", [CB("ts029_english_proficiency_2021.csv")]),
    {
      ...enrich("english-proficiency", "4.5", "sync_english_proficiency.mjs", ["src/data/live/census-english-proficiency.json", p.language], ["--language", p.language]),
      writes: [p.candidate, p.language],
    },
    enrich("shift-share", "4.6", "compute_shift_share.mjs", []),
    enrich("mixing", "4.7", "improve_mixing.mjs", [CB("ts023_multi_ethnic_2021.csv")]),
    {
      id: "nationality-map", runOrder: "4.8", script: "scripts/model/build_nationality_ethnicity_map.mjs",
      args: ["--out-site", p.nationalityMap, "--out-model", p.nationalityLookup],
      reads: ["data/raw/census_ethnicity_detail/census2021-ts022-ltla.csv"], writes: [p.nationalityMap, p.nationalityLookup],
    },
    enrich("asylum-ethnicity", "4.9", "integrate_asylum_ethnicity.mjs",
      [p.nationalityLookup, "src/data/live/grant-rates-nationality.json", "src/data/live/local-route-latest.json"], ["--lookup", p.nationalityLookup]),
    enrich("schools-compare", "4.10", "integrate_schools_compare.mjs", [DFE], ["--dfe", DFE, "--edition", SCHOOL_CENSUS.edition]),
    enrich("spatial-smoothing", "4.11", "apply_spatial_smoothing.mjs", ["data/model/region_groups.json"]),
    {
      id: "canonicalise", runOrder: "5.1", script: "scripts/model/canonicalise_area_codes.mjs",
      args: ["--dir", path.join(outDir, "live")],
      reads: [p.candidate, p.schoolValidation, p.language, p.nationalityMap], writes: [p.candidate, p.schoolValidation, p.language, p.nationalityMap],
    },
    enrich("reconcile", "5.2", "reconcile_derived.mjs", []),
    {
      id: "scenarios", runOrder: "scenarios", script: "scripts/model/build_projection_scenarios.mjs",
      args: [
        "--candidate", p.candidate, "--det-raw", p.detRaw, "--sensitivity", p.sensitivity, "--total-cap", p.totalCap,
        "--control-totals", p.controlTotals, "--control-totals-3596", p.controlTotals3596, "--out", p.scenarios,
      ],
      reads: [p.candidate, p.detRaw, p.sensitivity, p.totalCap, p.controlTotals, p.controlTotals3596], writes: [p.scenarios],
      note: "alternatives from the same model for the explorer; refuses to write unless central equals the central projection",
    },
    {
      id: "out-of-sample", runOrder: "7.1", script: "scripts/model/validate_out_of_sample.mjs",
      args: ["--countries", "E,W", "--successors", "on", "--actual", p.base, "--cap-mode", "age-sex", "--extended", "--band-inputs", "--site-input", p.candidate, "--json"],
      reads: [p.base, p.candidate, "data/raw/census_2001_ethnicity_age/st101_ethnicity_sex_age_la.csv", DC2101EW],
      writes: [p.outOfSample], stdout: p.outOfSample,
    },
    {
      id: "out-of-sample-uncapped", runOrder: "7.1", script: "scripts/model/validate_out_of_sample.mjs",
      args: ["--countries", "E,W", "--successors", "on", "--actual", p.base, "--cap-mode", "none", "--extended", "--site-input", p.candidate, "--json"],
      reads: [p.base, p.candidate, "data/raw/census_2001_ethnicity_age/st101_ethnicity_sex_age_la.csv", DC2101EW],
      writes: [p.outOfSampleUncapped], stdout: p.outOfSampleUncapped,
      note: "the same back-test with no population cap: NEWETHPOP knew no 2021 population, so this is the like-for-like comparison with it, and its total population errors give the ranges' shelf-life sentence",
    },
    {
      id: "band-check", runOrder: "7.1", script: "scripts/model/validate_out_of_sample.mjs",
      args: ["--countries", "E,W", "--successors", "on", "--actual", p.base, "--cap-mode", "total", "--simulations", "200", "--seed", "1", "--site-input", p.candidate, "--json"],
      reads: [p.base, p.candidate, "data/raw/census_2001_ethnicity_age/st101_ethnicity_sex_age_la.csv", DC2101EW],
      writes: [p.bandCheck], stdout: p.bandCheck,
      note: "the withdrawn v8.0 simulation band's noise rule rerun on the back-test, under model 8.0's one-factor cap: how often the band held the Census 2021 White British share",
    },
    {
      id: "ranges", runOrder: "R658", script: "scripts/model/apply_error_bands.mjs",
      args: ["--file", p.candidate, "--errors", p.outOfSample],
      reads: [p.candidate, p.outOfSample], writes: [p.candidate],
      note: "published ranges (rangesMeta and areas[code].ranges) from the back-test errors; docs/model/RANGES.md",
    },
    {
      id: "report", runOrder: "report", script: "scripts/model/report_v81_candidate.mjs",
      args: ["--live", LIVE, "--candidate", p.candidate, "--det-raw", p.detRaw, "--control-totals", p.controlTotals, "--out", p.report],
      reads: [LIVE, p.candidate, `${p.candidate}.run.json`, p.detRaw, p.controlTotals], writes: [p.report],
      note: "difference report against the live v8.0 file; scratch, not for publication",
    },
  );
  return steps;
}

/** The projected years the stochastic run simulates (2021 is the base, not simulated). */
export const ZERO_NOISE_YEARS = Object.freeze(projectionYears().map(String));

/**
 * Every count of the noise-free simulation equals the forward model's, as in
 * tests/stochastic-zero-noise.test.mjs.
 */
export function zeroNoiseMismatches(det, sto) {
  const out = [];
  for (const [code, timeline] of Object.entries(det.areas ?? {})) {
    for (const y of ZERO_NOISE_YEARS) {
      const a = timeline[y];
      const b = sto.firstSimulation?.[code]?.[y];
      if (!a || !b || a.total !== b.total || JSON.stringify(a.eth) !== JSON.stringify(b.eth)) out.push(`${code} ${y}`);
    }
  }
  for (const code of Object.keys(sto.firstSimulation ?? {})) if (!det.areas?.[code]) out.push(`${code} only in the stochastic run`);
  return out;
}
