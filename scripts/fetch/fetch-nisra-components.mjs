/**
 * Fetch NISRA's components of population change for Northern Ireland and its 11 local
 * government districts, every year from 2001/02.
 *
 * New on 23 Dec 2026. The publication page for the 2025 mid-year estimates lists the
 * workbook as "All areas - Components of Population Change". On 17 December 2026 NISRA
 * replaced it with a corrected file (MYE25-COC_NI_LGD_REVISED.xlsx, in a 2026-12 folder)
 * and said so on the same page. Only that one workbook (about 1 MB) is fetched.
 *
 *   node scripts/fetch/fetch-nisra-components.mjs [--dir <dir>] [--dry-run]
 *
 * The file lands in the "ukd" store named in data/model/INPUTS.json (by default
 * ~/ukdemographics/data/raw/nisra_components), never in git. Every attempt is recorded in
 * data/raw/manifests/nisra_components.json with the field names scripts/fetch/fetch-ons-mye.mjs
 * uses, with NISRA's correction notice as read from the page. After a new file, update its
 * entry in INPUTS.json with the hash printed here; scripts/build/build-uk-components.mjs
 * reads the file only through INPUTS.json and checks the hash.
 *
 * NISRA's robots.txt is read and recorded on every attempt; the script stops if it
 * disallows the publication or the file path for all agents.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadManifest, storeRoot } from "../model/lib/inputs.mjs";

const NISRA = "https://www.nisra.gov.uk";
const PAGE = `${NISRA}/publications/2025-mid-year-population-estimates-northern-ireland-and-estimates-population-aged-85`;
const USER_AGENT = "ukdemographics-data-fetch";
const LINK = /href="(\/system\/files\/statistics\/[^"]*\/MYE25-COC[^"]*\.xlsx)"/i;

const args = process.argv.slice(2);
const argValue = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const dryRun = args.includes("--dry-run");
const dir = path.resolve(argValue("--dir") ?? path.join(storeRoot(loadManifest(), "ukd"), "raw/nisra_components"));
const manifestPath = path.resolve("data/raw/manifests/nisra_components.json");
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

/** Disallow lines in the block for all agents. */
async function robotsStatus() {
  try {
    const res = await fetch(`${NISRA}/robots.txt`, { headers: { "user-agent": USER_AGENT } });
    if (res.status === 404) return "absent";
    if (!res.ok) return `unreadable_http_${res.status}`;
    const blocks = (await res.text()).split(/\n\s*\n/);
    const all = blocks.find((b) => /^user-agent:\s*\*\s*$/im.test(b)) ?? "";
    const disallowed = all
      .split("\n")
      .map((l) => l.trim().match(/^disallow:\s*(\S*)/i)?.[1])
      .filter((p) => p !== undefined && p !== "");
    const blocked = disallowed.some((p) => p === "/" || "/system/files/".startsWith(p) || "/publications/".startsWith(p));
    return blocked ? "disallowed" : "allowed";
  } catch (err) {
    return `error_${err.code ?? err.name}`;
  }
}

const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : { attempts: [] };
const attempts = previous.attempts ?? [];

const robots = await robotsStatus();
if (robots === "disallowed") {
  attempts.push({ url: PAGE, attempted_at: new Date().toISOString(), outcome: "robots_disallowed", robots_status: robots, user_agent: USER_AGENT });
  if (!dryRun) writeManifest();
  console.error("NISRA robots.txt disallows the publication or file path; stopping");
  process.exit(1);
}

const page = await fetch(PAGE, { headers: { "user-agent": USER_AGENT } });
if (!page.ok) {
  console.error(`The publication page answered HTTP ${page.status}; try again later`);
  process.exit(1);
}
const html = await page.text();
const link = html.match(LINK);
if (!link) {
  console.error("No components of change workbook on the publication page; the page layout may have changed");
  process.exit(1);
}
const url = new URL(link[1], NISRA).toString();
// NISRA's own words about the file, kept as read (the notice of 17 December 2026).
const text = html.replace(/<[^>]*>/g, "\n").replace(/&nbsp;/g, " ").replace(/&#039;/g, "'");
const notice = text.split("\n").map((l) => l.trim()).find((l) => /error was identified/i.test(l) && /Components of Population Change/i.test(l)) ?? null;

if (dryRun) {
  console.log(`would fetch ${url}`);
  if (notice) console.log(`notice: ${notice}`);
  process.exit(0);
}

mkdirSync(dir, { recursive: true });
const res = await fetch(url, { headers: { "user-agent": USER_AGENT } });
const name = path.basename(new URL(url).pathname);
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
  held_at: dir.replace(process.env.HOME ?? "\u0000", "~"),
  page_notice: notice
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

function writeManifest() {
  const current = {};
  for (const a of attempts) {
    if (a.blob_sha256) current[a.file_name] = { fileSha256: a.blob_sha256, sizeBytes: a.bytes, sourceUrl: a.url, heldAt: a.held_at, pageNotice: a.page_notice ?? null };
  }
  const manifest = {
    dataset: "nisra_components",
    publisher: "Northern Ireland Statistics and Research Agency",
    cadence: "annual, with the mid-year estimates",
    landing: PAGE,
    note: "All areas: Components of Population Change, Northern Ireland and its 11 local government districts, mid-2001 to mid-2025, as corrected by NISRA on 17 December 2026. Read by scripts/build/build-uk-components.mjs.",
    current: Object.fromEntries(Object.entries(current).sort(([a], [b]) => a.localeCompare(b))),
    attempts
  };
  mkdirSync(path.dirname(manifestPath), { recursive: true });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
