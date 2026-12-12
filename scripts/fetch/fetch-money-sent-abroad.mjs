/**
 * Fetch the published series behind /migration/money-sent-abroad/.
 *
 *   node scripts/fetch/fetch-money-sent-abroad.mjs
 *
 * Four files, each stored under data/raw/money_sent_abroad/ (gitignored) with its sha256
 * in data/raw/manifests/money_sent_abroad.json:
 *
 *   1. ONS time series FKIQ (Pink Book): balance of payments, current transfers paid abroad
 *      by households and non-profit institutions serving households, £ million, annual.
 *   2. ONS time series FKIL (Pink Book): the same transfers received from abroad.
 *   3. ONS Pink Book 2026, chapter 5 workbook: Table 5.1 and its notes, read to check
 *      the two time series and to quote ONS's note on what the line includes.
 *   4. Eurostat bop_rem6: personal transfers (item D752) credited to each reporting
 *      country from the partner United Kingdom, euro million, annual.
 *
 * ONS serves no robots.txt (HTTP 404). Eurostat's robots.txt disallows neither the
 * dissemination API path nor anything above it. Both are recorded on every attempt.
 * Requests use the generic agent ukdemographics-data-fetch and no key.
 *
 * The State Bank of Pakistan series is not fetched here: its site refuses scripted
 * requests (HTTP 403 from its bot protection), so it was read in a browser and recorded
 * cell by cell in data/manual/sbp-workers-remittances-uk.json.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const USER_AGENT = "ukdemographics-data-fetch";
const RAW = path.resolve("data/raw/money_sent_abroad");
const MANIFEST = path.resolve("data/raw/manifests/money_sent_abroad.json");

const SOURCES = [
  {
    key: "ons_fkiq",
    fileName: "ons_fkiq_pb.json",
    url: "https://www.ons.gov.uk/economy/nationalaccounts/balanceofpayments/timeseries/fkiq/pb/data",
    landing: "https://www.ons.gov.uk/economy/nationalaccounts/balanceofpayments/timeseries/fkiq/pb",
    robots: "https://www.ons.gov.uk/robots.txt"
  },
  {
    key: "ons_fkil",
    fileName: "ons_fkil_pb.json",
    url: "https://www.ons.gov.uk/economy/nationalaccounts/balanceofpayments/timeseries/fkil/pb/data",
    landing: "https://www.ons.gov.uk/economy/nationalaccounts/balanceofpayments/timeseries/fkil/pb",
    robots: "https://www.ons.gov.uk/robots.txt"
  },
  {
    key: "ons_pink_book_ch5",
    fileName: "pinkbook2026_chapter5.xlsx",
    url:
      "https://www.ons.gov.uk/file?uri=/economy/nationalaccounts/balanceofpayments/datasets/" +
      "5secondaryincomethepinkbook2016/thepinkbook2026/chapter5.xlsx",
    landing: "https://www.ons.gov.uk/economy/nationalaccounts/balanceofpayments/datasets/5secondaryincomethepinkbook2016",
    robots: "https://www.ons.gov.uk/robots.txt",
    binary: true
  },
  {
    key: "eurostat_bop_rem6_d752_uk",
    fileName: "eurostat_bop_rem6_d752_uk.json",
    url:
      "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/bop_rem6" +
      "?format=JSON&lang=EN&freq=A&currency=MIO_EUR&bop_item=D752&stk_flow=CRE&partner=UK",
    landing: "https://ec.europa.eu/eurostat/databrowser/view/bop_rem6/default/table",
    robots: "https://ec.europa.eu/robots.txt"
  }
];

// ONS resets the odd connection; three tries with a pause, then the attempt is recorded as failed.
async function getWithRetry(url, headers) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      return await fetch(url, { headers });
    } catch (err) {
      last = err;
      await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
    }
  }
  throw last;
}

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

// robots.txt rule as a pattern: "*" matches any run of characters, "$" anchors the end.
function ruleMatches(rule, target) {
  const body = rule.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${body}`).test(target);
}

async function robotsStatus(url, wanted) {
  const res = await getWithRetry(url, { "user-agent": USER_AGENT });
  if (res.status === 404) return "absent";
  if (!res.ok) return `unreadable_http_${res.status}`;
  const text = await res.text();
  // Read only the "User-agent: *" group; stop if any Disallow covers the wanted path.
  let inStar = false;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/#.*/, "").trim();
    const ua = /^user-agent:\s*(.*)$/i.exec(line);
    if (ua) {
      inStar = ua[1].trim() === "*";
      continue;
    }
    const dis = /^disallow:\s*(\S*)$/i.exec(line);
    if (inStar && dis && dis[1] && ruleMatches(dis[1], wanted)) return "disallowed";
  }
  return "allowed";
}

const manifest = existsSync(MANIFEST)
  ? JSON.parse(readFileSync(MANIFEST, "utf8"))
  : {
      dataset: "money_sent_abroad",
      note: "Read by scripts/build/build-money-sent-abroad.mjs into src/data/live/money-sent-abroad.json.",
      current: {},
      attempts: []
    };

mkdirSync(RAW, { recursive: true });

for (const src of SOURCES) {
  const attempt = { key: src.key, url: src.url, attempted_at: new Date().toISOString(), user_agent: USER_AGENT };
  const u = new URL(src.url);
  attempt.robots_status = await robotsStatus(src.robots, u.pathname + u.search);
  if (attempt.robots_status === "disallowed") {
    attempt.outcome = "skipped_robots";
    manifest.attempts.push(attempt);
    console.error(`${src.key}: robots.txt disallows ${src.path}; not fetched`);
    continue;
  }
  const res = await getWithRetry(src.url, src.binary ? { "user-agent": USER_AGENT } : { "user-agent": USER_AGENT, accept: "application/json" });
  attempt.http_status = res.status;
  if (!res.ok) {
    attempt.outcome = "failed";
    manifest.attempts.push(attempt);
    console.error(`${src.key}: HTTP ${res.status}`);
    continue;
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (!src.binary) JSON.parse(buf.toString("utf8"));
  const hash = sha256(buf);
  writeFileSync(path.join(RAW, src.fileName), buf);
  Object.assign(attempt, { outcome: "stored", blob_sha256: hash, bytes: buf.length, file_name: src.fileName });
  manifest.attempts.push(attempt);
  manifest.current[src.key] = {
    fileName: src.fileName,
    fileSha256: hash,
    sizeBytes: buf.length,
    sourceUrl: src.url,
    landingPage: src.landing,
    retrievedAt: attempt.attempted_at
  };
  console.log(`${src.key}: stored ${buf.length} bytes, sha256 ${hash.slice(0, 12)}`);
}

writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
