/**
 * Records a National Records of Scotland components of change workbook that was downloaded
 * in a browser. It makes no request of any kind.
 *
 * Why not a fetch script: NRS's robots.txt (read 23 December 2026) has "Disallow: /media"
 * for all agents, and both workbooks are under /media/. So no script here requests them,
 * as for Nomis (scripts/lib/nomis-guard.mjs). A person downloads each file from its
 * publication page in a browser and this script records it.
 *
 * The two workbooks (leads from a research pass on 23 December 2026; check each page):
 *   rebased   "Rebased population estimates, Scotland, mid-2011 to mid-2021", data table 2,
 *             components of change by administrative area, mid-2011 to mid-2022, from
 *             https://www.nrscotland.gov.uk/publications/rebased-population-estimates-scotland-mid-2011-to-mid-2021/
 *   mid2025   "Mid-Year Population Estimates for Scotland: Mid-2025" data workbook (Table 2,
 *             Annex A, Annex B; mid-2022 to mid-2025), from
 *             https://www.nrscotland.gov.uk/publications/mid-2025-population-estimates/
 *
 *   node scripts/fetch/adopt-nrs-components.mjs --adopt <file> --which rebased|mid2025 \
 *     --source-url <the file's address> --title "<title as the page gives it>" \
 *     --edition "<edition>" --downloaded-at <iso> --downloaded-by "<who, and how>" [--dry-run]
 *
 * The file is copied to data/raw/nrs_components/ in the "ukd" store (not in git) and its
 * hash, size and the facts above go to data/raw/manifests/nrs_components.json (in git).
 * Then add an input to data/model/INPUTS.json with the printed hash (ids
 * nrs_components_rebased and nrs_components_mid2025) and a reader in
 * scripts/build/build-uk-components.mjs. The steps are in docs/REFRESH.md.
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import XLSX from "xlsx";
import { loadManifest, storeRoot } from "../model/lib/inputs.mjs";

const args = process.argv.slice(2);
const argValue = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const dryRun = args.includes("--dry-run");
const opts = {
  adopt: argValue("--adopt"),
  which: argValue("--which"),
  sourceUrl: argValue("--source-url"),
  title: argValue("--title"),
  edition: argValue("--edition"),
  downloadedAt: argValue("--downloaded-at"),
  downloadedBy: argValue("--downloaded-by")
};
const missing = Object.entries(opts).filter(([, v]) => !v).map(([k]) => k);
if (missing.length) {
  console.error(`Needs --adopt --which --source-url --title --edition --downloaded-at --downloaded-by; missing: ${missing.join(", ")}`);
  process.exit(2);
}
if (!["rebased", "mid2025"].includes(opts.which)) {
  console.error(`--which must be rebased or mid2025, got ${opts.which}`);
  process.exit(2);
}
if (!/^https:\/\/www\.nrscotland\.gov\.uk\//.test(opts.sourceUrl)) {
  console.error("--source-url must be the file's address on www.nrscotland.gov.uk");
  process.exit(2);
}
if (Number.isNaN(Date.parse(opts.downloadedAt))) {
  console.error(`--downloaded-at is not a date: ${opts.downloadedAt}`);
  process.exit(2);
}
const name = path.basename(opts.adopt);
if (!/\.xlsx$/i.test(name)) {
  console.error(`Refusing to adopt ${name}: expected the .xlsx workbook`);
  process.exit(2);
}
const bytes = readFileSync(opts.adopt);
// The file must open as a workbook before it is recorded as one.
const sheets = XLSX.read(bytes, { bookSheets: true }).SheetNames;
if (!sheets.length) {
  console.error(`${name} has no sheets`);
  process.exit(2);
}

const dir = path.join(storeRoot(loadManifest(), "ukd"), "raw/nrs_components");
const manifestPath = path.resolve("data/raw/manifests/nrs_components.json");
const attempt = {
  attempted_at: new Date().toISOString(),
  outcome: "adopted_browser_download",
  which: opts.which,
  url: opts.sourceUrl,
  title: opts.title,
  edition: opts.edition,
  downloaded_at: opts.downloadedAt,
  downloaded_by: opts.downloadedBy,
  file_name: name,
  sheets,
  blob_sha256: createHash("sha256").update(bytes).digest("hex"),
  bytes: bytes.length,
  held_at: dir.replace(process.env.HOME ?? "\u0000", "~")
};
console.log(JSON.stringify(attempt, null, 2));
if (dryRun) process.exit(0);

mkdirSync(dir, { recursive: true });
const target = path.join(dir, name);
if (!(existsSync(target) && createHash("sha256").update(readFileSync(target)).digest("hex") === attempt.blob_sha256)) copyFileSync(opts.adopt, target);
const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : { attempts: [] };
const attempts = [...(previous.attempts ?? []), attempt];
const current = {};
for (const a of attempts) {
  current[a.which] = { fileName: a.file_name, fileSha256: a.blob_sha256, sizeBytes: a.bytes, sourceUrl: a.url, title: a.title, edition: a.edition, downloadedAt: a.downloaded_at, heldAt: a.held_at };
}
writeFileSync(
  manifestPath,
  JSON.stringify(
    {
      dataset: "nrs_components",
      publisher: "National Records of Scotland",
      robots: "NRS robots.txt disallows /media for all agents (read 23 December 2026), so each file is downloaded in a browser and adopted here; no script requests it.",
      current,
      attempts
    },
    null,
    2
  ) + "\n"
);
console.log(`adopted ${name} as ${opts.which}; add its INPUTS.json entry with sha256 ${attempt.blob_sha256}`);
