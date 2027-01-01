/**
 * The UK release run as a list of steps, in the order of docs/model/UK_RELEASE_CONTRACT.md,
 * section 4.1. Read by scripts/model/run_uk.mjs, which runs or prints them, and by
 * tests/run-uk.test.mjs.
 *
 * England and Wales is the v8.1 list (v81-steps.mjs) with two changes: Wales is held to
 * ONS's national projection, and the version. File names inside the run folder are the v8.1
 * ones, so "_v81" in a name is the name of the construction and not the version.
 *
 * Everything is written under the output folder, data/model/uk (git ignores it). A step has
 * the fields of v81-steps.mjs, and may have:
 *   heldUntil    the step is not run until this is settled; the run says so and is not publishable
 *   sameOutputs  [committed record, new record]: every output sha256 must be the same
 *   sameScores   [live back-test, raw back-test]: every score must be the same
 *   sameToLast   [kind, the run's file, the file with the further year]: equal to the last projected year
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { FURTHER } from "./further-year.mjs";
import { loadManifest } from "./inputs.mjs";
import { nationPaths } from "./nation-inputs.mjs";
import { LAST_YEAR } from "./projection-years.mjs";
import { v81Paths, v81Steps } from "./v81-steps.mjs";

export const UK_VERSION = "8.2";
export const UK_OUT = "data/model/uk";
/** Set here and not on a command line. */
export const WALES_CONTROL = "npp-level";
export const NATIONAL_CONTROL = "from-2026";
/** The second figure: the same number of people. It is GM of growth-variants.mjs. */
export const SECOND = Object.freeze(["--movement", "gain", "--births", "shared"]);
export const SCOTLAND_HELD = "Tom has not decided how Scotland's Mixed and Other groups are treated (docs/model/SCOTLAND_FORECAST_PROPOSAL.md)";
/** The three files the release is, by name, as they are written in the run folder and in src/data/live. */
export const RELEASE_FILES = Object.freeze(["ethnic-projections.json", "projections-second.json", "uk-projections.json"]);
/** The committed records of the two scored runs. They are inputs: no step makes a back-test of either nation. */
export const SCORED = Object.freeze({
  scotland: Object.freeze({ path: "docs/model/scotland-back-test-2026-12-31.json", sha256: "8f6baf566c0dd76b39cc938ac1327fa934447fa53ef354a88e33c9c80701664b" }),
  "northern-ireland": Object.freeze({ path: "docs/model/ni-back-test-2026-12-31.json", sha256: "3fd88d2bc09717f3f69df46fd8ccd8fc56b6044bf33a4bcde498f03fc11fb40f" }),
});

const LIVE = "src/data/live";
const NI_RECORD = "docs/model/ni-base-record.json";
const SCOTLAND_RECORD = "docs/model/scotland-base-record.json";
const REPO = path.resolve(import.meta.dirname, "../../..");
const inputs = loadManifest(path.join(REPO, "data/model/INPUTS.json")).inputs;
/** The files a committed base record names as its sources. */
const sourcesOf = (record) => Object.values(JSON.parse(readFileSync(path.join(REPO, record), "utf8")).sources).map((s) => s.file);
const pathsOf = (test) => inputs.filter((i) => test(i.id)).map((i) => i.path);

export function ukPaths(outDir = UK_OUT) {
  const o = (...p) => path.join(outDir, ...p), nations = o("nations");
  const of = (id) => ({ ...nationPaths(id, nations), published: o("nations", id, "run", "forecast.json"), second: o("nations", id, "run", "forecast-gain-shared.json") });
  return {
    ...v81Paths(outDir),
    secondRaw: o("raw", "second-gain-shared.json"),
    nationalTotals: o("inputs", "uk_national_totals.json"),
    further: { controls: o("inputs", `control_totals_${FURTHER.year}.json`), national: o("inputs", `uk_national_totals_${FURTHER.year}.json`), published: o("raw", `published-${FURTHER.year}.json`), second: o("raw", `second-gain-shared-${FURTHER.year}.json`) },
    nations, ni: of("northern-ireland"), scotland: of("scotland"),
    niBaseRecord: o("raw", "ni-base-record.json"), scotlandBaseRecord: o("raw", "scotland-base-record.json"),
    release: Object.fromEntries(RELEASE_FILES.map((f) => [f, o("release", f)])),
    buildRecord: o("release", "build-record.json"),
    moves: o("moves-from-live.md"), movesData: o("moves-from-live.json"),
  };
}

