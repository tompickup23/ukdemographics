/**
 * Build src/data/live/life-expectancy.json from the ONS workbook of life expectancy for
 * local areas of the UK (scripts/fetch/fetch-ons-life-expectancy.mjs).
 *
 *   node --max-old-space-size=8192 scripts/build/build-life-expectancy.mjs
 *
 * New on 15 Dec 2026. Reads table 1 of the workbook named in data/model/INPUTS.json
 * (input ons_life_expectancy_local_areas_2023_2025), checks its sha256, and writes, for
 * the latest three-year period the table holds, life expectancy at birth (age group "<1")
 * and at 65 (age group "65 to 69") for males and females, each with ONS's lower and upper
 * 95% confidence limits and the workbook row it came from, for:
 *
 * - every council the table holds: lower-tier local authorities in England and Wales,
 *   council areas in Scotland and local government districts in Northern Ireland, matched
 *   by code to the area registry (src/data/lookups/area-registry.json);
 * - the English regions;
 * - the four countries and the United Kingdom, as ONS gives them. ONS publishes no
 *   England and Wales row in this table, and none is made here.
 *
 * Nothing is averaged or summed: a life expectancy for a larger area comes from ONS or not
 * at all (src/lib/areas/aggregate.ts). The build refuses to write if any of the 318
 * councils of England and Wales with a page here has no row, unless ONS's own notes name
 * the council as excluded; it then records the council and the note. It also refuses on
 * an interval that does not hold its estimate, a council the registry does not know, or a
 * row repeated.
 *
 * The workbook is about 59 MB with a 283 MB sheet: give node 8 GB.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import XLSX from "xlsx";
import { heldPath, loadManifest } from "../model/lib/inputs.mjs";

const INPUT_ID = "ons_life_expectancy_local_areas_2023_2025";
const OUT = "src/data/live/life-expectancy.json";
const TABLE = "1";
const COUNCIL_TYPES = new Map([
  ["Unitary authority", "council"],
  ["Non-metropolitan district", "council"],
  ["Metropolitan district", "council"],
  ["London borough", "council"],
  ["Council area", "council"],
  ["Local government district", "council"],
  ["Region", "region"],
  ["Country", "country"]
]);
const AGES = { birth: "<1", at65: "65 to 69" };
const SEXES = { male: "Male", female: "Female" };

const manifest = JSON.parse(readFileSync(path.resolve("data/raw/manifests/ons_life_expectancy.json"), "utf8"));
if (!manifest.current) throw new Error("ons_life_expectancy manifest has no current file");
const inputs = loadManifest();
const input = inputs.inputs.find((i) => i.id === INPUT_ID);
if (!input) throw new Error(`INPUTS.json has no input ${INPUT_ID}`);
if (input.sha256 !== manifest.current.fileSha256) throw new Error("INPUTS.json and the manifest name different files");
const bytes = readFileSync(heldPath(inputs, input));
const fileSha256 = createHash("sha256").update(bytes).digest("hex");
if (fileSha256 !== input.sha256) throw new Error(`${manifest.current.fileName} does not match its INPUTS.json hash`);

const wb = XLSX.read(bytes, { sheets: ["Cover_sheet", "Contents", "Notes", "Definitions", TABLE], dense: true });
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const rowsOf = (name) => {
  if (!wb.Sheets[name]) throw new Error(`sheet ${name} missing`);
  return XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, blankrows: true, defval: null });
};

// --- Cover, contents, notes and definitions, quoted --------------------------------------
const cover = rowsOf("Cover_sheet").map((r) => clean(r[0])).filter(Boolean);
const coverLine = (pattern, what) => {
  const line = cover.find((l) => pattern.test(l));
  if (!line) throw new Error(`cover sheet: no line stating ${what}`);
  return line;
};
const title = cover[0];
if (!/^Life expectancy for local areas of the United Kingdom: between 2001 to 2003 and \d{4} to \d{4}$/.test(title)) {
  throw new Error(`unexpected title: ${title}`);
}
const released = coverLine(/^Released: \d{1,2} [A-Z][a-z]+ \d{4}$/, "the release date").replace(/^Released: /, "");
const periodBased = coverLine(/^The life expectancy estimates in this dataset are period based\./, "what period life expectancy is");
const definition = /They represent (.+)\.$/.exec(periodBased)?.[1];
if (!definition) throw new Error("cover sheet: the period definition has changed");
// Quoted to the semicolon: the rest names another release with a dash in its title.
const countryComparison = /^(Country-level estimates are included only for internal comparison with other estimates in this dataset);/.exec(
  coverLine(/^Country-level estimates are included only for internal comparison/, "the country rows' use")
)?.[1];
if (!countryComparison) throw new Error("cover sheet: the country rows' sentence has changed");
const icbNotice = coverLine(/integrated care boards/i, "the provisional notice");

const contents = rowsOf("Contents").find((r) => String(r[0]) === TABLE);
if (!contents) throw new Error(`contents: no table ${TABLE}`);
const tableTitle = clean(contents[1]);

const notesRows = rowsOf("Notes");
const note = (n, startsWith) => {
  const row = notesRows.find((r) => String(r[0]).trim() === String(n));
  if (!row || !clean(row[1]).startsWith(startsWith)) throw new Error(`notes: note ${n} does not start "${startsWith}"`);
  return clean(row[1]);
};
const notes = {
  basis: note(1, "Figures are based on numbers of deaths registered"),
  excluded: note(2, "Estimates for Isles of Scilly and City of London are excluded"),
  boundaries: note(3, "Geographical boundaries are correct as of"),
};
if (!note(4, "Country-level estimates are included only for internal comparison").startsWith(countryComparison)) throw new Error("note 4 and the cover differ");
const defRows = rowsOf("Definitions");
const defOf = (k) => {
  const row = defRows.find((r) => clean(r[0]) === k);
  if (!row) throw new Error(`definitions: no ${k}`);
  return clean(row[1]);
};
const definitions = { LE: defOf("LE"), LCI: defOf("LCI"), UCI: defOf("UCI") };

// --- Table 1 ---------------------------------------------------------------------------
const table = rowsOf(TABLE);
const range = XLSX.utils.decode_range(wb.Sheets[TABLE]["!ref"]);
if (range.s.r !== 0) throw new Error("table 1 does not start in row 1");
const headerIndex = table.findIndex((r) => clean(r[0]) === "Period" && clean(r[4]) === "Area code");
if (headerIndex < 0) throw new Error("table 1: header row not found");
const header = table[headerIndex].map(clean);
const want = ["Period", "Country", "Area type", "Area name", "Area code", "Sex", "Sex code", "Age group", "Age code", "mx", "qx", "lx", "dx", "LE", "LCI", "UCI"];
if (JSON.stringify(header) !== JSON.stringify(want)) throw new Error(`table 1 header changed: ${header.join(" | ")}`);
const col = Object.fromEntries(want.map((h, i) => [h, i]));
const letter = (h) => XLSX.utils.encode_col(col[h]);

const periods = [...new Set(table.slice(headerIndex + 1).map((r) => r && clean(r[0])).filter(Boolean))];
const period = periods[periods.length - 1];
const periodMatch = /^(\d{4}) to (\d{4})$/.exec(period);
if (!periodMatch || !title.endsWith(period)) throw new Error(`latest period ${period} is not the title's`);

const registry = JSON.parse(readFileSync(path.resolve("src/data/lookups/area-registry.json"), "utf8"));
const siteCodeOf = (code) => {
  const c = registry.councils[code];
  return c ? c.siteCode ?? c.code : null;
};

const records = new Map(); // code -> record
for (let i = headerIndex + 1; i < table.length; i++) {
  const r = table[i];
  if (!r || clean(r[col.Period]) !== period) continue;
  const kind = COUNCIL_TYPES.get(clean(r[col["Area type"]]));
  if (!kind) continue;
  const age = Object.entries(AGES).find(([, g]) => clean(r[col["Age group"]]) === g)?.[0];
  if (!age) continue;
  const sex = Object.entries(SEXES).find(([, s]) => clean(r[col.Sex]) === s)?.[0];
  if (!sex) throw new Error(`row ${i + 1}: unknown sex ${r[col.Sex]}`);
  const onsCode = clean(r[col["Area code"]]);
  let code = onsCode;
  if (kind === "council") {
    code = siteCodeOf(onsCode);
    if (!code) throw new Error(`row ${i + 1}: ${onsCode} ${r[col["Area name"]]} is not a council in the area registry`);
  } else if (kind === "region" && !registry.groups[onsCode]) {
    throw new Error(`row ${i + 1}: region ${onsCode} is not in the area registry`);
  }
  const le = r[col.LE], lci = r[col.LCI], uci = r[col.UCI];
  for (const v of [le, lci, uci]) if (typeof v !== "number") throw new Error(`row ${i + 1}: ${onsCode} ${sex} ${age} has a figure that is not a number: ${v}`);
  if (!(lci <= le && le <= uci)) throw new Error(`row ${i + 1}: ${onsCode} ${sex} ${age}: ${le} is outside ${lci} to ${uci}`);
  const rec =
    records.get(code) ??
    { name: clean(r[col["Area name"]]), onsCode, kind, areaType: clean(r[col["Area type"]]), country: clean(r[col.Country]), male: {}, female: {} };
  if (rec[sex][age]) throw new Error(`row ${i + 1}: ${onsCode} ${sex} ${age} appears twice`);
  rec[sex][age] = { le, lci, uci, row: i + 1 };
  records.set(code, rec);
}
for (const [code, rec] of records) {
  for (const sex of Object.keys(SEXES)) for (const age of Object.keys(AGES)) {
    if (!rec[sex][age]) throw new Error(`${code} ${rec.name}: no ${sex} ${age} row`);
  }
}

// --- Coverage against the registry -----------------------------------------------------
const ewCouncils = Object.values(registry.councils).filter((c) => /^[EW]/.test(c.code));
const excluded = [];
const missing = [];
for (const c of ewCouncils) {
  const code = c.siteCode ?? c.code;
  if (records.has(code)) continue;
  // Held by name only, as ONS's note gives it, so the file carries no code for a council it
  // has no figure for (tests/dataset-coverage.test.ts counts the codes a file carries).
  if (notes.excluded.includes(c.name)) excluded.push({ name: c.name, note: 2 });
  else missing.push(`${code} ${c.name}`);
}
if (missing.length) {
  console.error(`Refusing to write: ${missing.length} councils of England and Wales have no row for ${period}:\n  ${missing.join("\n  ")}`);
  process.exit(1);
}
const otherCouncils = Object.values(registry.councils).filter((c) => /^[SN]/.test(c.code) && !records.has(c.siteCode ?? c.code));
if (otherCouncils.length) {
  console.error(`Refusing to write: Scottish or Northern Irish councils with no row: ${otherCouncils.map((c) => c.code).join(", ")}`);
  process.exit(1);
}

const pick = (kind) =>
  Object.fromEntries(
    [...records].filter(([, r]) => r.kind === kind).sort(([a], [b]) => a.localeCompare(b)).map(([code, r]) => {
      const { kind: _k, ...rest } = r;
      if (rest.onsCode === code) delete rest.onsCode;
      return [code, rest];
    })
  );

const out = {
  dataset: "life-expectancy",
  built_by: "scripts/build/build-life-expectancy.mjs",
  source: {
    publisher: "Office for National Statistics",
    title,
    dataset: "Life expectancy for local areas of the UK",
    edition: input.title.replace(/^Life expectancy for local areas of the UK, edition /, "").replace(/, released .*$/, ""),
    released,
    table: `Table ${TABLE}: ${tableTitle}`,
    sheet: TABLE,
    landing: manifest.landing,
    sourceUrl: input.sourceUrl,
    fileName: manifest.current.fileName,
    sha256: fileSha256,
    columns: { LE: letter("LE"), LCI: letter("LCI"), UCI: letter("UCI") }
  },
  period,
  ages: { birth: "at birth (age group \"<1\")", at65: "at age 65 (age group \"65 to 69\")" },
  quotes: { definition, periodBased, countryComparison, icbNotice, ...notes, ...Object.fromEntries(Object.entries(definitions).map(([k, v]) => [`def${k}`, v])) },
  excluded,
  councils: pick("council"),
  regions: pick("region"),
  countries: pick("country")
};

writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
const counts = { councils: Object.keys(out.councils).length, regions: Object.keys(out.regions).length, countries: Object.keys(out.countries).length };
console.log(`wrote ${OUT}: ${period}, ${counts.councils} councils, ${counts.regions} regions, ${counts.countries} countries; excluded ${excluded.map((e) => e.name).join(", ")}`);
