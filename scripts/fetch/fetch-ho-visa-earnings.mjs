/**
 * Fetch the newest Home Office "Visa holder earnings, employment and Income Tax statistics"
 * workbook from GOV.UK.
 *
 *   node scripts/fetch/fetch-ho-visa-earnings.mjs [--dry-run]
 *
 * New on 2 December 2026. The first edition, "year ending March 2026", was published on
 * 26 November 2026 as one ODS. Neither the edition page nor the file name is written here:
 * the GOV.UK search API lists the Home Office's official statistics, the edition whose
 * title names the latest year ending wins, and its content record
 * (https://www.gov.uk/api/content/<path>) gives the one ODS or XLSX attachment.
 *
 * The workbook is stored byte for byte under a stable stem,
 * data/raw/ho_visa_earnings/visa-holder-earnings_<year>.<ext>; the publisher's own name and
 * URL go in data/raw/manifests/ho_visa_earnings.json with UKSkynet's retrieval field names.
 * Edition, dates and every figure are read from the workbook by
 * scripts/transform/transform_ho_visa_earnings.py, never from this script.
 */
import path from "node:path";
import { download, loadManifest, politeGet, writeManifest } from "../lib/retrieval-log.mjs";

const SEARCH =
  "https://www.gov.uk/api/search.json?filter_organisations=home-office" +
  "&filter_content_store_document_type=official_statistics" +
  "&q=visa+holder+earnings+employment+income+tax&count=50&fields=title,link,public_timestamp";
const EDITION_TITLE = /^Visa holder earnings, employment and Income Tax statistics, year ending (\w+) (\d{4})$/i;
const STEM = "visa-holder-earnings_";

const dryRun = process.argv.includes("--dry-run");
const rawDir = path.resolve("data/raw/ho_visa_earnings");
const manifestPath = path.resolve("data/raw/manifests/ho_visa_earnings.json");
const manifest = loadManifest(manifestPath);
const attempts = manifest.attempts ?? [];

const search = await politeGet(SEARCH, { as: "json" });
const editions = (search.results ?? [])
  .map((r) => ({ ...r, year: Number(r.title.match(EDITION_TITLE)?.[2]) }))
  .filter((r) => r.year && r.link.startsWith("/government/statistics/"))
  .sort((a, b) => b.year - a.year || String(b.public_timestamp).localeCompare(String(a.public_timestamp)));
if (!editions.length) {
  console.error("GOV.UK search returned no 'Visa holder earnings, employment and Income Tax statistics, year ending <month> <year>' release; the title convention has probably changed");
  process.exit(1);
}
const edition = editions[0];
const landing = `https://www.gov.uk${edition.link}`;
const content = await politeGet(`https://www.gov.uk/api/content${edition.link}`, { as: "json" });
const files = (content.details?.attachments ?? []).filter((a) => a.url && /\.(ods|xlsx)$/i.test(a.url));
if (files.length !== 1) {
  console.error(`${landing} lists ${files.length} spreadsheet attachments; expected one`);
  process.exit(1);
}
const url = files[0].url;
if (!/^https:\/\/assets\.publishing\.service\.gov\.uk\/media\/[A-Za-z0-9]+\/[A-Za-z0-9._-]+\.(ods|xlsx)$/i.test(url)) {
  console.error(`unexpected attachment URL ${url}; refusing it`);
  process.exit(1);
}
const publishedName = decodeURIComponent(url.split("/").pop());
const fileName = `${STEM}${edition.year}${path.extname(publishedName).toLowerCase()}`;
console.log(`newest edition: ${content.title} (first published ${content.first_published_at}, updated ${content.public_updated_at})`);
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

// Kept apart from `attempts`, whose latest stored file is the manifest's `current` workbook.
const guideAttempts = manifest.guide_attempts ?? [];
// The publisher's caveats (match rates, Self Assessment, switching, settlement) are in the
// HTML user guide, not the workbook. Its GOV.UK content record is stored beside the
// workbook so the transform quotes the guide from a held, hashed copy.
const guides = (content.details?.attachments ?? []).filter(
  (a) => /^User guide/i.test(a.title ?? "") && typeof a.url === "string" && a.url.startsWith(edition.link + "/")
);
if (guides.length === 1) {
  const guideAttempt = await download(`https://www.gov.uk/api/content${guides[0].url}`, rawDir, `visa-holder-earnings-user-guide_${edition.year}.json`, {
    attachment_title: guides[0].title,
    landing_page: `https://www.gov.uk${guides[0].url}`,
    role: "user_guide"
  });
  guideAttempts.push(guideAttempt);
  console.log(`${guideAttempt.outcome} ${guideAttempt.file_name} ${guideAttempt.blob_sha256 ?? ""}`);
} else {
  console.warn(`${landing} lists ${guides.length} user guides; the caveats cannot be refreshed`);
}

// The "lower bounds" caveat on the employment figures is in the release's commentary
// reports, not in the user guide. The work-related report's content record is held
// beside the guide so the transform quotes that paragraph from a hashed copy.
const reportAttempts = manifest.report_attempts ?? [];
const reports = (content.details?.attachments ?? []).filter(
  (a) => /^Work-related visa holder earnings/i.test(a.title ?? "") && typeof a.url === "string" && a.url.startsWith(edition.link + "/")
);
if (reports.length === 1) {
  const reportAttempt = await download(`https://www.gov.uk/api/content${reports[0].url}`, rawDir, `visa-holder-earnings-work-report_${edition.year}.json`, {
    attachment_title: reports[0].title,
    landing_page: `https://www.gov.uk${reports[0].url}`,
    role: "work_related_report"
  });
  reportAttempts.push(reportAttempt);
  console.log(`${reportAttempt.outcome} ${reportAttempt.file_name} ${reportAttempt.blob_sha256 ?? ""}`);
} else {
  console.warn(`${landing} lists ${reports.length} work-related reports; the lower bounds caveat cannot be refreshed`);
}

writeManifest(
  manifestPath,
  {
    dataset: "ho_visa_earnings",
    publisher: "Home Office",
    cadence: "annual (next edition to be confirmed by the publisher)",
    landing: "https://www.gov.uk/government/collections/visa-holder-earnings-employment-and-income-tax-statistics",
    discovery: SEARCH,
    note: "Stored under a stable stem; the publisher's file name is published_file_name. Edition, dates and figures are read from the workbook by scripts/transform/transform_ho_visa_earnings.py. guide_attempts records the user guide's GOV.UK content record, and report_attempts the work-related report's, from which the transform quotes the caveats.",
    guide_current: (() => {
      const g = [...guideAttempts].reverse().find((a) => a.blob_sha256);
      return g ? { fileName: g.file_name, fileSha256: g.blob_sha256, sizeBytes: g.bytes, sourceUrl: g.url, landingPage: g.landing_page } : null;
    })(),
    guide_attempts: guideAttempts,
    report_current: (() => {
      const r = [...reportAttempts].reverse().find((a) => a.blob_sha256);
      return r ? { fileName: r.file_name, fileSha256: r.blob_sha256, sizeBytes: r.bytes, sourceUrl: r.url, landingPage: r.landing_page } : null;
    })(),
    report_attempts: reportAttempts
  },
  attempts
);
console.log(`${attempt.outcome} ${attempt.file_name} (${publishedName}) ${attempt.blob_sha256 ?? ""}`);
if (!attempt.blob_sha256) process.exit(1);
