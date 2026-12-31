/**
 * Fetch NISRA's Census 2021 ready-made table DT-0035: ethnic group (13 categories) by
 * age (19 bands) by sex for the 11 local government districts of Northern Ireland.
 *
 *   node scripts/fetch/fetch-nisra-census-2021-ethnicity.mjs [--dir <dir>]
 *
 * New on 31 Dec 2026, for the Northern Ireland model base. The table's page is
 * https://build.nisra.gov.uk/en/standard/DT-0035 and its own Download, CSV link is the one
 * address requested here. NISRA's robots.txt for that host names eight paths under
 * /en/custom/ for all agents (dataset, level, geography, variables, categories, pivotdata,
 * viewdata, rules) and ends "Allow: /". table.csv is not one of the eight. The file is read
 * again before the request and the script stops if the path is ever disallowed. None of the
 * eight named paths is requested, so no table is built here: only NISRA's own is fetched.
 *
 * The file lands in the "ukd" store named in data/model/INPUTS.json (by default
 * ~/ukdemographics/data/raw/nisra_census_2021), never in git. Every attempt is recorded in
 * data/raw/manifests/nisra_census_2021_dt0035.json. After a new file, update its entry in
 * INPUTS.json with the hash printed here; scripts/model/build_ni_base.mjs reads the file
 * only through INPUTS.json and checks the hash.
 */
import path from "node:path";
import { download, loadManifest as loadFetchManifest, writeManifest } from "../lib/retrieval-log.mjs";
import { loadManifest, storeRoot } from "../model/lib/inputs.mjs";

const args = process.argv.slice(2);
const dirFlag = args.indexOf("--dir");
const dir = path.resolve(dirFlag >= 0 ? args[dirFlag + 1] : path.join(storeRoot(loadManifest(), "ukd"), "raw/nisra_census_2021"));

const URL_CSV = "https://build.nisra.gov.uk/en/custom/table.csv?d=PEOPLE&v=LGD14&v=ETHNIC_GROUP_INTERMEDIATE&v=AGE_BAND_5YR&v=UR_SEX";
const manifestPath = path.resolve("data/raw/manifests/nisra_census_2021_dt0035.json");
const meta = {
  dataset: "nisra_census_2021_dt0035",
  publisher: "Northern Ireland Statistics and Research Agency (NISRA)",
  title: "Census 2021 ready-made table DT-0035: Ethnic Group by Age (19 Categories) by Sex, Local Government District 2014",
  landing: "https://build.nisra.gov.uk/en/standard/DT-0035",
  cadence: "once; a Census 2021 table",
  note: "Read by scripts/model/build_ni_base.mjs. The link is the page's own Download, CSV.",
};

const previous = loadFetchManifest(manifestPath);
const attempt = await download(URL_CSV, dir, "DT-0035.csv", { landing_page: meta.landing });
writeManifest(manifestPath, meta, [...(previous.attempts ?? []), attempt]);
console.log(`${meta.dataset}: ${attempt.outcome} ${attempt.file_name} sha256 ${attempt.blob_sha256 ?? "-"} (${attempt.bytes ?? 0} bytes, robots ${attempt.robots_status})`);
if (!["stored", "unchanged", "replaced_upstream"].includes(attempt.outcome)) process.exit(1);
