/**
 * Fetch the OBR "Fiscal risks and sustainability, July 2026" charts and tables workbook for
 * the annexes, which holds the tax and spending by age profiles (sheets CC.1 to CC.3) that the
 * fiscal ledger engine reads (src/lib/fiscal-ledger/, docs/model/fiscal-ledger-inputs-2026-12.md).
 *
 * New on 2 Dec 2026, on the pattern of scripts/fetch/fetch-ons-mye.mjs.
 *
 *   node scripts/fetch/fetch-obr-frs-annexes.mjs [--dry-run]
 *
 * robots.txt: obr.uk disallows /dlm_uploads/ for every agent. The download link on the landing
 * page is an obr.uk/download/ path, which answers with a redirect. The script reads robots.txt on
 * every host it touches, follows redirects by hand, and stops before requesting any path a
 * robots.txt disallows, so it never reaches /dlm_uploads/ whatever the redirect says. On
 * 2 Dec 2026 the redirect went to assets.publishing.service.gov.uk, which serves no robots.txt
 * (HTTP 404).
 *
 * The workbook is not committed (data/raw/obr_frs/ is gitignored); the manifest at
 * data/raw/manifests/obr_frs_annexes.json carries its sha256, and every committed extract
 * names that hash.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const LANDING = "https://obr.uk/frs/fiscal-risks-and-sustainability-july-2026/";
const DOWNLOAD_SLUG = "july-2026-fiscal-risks-and-sustainability-charts-and-tables-annexes";
const USER_AGENT = "ukdemographics-data-fetch";
const FILE_NAME = "obr_frs_july2026_annexes.xlsx";
const MAX_REDIRECTS = 5;

const dryRun = process.argv.includes("--dry-run");
const rawDir = path.resolve("data/raw/obr_frs");
const manifestPath = path.resolve("data/raw/manifests/obr_frs_annexes.json");

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const robotsCache = new Map();

/** Disallow prefixes for user-agent * on one origin; null when the host serves no robots.txt. */
async function robotsRules(origin) {
  if (robotsCache.has(origin)) return robotsCache.get(origin);
  const res = await fetch(`${origin}/robots.txt`, { headers: { "user-agent": USER_AGENT }, redirect: "manual" });
  let rules;
  if (res.status === 404) rules = { status: "absent", disallow: [] };
  else if (!res.ok) rules = { status: `unreadable_http_${res.status}`, disallow: null };
  else {
    const disallow = [];
    let applies = false;
    for (const raw of (await res.text()).split("\n")) {
      const line = raw.replace(/#.*/, "").trim();
      const [key, ...rest] = line.split(":");
      const value = rest.join(":").trim();
      if (/^user-agent$/i.test(key)) applies = value === "*" || value.toLowerCase() === USER_AGENT;
      else if (applies && /^disallow$/i.test(key) && value) disallow.push(value);
    }
    rules = { status: "read", disallow };
  }
  robotsCache.set(origin, rules);
  return rules;
}

async function allowed(url) {
  const u = new URL(url);
  const rules = await robotsRules(u.origin);
  if (rules.disallow === null) return { ok: false, status: rules.status };
  const hit = rules.disallow.find((p) => u.pathname.startsWith(p));
  return hit ? { ok: false, status: `disallowed_${hit}` } : { ok: true, status: rules.status === "absent" ? "absent" : "allowed" };
}

const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : { attempts: [] };
const attempts = previous.attempts ?? [];

const landingCheck = await allowed(LANDING);
if (!landingCheck.ok) stop(LANDING, `robots ${landingCheck.status}`, landingCheck.status);
const html = await (await fetch(LANDING, { headers: { "user-agent": USER_AGENT } })).text();
const link = [...html.matchAll(/href="(https:\/\/obr\.uk\/download\/[^"?]+)/g)]
  .map((m) => m[1])
  .find((h) => h.includes(DOWNLOAD_SLUG));
if (!link) stop(LANDING, "annexes workbook link not found on the landing page", null);

// Follow redirects by hand so every hop is checked against its own host's robots.txt.
let url = link;
const hops = [];
let res;
for (let i = 0; i <= MAX_REDIRECTS; i += 1) {
  const check = await allowed(url);
  hops.push({ url, robots_status: check.status });
  if (!check.ok) stop(url, `robots ${check.status}; not requested`, check.status, hops);
  if (dryRun && i === 0) {
    res = await fetch(url, { method: "HEAD", headers: { "user-agent": USER_AGENT }, redirect: "manual" });
  } else {
    res = await fetch(url, { headers: { "user-agent": USER_AGENT }, redirect: "manual" });
  }
  if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
    url = new URL(res.headers.get("location"), url).toString();
    continue;
  }
  break;
}
if (dryRun) {
  console.log(`would fetch ${url} (hops: ${hops.map((h) => `${h.url} [${h.robots_status}]`).join(" -> ")})`);
  process.exit(0);
}

const attempt = {
  url: link,
  final_url: url,
  hops,
  attempted_at: new Date().toISOString(),
  outcome: res.ok ? "stored" : `http_${res.status}`,
  http_status: res.status,
  robots_status: hops.map((h) => h.robots_status).join(" -> "),
  etag: res.headers.get("etag"),
  last_modified: res.headers.get("last-modified"),
  user_agent: USER_AGENT,
  file_name: FILE_NAME
};
if (res.ok) {
  const bytes = Buffer.from(await res.arrayBuffer());
  attempt.blob_sha256 = sha256(bytes);
  attempt.bytes = bytes.length;
  mkdirSync(rawDir, { recursive: true });
  const target = path.join(rawDir, FILE_NAME);
  if (existsSync(target) && sha256(readFileSync(target)) === attempt.blob_sha256) attempt.outcome = "unchanged";
  else writeFileSync(target, bytes);
}
attempts.push(attempt);
writeManifest();
console.log(`${attempt.outcome} ${FILE_NAME} ${attempt.blob_sha256 ?? ""} (${attempt.bytes ?? 0} bytes)`);

function stop(where, reason, robotsStatus, hopList = []) {
  attempts.push({ url: where, attempted_at: new Date().toISOString(), outcome: "stopped", reason, robots_status: robotsStatus, hops: hopList, user_agent: USER_AGENT });
  if (!dryRun) writeManifest();
  console.error(`Stopped: ${reason}`);
  process.exit(1);
}

function writeManifest() {
  const latest = [...attempts].reverse().find((a) => a.blob_sha256);
  const manifest = {
    dataset: "obr_frs_annexes",
    publisher: "Office for Budget Responsibility",
    title: "Fiscal risks and sustainability, July 2026: charts and tables, Annexes",
    cadence: "annual",
    landing: LANDING,
    note: "Workbook not committed. Sheets CC.1 to CC.3 hold the tax and spending by age profiles; what they include is set out from the workbook's own notes in docs/model/fiscal-ledger-inputs-2026-12.md.",
    current: latest
      ? { fileName: latest.file_name, fileSha256: latest.blob_sha256, sizeBytes: latest.bytes, sourceUrl: latest.url, servedFrom: latest.final_url }
      : null,
    attempts
  };
  mkdirSync(path.dirname(manifestPath), { recursive: true });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  if (statSync(manifestPath).size > 200_000) console.warn("obr_frs_annexes manifest is over 200 KB; prune old attempts");
}
