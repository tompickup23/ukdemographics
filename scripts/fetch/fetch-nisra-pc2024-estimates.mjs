/**
 * Fetch NISRA's mid-year population estimates for Northern Ireland's 18 parliamentary
 * constituencies on the 2024 boundaries, so each Northern Ireland constituency page can
 * show NISRA's own figure for the seat.
 *
 *   node scripts/fetch/fetch-nisra-pc2024-estimates.mjs [--dir <dir>]
 *
 * New on 23 Dec 2026. Three tables from the NISRA data portal (data.nisra.gov.uk), read
 * through its public PxStat API on ws-data.nisra.gov.uk as JSON-stat 2.0:
 *
 *   MYE01T023  Mid-year population estimates, by Assembly Area (2024), single year of age and sex
 *   MYE01T019  Median age, by Assembly Area (2024) and sex
 *   MYE01T021  Population totals, by Assembly Area (2024), rounded and unrounded
 *
 * NISRA's note on each table: "Mid-2021 to mid-2024 population estimates for Parliamentary
 * Constituencies and Health and Social Care Trusts in Northern Ireland were published on
 * 11th December 2025." In Northern Ireland the Assembly Areas of 2024 are the Westminster
 * constituencies of 2024 (codes N05000001 to N05000018, the codes the House of Commons
 * Library gives the seats).
 *
 * The same estimates are on nisra.gov.uk as spreadsheets, but that site's robots.txt
 * disallows *.xlsx for all agents, so they are not fetched. ws-data.nisra.gov.uk serves
 * no robots.txt (404, recorded as "absent"), and data.nisra.gov.uk's allows every path.
 *
 * Files land in the "ukd" store named in data/model/INPUTS.json (by default
 * ~/ukdemographics/data/raw/nisra_mye_pc2024), never in git. Every attempt is recorded in
 * data/raw/manifests/<dataset>.json by scripts/lib/retrieval-log.mjs. After a new file,
 * update its entry in INPUTS.json with the hash printed here; the build
 * (scripts/build/build-ni-pcon-dataset.mjs) reads the files only through INPUTS.json and
 * checks every hash.
 */
import path from "node:path";
import { download, loadManifest as loadFetchManifest, writeManifest } from "../lib/retrieval-log.mjs";
import { loadManifest, storeRoot } from "../model/lib/inputs.mjs";

const args = process.argv.slice(2);
const dirFlag = args.indexOf("--dir");
const dir = path.resolve(dirFlag >= 0 ? args[dirFlag + 1] : path.join(storeRoot(loadManifest(), "ukd"), "raw/nisra_mye_pc2024"));

const API = "https://ws-data.nisra.gov.uk/public/api.restful/PxStat.Data.Cube_API.ReadDataset";
const LANDING = "https://www.nisra.gov.uk/publications/2024-mid-year-population-estimates-small-geographical-areas-within-northern-ireland";

const TABLES = [
  { matrix: "MYE01T023", dataset: "nisra_mye_pc2024_single_year", title: "Mid-year population estimates, by Assembly Area (2024), single year of age and sex (table MYE01T023)" },
  { matrix: "MYE01T019", dataset: "nisra_mye_pc2024_median_age", title: "Median age, by Assembly Area (2024) and sex (table MYE01T019)" },
  { matrix: "MYE01T021", dataset: "nisra_mye_pc2024_totals", title: "Population totals, by Assembly Area (2024), rounded and unrounded (table MYE01T021)" },
];

let failed = false;
for (const t of TABLES) {
  const manifestPath = path.resolve(`data/raw/manifests/${t.dataset}.json`);
  const meta = {
    dataset: t.dataset,
    publisher: "Northern Ireland Statistics and Research Agency (NISRA)",
    title: `2024 Mid-Year Population Estimates for Small Geographical Areas within Northern Ireland: ${t.title}`,
    landing: LANDING,
    cadence: "yearly, in December (the small area release follows the Northern Ireland estimates of the autumn)",
    note: "Read by scripts/build/build-ni-pcon-dataset.mjs for src/data/live/ni-pcon-dataset.json.",
  };
  const previous = loadFetchManifest(manifestPath);
  const attempt = await download(`${API}/${t.matrix}/JSON-stat/2.0/en`, dir, `${t.matrix}.json`);
  const attempts = [...(previous.attempts ?? []), attempt];
  writeManifest(manifestPath, meta, attempts);
  console.log(`${t.dataset}: ${attempt.outcome} ${attempt.file_name} sha256 ${attempt.blob_sha256 ?? "-"} (${attempt.bytes ?? 0} bytes, robots ${attempt.robots_status})`);
  if (!["stored", "unchanged", "replaced_upstream"].includes(attempt.outcome)) failed = true;
}
if (failed) process.exit(1);
