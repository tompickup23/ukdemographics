#!/usr/bin/env node
/**
 * Difference report: the v8.1 candidate against the live v8.0 file. Scratch.
 *
 *   node scripts/model/report_v81_candidate.mjs
 *     [--live src/data/live/ethnic-projections.json]
 *     [--candidate data/model/v81/live/ethnic-projections.json]
 *     [--det-raw data/model/v81/raw/det-raw.json]
 *     [--control-totals data/model/v81/inputs/control_totals_v81.json]
 *     [--out data/model/v81/candidate-vs-v80.md]
 *
 * The last step of npm run model:v81. Reads only; writes the one Markdown file.
 * The report is headed "Scratch, not for publication": its numbers are a
 * rehearsal's, for checking the run, never for quoting.
 *
 * The 49 councils v8.0 carried from the older run are those with no
 * projections_detail in the live file (the forward model writes it for every
 * area it projects; v8.0 projected 269).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { pathFlag } from "./lib/path-flag.mjs";

const LIVE = pathFlag("--live", "src/data/live/ethnic-projections.json");
const CAND = pathFlag("--candidate", "data/model/v81/live/ethnic-projections.json");
const DET = pathFlag("--det-raw", "data/model/v81/raw/det-raw.json");
const CT = pathFlag("--control-totals", "data/model/v81/inputs/control_totals_v81.json");
const OUT = pathFlag("--out", "data/model/v81/candidate-vs-v80.md");

const GROUPS = ["white_british", "white_other", "asian", "black", "mixed", "other"];
const LABEL = { white_british: "White British", white_other: "White other", asian: "Asian", black: "Black", mixed: "Mixed", other: "Other" };
const YEARS = ["2031", "2041", "2051"];

const live = JSON.parse(readFileSync(LIVE, "utf8"));
const cand = JSON.parse(readFileSync(CAND, "utf8"));
const det = JSON.parse(readFileSync(DET, "utf8"));
const ct = JSON.parse(readFileSync(CT, "utf8"));

const name = (c) => cand.areas[c]?.areaName ?? live.areas[c]?.areaName ?? c;
const f2 = (x) => (x === null || x === undefined || Number.isNaN(x) ? "" : (Math.round(x * 100) / 100).toFixed(2));
const signed = (x) => (x > 0 ? "+" : "") + f2(x);
const quantile = (sorted, q) => {
  if (!sorted.length) return NaN;
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
};
const share = (file, code, year, group) => file.areas[code]?.projections?.[year]?.[group];
const crossing = (file, code) => file.areas[code]?.thresholds?.find((t) => t.label === "White British <50%")?.year ?? null;
const decade = (y) => (y === null ? "not by 2061" : `${Math.floor(y / 10) * 10}s`);

const liveCodes = Object.keys(live.areas);
const candCodes = Object.keys(cand.areas);
const both = liveCodes.filter((c) => cand.areas[c]);
const carried = new Set(liveCodes.filter((c) => !live.areas[c].projections_detail));
const modelled = both.filter((c) => !carried.has(c));

const L = [];
const p = (s = "") => L.push(s);

p("# v8.1 candidate against v8.0");
p();
p("**Scratch, not for publication.** A rehearsal of the v8.1 run, written by `npm run model:v81`. No number here is a result. Nothing here may be quoted, put on a page or used in a finding. The publishing run (wave 3 of `docs/product/ukd-v81-plan-2026-12-14.md`) replaces it.");
p();
p(`Written ${new Date().toISOString().slice(0, 10)}. Candidate model version ${cand.modelVersion}; live model version ${live.modelVersion}. Shares are per cent of residents; changes are candidate minus v8.0, in percentage points.`);
p();

// ---- Coverage ----
p("## Councils present");
p();
p(`| | Count |`);
p(`|---|---:|`);
p(`| In the live v8.0 file | ${liveCodes.length} |`);
p(`| In the candidate | ${candCodes.length} |`);
p(`| In both | ${both.length} |`);
p(`| Only in v8.0 | ${liveCodes.filter((c) => !cand.areas[c]).length} |`);
p(`| Only in the candidate | ${candCodes.filter((c) => !live.areas[c]).length} |`);
p(`| Projected by the candidate's forward model (have projections_detail) | ${candCodes.filter((c) => cand.areas[c].projections_detail).length} |`);
p(`| Carried by v8.0 from the older run (no projections_detail in v8.0) | ${carried.size} |`);
p();
const noProj = candCodes.filter((c) => YEARS.some((y) => !cand.areas[c].projections?.[y]));
p(noProj.length ? `Councils with a missing projection year in the candidate: ${noProj.join(", ")}.` : "Every candidate council has a projection for 2031, 2041 and 2051.");
p();

// ---- Distributions ----
const distTable = (codes, title) => {
  p(`### ${title} (${codes.length} councils)`);
  p();
  p("| Group | Year | Min | 10th | 25th | Median | 75th | 90th | Max | Mean | Moved over 1 pp | Over 5 pp |");
  p("|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const g of GROUPS) {
    for (const y of YEARS) {
      const d = codes.map((c) => share(cand, c, y, g) - share(live, c, y, g)).filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
      const mean = d.reduce((s, x) => s + x, 0) / d.length;
      p(`| ${LABEL[g]} | ${y} | ${signed(d[0])} | ${signed(quantile(d, 0.1))} | ${signed(quantile(d, 0.25))} | ${signed(quantile(d, 0.5))} | ${signed(quantile(d, 0.75))} | ${signed(quantile(d, 0.9))} | ${signed(d[d.length - 1])} | ${signed(mean)} | ${d.filter((x) => Math.abs(x) > 1).length} | ${d.filter((x) => Math.abs(x) > 5).length} |`);
    }
  }
  p();
};
p("## Change in share against v8.0");
p();
distTable(modelled, "The councils v8.0 projected");
distTable([...carried].filter((c) => cand.areas[c]), "The councils v8.0 carried from the older run");

// ---- Ten largest moves ----
p("## Ten largest moves (councils v8.0 projected)");
p();
p("Each council's single largest change in any of the six groups in 2031, 2041 or 2051.");
p();
const biggest = (codes) =>
  codes
    .map((c) => {
      let best = { c, g: null, y: null, d: 0 };
      for (const g of GROUPS) for (const y of YEARS) {
        const d = share(cand, c, y, g) - share(live, c, y, g);
        if (Math.abs(d) > Math.abs(best.d)) best = { c, g, y, d };
      }
      return best;
    })
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
p("| Council | Code | Group | Year | v8.0 | Candidate | Change |");
p("|---|---|---|---|---:|---:|---:|");
for (const b of biggest(modelled).slice(0, 10)) {
  p(`| ${name(b.c)} | ${b.c} | ${LABEL[b.g]} | ${b.y} | ${f2(share(live, b.c, b.y, b.g))} | ${f2(share(cand, b.c, b.y, b.g))} | ${signed(b.d)} |`);
}
p();

// ---- The 49 ----
p(`## The ${carried.size} councils v8.0 carried from the older run`);
p();
p("v8.0 did not project these; it kept figures from an older run. The candidate projects all of them. White British share, and each council's largest move in any group.");
p();
p("| Council | Code | WB 2021 v8.0 | WB 2021 cand. | WB 2031 v8.0 | cand. | WB 2051 v8.0 | cand. | Largest move | Below 50% v8.0 | cand. |");
p("|---|---|---:|---:|---:|---:|---:|---:|---|---|---|");
const carriedBig = new Map(biggest([...carried].filter((c) => cand.areas[c])).map((b) => [b.c, b]));
for (const c of [...carried].sort((a, b) => name(a).localeCompare(name(b)))) {
  const b = carriedBig.get(c);
  p(`| ${name(c)} | ${c} | ${f2(live.areas[c].current?.groups?.white_british)} | ${f2(cand.areas[c]?.current?.groups?.white_british)} | ${f2(share(live, c, "2031", "white_british"))} | ${f2(share(cand, c, "2031", "white_british"))} | ${f2(share(live, c, "2051", "white_british"))} | ${f2(share(cand, c, "2051", "white_british"))} | ${b ? `${LABEL[b.g]} ${b.y} ${signed(b.d)}` : ""} | ${decade(crossing(live, c))} | ${decade(crossing(cand, c))} |`);
}
p();

// ---- Crossing decades ----
p("## White British share crossing 50 per cent in a different decade");
p();
p("From each file's `thresholds` entry \"White British <50%\" (the year the model puts the crossing in). \"not by 2061\" means no entry.");
p();
const moved = both.filter((c) => decade(crossing(live, c)) !== decade(crossing(cand, c)));
p(`${moved.length} councils: ${moved.filter((c) => !carried.has(c)).length} that v8.0 projected and ${moved.filter((c) => carried.has(c)).length} it carried.`);
p();
p("| Council | Code | v8.0 year | Candidate year | v8.0 decade | Candidate decade | Carried in v8.0 |");
p("|---|---|---:|---:|---|---|---|");
for (const c of moved.sort((a, b) => name(a).localeCompare(name(b)))) {
  p(`| ${name(c)} | ${c} | ${crossing(live, c) ?? ""} | ${crossing(cand, c) ?? ""} | ${decade(crossing(live, c))} | ${decade(crossing(cand, c))} | ${carried.has(c) ? "yes" : ""} |`);
}
const countCross = (file) => Object.keys(file.areas).filter((c) => crossing(file, c) !== null).length;
p();
p(`Councils with any crossing year: v8.0 ${countCross(live)}, candidate ${countCross(cand)}.`);
p();

// ---- Implausible ----
p("## Checks for anything implausible");
p();
const outOfRange = [];
const badSum = [];
for (const c of candCodes) {
  const a = cand.areas[c];
  const blocks = [["current", a.current?.groups], ...Object.entries(a.projections ?? {}).map(([y, v]) => [y, v])];
  for (const [y, gs] of blocks) {
    if (!gs) continue;
    for (const [g, v] of Object.entries(gs)) if (!(v >= 0 && v <= 100)) outOfRange.push(`${c} ${y} ${g} ${v}`);
    const s = GROUPS.reduce((t, g) => t + (gs[g] ?? 0), 0);
    if (Math.abs(s - 100) > 0.1) badSum.push(`${c} ${y} sum ${f2(s)}`);
  }
  for (const [y, gs] of Object.entries(a.projections_detail ?? {})) {
    for (const [g, v] of Object.entries(gs)) if (typeof v === "number" && !(v >= 0 && v <= 100)) outOfRange.push(`${c} ${y} detail ${g} ${v}`);
  }
}
p(`- Six-group shares outside 0 to 100 (current, every projection year, and the detailed groups): **${outOfRange.length}**${outOfRange.length ? ` (${outOfRange.slice(0, 10).join("; ")})` : ""}.`);
p(`- Council-years whose six shares do not add to 100 within 0.1: **${badSum.length}**${badSum.length ? ` (${badSum.slice(0, 10).join("; ")})` : ""}.`);

// Totals against the control totals, from the forward model's raw output (same options; the zero-noise step checks it).
// hp-core.mjs rounds each group's count in every age-sex cell to a whole person after the cap, so a total can
// differ from its control total by rounding: at most half a person for each of 20 groups in 182 cells. The
// empty cells (a positive control total, no modelled person) are left short by design. Anything else is a fault.
const ROUNDING_BOUND = 0.5 * 20 * 182;
const residuals = [];
const empty = [];
const noTarget = [];
for (const [c, timeline] of Object.entries(det.areas ?? {})) {
  const cta = ct.areas[c];
  if (!cta) {
    noTarget.push(c);
    continue;
  }
  for (const [y, v] of Object.entries(timeline)) {
    if (y === "2021" || !cta.M[y]) continue;
    let target = 0;
    let emptyHere = 0;
    for (const s of ["M", "F"]) {
      cta[s][y].forEach((t, age) => {
        target += t;
        const m = v.ageSex?.[s]?.[age] ?? 0;
        if (t > 0 && m === 0) {
          empty.push({ c, y, s, age, t });
          emptyHere += t;
        }
      });
    }
    residuals.push({ c, y, total: v.total, target, empty: emptyHere, residual: v.total - (target - emptyHere) });
  }
}
const emptyPeople = empty.reduce((s, e) => s + e.t, 0);
const worst = [...residuals].sort((a, b) => Math.abs(b.residual) - Math.abs(a.residual));
const beyond = residuals.filter((r) => Math.abs(r.residual) > ROUNDING_BOUND);
const maxRel = Math.max(...residuals.map((r) => Math.abs(r.residual) / r.target));
p(`- Council-years checked against the v8.1 control totals (age-sex cap; 2031, 2041, 2051 and 2061, the years the raw output holds): **${residuals.length}**; councils with no control total: **${noTarget.length}**.`);
p(`- Totals differ from their control totals by the rounding of individual cells (each group's count in each age-sex cell is rounded to a whole person after the cap) and by the empty cells. After taking out the empty cells, the largest difference is **${Math.round(worst[0]?.residual ?? 0)}** people (${name(worst[0]?.c)}, ${worst[0]?.y}); the largest as a share of a council's total is ${f2(maxRel * 100)} per cent. ${residuals.filter((r) => Math.abs(r.residual) > 1).length} council-years are more than one person away. Differences larger than the rounding could make (${ROUNDING_BOUND} people): **${beyond.length}**.`);
p(`- Empty cells (a positive control total and no modelled person, left empty as \`V81_READINESS.md\` describes): **${empty.length}** cells in those years, holding ${Math.round(emptyPeople)} people of control total, in ${new Set(empty.map((e) => e.c)).size} councils. The forward model's run record counts ${JSON.parse(readFileSync(`${CAND}.run.json`, "utf8")).cap?.emptyCells ?? "?"} in all (the cap applies in each of the four projected years, 2031 to 2061).`);
p();
p("Largest differences from the control totals, after the empty cells:");
p();
p("| Council | Code | Year | Model total | Control total | Empty cells' control total | Difference |");
p("|---|---|---|---:|---:|---:|---:|");
for (const r of worst.slice(0, 10)) p(`| ${name(r.c)} | ${r.c} | ${r.y} | ${r.total} | ${Math.round(r.target)} | ${Math.round(r.empty)} | ${Math.round(r.residual)} |`);
p();
if (empty.length) {
  p("Empty cells:");
  p();
  p("| Council | Code | Year | Sex | Age | Control total |");
  p("|---|---|---|---|---:|---:|");
  for (const e of empty) p(`| ${name(e.c)} | ${e.c} | ${e.y} | ${e.s} | ${e.age === 90 ? "90+" : e.age} | ${f2(e.t)} |`);
  p();
}

// ---- Ranges (apply_error_bands.mjs) ----
p("## Ranges");
p();
p("**Scratch, as the rest of this report.** These ranges are the rehearsal's, built on the candidate's central figures. No width, count or council below may be quoted or used in a finding; the publishing run rebuilds them.");
p();
const rm = cand.rangesMeta;
if (!rm) {
  p("The candidate carries no ranges: the ranges step (`scripts/model/apply_error_bands.mjs`) has not run.");
  p();
} else {
  const rangeCodes = candCodes.filter((c) => cand.areas[c].ranges);
  p(`Method \`${rm.method}\`; ${rangeCodes.length} councils with ranges (${rm.strata.rest.areas} rest at a stated ${rm.strata.rest.level} per cent in 2031 only, ${rm.strata.london.areas} London with no stated level; 2041 is an assumption with no stated level); years ${rm.years.join(" and ")}. Councils with no central projection, so no range: ${rm.source?.areasWithoutCentral?.length ?? 0}. Bounds clipped at 0 or 100: ${rm.source?.clippedBounds ?? 0}.`);
  p();
  p("Calibration (every back-test area of the stratum) and coverage of the Census 2021 share by bands built the same way, at 80 per cent, covered of scored:");
  p();
  p("| Group | Rest q | Rest, leave one region out | Rest, leave one area out | London q | London, leave one borough out | Inner calibrates outer | Outer calibrates inner |");
  p("|---|---:|---:|---:|---:|---:|---:|---:|");
  const cov = (x) => (x ? `${x.covered} / ${x.n} (${x.pct})` : "");
  for (const g of GROUPS) {
    const er = rm.evidence?.rest?.[g] ?? {};
    const el = rm.evidence?.london?.[g] ?? {};
    p(`| ${LABEL[g]} | ${rm.calibration?.rest?.[g]?.q ?? ""} | ${cov(er.leaveOneRegionOut)} | ${cov(er.leaveOneAreaOut)} | ${rm.calibration?.london?.[g]?.q ?? ""} | ${cov(el.leaveOneBoroughOut)} | ${cov(el.innerCalibratesOuter)} | ${cov(el.outerCalibratesInner)} |`);
  }
  p();
  p("Half-width is half of high minus low, in percentage points (after clipping at 0 or 100, so a clipped range counts at its clipped width).");
  p();
  p("| Group | Year | Stratum | Councils | Median half-width | Largest half-width | Council with the largest |");
  p("|---|---|---|---:|---:|---:|---|");
  for (const g of GROUPS) {
    for (const y of ["2031", "2041"]) {
      for (const st of ["rest", "london"]) {
        const hw = rangeCodes
          .filter((c) => cand.areas[c].ranges.stratum === st)
          .map((c) => { const b = cand.areas[c].ranges.years[y][g]; return { c, h: (b.high - b.low) / 2 }; })
          .sort((a, b) => a.h - b.h);
        if (!hw.length) continue;
        const top = hw[hw.length - 1];
        p(`| ${LABEL[g]} | ${y} | ${st === "rest" ? "Rest" : "London"} | ${hw.length} | ${f2(quantile(hw.map((x) => x.h), 0.5))} | ${f2(top.h)} | ${name(top.c)} |`);
      }
    }
  }
  p();
  const clippedBy = {};
  for (const c of rangeCodes) for (const y of ["2031", "2041"]) for (const g of GROUPS) {
    const b = cand.areas[c].ranges.years[y][g];
    if (b.low === 0) clippedBy[`${LABEL[g]} ${y} low at 0`] = (clippedBy[`${LABEL[g]} ${y} low at 0`] ?? 0) + 1;
    if (b.high === 100) clippedBy[`${LABEL[g]} ${y} high at 100`] = (clippedBy[`${LABEL[g]} ${y} high at 100`] ?? 0) + 1;
  }
  p(`Bounds at 0 or 100, by group, year and side: ${Object.entries(clippedBy).map(([k, v]) => `${k} ${v}`).join("; ") || "none"}.`);
  p();
  const straddle = rangeCodes
    .map((c) => ({ c, b: cand.areas[c].ranges.years["2041"].white_british, central: share(cand, c, "2041", "white_british"), st: cand.areas[c].ranges.stratum }))
    .filter((x) => x.b.low < 50 && x.b.high > 50)
    .sort((a, b) => a.central - b.central);
  p(`### Councils whose 2041 White British range straddles 50 per cent (${straddle.length})`);
  p();
  p("Low below 50 and high above 50. Sorted by the central figure.");
  p();
  if (straddle.length) {
    p("| Council | Code | Stratum | Low | Central | High | Central crossing in v8.1 candidate |");
    p("|---|---|---|---:|---:|---:|---|");
    for (const x of straddle) p(`| ${name(x.c)} | ${x.c} | ${x.st === "rest" ? "Rest" : "London"} | ${f2(x.b.low)} | ${f2(x.central)} | ${f2(x.b.high)} | ${crossing(cand, x.c) ?? "none by 2061"} |`);
    p();
  }
}

// Stale fields the candidate still carries from v8.0.
const staleStoch = candCodes.filter((c) => cand.areas[c].stochastic).length;
p(`- \`stochastic\` and \`confidenceBand2051\`: the candidate carries v8.0's for ${staleStoch} councils (the other ${candCodes.length - staleStoch} have none), because the hour-long stochastic run is not part of this command. They are drawn around v8.0's projection, not the candidate's, and the plan stops showing them once ranges are live.`);
p();

writeFileSync(OUT, L.join("\n") + "\n", "utf8");
console.log(`Written ${OUT}: ${both.length} councils in both, ${moved.length} crossing decades moved, ${outOfRange.length} out of range, ${beyond.length} totals beyond rounding, ${empty.length} empty cells`);
