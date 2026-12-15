/**
 * Fetch the 2024 general election votes for every candidate from the House of Commons
 * Library, so the constituency results can be built from candidate votes.
 *
 *   node scripts/fetch/fetch-ge2024-candidate-votes.mjs [--dir <dir>]
 *
 * New on 15 Dec 2026. One file: House of Commons Library, UK Parliament election results,
 * general election of 4 July 2024, all candidacies (electionresults.parliament.uk,
 * candidacies.csv): one row per candidate with votes, the valid vote count, party and
 * whether the candidate stood as an independent.
 *
 * Democracy Club's candidate results export is not fetched: its robots.txt disallows every
 * path for all agents. The 13 seats whose results were corrected on 15 December 2026 were
 * checked instead against each returning officer's declaration, recorded in
 * data/raw/manifests/ge2024_declarations.json.
 *
 * The Commons Library briefing CBP-10009 also carries a candidate file on
 * researchbriefings.files.parliament.uk; that host answered with a bot check on
 * 15 December 2026, so it is not fetched here.
 *
 * Files land in the "ukd" store named in data/model/INPUTS.json (by default
 * ~/ukdemographics/data/raw/ge2024_results), never in git. Every attempt is recorded in
 * data/raw/manifests/<dataset>.json by scripts/lib/retrieval-log.mjs. After a new file,
 * update its entry in INPUTS.json with the hash printed here; the build reads the files
 * only through INPUTS.json and checks every hash.
 */
import path from "node:path";
import { download, loadManifest as loadFetchManifest, writeManifest } from "../lib/retrieval-log.mjs";
import { loadManifest, storeRoot } from "../model/lib/inputs.mjs";

const args = process.argv.slice(2);
const dirFlag = args.indexOf("--dir");
const dir = path.resolve(dirFlag >= 0 ? args[dirFlag + 1] : path.join(storeRoot(loadManifest(), "ukd"), "raw/ge2024_results"));

const FILES = [
  {
    dataset: "commons_ge2024_candidacies",
    meta: {
      dataset: "commons_ge2024_candidacies",
      publisher: "House of Commons Library",
      title: "UK Parliament election results: general election of 4 July 2024, candidacies",
      landing: "https://electionresults.parliament.uk/general-elections/6",
      cadence: "once (results are fixed; corrections are rare)",
      note: "Read by scripts/build/build-pcon-dataset.mjs for the vote of every candidate in src/data/live/pcon-dataset.json."
    },
    url: "https://electionresults.parliament.uk/general-elections/6/candidacies.csv",
    fileName: "commons-ge2024-candidacies.csv"
  }
];

let failed = false;
for (const f of FILES) {
  const manifestPath = path.resolve(`data/raw/manifests/${f.dataset}.json`);
  const previous = loadFetchManifest(manifestPath);
  const attempt = await download(f.url, dir, f.fileName);
  const attempts = [...(previous.attempts ?? []), attempt];
  writeManifest(manifestPath, f.meta, attempts);
  console.log(`${f.dataset}: ${attempt.outcome} ${attempt.file_name} sha256 ${attempt.blob_sha256 ?? "-"} (${attempt.bytes ?? 0} bytes, robots ${attempt.robots_status})`);
  if (!["stored", "unchanged", "replaced_upstream"].includes(attempt.outcome)) failed = true;
}
if (failed) process.exit(1);
