/**
 * Fetch DWP NINo registration totals with no nationality split: every geography row by
 * quarter, and the UK by quarter, from Stat-Xplore.
 *
 * New on 3 December 2026 and not yet run. It is the extract the audit's option 2 needs
 * (Reports repo, Website_Audits/ukd_nino_live_check_2026-12-02.md, section 6): the site's
 * totals are sums of nationality cells that DWP perturbs, and fall short of DWP's own.
 * Nothing reads its output yet; the transforms that would (transform_nino.py and
 * transform_nino_historical.py) are unchanged. It is not in any workflow.
 *
 *   node scripts/fetch/fetch-nino-totals.mjs [--from 2002] [--to 2025] [--dry-run]
 *
 * Needs STATXPLORE_API_KEY in the environment (named, never printed). --dry-run prints the
 * request bodies and cell counts and needs no key. Each body is recorded in the manifest
 * so the query can be repeated; the key is sent only as a request header and never
 * written anywhere.
 *
 * Writes data/raw/supplementary/nino-totals/<name>.json (gitignored, like the other
 * Stat-Xplore cubes) and appends every attempt to data/raw/manifests/dwp_nino_totals.json
 * in the field names scripts/lib/retrieval-log.mjs uses.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { USER_AGENT, loadManifest, robotsStatus, safeTarget, sha256, writeManifest } from "../lib/retrieval-log.mjs";
import {
  FIRST_YEAR,
  STATXPLORE_TABLE_URL,
  cellCount,
  councilByQuarterBody,
  requireStatXploreKey,
  ukByQuarterBody
} from "../lib/statxplore-nino-totals.mjs";

const args = process.argv.slice(2);
const argValue = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const dryRun = args.includes("--dry-run");
const fromYear = Number(argValue("--from") ?? FIRST_YEAR);
const toYear = Number(argValue("--to") ?? 2025);

const requests = [
  { fileName: `nino-geography-by-quarter-${fromYear}-${toYear}.json`, body: councilByQuarterBody(fromYear, toYear) },
  { fileName: `nino-uk-by-quarter-${fromYear}-${toYear}.json`, body: ukByQuarterBody(fromYear, toYear) }
];

if (dryRun) {
  for (const r of requests) {
    console.log(`${r.fileName}: about ${cellCount(r.body)} cells`);
    console.log(JSON.stringify(r.body, null, 2));
  }
  process.exit(0);
}

const KEY = requireStatXploreKey();

const rawDir = path.resolve("data/raw/supplementary/nino-totals");
const manifestPath = path.resolve("data/raw/manifests/dwp_nino_totals.json");
const META = {
  dataset: "dwp_nino_totals",
  publisher: "Department for Work and Pensions",
  source: "Stat-Xplore, National Insurance Number registrations to adult overseas nationals (database str:database:Ninos)",
  cadence: "quarterly",
  landing: "https://stat-xplore.dwp.gov.uk/",
  note:
    "Geography by quarter and UK by quarter, with no nationality dimension, so each total is one perturbed cell. " +
    "Corroborate the UK and largest council rows against DWP's bulletin National Insurance numbers allocated to adult overseas nationals to December 2025 (sections 1 and 7) before any published figure changes."
};

const u = new URL(STATXPLORE_TABLE_URL);
const robots = await robotsStatus(u.origin, u.pathname);
const attempts = loadManifest(manifestPath).attempts ?? [];

for (const r of requests) {
  const target = safeTarget(rawDir, r.fileName);
  const attempt = {
    url: STATXPLORE_TABLE_URL,
    attempted_at: new Date().toISOString(),
    outcome: null,
    http_status: null,
    robots_status: robots,
    blob_sha256: null,
    bytes: null,
    user_agent: USER_AGENT,
    file_name: r.fileName,
    request_method: "POST",
    request_body: r.body
  };
  if (robots !== "allowed" && robots !== "absent") {
    attempt.outcome = "robots_disallowed";
    attempts.push(attempt);
    console.error(`robots.txt on ${u.origin} gives "${robots}" for ${u.pathname}; not requesting it`);
    break;
  }
  try {
    const res = await fetch(STATXPLORE_TABLE_URL, {
      method: "POST",
      headers: { APIKey: KEY, "content-type": "application/json", accept: "application/json", "user-agent": USER_AGENT },
      body: JSON.stringify(r.body)
    });
    attempt.http_status = res.status;
    if (!res.ok) {
      attempt.outcome = `http_${res.status}`;
    } else {
      const bytes = Buffer.from(await res.arrayBuffer());
      attempt.blob_sha256 = sha256(bytes);
      attempt.bytes = bytes.length;
      mkdirSync(rawDir, { recursive: true });
      if (existsSync(target) && sha256(readFileSync(target)) === attempt.blob_sha256) {
        attempt.outcome = "unchanged";
      } else {
        writeFileSync(target, bytes);
        attempt.outcome = "stored";
      }
    }
  } catch (err) {
    attempt.outcome = `network_error_${err.cause?.code ?? err.name}`;
  }
  attempts.push(attempt);
  console.log(`${attempt.outcome} ${r.fileName} ${attempt.blob_sha256 ?? ""}`);
  // One request a second, to be polite to the service.
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

writeManifest(manifestPath, META, attempts);
