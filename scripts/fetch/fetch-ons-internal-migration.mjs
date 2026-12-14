/**
 * Fetch the ONS internal migration tables for England and Wales: moves between named
 * councils, Scotland and Northern Ireland, every year to mid-2012 onwards.
 *
 * New on 14 Dec 2026. The dataset page lists, among larger files, one tables workbook a
 * year from mid-2022 (internalmigration<yyyy>tables.xlsx, about 1 MB) and one back series
 * for the years to mid-2012 to mid-2021 (internalmigrationbackseries2012to2021.xlsx,
 * about 19 MB). Each holds a square matrix of moves between the 318 councils of April
 * 2023, Scotland and Northern Ireland (tables IM<yyyy>-T2 and IM<yyyy>-T2a). Only those
 * files are fetched; the detailed workbooks by age and sex (60 to 137 MB each) are not.
 *
 *   node scripts/fetch/fetch-ons-internal-migration.mjs [--dir <dir>] [--dry-run]
 *
 * Files land in the "ukd" store named in data/model/INPUTS.json (by default
 * ~/ukdemographics/data/raw/ons_internal_migration), never in git. Every attempt is
 * recorded in data/raw/manifests/ons_internal_migration.json with the field names
 * scripts/fetch/fetch-ons-mye.mjs uses. After a new edition, add or update its entry in
 * INPUTS.json with the hash printed here; scripts/build/build-internal-migration.mjs
 * reads the files only through INPUTS.json and checks every hash.
 *
 * Nomis is not used. ONS's robots.txt is checked and recorded on every attempt.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadManifest, storeRoot } from "../model/lib/inputs.mjs";

const ONS = "https://www.ons.gov.uk";
const DATASET_PAGE = `${ONS}/peoplepopulationandcommunity/populationandmigration/populationestimates/datasets/internalmigrationinenglandandwales`;
const USER_AGENT = "ukdemographics-data-fetch";
// The yearly tables from mid-2022 and the back series; nothing else on the page.
const LINK = /href="(\/file\?uri=[^"]*\/(internalmigration(?:20(?:2[2-9]|[3-9]\d))tables|internalmigrationbackseries2012to2021)\.xlsx)"/gi;

const args = process.argv.slice(2);
const argValue = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const dryRun = args.includes("--dry-run");
const dir = path.resolve(argValue("--dir") ?? path.join(storeRoot(loadManifest(), "ukd"), "raw/ons_internal_migration"));
const manifestPath = path.resolve("data/raw/manifests/ons_internal_migration.json");
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

async function robotsStatus() {
  try {
    const res = await fetch(`${ONS}/robots.txt`, { headers: { "user-agent": USER_AGENT } });
    if (res.status === 404) return "absent";
    if (!res.ok) return `unreadable_http_${res.status}`;
    const blocked = (await res.text())
      .split("\n")
      .map((l) => l.trim())
      .some((l) => /^disallow:\s*\/(file|peoplepopulationandcommunity)?\s*$/i.test(l));
    return blocked ? "disallowed" : "allowed";
  } catch (err) {
    return `error_${err.code ?? err.name}`;
  }
}

const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : { attempts: [] };
const attempts = previous.attempts ?? [];

const robots = await robotsStatus();
if (robots === "disallowed") {
  attempts.push({ url: DATASET_PAGE, attempted_at: new Date().toISOString(), outcome: "robots_disallowed", robots_status: robots, user_agent: USER_AGENT });
  if (!dryRun) writeManifest();
  console.error("ONS robots.txt disallows the dataset path; stopping");
  process.exit(1);
}

const page = await fetch(DATASET_PAGE, { headers: { "user-agent": USER_AGENT } });
if (!page.ok) {
  console.error(`The dataset page answered HTTP ${page.status}; try again later`);
  process.exit(1);
}
const html = await page.text();
const links = new Map();
for (const m of html.matchAll(LINK)) if (!links.has(m[2])) links.set(m[2], new URL(m[1].replaceAll("&amp;", "&"), ONS).toString());
if (!links.has("internalmigrationbackseries2012to2021")) {
  console.error("No back series link on the dataset page; the page layout may have changed");
  process.exit(1);
}
if (links.size < 2) {
  console.error("No yearly tables workbook on the dataset page; the page layout may have changed");
  process.exit(1);
}

if (dryRun) {
  for (const url of links.values()) console.log(`would fetch ${url}`);
  process.exit(0);
}

// ONS answers HTTP 429 to files asked for in quick succession: wait between files, and
// once more, longer, after a 429.
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function get(url) {
  const res = await fetch(url, { headers: { "user-agent": USER_AGENT } });
  if (res.status !== 429) return res;
  await pause(30_000);
  return fetch(url, { headers: { "user-agent": USER_AGENT } });
}

mkdirSync(dir, { recursive: true });
let first = true;
for (const [stem, url] of links) {
  const name = `${stem}.xlsx`;
  if (!first) await pause(5_000);
  first = false;
  const res = await get(url);
  const attempt = {
    url,
    attempted_at: new Date().toISOString(),
    outcome: res.ok ? "stored" : `http_${res.status}`,
    http_status: res.status,
    robots_status: robots,
    etag: res.headers.get("etag"),
    last_modified: res.headers.get("last-modified"),
    user_agent: USER_AGENT,
    file_name: name,
    held_at: dir.replace(process.env.HOME ?? "\u0000", "~")
  };
  if (res.ok) {
    const bytes = Buffer.from(await res.arrayBuffer());
    attempt.blob_sha256 = sha256(bytes);
    attempt.bytes = bytes.length;
    const target = path.join(dir, name);
    if (existsSync(target) && sha256(readFileSync(target)) === attempt.blob_sha256) attempt.outcome = "unchanged";
    else writeFileSync(target, bytes);
  }
  attempts.push(attempt);
  console.log(`${attempt.outcome} ${name} ${attempt.blob_sha256 ?? ""} ${attempt.bytes ?? ""}`);
}
writeManifest();

function writeManifest() {
  // The newest attempt with bytes for each file is its current copy.
  const current = {};
  for (const a of attempts) {
    if (a.blob_sha256) current[a.file_name] = { fileSha256: a.blob_sha256, sizeBytes: a.bytes, sourceUrl: a.url, heldAt: a.held_at };
  }
  const manifest = {
    dataset: "ons_internal_migration",
    publisher: "Office for National Statistics",
    cadence: "annual, with the mid-year estimates",
    landing: DATASET_PAGE,
    note: "The yearly internal migration tables from mid-2022 and the back series for mid-2012 to mid-2021, each with a square matrix of moves between councils on April 2023 boundaries. Edition and publication date are read from each workbook by scripts/build/build-internal-migration.mjs, never from this manifest or the file name.",
    current: Object.fromEntries(Object.entries(current).sort(([a], [b]) => a.localeCompare(b))),
    attempts
  };
  mkdirSync(path.dirname(manifestPath), { recursive: true });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
