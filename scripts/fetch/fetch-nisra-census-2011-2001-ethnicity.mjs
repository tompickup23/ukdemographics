/**
 * Fetch NISRA's ethnic group by age by sex tables from the 2011 and 2001 Censuses.
 *
 *   node scripts/fetch/fetch-nisra-census-2011-2001-ethnicity.mjs [--dir <store raw dir>]
 *
 * New on 31 Dec 2026, for the Northern Ireland model base and back-test. Three files from
 * datavis.nisra.gov.uk, one request each, as listed in NISRA's census table lookups:
 *
 *   CT0156NI  2011, the 11 current districts (commissioned table, ODS)
 *   DC2101NI  2011, administrative geographies: the 26 older districts and Northern Ireland (ZIP)
 *   S303      2001, administrative geographies: the 26 older districts and Northern Ireland (ZIP)
 *
 * datavis.nisra.gov.uk publishes no crawling rules: /robots.txt answers HTTP 200 with a web
 * page headed "PLEASE NOTE: FILES are in the process of being uploaded" and no user-agent,
 * allow or disallow line (read 31 Dec 2026). The attempt log records the verdict as
 * "allowed", which here means that no rule was found. It is read again on every run.
 *
 * Files land in the "ukd" store named in data/model/INPUTS.json (by default
 * ~/ukdemographics/data/raw/nisra_census_2011 and nisra_census_2001), never in git. Every
 * attempt is recorded in data/raw/manifests/<dataset>.json. After a new file, update its
 * entry in INPUTS.json with the hash printed here.
 */
import path from "node:path";
import { download, loadManifest as loadFetchManifest, writeManifest } from "../lib/retrieval-log.mjs";
import { loadManifest, storeRoot } from "../model/lib/inputs.mjs";

const args = process.argv.slice(2);
const dirFlag = args.indexOf("--dir");
const rawDir = path.resolve(dirFlag >= 0 ? args[dirFlag + 1] : path.join(storeRoot(loadManifest(), "ukd"), "raw"));

const HOST = "https://datavis.nisra.gov.uk/census";
const FILES = [
  {
    dataset: "nisra_census_2011_ct0156ni", folder: "nisra_census_2011", year: 2011, file: "census-2011-commissioned-table-ct0156ni.ods",
    title: "2011 Census commissioned table CT0156NI: Ethnic group by age by sex, Local Government District 2014",
    note: "The 2011 base on the 11 current districts. Read by scripts/model/build_ni_base.mjs.",
  },
  {
    dataset: "nisra_census_2011_dc2101ni", folder: "nisra_census_2011", year: 2011, file: "census-2011-dc2101ni-administrative-geographies.zip",
    title: "2011 Census Detailed Characteristics table DC2101NI: Ethnic group by age by sex, administrative geographies",
    note: "Northern Ireland and the 26 districts in use before 2015. Read by scripts/model/build_ni_base.mjs for Northern Ireland as a whole.",
  },
  {
    dataset: "nisra_census_2001_s303", folder: "nisra_census_2001", year: 2001, file: "census-2001-s303-administrative-geographies.zip",
    title: "2001 Census Standard Table S303: Sex and age by ethnic group, administrative geographies",
    note: "Northern Ireland and the 26 districts in use before 2015. Read by scripts/model/build_ni_base.mjs for Northern Ireland as a whole.",
  },
];

let failed = false;
for (const f of FILES) {
  const landing = `${HOST}/census-${f.year}-table-lookup.html`;
  const manifestPath = path.resolve(`data/raw/manifests/${f.dataset}.json`);
  const meta = {
    dataset: f.dataset,
    publisher: "Northern Ireland Statistics and Research Agency (NISRA)",
    title: f.title,
    landing,
    cadence: `once; a ${f.year} Census table`,
    robots: "https://datavis.nisra.gov.uk/robots.txt answers HTTP 200 with a web page and holds no crawling rule (read 31 December 2026)",
    note: f.note,
  };
  const previous = loadFetchManifest(manifestPath);
  const attempt = await download(`${HOST}/${f.year}/${f.file}`, path.join(rawDir, f.folder), f.file, { landing_page: landing });
  writeManifest(manifestPath, meta, [...(previous.attempts ?? []), attempt]);
  console.log(`${f.dataset}: ${attempt.outcome} ${attempt.file_name} sha256 ${attempt.blob_sha256 ?? "-"} (${attempt.bytes ?? 0} bytes, robots ${attempt.robots_status})`);
  if (!["stored", "unchanged", "replaced_upstream"].includes(attempt.outcome)) failed = true;
}
if (failed) process.exit(1);
