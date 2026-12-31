/**
 * Fetch the NISRA data portal tables the Northern Ireland model base and its checks read.
 *
 *   node scripts/fetch/fetch-nisra-model-tables.mjs [--dir <store raw dir>] [--only <table>]
 *
 * New on 31 Dec 2026. Nine tables from data.nisra.gov.uk, one request each, read through its
 * public PxStat API on ws-data.nisra.gov.uk as JSON-stat 2.0:
 *
 *   PPMY01T06   2022-based population projections, 11 districts and Northern Ireland,
 *               single year of age and sex, mid-2022 to mid-2047 (the control totals)
 *   C21002LGD   Census 2021, single year of age and sex, 11 districts
 *   C21002NI    the same for Northern Ireland as a whole
 *   C21005LGD   Census 2021, ethnic group, 11 districts, all ages
 *   C21005NI    the same for Northern Ireland as a whole
 *   MYE01T09    mid-year population estimates from mid-2001, 11 districts and Northern
 *               Ireland, single year of age and sex (used only for the shape of 2001 and
 *               2011 by single year within a census age band)
 *   QS103NILGD  2011 Census, single year of age, 11 districts, both sexes together
 *   KS201NILGD  2011 Census, ethnic group, 11 districts, all ages
 *   UK06        Census 2021 and 2022, ethnic group by age and sex, UK countries (read only
 *               to see where Irish Traveller and Roma are counted in the UK's five groups)
 *
 * ws-data.nisra.gov.uk serves no robots.txt (404, recorded as "absent"), and that of
 * data.nisra.gov.uk allows every path. nisra.gov.uk holds spreadsheets of some of the same
 * figures; its robots.txt disallows *.xlsx for all agents, so none is requested.
 *
 * Files land in the "ukd" store named in data/model/INPUTS.json (by default
 * ~/ukdemographics/data/raw/<folder>), never in git. Every attempt is recorded in
 * data/raw/manifests/<dataset>.json. After a new file, update its entry in INPUTS.json with
 * the hash printed here; scripts/model/build_ni_base.mjs checks every hash.
 */
import path from "node:path";
import { download, loadManifest as loadFetchManifest, writeManifest } from "../lib/retrieval-log.mjs";
import { loadManifest, storeRoot } from "../model/lib/inputs.mjs";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const rawDir = path.resolve(flag("--dir") ?? path.join(storeRoot(loadManifest(), "ukd"), "raw"));
const only = flag("--only");

const API = "https://ws-data.nisra.gov.uk/public/api.restful/PxStat.Data.Cube_API.ReadDataset";
const TABLES = [
  { matrix: "PPMY01T06", dataset: "nisra_ppmy01t06", folder: "nisra_snpp_2022", title: "Mid-2022 based Population Projections, by Local Government District, single year of age and sex (table PPMY01T06)", cadence: "every two years or so, with the sub-national projections" },
  { matrix: "C21002LGD", dataset: "nisra_c21002lgd", folder: "nisra_census_2021", title: "Census 2021: Single year of age and sex, by Local Government District (table C21002LGD)" },
  { matrix: "C21002NI", dataset: "nisra_c21002ni", folder: "nisra_census_2021", title: "Census 2021: Single year of age and sex, Northern Ireland (table C21002NI)" },
  { matrix: "C21005LGD", dataset: "nisra_c21005lgd", folder: "nisra_census_2021", title: "Census 2021: Ethnic group, by Local Government District (table C21005LGD)" },
  { matrix: "C21005NI", dataset: "nisra_c21005ni", folder: "nisra_census_2021", title: "Census 2021: Ethnic group, Northern Ireland (table C21005NI)" },
  { matrix: "QS103NILGD", dataset: "nisra_qs103nilgd", folder: "nisra_census_2011", title: "2011 Census: Age (single year), by Local Government District (table QS103NILGD)" },
  { matrix: "KS201NILGD", dataset: "nisra_ks201nilgd", folder: "nisra_census_2011", title: "2011 Census: Ethnic group, by Local Government District (table KS201NILGD)" },
  { matrix: "UK06", dataset: "nisra_uk06", folder: "nisra_census_2021", title: "Census-based statistics UK, 2021: Ethnic group, United Kingdom, by age and sex (table UK06)" },
  { matrix: "MYE01T09", dataset: "nisra_mye01t09", folder: "nisra_mye", title: "Mid-year population estimates, by Local Government District, single year of age and sex (table MYE01T09)", cadence: "yearly, with the mid-year estimates" },
];
if (only && !TABLES.some((t) => t.matrix === only)) throw new Error(`--only: expected one of ${TABLES.map((t) => t.matrix).join(", ")}`);

let failed = false;
for (const t of TABLES) {
  if (only && t.matrix !== only) continue;
  const landing = `https://data.nisra.gov.uk/table/${t.matrix}`;
  const manifestPath = path.resolve(`data/raw/manifests/${t.dataset}.json`);
  const meta = {
    dataset: t.dataset,
    publisher: "Northern Ireland Statistics and Research Agency (NISRA)",
    title: t.title,
    landing,
    cadence: t.cadence ?? "once; a census table, updated only by correction",
    note: "Read by scripts/model/build_ni_base.mjs.",
  };
  const previous = loadFetchManifest(manifestPath);
  const attempt = await download(`${API}/${t.matrix}/JSON-stat/2.0/en`, path.join(rawDir, t.folder), `${t.matrix}.json`, { landing_page: landing });
  writeManifest(manifestPath, meta, [...(previous.attempts ?? []), attempt]);
  console.log(`${t.dataset}: ${attempt.outcome} ${attempt.file_name} sha256 ${attempt.blob_sha256 ?? "-"} (${attempt.bytes ?? 0} bytes, robots ${attempt.robots_status})`);
  if (!["stored", "unchanged", "replaced_upstream"].includes(attempt.outcome)) failed = true;
}
if (failed) process.exit(1);
