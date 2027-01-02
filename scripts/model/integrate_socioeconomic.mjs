/**
 * Writes housingTenure (RM134) and health (RM043) by ethnic group into
 * ethnic-projections.json. All of it is observed in Census 2021, none of it projected.
 *
 * The figures and the matching of Census labels are in lib/census-by-group.mjs, which
 * annotate_withheld_years.mjs also uses, so a run and the published file agree.
 *
 * economicActivity (RM018) and qualifications (RM049) are no longer written. Until
 * 2 January 2027 this script worked them out from raw extracts, with the Asian and Black
 * groups added into White British and, in economicActivity, unemployed people counted as in
 * employment: the Census label "Economically active (excluding full-time students):
 * Unemployed" holds the word full-time. Neither table is held as committed JSON. To bring
 * them back, commit the table and add it to BLOCKS.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { pathFlag } from "./lib/path-flag.mjs";
import { BLOCKS, censusByGroup } from "./lib/census-by-group.mjs";
import { canonicalAreaCode } from "../lib/area-codes.mjs";

const SITE_OUTPUT = pathFlag("--file", "src/data/live/ethnic-projections.json");
const existing = JSON.parse(readFileSync(SITE_OUTPUT, "utf8"));

// A run's file may still hold Barnsley and Sheffield under their 2025 codes at this step.
const made = censusByGroup(Object.keys(existing.areas).map(canonicalAreaCode));
for (const [code, area] of Object.entries(existing.areas)) {
  for (const { field } of BLOCKS) area[field] = made[field][canonicalAreaCode(code)];
  delete area.economicActivity;
  delete area.qualifications;
}

// modelVersion and methodology are owned by run_hp_single_year.mjs, which is
// the model. This script is a consumer of the model output, so it must not
// stamp its own version: ten scripts used to write this field and whichever
// ran last won, which is how the published file came to report a version
// three releases behind the projections it actually contained.
existing.lastUpdated = new Date().toISOString().slice(0, 10);
writeFileSync(SITE_OUTPUT, JSON.stringify(existing, null, 2), "utf8");

for (const { field, table } of BLOCKS) console.log(`${field}: ${Object.keys(made[field]).length} councils, from ${table}`);
