/**
 * Build Northern Ireland's 18 Westminster constituencies (2024 boundaries) for UK
 * Demographics: src/data/live/ni-pcon-dataset.json.
 *
 *   node scripts/build/build-ni-pcon-dataset.mjs
 *
 * New on 23 December 2026. Great Britain's 632 seats are built by
 * scripts/build/build-pcon-dataset.mjs into pcon-dataset.json, which takes its seat codes
 * from DWP's PIP list; DWP's Stat-Xplore covers Great Britain only (in Northern Ireland
 * PIP is run by the Department for Communities), so the 18 matched nothing there. They
 * are kept in a file of their own so that each nation's figures stay in their own
 * categories: no NISRA figure is added to an ONS one, and the 632 pages, their CSVs and
 * their sitemap dates do not move.
 *
 * Inputs, each checked by sha256 where the repo holds a record:
 *   House of Commons Library candidacies.csv (INPUTS.json id commons_ge2024_candidacies):
 *     every candidate's votes in each seat, codes N05000001 to N05000018, party names
 *     as printed ("Main party name").
 *   UK Elections (~/ukelections/data/features/la-ge2024-shares.json): party shares and
 *     total valid votes for each seat, used only as a second source for the votes.
 *   UK Elections (~/ukelections/data/ons-pcon24-lad25-postcode-crosswalk.json): ONS
 *     Postcode Directory live postcodes counted by Westminster constituency 2024 and
 *     local authority district 2025, the same lookup the 632 seats use.
 *   NISRA data portal tables MYE01T023, MYE01T019 and MYE01T021 (INPUTS.json ids
 *     nisra_mye_pc2024_*, fetched by scripts/fetch/fetch-nisra-pc2024-estimates.mjs):
 *     mid-2024 population by single year of age and sex, median age, and totals.
 *
 * Every figure written carries the cell it was read from (`locators`), and the build
 * refuses to write unless: each seat's candidate votes sum to the valid vote count; the
 * winner's lead in votes equals the Commons file's majority; UK Elections' shares and
 * total agree with the Commons votes; the single years of age sum to NISRA's all-ages
 * figure for each seat and sex; that figure equals table MYE01T021's unrounded total; and
 * the 18 seats sum to NISRA's Northern Ireland figure, for every year 2021 to 2024.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { parseCsv } from "../lib/csv-parser.mjs";
import { majorityFromShares } from "../lib/pcon-majority.mjs";
import { resultsFromCommonsNames } from "../lib/pcon-results.mjs";
import { slugifyConstituency } from "../lib/pcon-slug.mjs";
import { heldPath, loadManifest } from "../model/lib/inputs.mjs";
import { cellIndex, readJsonStat } from "../lib/json-stat.mjs";

const UKE = "/Users/tompickup/ukelections";
const OUT = "src/data/live/ni-pcon-dataset.json";
const NI = "N92000002";
const YEAR = "2024";
const REFERENCE_DATE = "2024-06-30";
// NISRA's publication page lists the 2025 edition, "Date published: 17 December 2026", as
// workbooks only (nisra.gov.uk disallows *.xlsx in robots.txt); the portal tables still end
// at 2024. Set to null when the portal tables hold the edition, or a reader for the
// workbooks is written (scripts/fetch/adopt-nisra-pc-workbooks.mjs).
const NEWER_EDITION = {
  year: 2025,
  published: "2026-12-17",
  landing: "https://www.nisra.gov.uk/publications/2025-mid-year-population-estimates-small-geographical-areas-within-northern-ireland",
  read: "2026-12-23",
};

const inputs = loadManifest();
function held(id) {
  const input = inputs.inputs.find((i) => i.id === id);
  if (!input) throw new Error(`INPUTS.json has no ${id} input`);
  const bytes = readFileSync(heldPath(inputs, input));
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== input.sha256) throw new Error(`${input.path} does not match its INPUTS.json hash`);
  const record = JSON.parse(readFileSync(input.manifest, "utf8"));
  if (record.current?.fileSha256 !== sha) throw new Error(`${input.manifest} records a different file`);
  return { input, bytes, sha };
}
const fileSha = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

// --- 2024 general election: House of Commons Library candidate votes ---------------
const commons = held("commons_ge2024_candidacies");
const rowsByCode = new Map();
for (const row of parseCsv(commons.bytes.toString("utf8").replace(/^\uFEFF/, ""))) {
  const code = row["Constituency geographic code"];
  if (!code.startsWith("N05")) continue;
  if (!rowsByCode.has(code)) rowsByCode.set(code, []);
  rowsByCode.get(code).push(row);
}
if (rowsByCode.size !== 18) throw new Error(`Commons file has ${rowsByCode.size} Northern Ireland seats, expected 18`);

const UKE_SHARES = `${UKE}/data/features/la-ge2024-shares.json`;
const UKE_CROSSWALK = `${UKE}/data/ons-pcon24-lad25-postcode-crosswalk.json`;
const ballots = JSON.parse(readFileSync(UKE_SHARES, "utf8")).pcon_ballots;
const crosswalkFile = JSON.parse(readFileSync(UKE_CROSSWALK, "utf8"));

const lasByPcon = new Map();
for (const r of crosswalkFile.rows) {
  if (!r.pcon24cd.startsWith("N05")) continue;
  if (!r.lad25cd.startsWith("N09")) throw new Error(`${r.pcon24cd}: council ${r.lad25cd} is not a Northern Ireland district`);
  if (!lasByPcon.has(r.pcon24cd)) lasByPcon.set(r.pcon24cd, []);
  lasByPcon.get(r.pcon24cd).push({ ladCode: r.lad25cd, postcodeShare: r.pcon_postcode_share, postcodeCount: r.postcode_count });
}
for (const list of lasByPcon.values()) list.sort((a, b) => b.postcodeShare - a.postcodeShare);

// --- NISRA mid-year estimates for the 2024 constituencies ---------------------------
const single = held("nisra_mye_pc2024_single_year");
const median = held("nisra_mye_pc2024_median_age");
const totals = held("nisra_mye_pc2024_totals");
const t023 = readJsonStat(single.bytes);
const t019 = readJsonStat(median.bytes);
const t021 = readJsonStat(totals.bytes);
for (const t of [t023, t019, t021]) {
  if (!/published on 11th December 2025/.test(t.note)) throw new Error(`${t.matrix}: the note no longer gives the 11 December 2025 release; read the new edition before building`);
  if (NEWER_EDITION && t.categories("TLIST(A1)").includes(String(NEWER_EDITION.year))) throw new Error(`${t.matrix} now holds ${NEWER_EDITION.year}: build that edition and set NEWER_EDITION to null`);
}
const AA = "AA2024";
const YEARS = t023.categories("TLIST(A1)");
const AGES = t023.categories("Age").filter((a) => a !== "All");
if (AGES.length !== 91 || AGES[90] !== "90+") throw new Error(`MYE01T023: expected ages 0 to 89 and 90+, got ${AGES.length}`);

function cell(table, coords) {
  const index = cellIndex(table, coords);
  const value = table.values[index];
  if (value == null) throw new Error(`${table.matrix} ${JSON.stringify(coords)}: no value`);
  return { value, locator: { table: table.matrix, index, ...coords } };
}
const popCell = (area, year, age, sex) => cell(t023, { STATISTIC: "MYE", "TLIST(A1)": year, [AA]: area, Age: age, Sex: sex });

// Checks every year, so a change upstream anywhere in the table stops the build.
const areas = t023.categories(AA);
for (const year of YEARS) {
  let seatSum = 0;
  for (const area of areas) {
    for (const sex of ["1", "2", "All"]) {
      const all = popCell(area, year, "All", sex).value;
      const byAge = AGES.reduce((s, a) => s + popCell(area, year, a, sex).value, 0);
      if (byAge !== all) throw new Error(`MYE01T023 ${area} ${year} sex ${sex}: ages sum to ${byAge}, all ages is ${all}`);
    }
    const all = popCell(area, year, "All", "All").value;
    const f = popCell(area, year, "All", "1").value, m = popCell(area, year, "All", "2").value;
    if (f + m !== all) throw new Error(`MYE01T023 ${area} ${year}: females ${f} and males ${m} do not sum to ${all}`);
    const unrounded = cell(t021, { STATISTIC: "PopTot", "TLIST(A1)": year, [AA]: area, rounded_unrounded: "Unrounded" }).value;
    if (unrounded !== all) throw new Error(`${area} ${year}: MYE01T021 unrounded ${unrounded}, MYE01T023 ${all}`);
    if (area !== NI) seatSum += all;
  }
  const niAll = popCell(NI, year, "All", "All").value;
  if (seatSum !== niAll) throw new Error(`${year}: the 18 seats sum to ${seatSum}, NISRA's Northern Ireland figure is ${niAll}`);
}

const BANDS = { "0-17": [0, 17], "18-64": [18, 64], "65+": [65, 90] };
function populationFor(area) {
  const total = popCell(area, YEAR, "All", "All");
  const females = popCell(area, YEAR, "All", "1");
  const males = popCell(area, YEAR, "All", "2");
  const med = cell(t019, { STATISTIC: "MedAge", "TLIST(A1)": YEAR, [AA]: area, Sex: "All" });
  const rounded = cell(t021, { STATISTIC: "PopTot", "TLIST(A1)": YEAR, [AA]: area, rounded_unrounded: "Rounded" });
  const bands = {};
  for (const [key, [lo, hi]] of Object.entries(BANDS)) {
    bands[key] = AGES.slice(lo, hi + 1).reduce((s, a) => s + popCell(area, YEAR, a, "All").value, 0);
  }
  return {
    year: Number(YEAR),
    referenceDate: REFERENCE_DATE,
    population: total.value,
    populationRounded: rounded.value,
    females: females.value,
    males: males.value,
    medianAge: med.value,
    bands,
    locators: {
      population: total.locator,
      populationRounded: rounded.locator,
      females: females.locator,
      males: males.locator,
      medianAge: med.locator,
      bands: `${t023.matrix}: sum of the single years of age in each band, ${AA} ${area}, year ${YEAR}, Sex All`,
    },
  };
}

// --- One row per seat ----------------------------------------------------------------
const out = {};
for (const [code, rows] of [...rowsByCode].sort(([a], [b]) => a.localeCompare(b))) {
  const name = rows[0]["Constituency name"];
  const slug = slugifyConstituency(name);
  const ballot = ballots[`parl.${slug}.2024-07-04`];
  if (!ballot) throw new Error(`${name}: UK Elections has no ballot parl.${slug}.2024-07-04`);
  const valid = Number(rows[0]["Election valid vote count"]);
  if (valid !== ballot.total_votes) throw new Error(`${slug}: Commons valid vote ${valid}, UK Elections total ${ballot.total_votes}`);
  const results = resultsFromCommonsNames(rows, ballot.shares ?? {}, slug);
  const winnerRow = rows.find((r) => r["Candidate result position"] === "1");
  const declared = Number(winnerRow["Majority"]);
  if (results[0].votes - results[1].votes !== declared) throw new Error(`${slug}: majority ${results[0].votes - results[1].votes} votes, the Commons file says ${declared}`);
  if (!areas.includes(code)) throw new Error(`${code} ${name}: not in NISRA's Assembly Area (2024) list`);
  const nisraName = t023.label(AA, code);
  if (nisraName !== name) throw new Error(`${code}: Commons calls it ${name}, NISRA ${nisraName}`);
  const constituentLas = lasByPcon.get(code);
  if (!constituentLas?.length) throw new Error(`${code}: no councils in the postcode lookup`);

  out[code] = {
    code,
    name,
    slug,
    country: "Northern Ireland",
    ge2024: {
      results,
      totalVotes: valid,
      electorate: Number(rows[0]["Electorate"]),
      resultSummary: rows[0]["Election result summary"],
      winner: results[0].party,
      winnerSharePct: +(results[0].share * 100).toFixed(2),
      runnerUp: results[1].party,
      runnerUpSharePct: +(results[1].share * 100).toFixed(2),
      majorityPp: majorityFromShares(results[0].share, results[1].share),
      majorityVotes: declared,
      // The winner's UK Parliament member id, so the page can tell whether the sitting MP is the person elected in 2024.
      winnerMemberId: Number(winnerRow["Candidate MNIS ID"]) || null,
    },
    constituentLas,
    population: populationFor(code),
  };
}
if (Object.keys(out).length !== 18) throw new Error(`built ${Object.keys(out).length} seats, expected 18`);

const result = {
  sources: {
    election: {
      publisher: "House of Commons Library",
      title: "UK Parliament election results: general election of 4 July 2024, candidacies",
      url: commons.input.sourceUrl,
      sha256: commons.sha,
      secondSource: { publisher: "UK Elections (ukelections.co.uk)", file: "data/features/la-ge2024-shares.json", sha256: fileSha(UKE_SHARES) },
    },
    population: {
      publisher: "Northern Ireland Statistics and Research Agency (NISRA)",
      title: "2024 Mid-Year Population Estimates for Small Geographical Areas within Northern Ireland",
      published: "2025-12-11",
      landing: "https://www.nisra.gov.uk/publications/2024-mid-year-population-estimates-small-geographical-areas-within-northern-ireland",
      tables: Object.fromEntries([single, median, totals].map((h) => [h.input.id, { matrix: readJsonStat(h.bytes).matrix, label: readJsonStat(h.bytes).label, updated: readJsonStat(h.bytes).updated, url: h.input.sourceUrl, sha256: h.sha }])),
      geography: "Assembly Area (2024), the same areas as the 2024 Westminster constituencies",
      // NISRA's words, quoted from the notes on table MYE01T021.
      precisionNote: t021.noteLine(/precision of the population estimates/),
      // A later edition NISRA has published that is not on the data portal yet, read from
      // the publication page on 23 December 2026. null once the portal holds it.
      newerEdition: NEWER_EDITION,
    },
    lookup: {
      publisher: "ONS",
      title: crosswalkFile.source.name,
      method: crosswalkFile.source.method,
      takenAt: crosswalkFile.generated_at,
      file: "UK Elections data/ons-pcon24-lad25-postcode-crosswalk.json",
      sha256: fileSha(UKE_CROSSWALK),
    },
  },
  generatedAt: new Date().toISOString().slice(0, 10),
  constituencyCount: Object.keys(out).length,
  northernIreland: populationFor(NI),
  pcons: out,
};

writeFileSync(OUT, JSON.stringify(result, null, 2) + "\n");
console.log(`Wrote ${Object.keys(out).length} Northern Ireland constituencies → ${OUT}`);
