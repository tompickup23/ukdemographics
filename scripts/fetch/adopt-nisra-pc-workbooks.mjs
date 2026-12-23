/**
 * Records a NISRA workbook of mid-year estimates for Northern Ireland's parliamentary
 * constituencies, downloaded in a browser. It makes no request of any kind.
 *
 * Why not a fetch script: NISRA publishes each new edition first as workbooks on
 * nisra.gov.uk, and that site's robots.txt disallows *.xlsx for all agents (read 23
 * December 2026). The same figures reach NISRA's data portal later (the mid-2024 tables
 * were published on 11 December 2025 and updated on the portal on 6 May 2026), and
 * scripts/fetch/fetch-nisra-pc2024-estimates.mjs reads the portal. This script is for the
 * months in between: Tom downloads the workbooks from the publication page in a browser
 * and this records them.
 *
 *   node scripts/fetch/adopt-nisra-pc-workbooks.mjs --adopt <file.xlsx> --edition <yyyy> \
 *     --landing <NISRA publication page> --retrieved-at <iso> --retrieved-by "<who, and how>" [--dry-run]
 *
 * For the 2025 edition (published 17 December 2026) the workbooks are "All areas -
 * Population by sex and single year of age" (MYE25_SYA_NI_HSCT_PC 2025.xlsx), "All areas -
 * Median age" and "All areas - Population totals". Each is copied to
 * data/raw/nisra_mye_pc_workbooks/<edition>/ in the "ukd" store (not in git), and its hash,
 * size and the facts above go to data/raw/manifests/nisra_mye_pc_workbooks.json (in git).
 *
 * scripts/build/build-ni-pcon-dataset.mjs does not read the workbooks yet: their layout
 * has not been seen by anyone writing the reader. Once one is held, add its INPUTS.json
 * entry (this script prints it) and a reader that records sheet and cell for each figure,
 * with the same checks the build makes on the portal tables (docs/REFRESH.md).
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadManifest, storeRoot } from "../model/lib/inputs.mjs";

const args = process.argv.slice(2);
const argValue = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const dryRun = args.includes("--dry-run");
const adoptPath = argValue("--adopt");
const edition = argValue("--edition");
const landing = argValue("--landing");
const retrievedAt = argValue("--retrieved-at");
const retrievedBy = argValue("--retrieved-by");

if (!adoptPath || !edition || !landing || !retrievedAt || !retrievedBy) {
  console.error("Needs --adopt <file.xlsx> --edition <yyyy> --landing <NISRA publication page> --retrieved-at <iso> --retrieved-by <who downloaded it, and how>");
  process.exit(2);
}
if (!/^\d{4}$/.test(edition)) {
  console.error(`--edition must be the mid-year, such as 2025, got ${edition}`);
  process.exit(2);
}
if (!/^https:\/\/www\.nisra\.gov\.uk\/publications\//.test(landing)) {
  console.error(`--landing must be the NISRA publication page the workbook was downloaded from, got ${landing}`);
  process.exit(2);
}
if (Number.isNaN(Date.parse(retrievedAt))) {
  console.error(`--retrieved-at is not a date: ${retrievedAt}`);
  process.exit(2);
}
const name = path.basename(adoptPath);
if (!/\.xlsx$/i.test(name)) {
  console.error(`Refusing to adopt ${name}: expected one of NISRA's .xlsx workbooks`);
  process.exit(2);
}

const bytes = readFileSync(adoptPath);
const sha = createHash("sha256").update(bytes).digest("hex");
const storePath = `raw/nisra_mye_pc_workbooks/${edition}/${name}`;
const target = path.join(storeRoot(loadManifest(), "ukd"), storePath);
const manifestPath = path.resolve("data/raw/manifests/nisra_mye_pc_workbooks.json");

const attempt = {
  attempted_at: new Date().toISOString(),
  outcome: "adopted",
  robots_status: "disallowed (nisra.gov.uk robots.txt: Disallow: /*.xlsx); downloaded in a browser",
  file_name: name,
  edition,
  landing_page: landing,
  retrieved_at: retrievedAt,
  retrieved_by: retrievedBy,
  blob_sha256: sha,
  bytes: bytes.length,
};
const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : { attempts: [] };
const manifest = {
  dataset: "nisra_mye_pc_workbooks",
  publisher: "Northern Ireland Statistics and Research Agency (NISRA)",
  title: "Mid-Year Population Estimates for Small Geographical Areas within Northern Ireland: workbooks for Parliamentary Constituencies (2024)",
  note: "Workbooks downloaded in a browser, because nisra.gov.uk disallows *.xlsx in robots.txt. Not read by any build until a reader is written for their layout.",
  current: { fileName: name, fileSha256: sha, sizeBytes: bytes.length, edition, landingPage: landing, retrievedAt, retrievedBy },
  attempts: [...(previous.attempts ?? []), attempt],
};

const entry = {
  id: `nisra_mye_pc_${edition}_${name.replace(/\.xlsx$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
  path: `data/${storePath}`,
  store: "ukd",
  storePath,
  sha256: sha,
  bytes: bytes.length,
  role: "raw",
  models: [],
  publisher: manifest.publisher,
  title: `${edition} Mid-Year Population Estimates for Small Geographical Areas within Northern Ireland: ${name}`,
  sourceUrl: landing,
  manifest: "data/raw/manifests/nisra_mye_pc_workbooks.json",
  obtained: `downloaded in a browser (${retrievedBy}), ${retrievedAt.slice(0, 10)}; recorded by scripts/fetch/adopt-nisra-pc-workbooks.mjs`,
  usedBy: [],
};

if (dryRun) {
  console.log(`would adopt ${name} ${sha} (${bytes.length} bytes) to ${target}`);
} else {
  mkdirSync(path.dirname(target), { recursive: true });
  copyFileSync(adoptPath, target);
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`adopted ${name} ${sha} (${bytes.length} bytes) to ${target}`);
}
console.log("INPUTS.json entry to add once a reader uses it:");
console.log(JSON.stringify(entry, null, 2));
