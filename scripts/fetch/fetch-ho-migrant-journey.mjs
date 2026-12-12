/**
 * Fetch the newest Home Office "Migrant journey" detailed datasets workbook from GOV.UK.
 *
 *   node scripts/fetch/fetch-ho-migrant-journey.mjs [--dry-run]
 *
 * New on 2 December 2026. The Home Office publishes one "Migrant journey: <year> report" a
 * year (the 2025 report on 21 May 2026), with a summary ODS and a detailed datasets
 * workbook that holds table MJ_D01. Neither the report page nor the file name is written
 * here: the GOV.UK search API lists the Home Office's official statistics, the report with
 * the latest year wins, and its content record (https://www.gov.uk/api/content/<path>)
 * gives the attachment titled as detailed datasets.
 *
 * The detailed workbook is large (72.7 MB for the 2025 report). It is stored byte for byte
 * under a stable stem, data/raw/ho_migrant_journey/migrant-journey-detailed_<year>.<ext>;
 * the publisher's own name and URL go in data/raw/manifests/ho_migrant_journey.json.
 * Edition and every figure are read from the workbook by
 * scripts/transform/transform_ho_migrant_journey.py, never from this script.
 */
import path from "node:path";
import { download, loadManifest, politeGet, writeManifest } from "../lib/retrieval-log.mjs";

const SEARCH =
  "https://www.gov.uk/api/search.json?filter_organisations=home-office" +
  "&filter_content_store_document_type=official_statistics" +
  "&q=migrant+journey+report&count=50&fields=title,link,public_timestamp";
const EDITION_TITLE = /^Migrant journey: (\d{4}) report$/i;
const ATTACHMENT_TITLE = /detailed datasets/i;
const STEM = "migrant-journey-detailed_";

const dryRun = process.argv.includes("--dry-run");
const rawDir = path.resolve("data/raw/ho_migrant_journey");
const manifestPath = path.resolve("data/raw/manifests/ho_migrant_journey.json");
const manifest = loadManifest(manifestPath);
const attempts = manifest.attempts ?? [];

const search = await politeGet(SEARCH, { as: "json" });
const editions = (search.results ?? [])
  .map((r) => ({ ...r, year: Number(r.title.match(EDITION_TITLE)?.[1]) }))
  .filter((r) => r.year && r.link.startsWith("/government/statistics/"))
  .sort((a, b) => b.year - a.year);
if (!editions.length) {
  console.error("GOV.UK search returned no 'Migrant journey: <year> report'; the title convention has probably changed");
  process.exit(1);
}
const edition = editions[0];
const landing = `https://www.gov.uk${edition.link}`;
const content = await politeGet(`https://www.gov.uk/api/content${edition.link}`, { as: "json" });
const files = (content.details?.attachments ?? []).filter(
  (a) => a.url && ATTACHMENT_TITLE.test(a.title ?? "") && /\.(ods|xlsx)$/i.test(a.url)
);
if (files.length !== 1) {
  console.error(`${landing} lists ${files.length} detailed datasets workbooks; expected one`);
  process.exit(1);
}
const url = files[0].url;
if (!/^https:\/\/assets\.publishing\.service\.gov\.uk\/media\/[A-Za-z0-9]+\/[A-Za-z0-9._-]+\.(ods|xlsx)$/i.test(url)) {
  console.error(`unexpected attachment URL ${url}; refusing it`);
  process.exit(1);
}
const publishedName = decodeURIComponent(url.split("/").pop());
const fileName = `${STEM}${edition.year}${path.extname(publishedName).toLowerCase()}`;
console.log(`newest report: ${content.title} (first published ${content.first_published_at}, updated ${content.public_updated_at})`);
if (dryRun) {
  console.log(`would fetch ${url} as ${fileName}`);
  process.exit(0);
}

const attempt = await download(url, rawDir, fileName, {
  published_file_name: publishedName,
  attachment_title: files[0].title,
  landing_page: landing,
  edition: content.title,
  edition_first_published_at: content.first_published_at,
  edition_updated_at: content.public_updated_at
});
attempts.push(attempt);

// The definition of a journey, and the warning that expired leave is not an observed
// departure, are in the HTML report, not the workbook. Its GOV.UK content record is stored
// beside the workbook (kept apart from `attempts`, whose latest file is `current`).
const reportAttempts = manifest.report_attempts ?? [];
const reports = (content.details?.attachments ?? []).filter(
  (a) => EDITION_TITLE.test(a.title ?? "") && typeof a.url === "string" && a.url.startsWith(edition.link + "/")
);
if (reports.length === 1) {
  const r = await download(`https://www.gov.uk/api/content${reports[0].url}`, rawDir, `migrant-journey-report_${edition.year}.json`, {
    attachment_title: reports[0].title,
    landing_page: `https://www.gov.uk${reports[0].url}`,
    role: "report"
  });
  reportAttempts.push(r);
  console.log(`${r.outcome} ${r.file_name} ${r.blob_sha256 ?? ""}`);
} else {
  console.warn(`${landing} lists ${reports.length} HTML reports; the journey definition cannot be refreshed`);
}
const reportLatest = [...reportAttempts].reverse().find((a) => a.blob_sha256);

writeManifest(
  manifestPath,
  {
    dataset: "ho_migrant_journey",
    publisher: "Home Office",
    cadence: "annual (May)",
    landing: "https://www.gov.uk/government/collections/migrant-journey",
    discovery: SEARCH,
    note: "Stored under a stable stem; the publisher's file name is published_file_name. Only table MJ_D01 is read, by scripts/transform/transform_ho_migrant_journey.py. report_attempts records the HTML report's GOV.UK content record, from which the transform quotes the journey definition.",
    report_current: reportLatest
      ? { fileName: reportLatest.file_name, fileSha256: reportLatest.blob_sha256, sizeBytes: reportLatest.bytes, sourceUrl: reportLatest.url, landingPage: reportLatest.landing_page }
      : null,
    report_attempts: reportAttempts
  },
  attempts
);
console.log(`${attempt.outcome} ${attempt.file_name} (${publishedName}) ${attempt.blob_sha256 ?? ""}`);
if (!attempt.blob_sha256) process.exit(1);