const withFlag = (args, name, value) => {
  const at = args.indexOf(name);
  return at < 0 ? [...args, name, value] : args.map((a, i) => (i === at + 1 ? value : a));
};

/** The step to the further year, in files of its own, and the check that it is the run's own work to the last projected year. */
function furtherSteps(made, p, npp, estimates, { year, after }) {
  const like = (id) => made.find((s) => s.id === id), f = p.further, controls = like("control-totals"), to = String(year);
  const forecast = (id, of, out, note) => ({
    ...like(of), id, runOrder: "UK 8a", args: [...withFlag(withFlag(like(of).args, "--control-totals", f.controls), "--output", out), "--to", to],
    reads: like(of).reads.map((r) => (r === p.controlTotals ? f.controls : r)), writes: [out], scriptRecord: `${out}.run.json`, note,
  });
  const pairs = [["controls", p.controlTotals, f.controls], ["national", p.nationalTotals, f.national], ["forecast", p.detRaw, f.published], ["forecast", p.secondRaw, f.second]];
  return [
    {
      id: `control-totals-${year}`, runOrder: "UK 8a", script: controls.script, args: ["--out", f.controls, "--skip-3596", "--wales-control", WALES_CONTROL, "--to", to, "--hold-shares-after", String(after)],
      reads: controls.reads, writes: [f.controls], note: `after ${after} each council keeps its ${after} share of its nation, by sex and age`,
    },
    { id: `uk-national-totals-${year}`, runOrder: "UK 8a", script: "scripts/model/build_uk_national_totals.mjs", args: ["--out", f.national, "--to", to], reads: [...npp, estimates], writes: [f.national], note: "ONS's own figures" },
    forecast(`published-${year}`, "det-raw", f.published, "the published figure for England and Wales with one more step, for the three totals only"),
    forecast(`second-${year}`, "second-england-wales", f.second, "the second figure with one more step, for the three totals only"),
    { id: `same-to-${after}`, runOrder: "UK 8a", script: null, args: [], sameToLast: pairs, reads: pairs.flatMap(([, a, b]) => [a, b]), writes: [], note: `every control total, count and national total of the longer files equals the run's own, value for value, to ${after}` },
  ];
}

/**
 * @param {object} opts
 * @param {string} [opts.outDir]
 * @param {boolean} [opts.scotland]  true once the proposal is approved and the treatment is in the runner
 * @param {object|null} [opts.further]  the step past the last year, for three totals (further-year.mjs); null leaves it out
 */
