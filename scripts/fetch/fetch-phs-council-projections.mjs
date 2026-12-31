/**
 * Fetch Public Health Scotland's open data copy of National Records of Scotland's
 * 2022-based council area population projections (one CSV, about 1 MB or less).
 *
 * New on 31 Dec 2026. NRS's own files sit under /media/, which its robots.txt
 * disallows, so they are not requested by any script here. PHS republishes the figures
 * under the Open Government Licence on www.opendata.nhs.scot. That host's robots.txt
 * bars /api/ and some /dataset/ pages, but not dataset files.
 *
 *   node scripts/fetch/fetch-phs-council-projections.mjs [--estimates] [--dir <dir>] [--dry-run]
 *
 * With --estimates (added for the back-test's mid-2001 figures) it fetches PHS's copy of
 * NRS's council mid-year estimates instead, into raw/phs_council_estimates.
 *
 * The file lands in the "ukd" store named in data/model/INPUTS.json (by default
 * ~/ukdemographics/data/raw/phs_council_projections), never in git. Every attempt is
 * recorded in data/raw/manifests/phs_council_projections.json. After a new file, update
 * its entry in INPUTS.json with the hash printed here;
 * scripts/model/lib/scotland-projections.mjs reads the file only through INPUTS.json.
 *
 * robots.txt is read and recorded on every attempt. The script stops if it disallows the
 * file, never requests anything under /api/, and checks every redirect the same way. It
 * waits the Crawl-Delay the host asks for between requests.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadManifest, storeRoot } from "../model/lib/inputs.mjs";
import { robotsVerdict } from "../lib/robots.mjs";

const HOST = "https://www.opendata.nhs.scot";
const DATASETS = {
  projections: {
    id: "phs_council_projections",
    landing: `${HOST}/dataset/population-projections`,
    file: `${HOST}/dataset/9e00b589-817e-45e6-b615-46c935bbace0/resource/63d8e0b9-32e2-4847-9353-177f8d931c10/download/ca_pop_proj_01102025.csv`,
    cadence: "with each NRS subnational projection edition",
    note: "Council Area Projections, 2022-based, mid-2022 to mid-2047, by sex and single year of age to 90 and over: NRS Subnational Population Projections as republished by PHS. Read by scripts/model/lib/scotland-projections.mjs."
  },
  estimates: {
    id: "phs_council_estimates",
    landing: `${HOST}/dataset/population-estimates`,
    file: `${HOST}/dataset/7f010430-6ce1-4813-b25c-f7f335bdc4dc/resource/09ebfefb-33f4-4f6a-8312-2d14e2b02ace/download/ca2019_pop_est_20072026.csv`,
    cadence: "annual, with the mid-year estimates",
    note: "Council Area (2019) Population Estimates by sex and single year of age: NRS mid-year estimates as republished by PHS. Read by scripts/model/lib/scotland-estimates.mjs."
  }
};
const USER_AGENT = "ukdemographics-data-fetch";

const args = process.argv.slice(2);
const argValue = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const dryRun = args.includes("--dry-run");
const DATASET = DATASETS[args.includes("--estimates") ? "estimates" : "projections"];
const FILE_URL = DATASET.file;
const dir = path.resolve(argValue("--dir") ?? path.join(storeRoot(loadManifest(), "ukd"), `raw/${DATASET.id}`));
const manifestPath = path.resolve(`data/raw/manifests/${DATASET.id}.json`);
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const sleep = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

const robotsRes = await fetch(`${HOST}/robots.txt`, { headers: { "user-agent": USER_AGENT } });
if (!robotsRes.ok && robotsRes.status !== 404) {
  console.error(`robots.txt answered HTTP ${robotsRes.status}; not fetching`);
  process.exit(1);
}
const robotsTxt = robotsRes.ok ? await robotsRes.text() : "";

/** Stop unless robots.txt allows this address, which must be on the same host and not under /api/. */
function check(address) {
  const url = new URL(address);
  if (url.origin !== HOST) throw new Error(`redirected off ${HOST} to ${url.origin}; read that host's terms before going on`);
  if (url.pathname.startsWith("/api/")) throw new Error(`refusing ${url.pathname}: nothing under /api/ is requested`);
  const verdict = robotsVerdict(robotsTxt, url.pathname);
  if (!verdict.allowed) throw new Error(`robots.txt disallows ${url.pathname} (${verdict.rule})`);
  return verdict;
}

const verdict = check(FILE_URL);
if (dryRun) {
  console.log(`would fetch ${FILE_URL} (robots.txt allows it; crawl delay ${verdict.crawlDelay ?? 0} s)`);
  process.exit(0);
}

let url = FILE_URL;
let res;
for (let hop = 0; ; hop++) {
  await sleep(verdict.crawlDelay ?? 10);
  res = await fetch(url, { headers: { "user-agent": USER_AGENT }, redirect: "manual" });
  if (res.status < 300 || res.status >= 400) break;
  if (hop >= 2) throw new Error("too many redirects");
  url = new URL(res.headers.get("location"), url).toString();
  check(url);
}

const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : { attempts: [] };
const attempts = previous.attempts ?? [];
const name = path.basename(new URL(FILE_URL).pathname);
const attempt = {
  url,
  attempted_at: new Date().toISOString(),
  outcome: res.ok ? "stored" : `http_${res.status}`,
  http_status: res.status,
  robots_status: "allowed",
  robots_txt: robotsTxt,
  etag: res.headers.get("etag"),
  last_modified: res.headers.get("last-modified"),
  content_type: res.headers.get("content-type"),
  user_agent: USER_AGENT,
  file_name: name,
  held_at: dir.replace(process.env.HOME ?? "\u0000", "~")
};
if (res.ok) {
  const bytes = Buffer.from(await res.arrayBuffer());
  // An error page served with a 200 must not be stored as the data.
  if (!/^[^\n<]*Age90plus/.test(bytes.subarray(0, 4000).toString("utf8"))) {
    throw new Error("the answer is not the expected CSV (no Age90plus column in its first line); nothing stored");
  }
  attempt.blob_sha256 = sha256(bytes);
  attempt.bytes = bytes.length;
  const target = path.join(dir, name);
  mkdirSync(dir, { recursive: true });
  if (existsSync(target)) {
    if (sha256(readFileSync(target)) !== attempt.blob_sha256) {
      throw new Error(`${target} is already held with other bytes; move nothing, check the publisher and keep both`);
    }
    attempt.outcome = "unchanged";
  } else writeFileSync(target, bytes);
}
attempts.push(attempt);
console.log(`${attempt.outcome} ${name} ${attempt.blob_sha256 ?? ""} ${attempt.bytes ?? ""}`);
writeManifest();
if (!res.ok) process.exit(1);

function writeManifest() {
  const current = {};
  for (const a of attempts) {
    if (a.blob_sha256) current[a.file_name] = { fileSha256: a.blob_sha256, sizeBytes: a.bytes, sourceUrl: a.url, heldAt: a.held_at };
  }
  const manifest = {
    dataset: DATASET.id,
    publisher: "Public Health Scotland (figures by National Records of Scotland)",
    cadence: DATASET.cadence,
    landing: DATASET.landing,
    licence: "Open Government Licence",
    note: DATASET.note,
    current,
    attempts
  };
  mkdirSync(path.dirname(manifestPath), { recursive: true });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
