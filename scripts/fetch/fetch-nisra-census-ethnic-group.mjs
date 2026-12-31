/**
 * Fetch NISRA's Census 2021 count of usual residents by ethnic group for Northern
 * Ireland and its 11 local government districts, with the tables and the guidance the
 * build checks and quotes.
 *
 *   node scripts/fetch/fetch-nisra-census-ethnic-group.mjs [--dir <dir>]
 *
 * New on 31 Dec 2026. Three tables from the NISRA data portal (data.nisra.gov.uk), read
 * through its public PxStat API on ws-data.nisra.gov.uk as JSON-stat 2.0:
 *
 *   C21005LGD  Ethnic group, 11 local government districts, 13 categories
 *   C21005NI   Ethnic group, Northern Ireland, the same 13 categories
 *   C21001LGD  Usual resident population, 11 local government districts (the published
 *              total for each district: C21005LGD has no total of its own)
 *
 * and one page, NISRA's Census 2021 frequently asked questions on datavis.nisra.gov.uk,
 * for its words on why figures for smaller areas do not add up to those for larger ones.
 *
 * NISRA's workbook MS-B01 (Ethnic group) is not fetched: robots.txt on nisra.gov.uk
 * disallows *.xlsx for all agents. ws-data.nisra.gov.uk serves no robots.txt (404,
 * recorded as "absent"); data.nisra.gov.uk's allows every path; datavis.nisra.gov.uk
 * answers /robots.txt with an HTML page that holds no rule.
 *
 * Files land in the "ukd" store named in data/model/INPUTS.json (by default
 * ~/ukdemographics/data/raw/nisra_census_2021_ethnic_group), never in git. Every attempt
 * is recorded in data/raw/manifests/<dataset>.json. After a new file, update its entry in
 * INPUTS.json with the hash printed here.
 */
import path from "node:path";
import { download, loadManifest as loadFetchManifest, writeManifest } from "../lib/retrieval-log.mjs";
import { loadManifest, storeRoot } from "../model/lib/inputs.mjs";

const args = process.argv.slice(2);
const dirFlag = args.indexOf("--dir");
const dir = path.resolve(dirFlag >= 0 ? args[dirFlag + 1] : path.join(storeRoot(loadManifest(), "ukd"), "raw/nisra_census_2021_ethnic_group"));

const API = "https://ws-data.nisra.gov.uk/public/api.restful/PxStat.Data.Cube_API.ReadDataset";
const table = (matrix) => ({ url: `${API}/${matrix}/JSON-stat/2.0/en`, file: `${matrix}.json`, landing: `https://data.nisra.gov.uk/table/${matrix}` });
const FAQ = "https://datavis.nisra.gov.uk/census/census-2021-frequently-asked-questions.html";

const SOURCES = [
  { dataset: "nisra_census_2021_ethnic_group_lgd", title: "Census 2021: Ethnic group, by local government district (table C21005LGD)", ...table("C21005LGD") },
  { dataset: "nisra_census_2021_ethnic_group_ni", title: "Census 2021: Ethnic group, Northern Ireland (table C21005NI)", ...table("C21005NI") },
  { dataset: "nisra_census_2021_ethnic_group_district_totals", title: "Census 2021: Usual resident population, by local government district (table C21001LGD)", ...table("C21001LGD") },
  { dataset: "nisra_census_2021_faq", title: "Census 2021 frequently asked questions", url: FAQ, file: "census-2021-frequently-asked-questions.html", landing: FAQ },
];

let failed = false;
for (const s of SOURCES) {
  const manifestPath = path.resolve(`data/raw/manifests/${s.dataset}.json`);
  const meta = {
    dataset: s.dataset,
    publisher: "Northern Ireland Statistics and Research Agency (NISRA)",
    title: s.title,
    landing: s.landing,
    cadence: "none: a census table, changed only if NISRA corrects it",
    note: "Read by scripts/build/build-ni-census-ethnic-group.mjs for src/data/live/ni-census-ethnic-group.json.",
  };
  const previous = loadFetchManifest(manifestPath);
  const attempt = await download(s.url, dir, s.file);
  writeManifest(manifestPath, meta, [...(previous.attempts ?? []), attempt]);
  console.log(`${s.dataset}: ${attempt.outcome} ${attempt.file_name} sha256 ${attempt.blob_sha256 ?? "-"} (${attempt.bytes ?? 0} bytes, robots ${attempt.robots_status})`);
  if (!["stored", "unchanged", "replaced_upstream"].includes(attempt.outcome)) failed = true;
}
if (failed) process.exit(1);
