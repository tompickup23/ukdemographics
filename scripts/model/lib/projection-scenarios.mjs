/**
 * Alternatives to the central projection that come from the same model and inputs,
 * for the table of alternatives on the v8.1 methodology page (src/lib/projection-scenarios.ts).
 *
 * Each alternative changes one setting of the forward model (scripts/model/run_hp_single_year.mjs)
 * and nothing else: the same 2021 and 2011 bases, the same cohort change ratios, the
 * same adjustments. None is a fertility or migration scenario: the model has no such
 * assumptions to vary.
 *
 *   central       the published projection: control totals for every council by sex and
 *                 single year of age (cap mode age-sex), from control_totals_v81.json
 *   england-3596  the same, with England's control totals from ONS user requested data
 *                 3596 (control_totals_3596.json); Wales is unchanged, so it has no line
 *   total-cap     the same control totals, met by one factor per council and year
 *                 (cap mode total, as model 8.0 did) instead of one per sex and age
 *
 * The central line is rebuilt from the forward model's raw counts (det-raw.json) with
 * the forward model's own rounding (toSimple in run_hp_single_year.mjs), and must equal
 * the central projection in the candidate file exactly, in every council and year:
 * centralMismatches() is the rule, and the build script refuses to write if it fails.
 */

import { projectionYears } from "./projection-years.mjs";

/** The six groups the site publishes, as sums of the model's 19 groups. */
export const SIX_GROUPS = Object.freeze({
  white_british: ["WBI"],
  white_other: ["WIR", "WGT", "WRO", "WHO"],
  asian: ["IND", "PAK", "BAN", "CHI", "OAS"],
  black: ["BAF", "BCA", "OBL"],
  mixed: ["MWA", "MWF", "MWC", "MOM"],
  other: ["ARB", "OOT"],
});

export const SCENARIO_YEARS = Object.freeze(projectionYears().map(String));

/** run_hp_single_year.mjs toSimple(), unchanged: shares to two places, Math.round. */
export function sixGroupShares(eth, total) {
  const out = {};
  for (const [group, codes] of Object.entries(SIX_GROUPS)) {
    out[group] = total === 0 ? 0 : Math.round(codes.reduce((a, c) => a + (eth[c] || 0), 0) / total * 10000) / 100;
  }
  return out;
}

/** The first year after which a control totals file's series is a straight-line extension. */
export function extensionAfter(controlTotals, country) {
  const re = new RegExp(`After mid-(\\d{4}) .*; the (.+) ends at mid-\\1`);
  const years = [];
  for (const a of controlTotals?.meta?.assumptions ?? []) {
    const m = re.exec(a);
    if (!m) continue;
    const welsh = /Welsh Government/.test(m[2]);
    if ((country === "W") === welsh) years.push(Number(m[1]));
  }
  return years.length ? Math.min(...years) : null;
}

/**
 * The scenario descriptions. Each names only what differs from the central projection;
 * the page prints them as they are.
 */
export const SCENARIO_DEFS = Object.freeze([
  {
    id: "central",
    label: "Central projection",
    differs: null,
    capMode: "age-sex",
    countries: ["E", "W"],
  },
  {
    id: "england-3596",
    label: "England at the national rate (ONS 3596)",
    differs:
      "Each English council's population by sex and age grows at England's rate from the 2024-based national projection (ONS user requested data 3596), the same rate for every council, instead of at its own rate from the 2022-based subnational projection. Welsh councils are unchanged.",
    capMode: "age-sex",
    countries: ["E"],
  },
  {
    id: "total-cap",
    label: "One adjustment per council",
    differs:
      "The model's population is moved to the same control total by one factor for each council and year, as in model 8.0, keeping the age structure the model projects, instead of one factor for each sex and single year of age.",
    capMode: "total",
    countries: ["E", "W"],
  },
]);

const country = (code) => code[0];

/**
 * @param {object} o
 * @param {object} o.candidate      the candidate ethnic-projections.json
 * @param {object} o.detRaw         forward model, raw, v8.1 control totals, age-sex cap
 * @param {object} o.sensitivity    forward model, raw, 3596 control totals, age-sex cap
 * @param {object} o.totalCap       forward model, raw, v8.1 control totals, total cap
 * @param {object} o.controlTotals  control_totals_v81.json (meta only is read)
 * @param {object} o.controlTotals3596 control_totals_3596.json (meta only is read)
 * @param {object} [o.sources]      { name: { path, sha256 } } for the record
 */
