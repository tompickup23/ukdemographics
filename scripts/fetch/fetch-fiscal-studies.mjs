/**
 * Fetch the published studies and releases behind /migration/fiscal-estimates/.
 *
 *   node scripts/fetch/fetch-fiscal-studies.mjs [--only id,id]
 *
 * Each document is stored under data/raw/fiscal_studies/ (gitignored) and recorded in
 * data/raw/manifests/fiscal_studies.json with its sha256, URL, HTTP status and the time it
 * was fetched. Robots: every host was checked on 3 December 2026. obr.uk disallows
 * /dlm_uploads/ at the root only, not /docs/dlm_uploads/ or /download/; the other hosts
 * either have no robots.txt or disallow nothing used here. The Home Office paper of 2002 is
 * no longer on a Home Office site, so it is read from the Internet Archive capture of its
 * original address. Requests use the generic agent ukdemographics-data-fetch. No key.
 *
 * The figures are read from these files by scripts/build/build-fiscal-estimates-history.mjs.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const AGENT = "ukdemographics-data-fetch";
const DIR = path.resolve("data/raw/fiscal_studies");
const MANIFEST = path.resolve("data/raw/manifests/fiscal_studies.json");

const GOVUK_STATS = "https://www.gov.uk/government/statistics";
const HMRC_1819 = `${GOVUK_STATS}/income-tax-national-insurance-contributions-tax-credits-and-child-benefit-statistics-for-non-uk-nationals-2018-to-2019`;
const HMRC_1920 = `${GOVUK_STATS}/income-tax-national-insurance-contributions-tax-credits-and-child-benefit-statistics-for-non-uk-nationals-2019-to-2020`;

export const SOURCES = [
  {
    id: "gott_johnston_2002",
    file: "gott_johnston_2002.pdf",
    url: "http://web.archive.org/web/20091207171801id_/http://www.homeoffice.gov.uk/rds/pdfs/occ77migrant.pdf",
    original_url: "http://www.homeoffice.gov.uk/rds/pdfs/occ77migrant.pdf",
    archive_capture: "20091207171801"
  },
  { id: "migrationwatch_bp1_9", file: "migrationwatch_bp1_9.pdf", url: "https://www.migrationwatchuk.org/pdfs/BP1_9.pdf" },
  { id: "ippr_2005", file: "ippr_2005.pdf", url: "https://ippr-org.files.svdcdn.com/production/Downloads/Paying-Their-Way_1352.pdf" },
  { id: "dfh_2010", file: "dfh_2010.pdf", url: "https://www.homepages.ucl.ac.uk/~uctpb21/Cpapers/DustmannFrattiniHalls2010.pdf" },
  { id: "df_2013", file: "df_2013.pdf", url: "https://www.cream-migration.org/publ_uploads/CDP_22_13.pdf" },
  { id: "migrationwatch_2014", file: "migrationwatch_2014.pdf", url: "https://www.migrationwatchuk.org/pdfs/BP1_37.pdf" },
  { id: "migrationwatch_2016", file: "migrationwatch_2016.html", url: "https://www.migrationwatchuk.org/?p=4361" },
  {
    id: "oxford_economics_2018",
    file: "oxford_economics_2018.pdf",
    url: "https://assets.publishing.service.gov.uk/media/5bfd2209e5274a0fce0e285f/The_Fiscal_Impact_of_Immigration_on_the_UK.pdf"
  },
  {
    id: "obr_fsr_2013",
    file: "obr_fsr_2013.pdf",
    url: "https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/243446/9780108512452.pdf"
  },
  { id: "obr_efo_2016_11", file: "obr_efo_2016_11.pdf", url: "https://obr.uk/download/economic-and-fiscal-outlook-november-2016/" },
  { id: "obr_fsr_2018", file: "obr_fsr_2018.pdf", url: "https://obr.uk/docs/dlm_uploads/FSR-July-2018.pdf" },
  { id: "obr_frs_2022", file: "obr_frs_2022.pdf", url: "https://obr.uk/docs/dlm_uploads/Fiscal_risks_and_sustainability_2022-1.pdf" },
  { id: "obr_frs_2023", file: "obr_frs_2023.pdf", url: "https://obr.uk/download/fiscal-risks-and-sustainability-report-july-2023/" },
  { id: "obr_box_2024_03", file: "obr_box_2024_03.html", url: "https://obr.uk/box/the-impact-of-migration-on-the-fiscal-forecast/" },
  {
    id: "hmrc_2013_2016",
    file: "hmrc_2013_2016.xlsx",
    url: "https://assets.publishing.service.gov.uk/media/5d5bf61eed915d08cf1026c6/Income_Tax__NICs__tax_credits_and_Child_Benefit_statistics_for_non-UK_nationals_2013-2014_to_2015-2016.xlsx"
  },
  {
    id: "hmrc_2016_17",
    file: "hmrc_2016_17.pdf",
    url: "https://assets.publishing.service.gov.uk/media/5e174fe640f0b65dc85c673b/Income_Tax_NICs_tax_credits_and_Child_Benefit_statistics_for_non-UK_nationals_2016-2017.pdf"
  },
  {
    id: "hmrc_2017_18",
    file: "hmrc_2017_18.html",
    url: `${GOVUK_STATS}/income-tax-nics-tax-credits-and-child-benefit-statistics-for-non-uk-nationals-2017-to-2018/income-tax-national-insurance-contributions-tax-credits-and-child-benefit-statistics-for-non-uk-nationals-2017-to-2018`
  },
  {
    id: "hmrc_2018_19",
    file: "hmrc_2018_19.html",
    url: `${HMRC_1819}/income-tax-national-insurance-contributions-tax-credits-and-child-benefit-statistics-for-non-uk-nationals-2018-to-2019`
  },
  { id: "hmrc_2018_19_method", file: "hmrc_2018_19_method.html", url: `${HMRC_1819}/quality-report-and-methodology` },
  {
    id: "hmrc_2019_20",
    file: "hmrc_2019_20.html",
    url: `${HMRC_1920}/income-tax-national-insurance-contributions-tax-credits-and-child-benefit-statistics-for-non-uk-nationals-2019-to-2020`
  },
  { id: "hmrc_2019_20_method", file: "hmrc_2019_20_method.html", url: `${HMRC_1920}/quality-report-and-methodology` },
  {
    id: "ho_ara_2023_24",
    file: "ho_ara_2023_24.pdf",
    url: "https://assets.publishing.service.gov.uk/media/66b249b40808eaf43b50de07/2023-24_Home_Office_Annual_Report_and_Accounts.pdf"
  },
  {
    id: "ho_ara_2025_26",
    file: "ho_ara_2025_26.pdf",
    url: "https://assets.publishing.service.gov.uk/media/6a58e9953ae256c99b702f50/36.54_HO_ARA_25-26_WEB.pdf"
  }
];

async function main() {
  const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1].split(",") : null;
  mkdirSync(DIR, { recursive: true });
  const manifest = existsSync(MANIFEST)
    ? JSON.parse(readFileSync(MANIFEST, "utf8"))
    : {
        dataset: "fiscal_studies",
        note: "Studies and releases read by scripts/build/build-fiscal-estimates-history.mjs. One entry per document; attempts keep every fetch.",
        user_agent: AGENT,
        documents: {}
      };
  for (const src of SOURCES) {
    if (only && !only.includes(src.id)) continue;
    const attempted_at = new Date().toISOString();
    let attempt;
    try {
      const res = await fetch(src.url, { headers: { "user-agent": AGENT }, redirect: "follow" });
      const buf = Buffer.from(await res.arrayBuffer());
      const sha = createHash("sha256").update(buf).digest("hex");
      attempt = { attempted_at, url: src.url, http_status: res.status, final_url: res.url, bytes: buf.length, sha256: sha };
      const isPdf = buf.subarray(0, 4).toString() === "%PDF";
      const wantPdf = src.file.endsWith(".pdf");
      if (res.ok && buf.length > 2000 && isPdf === wantPdf) {
        writeFileSync(path.join(DIR, src.file), buf);
        attempt.outcome = "stored";
      } else {
        attempt.outcome = wantPdf && !isPdf ? "not stored: not a PDF" : "not stored";
      }
    } catch (err) {
      attempt = { attempted_at, url: src.url, outcome: "error", error: String(err) };
    }
    const doc = manifest.documents[src.id] ?? { file: `data/raw/fiscal_studies/${src.file}`, attempts: [] };
    doc.url = src.url;
    if (src.original_url) {
      doc.original_url = src.original_url;
      doc.archive_capture = src.archive_capture;
    }
    doc.attempts.push(attempt);
    if (attempt.outcome === "stored") doc.current = { sha256: attempt.sha256, bytes: attempt.bytes, retrieved_at: attempted_at };
    manifest.documents[src.id] = doc;
    console.log(`${src.id}: ${attempt.outcome} ${attempt.http_status ?? ""} ${attempt.bytes ?? ""}`);
  }
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
