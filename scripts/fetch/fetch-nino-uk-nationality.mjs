/**
 * Fetch DWP NINo registrations for the UK by nationality, with no geography, from
 * Stat-Xplore: each calendar year (to the last whole one) and each year ending in the last
 * quarter's month (this year and last) is one recode item, so DWP returns each
 * nationality's count for the period as one cell, altered once by its random error.
 *
 * Written and first run on 24 December 2026. scripts/transform/transform_nino_uk_nationality.py
 * reads its output into src/data/live/nino-uk-by-nationality.json, which every UK figure
 * by nationality on the site reads. It is not in any workflow.
 *
 *   node scripts/fetch/fetch-nino-uk-nationality.mjs --to 2026 --last-quarter 202603 [--from 2002] [--dry-run]
 *
 * Needs STATXPLORE_API_KEY in the environment (named, never printed). --dry-run prints the
 * request body and needs no key. The body is recorded in the manifest so the query can be
 * repeated; the key is sent only as a request header and never written anywhere.
 *
 * Writes data/raw/supplementary/nino-totals/nino-uk-nationality-by-period-<from>-<last quarter>.json
 * (gitignored) and appends every attempt to data/raw/manifests/dwp_nino_totals.json.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { USER_AGENT, loadManifest, robotsStatus, safeTarget, sha256, writeManifest } from "../lib/retrieval-log.mjs";
import { FIRST_YEAR, STATXPLORE_TABLE_URL, calendarYearGroups, requireStatXploreKey, yearEndingGroup } from "../lib/statxplore-nino-totals.mjs";
import { ukByNationalityByPeriodBody } from "../lib/statxplore-nino-nationality.mjs";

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
const lastWholeYear = lastQuarter.endsWith("12") ? toYear : toYear - 1;
const prevYearEnd = `${Number(lastQuarter.slice(0, 4)) - 1}${lastQuarter.slice(4)}`;
const periods = [...calendarYearGroups(fromYear, lastWholeYear), yearEndingGroup(prevYearEnd), yearEndingGroup(lastQuarter)];
const fileName = `nino-uk-nationality-by-period-${fromYear}-${lastQuarter}.json`;
const body = ukByNationalityByPeriodBody(periods);

if (dryRun) {
  console.log(`${fileName}: ${periods.length} periods by every nationality`);
  console.log(JSON.stringify(body, null, 2));
  process.exit(0);
}

const KEY = requireStatXploreKey();
const rawDir = path.resolve("data/raw/supplementary/nino-totals");
const manifestPath = path.resolve("data/raw/manifests/dwp_nino_totals.json");
const manifest = loadManifest(manifestPath);
const META = {
  dataset: manifest.dataset ?? "dwp_nino_totals",
  publisher: manifest.publisher ?? "Department for Work and Pensions",
  source: manifest.source ?? "Stat-Xplore, National Insurance Number registrations to adult overseas nationals (database str:database:Ninos)",
  cadence: manifest.cadence ?? "quarterly",
  landing: manifest.landing ?? "https://stat-xplore.dwp.gov.uk/",
  note: manifest.note ?? ""
};

const u = new URL(STATXPLORE_TABLE_URL);
const robots = await robotsStatus(u.origin, u.pathname);
const attempts = manifest.attempts ?? [];
const target = safeTarget(rawDir, fileName);
const attempt = {
  url: STATXPLORE_TABLE_URL,
  attempted_at: new Date().toISOString(),
  outcome: null,
  http_status: null,
  robots_status: robots,
  blob_sha256: null,
  bytes: null,
  user_agent: USER_AGENT,
  file_name: fileName,
  request_method: "POST",
  request_body: body
};
if (robots !== "allowed" && robots !== "absent") {
  attempt.outcome = "robots_disallowed";
  console.error(`robots.txt on ${u.origin} gives "${robots}" for ${u.pathname}; not requesting it`);
} else {
  try {
    const res = await fetch(STATXPLORE_TABLE_URL, {
      method: "POST",
      headers: { APIKey: KEY, "content-type": "application/json", accept: "application/json", "user-agent": USER_AGENT },
      body: JSON.stringify(body)
    });
    attempt.http_status = res.status;
    if (!res.ok) attempt.outcome = `http_${res.status}`;
    else {
      const bytes = Buffer.from(await res.arrayBuffer());
      attempt.blob_sha256 = sha256(bytes);
      attempt.bytes = bytes.length;
      mkdirSync(rawDir, { recursive: true });
      if (existsSync(target) && sha256(readFileSync(target)) === attempt.blob_sha256) attempt.outcome = "unchanged";
      else {
        writeFileSync(target, bytes);
        attempt.outcome = "stored";
      }
    }
  } catch (err) {
    attempt.outcome = `network_error_${err.cause?.code ?? err.name}`;
  }
}
attempts.push(attempt);
console.log(`${attempt.outcome} ${fileName} ${attempt.blob_sha256 ?? ""}`);
writeManifest(manifestPath, META, attempts);
if (!["stored", "unchanged"].includes(attempt.outcome)) process.exit(1);
