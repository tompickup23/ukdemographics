/**
 * Compare the 2022 rows of NRS's 2022-based council projections (PHS copy) with ONS's
 * mid-2022 estimates for the same councils (input ons_mye_uk_timeseries, table MYEB1).
 * Prints the differences as found. It writes nothing and adjusts nothing.
 *
 *   node scripts/model/check_scotland_mid2022.mjs
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readMyeb1 } from "./lib/control-totals-sources.mjs";
import { heldPath, loadManifest } from "./lib/inputs.mjs";
import { scottishCouncils } from "./lib/scotland-councils.mjs";
import { loadPhsProjections } from "./lib/scotland-projections.mjs";

const manifest = loadManifest();
const input = manifest.inputs.find((i) => i.id === "ons_mye_uk_timeseries");
const file = heldPath(manifest, input);
if (createHash("sha256").update(readFileSync(file)).digest("hex") !== input.sha256) {
  throw new Error("the ONS workbook does not match the sha256 in INPUTS.json");
}
const names = scottishCouncils();
const projections = loadPhsProjections(manifest);
const { areas } = readMyeb1(file, [2022]);

const sum = (a) => a.reduce((t, v) => t + v, 0);
const totals = { phs: 0, ons: 0 };
let cells = 0, differing = 0, largest = { diff: 0 };
console.log("code\tcouncil\tPHS 2022\tONS mid-2022\tPHS less ONS\tper cent");
for (const [code, rec] of projections.councils) {
  const ons = areas.get(code);
  if (!ons) throw new Error(`MYEB1 has no rows for ${code}`);
  const phs = sum(rec.M[2022]) + sum(rec.F[2022]);
  const est = sum(ons.M[2022]) + sum(ons.F[2022]);
  totals.phs += phs;
  totals.ons += est;
  console.log([code, names.get(code), phs, est, phs - est, ((100 * (phs - est)) / est).toFixed(3)].join("\t"));
  for (const sex of ["M", "F"]) {
    rec[sex][2022].forEach((v, age) => {
      cells++;
      const diff = v - ons[sex][2022][age];
      if (diff) differing++;
      if (Math.abs(diff) > Math.abs(largest.diff)) largest = { diff, council: names.get(code), sex, age };
    });
  }
}
console.log(["", "Scotland (sum of 32)", totals.phs, totals.ons, totals.phs - totals.ons, ((100 * (totals.phs - totals.ons)) / totals.ons).toFixed(3)].join("\t"));
console.log(`cells by council, sex and age: ${cells}, differing: ${differing}, largest: ${JSON.stringify(largest)}`);