export function ukSteps({ outDir = UK_OUT, scotland = false, further = FURTHER } = {}) {
  const p = ukPaths(outDir), steps = [];
  const held = scotland ? {} : { heldUntil: SCOTLAND_HELD };
  for (const s of v81Steps({ outDir })) {
    if (s.id === "control-totals") {
      const wales = inputs.find((i) => i.id === "ons_npp_2024_wales_zip").path;
      steps.push({ ...s, runOrder: "UK 1", args: withFlag(withFlag(s.args, "--wales-control", WALES_CONTROL), "--to", String(LAST_YEAR)), reads: [...s.reads, wales], note: `${s.note}; Wales held to ONS's 2024-based principal projection` });
    } else if (s.id === "forward") steps.push({ ...s, args: withFlag(s.args, "--model-version", UK_VERSION) });
    else steps.push(s);
    if (s.id === "det-raw") {
      steps.push({
        ...s, id: "second-england-wales", runOrder: "UK 4", args: [...withFlag(s.args, "--output", p.secondRaw), ...SECOND],
        writes: [p.secondRaw], scriptRecord: `${p.secondRaw}.run.json`, note: "the second figure for England and Wales",
      });
    }
    if (s.id === "out-of-sample") {
      const live = `${LIVE}/out-of-sample-validation.json`;
      steps.push({
        id: "back-test-same", runOrder: "UK 3", script: null, args: [], sameScores: [live, p.outOfSample], reads: [live, p.outOfSample], writes: [],
        note: "the England and Wales back-test made again: it reads no control totals, so a score that differs from the published one stops the run",
      });
    }
  }

  const npp = pathsOf((id) => /^ons_npp_2024_/.test(id)), estimates = `${LIVE}/age-pyramids-uk.json`;
  const nation = (id, paths, latest, second) => ({
    id: `${id === "scotland" ? "scotland" : "ni"}-${second ? "second" : "forecast"}`, runOrder: id === "scotland" ? "UK 7" : "UK 6", script: "scripts/model/run_nation.mjs",
    args: ["--nation", id, "--inputs", p.nations, "--out-dir", p.nations, "--national-totals", p.nationalTotals, "--national-control", NATIONAL_CONTROL, ...(second ? SECOND : [])],
    reads: [paths.forecast.groups, paths.forecast[2011], paths.forecast[latest], paths.projections, p.nationalTotals, estimates],
    writes: [paths.controlTotals, second ? paths.second : paths.published],
    ...(id === "scotland" ? held : {}),
  });
  steps.push(
    {
      id: "uk-national-totals", runOrder: "UK 5", script: "scripts/model/build_uk_national_totals.mjs", args: ["--out", p.nationalTotals, "--to", String(LAST_YEAR)],
      reads: [...npp, estimates], writes: [p.nationalTotals], note: "ONS's own figures; the nations' forecasts read them",
    },
    {
      id: "ni-base", runOrder: "UK 6", script: "scripts/model/build_ni_base.mjs", args: ["--out-dir", p.ni.dir, "--record", p.niBaseRecord],
      reads: [...sourcesOf(NI_RECORD), NI_RECORD, estimates], writes: [p.ni.forecast.groups, p.ni.forecast[2011], p.ni.forecast[2021], p.ni.projections, p.niBaseRecord],
      sameOutputs: [NI_RECORD, p.niBaseRecord], note: "the input files of the scored run, built again and held to the committed sha256 values",
    },
    nation("northern-ireland", p.ni, 2021, false),
    nation("northern-ireland", p.ni, 2021, true),
    {
      id: "scotland-base", runOrder: "UK 7", script: "scripts/model/build_scotland_base.mjs", args: ["--out-dir", p.scotland.dir, "--record", p.scotlandBaseRecord],
      reads: [...sourcesOf(SCOTLAND_RECORD), SCOTLAND_RECORD], writes: [p.scotland.forecast.groups, p.scotland.forecast[2011], p.scotland.forecast[2022], p.scotlandBaseRecord],
      sameOutputs: [SCOTLAND_RECORD, p.scotlandBaseRecord], ...held,
    },
    {
      id: "scotland-projections", runOrder: "UK 7", script: "scripts/model/build_scotland_council_projections.mjs", args: ["--out", p.scotland.projections],
      reads: [], writes: [p.scotland.projections], ...held,
    },
    nation("scotland", p.scotland, 2022, false),
    nation("scotland", p.scotland, 2022, true),
    ...(further ? furtherSteps(steps, p, npp, estimates, further) : []),
    {
      id: "assemble", runOrder: "UK 8", script: "scripts/model/build_uk_projections.mjs", args: ["--dir", outDir, "--to", String(LAST_YEAR), ...(scotland ? ["--with-scotland"] : []), ...(further ? ["--totals-to", String(further.year)] : [])],
      reads: [
        p.candidate, p.detRaw, p.secondRaw, p.controlTotals, p.nationalTotals, p.ni.published, p.ni.second, p.ni.controlTotals,
        ...(scotland ? [p.scotland.published, p.scotland.second, p.scotland.controlTotals] : []),
        ...(further ? Object.values(p.further) : []),
        ...Object.values(SCORED).map((r) => r.path), `${LIVE}/out-of-sample-validation.json`, `${LIVE}/ni-census-ethnic-group.json`, `${LIVE}/scotland-census-ethnic-group.json`,
        "src/data/lookups/area-registry.json", "src/data/lookups/area-code-aliases.json",
      ],
      writes: [...Object.values(p.release), p.buildRecord], note: "joins the nations; floor, limits and total rules",
    },
    {
      id: "moves", runOrder: "UK 8", script: "scripts/model/report_uk_moves.mjs", args: ["--dir", outDir],
      reads: [`${LIVE}/ethnic-projections.json`, p.release["ethnic-projections.json"], p.release["projections-second.json"], p.release["uk-projections.json"]], writes: [p.moves, p.movesData],
      note: "every figure that moves from the live site, by council and field",
    },
  );
  return steps;
}
