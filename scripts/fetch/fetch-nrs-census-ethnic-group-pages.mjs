/**
 * Fetch the two National Records of Scotland pages that the Census 2022 ethnic group
 * count on the Scottish council pages is dated by and quotes.
 *
 *   node scripts/fetch/fetch-nrs-census-ethnic-group-pages.mjs [--dir <dir>]
 *
 * New on 31 Dec 2026. From scotlandscensus.gov.uk, whose robots.txt disallows nothing:
 *
 *   the ethnic group variable page, for NRS's definition and its caution about the Roma count
 *   the 2022 report on ethnic group, for the census day and the day it was published
 *
 * The figures are not fetched here. Table UV201a was downloaded in a browser on 31 December
 * 2026, after a person accepted NRS's guest terms, so no script asks for it: see
 * docs/REFRESH.md. Files land in the "ukd" store named in data/model/INPUTS.json, never in
 * git, and every attempt is recorded in data/raw/manifests/<dataset>.json. After a new
 * file, update its entry in INPUTS.json with the hash printed here.
 */
import path from "node:path";
import { download, loadManifest as loadFetchManifest, writeManifest } from "../lib/retrieval-log.mjs";
import { loadManifest, storeRoot } from "../model/lib/inputs.mjs";

const args = process.argv.slice(2);
const dirFlag = args.indexOf("--dir");
const dir = path.resolve(dirFlag >= 0 ? args[dirFlag + 1] : path.join(storeRoot(loadManifest(), "ukd"), "raw/nrs_census_2022_ethnic_group_pages"));

const SITE = "https://www.scotlandscensus.gov.uk";
const SOURCES = [
  { dataset: "nrs_census_2022_ethnic_group_variable", title: "Scotland's Census: Ethnic group (metadata)", url: `${SITE}/metadata/ethnic-group/`, file: "ethnic-group-variable.html" },
  { dataset: "nrs_census_2022_ethnic_group_report", title: "Scotland's Census 2022 - Ethnic group, national identity, language and religion", url: `${SITE}/2022-results/scotland-s-census-2022-ethnic-group-national-identity-language-and-religion/`, file: "ethnic-group-report.html" },
];

let failed = false;
for (const s of SOURCES) {
  const manifestPath = path.resolve(`data/raw/manifests/${s.dataset}.json`);
  const meta = {
    dataset: s.dataset,
    publisher: "National Records of Scotland",
    title: s.title,
    landing: s.url,
    cadence: "none: read once, and again only if the count is rebuilt",
    note: "Read by scripts/build/build-scotland-census-ethnic-group.mjs for src/data/live/scotland-census-ethnic-group.json.",
  };
  const previous = loadFetchManifest(manifestPath);
  const attempt = await download(s.url, dir, s.file);
  writeManifest(manifestPath, meta, [...(previous.attempts ?? []), attempt]);
  console.log(`${s.dataset}: ${attempt.outcome} ${attempt.file_name} sha256 ${attempt.blob_sha256 ?? "-"} (${attempt.bytes ?? 0} bytes, robots ${attempt.robots_status})`);
  if (!["stored", "unchanged", "replaced_upstream"].includes(attempt.outcome)) failed = true;
}
if (failed) process.exit(1);
