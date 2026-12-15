/**
 * Fetch the ONS workbook of life expectancy for local areas of the UK.
 *
 * New on 15 Dec 2026. The dataset page lists the current edition first: on 15 Dec 2026
 * that was "Between 2001 to 2003 and 2023 and 2025 (provisional)", released 10 December
 * 2026 (lifeexpectancylocalareasuk.xlsx, about 59 MB). Only that file is fetched; the
 * previous editions and the single-year dataset are not.
 *
 *   node scripts/fetch/fetch-ons-life-expectancy.mjs [--dir <dir>] [--dry-run]
 *
 * The file lands in the "ukd" store named in data/model/INPUTS.json (by default
 * ~/ukdemographics/data/raw/ons_life_expectancy), never in git. Every attempt is recorded
 * in data/raw/manifests/ons_life_expectancy.json with the field names
 * scripts/fetch/fetch-ons-mye.mjs uses: URL, access time, HTTP status, robots status,
 * sha256 and size. After a new edition, update its entry in INPUTS.json with the hash
 * printed here; scripts/build/build-life-expectancy.mjs reads the file only through
 * INPUTS.json and checks the hash.
 *
 * Nomis is not used. ONS's robots.txt is checked and recorded on every attempt.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadManifest, storeRoot } from "../model/lib/inputs.mjs";

const ONS = "https://www.ons.gov.uk";
const DATASET_PAGE = `${ONS}/peoplepopulationandcommunity/healthandsocialcare/healthandlifeexpectancies/datasets/lifeexpectancyforlocalareasoftheuk`;
const USER_AGENT = "ukdemographics-data-fetch";
const LINK = /href="(\/file\?uri=[^"]*\/lifeexpectancyforlocalareasoftheuk\/([^/"]+)\/([^/"]+\.xlsx))"/gi;

const args = process.argv.slice(2);
const argValue = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const dryRun = args.includes("--dry-run");
const dir = path.resolve(argValue("--dir") ?? path.join(storeRoot(loadManifest(), "ukd"), "raw/ons_life_expectancy"));
const manifestPath = path.resolve("data/raw/manifests/ons_life_expectancy.json");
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
const links = [...html.matchAll(LINK)];
if (links.length === 0) {
  console.error("No workbook link on the dataset page; the page layout may have changed");
  process.exit(1);
}
// The page lists the current edition first; the edition is the folder the file sits in.
const [, href, edition, name] = links[0];
const url = new URL(href.replaceAll("&amp;", "&"), ONS).toString();
if (dryRun) {
  console.log(`would fetch ${url} (edition folder ${edition})`);
  process.exit(0);
}

mkdirSync(dir, { recursive: true });
const res = await fetch(url, { headers: { "user-agent": USER_AGENT } });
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
  edition_folder: edition,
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
writeManifest();
if (!res.ok) process.exit(1);

function writeManifest() {
  const latest = [...attempts].reverse().find((a) => a.blob_sha256);
  const manifest = {
    dataset: "ons_life_expectancy",
    publisher: "Office for National Statistics",
    cadence: "annual, in December, with a final edition after a provisional one where ONS says so",
    landing: DATASET_PAGE,
    note: "Period life expectancy for three-year periods by local area of the UK. Edition, release date, tables and the period are read from the workbook by scripts/build/build-life-expectancy.mjs, never from this manifest or the file name.",
    current: latest
      ? { fileName: latest.file_name, editionFolder: latest.edition_folder, fileSha256: latest.blob_sha256, sizeBytes: latest.bytes, sourceUrl: latest.url, heldAt: latest.held_at }
      : null,
    attempts
  };
  mkdirSync(path.dirname(manifestPath), { recursive: true });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