export function buildScenarios({ candidate, detRaw, sensitivity, totalCap, controlTotals, controlTotals3596, sources = {} }) {
  const raws = { central: detRaw, "england-3596": sensitivity, "total-cap": totalCap };
  const expectCap = { central: "age-sex", "england-3596": "age-sex", "total-cap": "total" };
  for (const [id, raw] of Object.entries(raws)) {
    if (raw?.capMode !== expectCap[id]) throw new Error(`${id}: raw file has cap mode ${raw?.capMode}, expected ${expectCap[id]}`);
  }
  const areas = {};
  const problems = [];
  for (const [code, area] of Object.entries(candidate.areas ?? {})) {
    if (!area.projections) continue;
    const years = SCENARIO_YEARS.filter((y) => area.projections[y]);
    const entry = {};
    for (const def of SCENARIO_DEFS) {
      if (!def.countries.includes(country(code))) continue;
      const timeline = raws[def.id].areas?.[code];
      if (!timeline) { problems.push(`${code}: not in the ${def.id} run`); continue; }
      entry[def.id] = {};
      for (const y of years) {
        const d = timeline[y];
        if (!d) { problems.push(`${code} ${y}: not in the ${def.id} run`); continue; }
        entry[def.id][y] = { total: d.total, shares: sixGroupShares(d.eth, d.total) };
      }
    }
    areas[code] = entry;
  }
  if (problems.length) throw new Error(`scenarios: ${problems.length} gaps, first ${problems.slice(0, 5).join("; ")}`);

  const ext = {
    central: { E: extensionAfter(controlTotals, "E"), W: extensionAfter(controlTotals, "W") },
    "england-3596": { E: extensionAfter(controlTotals3596, "E"), W: null },
    "total-cap": { E: extensionAfter(controlTotals, "E"), W: extensionAfter(controlTotals, "W") },
  };
  const ctLabel = { central: controlTotals?.label, "england-3596": controlTotals3596?.label, "total-cap": controlTotals?.label };
  return {
    modelVersion: candidate.modelVersion,
    note: "Alternatives from the same model, bases and ratios, each changing one setting of the central projection. Not fertility or migration scenarios. The central line equals the central projection exactly.",
    years: [...SCENARIO_YEARS],
    groups: Object.keys(SIX_GROUPS),
    scenarios: SCENARIO_DEFS.map((d) => ({
      ...d,
      countries: [...d.countries],
      controlTotals: ctLabel[d.id] ?? null,
      // The last year each country's control totals come from a published series; later
      // years are the straight-line extension the control totals file states as UKD's own.
      extensionAfter: Object.fromEntries(d.countries.map((c) => [c, ext[d.id][c]])),
    })),
    sources,
    areas,
  };
}

/**
 * The consistency rule: in every council and year the central scenario equals the
 * central projection exactly (every group, as numbers), and the two cover the same
 * councils and years. Returns a list of mismatches; empty means it holds.
 */
export function centralMismatches(scenarios, candidate) {
  const out = [];
  const projected = Object.entries(candidate.areas ?? {}).filter(([, a]) => a.projections);
  for (const [code, area] of projected) {
    const central = scenarios.areas?.[code]?.central;
    if (!central) { out.push(`${code}: no central scenario`); continue; }
    const years = Object.keys(area.projections);
    for (const y of years) {
      const want = area.projections[y], got = central[y]?.shares;
      if (!got) { out.push(`${code} ${y}: no central scenario`); continue; }
      const keys = new Set([...Object.keys(want), ...Object.keys(got)]);
      for (const k of keys) if (want[k] !== got[k]) out.push(`${code} ${y} ${k}: scenario ${got[k]}, projection ${want[k]}`);
    }
    for (const y of Object.keys(central)) if (!area.projections[y]) out.push(`${code} ${y}: central scenario has a year the projection does not`);
  }
  const have = new Set(projected.map(([c]) => c));
  for (const code of Object.keys(scenarios.areas ?? {})) if (!have.has(code)) out.push(`${code}: scenario for a council with no central projection`);
  return out;
}
