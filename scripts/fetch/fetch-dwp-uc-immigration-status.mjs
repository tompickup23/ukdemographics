/**
 * Fetch the newest DWP "Universal Credit immigration status and nationality statistics"
 * workbook from GOV.UK.
 *
 *   node scripts/fetch/fetch-dwp-uc-immigration-status.mjs [--dry-run]
 *
 * New on 2 December 2026. DWP publishes this ODS each quarter as an attachment to its
 * "Universal Credit Statistics, 29 April 2013 to <date>" release (February, May, August and
 * November). Neither the release page nor the file name is written here: the GOV.UK search
 * API lists DWP's official statistics, the newest Universal Credit statistics release wins,
 * and its content record (https://www.gov.uk/api/content/<path>) gives the attachment titled
 * as immigration status and nationality statistics.
 *
 * The workbook is stored byte for byte under a stable stem,
 * data/raw/dwp_uc_immigration_status/uc-immigration-status_<yyyy-mm-dd>.<ext>, the date
 * being the release's first publication date; the publisher's own name and URL go in
 * data/raw/manifests/dwp_uc_immigration_status.json. Edition, dates and every figure are
 * read from the workbook by scripts/transform/transform_dwp_uc_immigration_status.py.
 */
import path from "node:path";
import { download, loadManifest, politeGet, writeManifest } from "../lib/retrieval-log.mjs";

const SEARCH =
  "https://www.gov.uk/api/search.json?filter_organisations=department-for-work-pensions" +
  "&filter_content_store_document_type=official_statistics" +
  "&q=universal+credit+statistics&count=50&order=-public_timestamp&fields=title,link,public_timestamp";
const RELEASE_TITLE = /^Universal Credit (quarterly )?statistics, 29 April 2013 to \d{1,2} \w+ \d{4}$/i;
const ATTACHMENT_TITLE = /immigration status and nationality statistics/i;
const STEM = "uc-immigration-status_";

const dryRun = process.argv.includes("--dry-run");
const rawDir = path.resolve("data/raw/dwp_uc_immigration_status");
const manifestPath = path.resolve("data/raw/manifests/dwp_uc_immigration_status.json");
const manifest = loadManifest(manifestPath);
const attempts = manifest.attempts ?? [];

const search = await politeGet(SEARCH, { as: "json" });
const releases = (search.results ?? [])
  .filter((r) => RELEASE_TITLE.test(r.title) && r.link.startsWith("/government/statistics/"))
  .sort((a, b) => String(b.public_timestamp).localeCompare(String(a.public_timestamp)));
let chosen = null;
// The newest release normally carries the table. Older ones are only tried if the newest
// does not, which is reported, so an edition that dropped the table is never missed silently.
for (const release of releases.slice(0, 3)) {
  const content = await politeGet(`https://www.gov.uk/api/content${release.link}`, { as: "json" });
  const files = (content.details?.attachments ?? []).filter(
    (a) => a.url && ATTACHMENT_TITLE.test(a.title ?? "") && /\.(ods|xlsx)$/i.test(a.url)
  );
  if (files.length === 1) {
    chosen = { release, content, file: files[0] };
    break;
  }
  console.warn(`${release.title} lists ${files.length} immigration status workbooks; trying the next release`);
}
if (!chosen) {
  console.error("No recent DWP Universal Credit statistics release lists exactly one immigration status and nationality workbook");
  process.exit(1);
}
const { release, content, file } = chosen;
const landing = `https://www.gov.uk${release.link}`;
const url = file.url;
if (!/^https:\/\/assets\.publishing\.service\.gov\.uk\/media\/[A-Za-z0-9]+\/[A-Za-z0-9._-]+\.(ods|xlsx)$/i.test(url)) {
  console.error(`unexpected attachment URL ${url}; refusing it`);
  process.exit(1);
}
const publishedName = decodeURIComponent(url.split("/").pop());
const released = String(content.first_published_at).slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(released)) {
  console.error(`release ${landing} has no first publication date`);
  process.exit(1);
}
const fileName = `${STEM}${released}${path.extname(publishedName).toLowerCase()}`;
console.log(`newest release: ${content.title} (first published ${content.first_published_at}); attachment: ${file.title}`);
if (dryRun) {
  console.log(`would fetch ${url} as ${fileName}`);
  process.exit(0);
}

const attempt = await download(url, rawDir, fileName, {
  published_file_name: publishedName,
  attachment_title: file.title,
  landing_page: landing,
  edition: file.title,
  release_title: content.title,
  edition_first_published_at: content.first_published_at,
  edition_updated_at: content.public_updated_at
});
attempts.push(attempt);
writeManifest(
  manifestPath,
  {
    dataset: "dwp_uc_immigration_status",
    publisher: "Department for Work and Pensions",
    cadence: "quarterly (February, May, August, November)",
    landing: "https://www.gov.uk/government/collections/universal-credit-statistics",
    discovery: SEARCH,
    note: "Stored under a stable stem dated by the release's first publication; the publisher's file name is published_file_name. Edition, dates and figures are read from the workbook by scripts/transform/transform_dwp_uc_immigration_status.py."
  },
  attempts
);
console.log(`${attempt.outcome} ${attempt.file_name} (${publishedName}) ${attempt.blob_sha256 ?? ""}`);
if (!attempt.blob_sha256) process.exit(1);
