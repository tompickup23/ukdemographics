/**
 * Fetch one named attachment from one GOV.UK publication page, for the fiscal ledger's
 * observed lines (State Pension paid abroad, student loan borrowers overseas, non-domiciled
 * taxpayers).
 *
 * The publication page is read through the GOV.UK content API (www.gov.uk/api/content,
 * allowed by www.gov.uk/robots.txt), the attachment is picked by its title, and the file
 * is downloaded from assets.publishing.service.gov.uk (no robots.txt: HTTP 404, which
 * permits crawling) with scripts/lib/retrieval-log.mjs, which checks robots.txt again
 * before the request and logs the attempt in UKSkynet's field names.
 *
 * The file is stored byte for byte under the publisher's own name (runs of dots folded). Figures are read from
 * the file by scripts/build/build-fiscal-observed-lines.mjs, never from this module.
 */
import path from "node:path";
import { download, loadManifest, politeGet, writeManifest } from "./retrieval-log.mjs";

const ASSET_URL = /^https:\/\/assets\.publishing\.service\.gov\.uk\/media\/[A-Za-z0-9]+\/[A-Za-z0-9._-]+\.(xlsx|ods)$/i;

/**
 * @param {object} o
 * @param {string} o.dataset   manifest name, also the raw folder name under data/raw/
 * @param {string} o.publisher
 * @param {string} o.cadence
 * @param {string} o.pagePath  GOV.UK path of the publication page, starting with "/"
 * @param {RegExp} o.title     matches exactly one attachment title on that page
 * @param {string} o.note      manifest note
 */
export async function fetchGovukAttachment({ dataset, publisher, cadence, pagePath, title, note }) {
  const dryRun = process.argv.includes("--dry-run");
  const rawDir = path.resolve("data/raw", dataset);
  const manifestPath = path.resolve("data/raw/manifests", `${dataset}.json`);
  const manifest = loadManifest(manifestPath);
  const attempts = manifest.attempts ?? [];

  const landing = `https://www.gov.uk${pagePath}`;
  const content = await politeGet(`https://www.gov.uk/api/content${pagePath}`, { as: "json" });
  const files = (content.details?.attachments ?? []).filter((a) => a.url && title.test(a.title ?? ""));
  if (files.length !== 1) {
    console.error(`${landing} lists ${files.length} attachments matching ${title}; expected one`);
    process.exit(1);
  }
  const url = files[0].url;
  if (!ASSET_URL.test(url)) {
    console.error(`unexpected attachment URL ${url}; refusing it`);
    process.exit(1);
  }
  const publishedName = decodeURIComponent(url.split("/").pop());
  // DWP's names end "..ods"; retrieval-log refuses ".." in a name, so runs of dots are
  // folded to one. The publisher's own name is kept in the attempt as published_file_name.
  const fileName = publishedName.replace(/\.{2,}/g, ".");
  console.log(`${content.title} (first published ${content.first_published_at}, updated ${content.public_updated_at})`);
  if (dryRun) {
    console.log(`would fetch ${url}`);
    return;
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
  writeManifest(manifestPath, { dataset, publisher, cadence, landing, note }, attempts);
  console.log(`${attempt.outcome} ${attempt.file_name} ${attempt.blob_sha256 ?? ""}`);
  if (!attempt.blob_sha256) process.exit(1);
}
