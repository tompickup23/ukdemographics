/**
 * NRS's council mid-year estimates as republished by Public Health Scotland (input
 * phs_council_estimates_2025 in data/model/INPUTS.json), one year at a time. The file has
 * the columns of the projections file, so the same checks apply: rows add to AllAges, the
 * sexes add to All, and the 32 councils add exactly to the file's Scotland row.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { heldPath, loadManifest } from "./inputs.mjs";
import { parsePhsProjections } from "./scotland-projections.mjs";

export const PHS_ESTIMATES_INPUT_ID = "phs_council_estimates_2025";

export function parsePhsEstimates(text, year, options = {}) {
  const [header, ...lines] = String(text).replace(/^\uFEFF/, "").split(/\r?\n/);
  const wanted = lines.filter((line) => line.startsWith(`${year},`));
  if (!wanted.length) throw new Error(`no rows for ${year} in the estimates file`);
  return parsePhsProjections([header, ...wanted].join("\n"), { ...options, years: [year] });
}

export function loadPhsEstimates(year, manifest = loadManifest()) {
  const input = manifest.inputs.find((i) => i.id === PHS_ESTIMATES_INPUT_ID);
  if (!input) throw new Error(`INPUTS.json has no input ${PHS_ESTIMATES_INPUT_ID}`);
  const bytes = readFileSync(heldPath(manifest, input));
  if (createHash("sha256").update(bytes).digest("hex") !== input.sha256) {
    throw new Error(`${input.storePath} does not match the sha256 in INPUTS.json`);
  }
  return parsePhsEstimates(bytes.toString("utf8"), year);
}

/** backtest/estimates_2001.json in the shape of docs/model/UK_NATION_INPUT_CONTRACT.md. */
export function estimates2001File(estimates, { input }) {
  /** @type {Record<string, { M: number[], F: number[] }>} */
  const areas = {};
  for (const [code, rec] of estimates.councils) areas[code] = { M: rec.M[2001], F: rec.F[2001] };
  return {
    nation: "scotland",
    year: 2001,
    areas,
    sources: [{ id: input.id, file: input.storePath, sha256: input.sha256, publisher: input.publisher, title: input.title, table: "Council Area (2019) Population Estimates", edition: input.edition }],
  };
}
