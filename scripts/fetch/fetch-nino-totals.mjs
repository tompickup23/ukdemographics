/**
 * Fetch DWP NINo registration totals with no nationality split: every geography row by
 * quarter, and the UK by quarter, from Stat-Xplore.
 *
 * Written on 3 December 2026 and first run on 23 December 2026. It is the extract the
 * audit's option 2 needs (Reports repo, Website_Audits/ukd_nino_live_check_2026-12-02.md,
 * section 6): the site's totals had been sums of nationality cells that DWP perturbs, and
 * fell short of DWP's own. scripts/transform/transform_nino_totals.py reads its output
 * into src/data/live/nino-totals.json, which every NINo total on the site now reads.
 * It is not in any workflow.
 *
 *   node scripts/fetch/fetch-nino-totals.mjs --to 2026 --last-quarter 202603 [--from 2002] [--dry-run]
 *
 * Four requests: geography by quarter, UK by quarter, and, the ones the site reads,
 * geography and UK by period, where each calendar year (to the last whole one) and each
 * year ending in the last quarter's month (this year and last) is one recode item, so
 * DWP returns it as one cell, perturbed once.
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
  calendarYearGroups,
  cellCount,
  councilByPeriodBody,
  councilByQuarterBody,
  requireStatXploreKey,
  ukByPeriodBody,
  ukByQuarterBody,
  yearEndingGroup
} from "../lib/statxplore-nino-totals.mjs";

const args = process.argv.slice(2);
const argValue = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const dryRun = args.includes("--dry-run");
const fromYear = Number(argValue("--from") ?? FIRST_YEAR);
const toYear = Number(argValue("--to") ?? 2025);
const lastQuarter = argValue("--last-quarter") ?? `${toYear}12`;
if (!lastQuarter.startsWith(String(toYear))) {
  console.error(`--last-quarter ${lastQuarter} is not in --to ${toYear}`);
  process.exit(2);
}

// Whole calendar years only: a year is in the list when its December quarter is.
const lastWholeYear = lastQuarter.endsWith("12") ? toYear : toYear - 1;
const prevYearEnd = `${Number(lastQuarter.slice(0, 4)) - 1}${lastQuarter.slice(4)}`;
const periods = [...calendarYearGroups(fromYear, lastWholeYear), yearEndingGroup(prevYearEnd), yearEndingGroup(lastQuarter)];
const tag = `${fromYear}-${lastQuarter}`;

const requests = [
  { fileName: `nino-geography-by-quarter-${tag}.json`, body: councilByQuarterBody(fromYear, toYear, lastQuarter) },
  { fileName: `nino-uk-by-quarter-${tag}.json`, body: ukByQuarterBody(fromYear, toYear, lastQuarter) },
  { fileName: `nino-geography-by-period-${tag}.json`, body: councilByPeriodBody(periods) },
  { fileName: `nino-uk-by-period-${tag}.json`, body: ukByPeriodBody(periods) }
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
    "Corroborate the UK and largest council rows against DWP's bulletins (section 1 for the UK, section 7 for regions and the top ten councils) before any published figure changes."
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
