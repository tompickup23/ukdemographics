/** Small checks the UK run makes between its steps (scripts/model/run_uk.mjs). */
import { existsSync, readFileSync } from "node:fs";
import { buildPublished } from "../publish_out_of_sample.mjs";
import { forecastApproved, SCOTLAND_FORECAST_PROPOSAL } from "../run_nation.mjs";
import { SCOTLAND_TREATMENT, treatmentOf } from "./scotland-treatment.mjs";

/**
 * Whether a UK run may make Scotland's forecasts: the proposal is approved, and what it
 * settles is the treatment written into the runner. run_nation.mjs has its own lock too.
 */
export function scotlandReady({ proposal = existsSync(SCOTLAND_FORECAST_PROPOSAL) ? readFileSync(SCOTLAND_FORECAST_PROPOSAL, "utf8") : "", treatment = SCOTLAND_TREATMENT } = {}) {
  return forecastApproved(proposal) && treatment !== null && treatmentOf(proposal) === treatment.id;
}

/**
 * Every place where a back-test made again differs from the published one. What describes
 * the file and not the test is left out: when it was made, its edition, its source, and the
 * two comparisons that are published beside it from runs of their own.
 */
export function backTestDifferences(published, raw) {
  const again = buildPublished(raw), out = [];
  const compare = (a, b, at) => {
    if (a && b && typeof a === "object" && typeof b === "object") for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) compare(a[k], b[k], at ? `${at}.${k}` : k);
    else if (a !== b) out.push(`${at}: published ${JSON.stringify(a)}, now ${JSON.stringify(b)}`);
  };
  for (const k of ["variant", "grouping", "settings", "areasScored", "summary", "capMode", "types", "byType", "london", "outsideLondon", "dissimilarity", "areas"]) compare(published[k], again[k], k);
  return out;
}

/** Files whose sha256 in a new build record is not the one in the committed record. */
export function outputDifferences(committed, built) {
  const names = new Set([...Object.keys(committed.outputs), ...Object.keys(built.outputs)]);
  return [...names].filter((n) => committed.outputs[n]?.sha256 !== built.outputs[n]?.sha256).map((n) => `${n}: not the file the scored run was made from`);
}
