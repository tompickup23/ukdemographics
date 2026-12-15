/**
 * Build a per-constituency (PCON) dataset for UK Demographics from inputs
 * that already exist on this machine. One-shot: re-run only when the
 * underlying GE or crosswalk files change.
 *
 * Inputs (read from sibling repo paths):
 *   House of Commons Library (held outside git, found through data/model/INPUTS.json,
 *   id commons_ge2024_candidacies, fetched by scripts/fetch/fetch-ge2024-candidate-votes.mjs):
 *     candidacies.csv                        — every candidate's votes, the valid
 *                                              vote count and whether the
 *                                              candidate stood as an independent
 *   UK Elections (~/ukelections/):
 *     data/features/la-ge2024-shares.json   — pcon_ballots keyed by slug
 *                                              with party shares + total votes;
 *                                              its party labels are kept
 *     data/ons-pcon24-lad25-postcode-crosswalk.json
 *                                            — pcon24cd ↔ lad25cd rows with
 *                                              pcon_postcode_share
 *   UK Demographics (this repo):
 *     src/data/live/pip-pcon.json            — byPconCode {code, name, ...}
 *
 * Output:
 *   src/data/live/pcon-dataset.json
 *
 * Shape per row keyed by E14/W14/S14/N06 PCON code:
 *   {
 *     code, name, slug, country,
 *     ge2024: { results: [{party, share, votes}], totalVotes, winner,
 *               runnerUp, majorityPp },
 *
 * `results` has one entry per candidate, largest vote first. Each independent
 * candidate is a separate "Independent" entry (scripts/lib/pcon-results.mjs);
 * until 15 December 2026 they were added into one share.
 *     constituentLas: [{ladCode, postcodeShare}]
 *   }
 *
 * Name matching is fuzzy — we strip punctuation, lowercase, and compare.
 * Any unmatched PCONs are logged so they can be hand-mapped.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { parseCsv } from "../lib/csv-parser.mjs";
import { majorityFromShares } from "../lib/pcon-majority.mjs";
import { resultsFromCandidates } from "../lib/pcon-results.mjs";
import { heldPath, loadManifest } from "../model/lib/inputs.mjs";

const UKE = "/Users/tompickup/ukelections";
const OUT = "src/data/live/pcon-dataset.json";

const KEEP_DATE = process.argv.includes("--keep-generated-at");
const PREVIOUS = KEEP_DATE ? JSON.parse(readFileSync(OUT, "utf8")) : null;
const CORRECTIONS = [
  { date: "2026-12-10", change: "majorityPp computed from the unrounded shares and rounded once to one decimal place; it had been stored to two places and rounded again on the page, putting 32 displayed majorities 0.1 points off." },
  { date: "2026-12-15", change: "Results rebuilt from the House of Commons Library candidate votes, one entry per candidate, in the new field results (shares is gone). UK Elections' party shares, used since the dataset was first built, added every independent candidate into one \"Independent\" share, with 28 candidates of registered parties whose names contain \"Independent\". Thirteen seats showed a wrong winner, runner up or majority, two of them the wrong winning party (Birmingham Hall Green and Moseley, Bradford West); West Ham and Beckton's runner up showed as Independent for the Newham Independents Party; 121 seats' vote share bars change." },
];

// The Commons Library candidate file, by hash.
const COMMONS_ID = "commons_ge2024_candidacies";
const inputs = loadManifest();
const commonsInput = inputs.inputs.find((i) => i.id === COMMONS_ID);
if (!commonsInput) throw new Error(`INPUTS.json has no ${COMMONS_ID} input`);
const commonsBytes = readFileSync(heldPath(inputs, commonsInput));
const commonsSha = createHash("sha256").update(commonsBytes).digest("hex");
if (commonsSha !== commonsInput.sha256) throw new Error(`${commonsInput.path} does not match its INPUTS.json hash`);
const fetchRecord = JSON.parse(readFileSync(commonsInput.manifest, "utf8"));
if (fetchRecord.current?.fileSha256 !== commonsSha) throw new Error(`${commonsInput.manifest} records a different file`);
const candidatesByCode = new Map();
for (const row of parseCsv(commonsBytes.toString("utf8").replace(/^\uFEFF/, ""))) {
  const code = row["Constituency geographic code"];
  if (!candidatesByCode.has(code)) candidatesByCode.set(code, []);
  candidatesByCode.get(code).push(row);
}

const pconBallots = JSON.parse(
  readFileSync(`${UKE}/data/features/la-ge2024-shares.json`, "utf8"),
).pcon_ballots;
const crosswalk = JSON.parse(
  readFileSync(`${UKE}/data/ons-pcon24-lad25-postcode-crosswalk.json`, "utf8"),
).rows;
const pipByCode = JSON.parse(
  readFileSync("src/data/live/pip-pcon.json", "utf8"),
).byPconCode;

// Build a slug → code lookup from PIP. PIP uses E14XXXXXXX codes (English),
// S14/W14/N06 for Scotland/Wales/Northern Ireland.
function slugify(name) {
  // Accents are folded to their base letter first, so "Ynys Môn" gives
  // "ynys-mon", the slug UK Elections uses. Without this the ô became a hyphen,
  // the seat matched nothing and it was left out (found 27 November 2026).
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[''.,]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const slugToCode = {};
const codeToName = {};
for (const [code, row] of Object.entries(pipByCode)) {
  const sl = slugify(row.name);
  slugToCode[sl] = code;
  codeToName[code] = row.name;
}

// LA postcode shares grouped by PCON.
const lasByPcon = {};
for (const r of crosswalk) {
  (lasByPcon[r.pcon24cd] = lasByPcon[r.pcon24cd] ?? []).push({
    ladCode: r.lad25cd,
    postcodeShare: r.pcon_postcode_share,
  });
}

// Sort constituent LAs by postcode share desc.
for (const list of Object.values(lasByPcon)) {
  list.sort((a, b) => b.postcodeShare - a.postcodeShare);
}

const out = {};
const unmatched = [];
for (const [ballotKey, ballot] of Object.entries(pconBallots)) {
  // Key format: "parl.<slug>.2024-07-04"
  const m = ballotKey.match(/^parl\.(.+)\.2024-07-04$/);
  if (!m) continue;
  const slug = m[1];
  const code = slugToCode[slug];
  if (!code) {
    unmatched.push(slug);
    continue;
  }

  const candidates = candidatesByCode.get(code);
  if (!candidates) throw new Error(`${slug} (${code}): no candidates in the Commons file`);
  const valid = Number(candidates[0]["Election valid vote count"]);
  if (valid !== ballot.total_votes) throw new Error(`${slug}: Commons valid vote ${valid}, UK Elections total ${ballot.total_votes}`);
  const results = resultsFromCandidates(candidates, ballot.shares ?? {}, slug);
  // Winner, runner up and majority from the candidates, not from party totals.
  const { party: winnerParty = null, share: winnerShare = 0 } = results[0] ?? {};
  const { party: runnerParty = null, share: runnerShare = 0 } = results[1] ?? {};
  const majorityPp = winnerShare && runnerShare ? majorityFromShares(winnerShare, runnerShare) : null;
  const declared = Number(candidates.find((r) => r["Candidate result position"] === "1")["Majority"]);
  if (results[0].votes - results[1].votes !== declared) throw new Error(`${slug}: majority ${results[0].votes - results[1].votes} votes, the Commons file says ${declared}`);

  out[code] = {
    code,
    name: codeToName[code],
    slug,
    country: code.startsWith("E14")
      ? "England"
      : code.startsWith("W") ? "Wales" : code.startsWith("S") ? "Scotland" : code.startsWith("N") ? "Northern Ireland" : "UK",
    ge2024: {
      results,
      totalVotes: ballot.total_votes ?? null,
      winner: winnerParty,
      winnerSharePct: +((winnerShare ?? 0) * 100).toFixed(2),
      runnerUp: runnerParty,
      runnerUpSharePct: +((runnerShare ?? 0) * 100).toFixed(2),
      majorityPp,
    },
    constituentLas: lasByPcon[code] ?? [],
  };
}

const result = {
  source: "Composite: GE 2024 candidate votes from the House of Commons Library (UK Parliament election results, general election 2024 candidacies.csv), party labels from UK Elections, PCON↔LAD24/LAD25 crosswalk from ONS, PCON names from DWP Stat-Xplore (via PIP)",
  // --keep-generated-at: a correction that rereads the same inputs keeps the
  // date the rows were taken (pages and CSVs print it) and records itself in
  // `corrections` instead. Used for the majority rounding fix of 10 December 2026.
  generatedAt: KEEP_DATE ? PREVIOUS.generatedAt : new Date().toISOString(),
  ...(KEEP_DATE ? { corrections: [...(PREVIOUS.corrections ?? []), ...CORRECTIONS.filter((c) => !(PREVIOUS.corrections ?? []).some((p) => p.date === c.date))] } : {}),
  constituencyCount: Object.keys(out).length,
  unmatchedSlugs: unmatched,
  pcons: out,
};

writeFileSync(OUT, JSON.stringify(result, null, 2) + "\n");
console.log(
  `Wrote ${Object.keys(out).length} constituencies (${unmatched.length} slug→code unmatched) → ${OUT}`,
);
if (unmatched.length > 0) {
  console.log("First unmatched:", unmatched.slice(0, 10).join(", "));
}
