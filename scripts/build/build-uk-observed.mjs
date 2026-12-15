/**
 * Build the UK observed layer from the ONS UK detailed time series (stage 1, 12 Dec 2026).
 *
 * Input is the workbook recorded in data/raw/manifests/ons_mye_uk_timeseries.json and in
 * data/model/INPUTS.json (id ons_mye_uk_timeseries): "Population estimates, Detailed time
 * series 2011 to 2025, United Kingdom, local authorities, sex and age", release MYE25UK.
 *
 *   node scripts/build/build-uk-observed.mjs
 *
 * Writes two files beside the England and Wales ones, which it never touches:
 *
 *   src/data/live/age-pyramids-uk.json      MYEB1 for the 32 Scottish and 11 Northern Irish
 *                                           councils, and MYEB4 for the UK, Great Britain,
 *                                           England and Wales and the four countries.
 *   src/data/live/population-change-uk.json MYEB5 for each country or union whose parts add
 *                                           up to its change in every year, and a record of
 *                                           every row refused because they do not.
 *
 * It refuses to write anything unless:
 *   - for the 318 councils in England and Wales, MYEB1 and MYEB3 of this workbook equal
 *     age-pyramids.json and population-change.json cell for cell, so the site never shows
 *     two editions that disagree;
 *   - every Scottish and Northern Irish council's MYEB1 total equals its MYEB3 population,
 *     in every year (the second table of the same release);
 *   - every MYEB4 country or union row equals the sum of its councils in MYEB1, cell for cell;
 *   - every MYEB4 row's total equals the same area's population in MYEB5, every year;
 *   - for Scotland and Northern Ireland, the councils' MYEB3 populations add up to the
 *     country's MYEB5 population, every year (stage 2, December 2026).
 *
 * Each Scottish and Northern Irish council carries where its figures sit in the workbook
 * (`locators`: its MYEB3 row and its first and last MYEB1 rows), so the place CSV can
 * name the cell of every figure.
 *
 * Components of change keep the rule of build-population-change.mjs: a row is written only
 * if population at the start + births - deaths + internal net + international net + other
 * equals the population at the end in every year, and every in minus out equals ONS's net.
 * Scottish council components are published rounded and fail that test, so no council
 * components are written here; the refusals are listed in the output instead.
 * Nothing is rounded, smoothed or estimated.
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import XLSX from "xlsx";
import { heldPath, loadManifest } from "../model/lib/inputs.mjs";
import { readMyeb1 } from "../model/lib/control-totals-sources.mjs";

const INPUT_ID = "ons_mye_uk_timeseries";
const PYRAMIDS_OUT = "src/data/live/age-pyramids-uk.json";
const CHANGE_OUT = "src/data/live/population-change-uk.json";

const dataset = JSON.parse(readFileSync(path.resolve("data/raw/manifests/ons_mye_uk_timeseries.json"), "utf8"));
if (!dataset.current) throw new Error("ons_mye_uk_timeseries manifest has no current file");
const inputs = loadManifest();
const input = inputs.inputs.find((i) => i.id === INPUT_ID);
if (!input) throw new Error(`INPUTS.json has no input ${INPUT_ID}`);
if (input.sha256 !== dataset.current.fileSha256) throw new Error("INPUTS.json and the manifest name different files");
const rawPath = heldPath(inputs, input);
const bytes = readFileSync(rawPath);
const fileSha256 = createHash("sha256").update(bytes).digest("hex");
if (fileSha256 !== dataset.current.fileSha256) throw new Error(`${dataset.current.fileName} does not match its manifest hash`);

const span = /(\d{4})(\d{4})\.xlsx$/.exec(dataset.current.fileName);
if (!span) throw new Error(`cannot read the year range from ${dataset.current.fileName}`);
const years = [];
for (let y = Number(span[1]); y <= Number(span[2]); y++) years.push(y);
const later = years.slice(1);

const wb = XLSX.read(bytes, { sheets: ["Cover sheet", "Contents", "Notes", "MYEB1", "MYEB3", "MYEB4", "MYEB5"] });
const sheet = (name) => {
  if (!wb.Sheets[name]) throw new Error(`sheet ${name} missing`);
  return XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, blankrows: false });
};
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

// --- Cover, contents and notes, quoted -------------------------------------------------
const cover = sheet("Cover sheet").map((r) => clean(r[0])).filter(Boolean);
const coverLine = (pattern, what) => {
  const line = cover.find((l) => pattern.test(l));
  if (!line) throw new Error(`cover sheet: no line stating ${what}`);
  return line;
};
// The title is the first cell of the cover sheet, three lines in one cell.
const title = String(sheet("Cover sheet")[0][0]).split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join(". ");
if (!/United Kingdom, local authorities/i.test(title)) throw new Error(`unexpected title: ${title}`);
const published = coverLine(/originally published/i, "the publication date");
const nextPublication = coverLine(/next publication/i, "the next publication");
const consistentWith = coverLine(/^The estimates contained here are consistent with/i, "the editions it is consistent with");
const release = coverLine(/^Release number/i, "the release number");

const contents = Object.fromEntries(sheet("Contents").filter((r) => /^MYEB\d$/.test(clean(r[0]))).map((r) => [clean(r[0]), clean(r[1])]));
for (const t of ["MYEB1", "MYEB3", "MYEB4", "MYEB5"]) if (!contents[t]) throw new Error(`contents: no title for ${t}`);

const notesRows = sheet("Notes");
const note = (n, startsWith) => {
  const row = notesRows.find((r) => String(r[0]).trim() === String(n));
  if (!row || !clean(row[1]).startsWith(startsWith)) throw new Error(`notes: note ${n} does not start "${startsWith}"`);
  return clean(row[1]);
};
const notes = {
  revisions: note(6, "Revisions to mid-2022 to mid-2024"),
  comparing: note(7, "Comparing mid-year population estimates"),
  coverage: note(11, "Geographical coverage"),
  countryNotSum: note(12, "Inconsistency between country level"),
  internalMigration: note(13, "Internal migration")
};

// --- Tables ----------------------------------------------------------------------------
function table(name, first) {
  const rows = sheet(name);
  const h = rows.findIndex((r) => clean(r[0]).toLowerCase() === first);
  if (h < 0) throw new Error(`${name}: no header row "${first}"`);
  // MYEB4 heads its columns "code" and "name", MYEB5 "Code" and "Name".
  const header = rows[h].map((x) => clean(x).toLowerCase());
  const col = (k) => {
    const i = header.indexOf(k.toLowerCase());
    if (i < 0) throw new Error(`${name}: header "${k}" missing`);
    return i;
  };
  return { header, col, rows: rows.slice(h + 1).filter((r) => clean(r[0])) };
}

const { areas: myeb1 } = readMyeb1(rawPath, years);

/** Spreadsheet row numbers of each code in a sheet's code column, read from the cells themselves. */
function rowNumbers(name, headerText) {
  const ws = wb.Sheets[name] ?? fail(`sheet ${name} missing`);
  const range = XLSX.utils.decode_range(ws["!ref"]);
  let col = -1;
  let headerRow = -1;
  for (let r = range.s.r; r <= Math.min(range.e.r, range.s.r + 20) && col < 0; r++) {
    for (let c = range.s.c; c <= range.e.c; c++) {
      if (clean(ws[XLSX.utils.encode_cell({ r, c })]?.v).toLowerCase() === headerText) { col = c; headerRow = r; break; }
    }
  }
  if (col < 0) fail(`${name}: no column headed "${headerText}"`);
  const out = new Map();
  for (let r = headerRow + 1; r <= range.e.r; r++) {
    const v = clean(ws[XLSX.utils.encode_cell({ r, c: col })]?.v);
    if (!v) continue;
    if (!out.has(v)) out.set(v, []);
    out.get(v).push(r + 1);
  }
  return out;
}
const b1Rows = rowNumbers("MYEB1", "ladcode23");
const b3Rows = rowNumbers("MYEB3", "ladcode23");
const b3 = table("MYEB3", "ladcode23");
const b4 = table("MYEB4", "code");
const b5 = table("MYEB5", "code");

const sum = (a) => a.reduce((t, v) => t + v, 0);
const fail = (msg) => { throw new Error(msg); };

// --- Step 1: England and Wales must equal what the site already holds -------------------
const heldPyramids = JSON.parse(readFileSync(path.resolve("src/data/live/age-pyramids.json"), "utf8"));
const heldChange = JSON.parse(readFileSync(path.resolve("src/data/live/population-change.json"), "utf8"));
if (JSON.stringify(heldPyramids.years) !== JSON.stringify(years)) fail("age-pyramids.json covers different years");
if (JSON.stringify(heldChange.years) !== JSON.stringify(years)) fail("population-change.json covers different years");
const ewCodes = [...myeb1.keys()].filter((c) => /^[EW]/.test(c)).sort();
if (JSON.stringify(ewCodes) !== JSON.stringify(Object.keys(heldPyramids.areas).sort())) fail("England and Wales councils differ from age-pyramids.json");
let pyramidCells = 0;
for (const code of ewCodes) {
  for (const sex of ["M", "F"]) {
    years.forEach((y, yi) => {
      const held = heldPyramids.areas[code][sex][yi];
      const now = myeb1.get(code)[sex][y];
      for (let a = 0; a < 91; a++) {
        pyramidCells++;
        if (held[a] !== now[a]) fail(`MYEB1 ${code} ${sex} ${y} age ${a}: held ${held[a]}, UK workbook ${now[a]}`);
      }
    });
  }
}
const FLOW_COLS = { births: "births", deaths: "deaths", internalIn: "internal_in", internalOut: "internal_out", internationalIn: "international_in", internationalOut: "international_out", other: "other_change" };
const b3ByCode = new Map(b3.rows.map((r) => [clean(r[b3.col("ladcode23")]), r]));
let changeValues = 0;
for (const code of ewCodes) {
  const r = b3ByCode.get(code) ?? fail(`MYEB3 has no row for ${code}`);
  const held = heldChange.areas[code];
  years.forEach((y, i) => { changeValues++; if (r[b3.col(`population_${y}`)] !== held.population[i]) fail(`MYEB3 ${code} population_${y} differs from population-change.json`); });
  for (const [key, colName] of Object.entries(FLOW_COLS)) {
    later.forEach((y, i) => { changeValues++; if (r[b3.col(`${colName}_${y}`)] !== held[key][i]) fail(`MYEB3 ${code} ${colName}_${y} differs from population-change.json`); });
  }
}

// --- Step 2: Scottish and Northern Irish councils -------------------------------------
const snCodes = [...myeb1.keys()].filter((c) => /^[SN]/.test(c)).sort();
const scot = snCodes.filter((c) => c.startsWith("S"));
const ni = snCodes.filter((c) => c.startsWith("N"));
if (scot.length !== 32 || ni.length !== 11) fail(`expected 32 Scottish and 11 Northern Irish councils, found ${scot.length} and ${ni.length}`);
const whole = (v, where) => (Number.isInteger(v) && v >= 0 ? v : fail(`${where}: ${v} is not a whole number of zero or more`));
const rowsFor = (code, sex) => years.map((y) => {
  const row = myeb1.get(code)[sex][y];
  if (!row || row.length !== 91) fail(`${code} ${sex} ${y}: expected 91 ages`);
  return row.map((v) => whole(v, `${code} ${sex} ${y}`));
});
for (const code of snCodes) {
  const r = b3ByCode.get(code) ?? fail(`MYEB3 has no row for ${code}`);
  years.forEach((y) => {
    const total = sum(myeb1.get(code).M[y]) + sum(myeb1.get(code).F[y]);
    const published = r[b3.col(`population_${y}`)];
    if (total !== published) fail(`${code} mid-${y}: MYEB1 sums to ${total}, MYEB3 gives ${published}`);
  });
}

// --- Step 3: country and union rows, MYEB4, against the sum of their councils ----------
const COUNTRY_MEMBERS = {
  K02000001: "ENSW",
  K03000001: "ESW",
  K04000001: "EW",
  E92000001: "E",
  W92000004: "W",
  S92000003: "S",
  N92000002: "N"
};
const COUNTRY_NAMES = {
  K02000001: "United Kingdom",
  K03000001: "Great Britain",
  K04000001: "England and Wales",
  E92000001: "England",
  W92000004: "Wales",
  S92000003: "Scotland",
  N92000002: "Northern Ireland"
};
const countries = {};
for (const [code, letters] of Object.entries(COUNTRY_MEMBERS)) {
  const rows = b4.rows.filter((r) => clean(r[b4.col("code")]) === code);
  if (rows.length !== 182) fail(`MYEB4 ${code}: expected 182 rows (two sexes, 91 ages), found ${rows.length}`);
  const out = { name: COUNTRY_NAMES[code], sourceName: clean(rows[0][b4.col("name")]), M: years.map(() => new Array(91).fill(null)), F: years.map(() => new Array(91).fill(null)) };
  for (const r of rows) {
    const s = clean(r[b4.col("sex")]).toLowerCase();
    const sex = s === "male" ? "M" : s === "female" ? "F" : fail(`MYEB4 ${code}: sex "${s}"`);
    const age = Number(r[b4.col("age")]);
    if (!Number.isInteger(age) || age < 0 || age > 90) fail(`MYEB4 ${code}: age "${r[b4.col("age")]}"`);
    years.forEach((y, yi) => { out[sex][yi][age] = whole(r[b4.col(`population_${y}`)], `MYEB4 ${code} ${y}`); });
  }
  const members = [...myeb1.keys()].filter((c) => letters.includes(c[0]));
  for (const sex of ["M", "F"]) {
    years.forEach((y, yi) => {
      for (let a = 0; a < 91; a++) {
        const total = sum(members.map((c) => myeb1.get(c)[sex][y][a]));
        if (out[sex][yi][a] !== total) fail(`MYEB4 ${code} ${sex} ${y} age ${a}: ONS ${out[sex][yi][a]}, councils sum to ${total}`);
      }
    });
  }
  const b5row = b5.rows.find((r) => clean(r[b5.col("code")]) === code) ?? fail(`MYEB5 has no row for ${code}`);
  out.totals = years.map((y) => whole(b5row[b5.col(`population_${y}`)], `MYEB5 ${code} ${y}`));
  years.forEach((y, yi) => {
    const fromB4 = sum(out.M[yi]) + sum(out.F[yi]);
    if (fromB4 !== out.totals[yi]) fail(`${code} mid-${y}: MYEB4 sums to ${fromB4}, MYEB5 gives ${out.totals[yi]}`);
  });
  if (code === "S92000003" || code === "N92000002") {
    years.forEach((y, yi) => {
      const fromB3 = sum(members.map((c) => (b3ByCode.get(c) ?? fail(`MYEB3 has no row for ${c}`))[b3.col(`population_${y}`)]));
      if (fromB3 !== out.totals[yi]) fail(`${code} mid-${y}: its councils in MYEB3 sum to ${fromB3}, MYEB5 gives ${out.totals[yi]}`);
    });
  }
  countries[code] = { name: out.name, sourceName: out.sourceName, totals: out.totals, M: out.M, F: out.F };
}
for (const sex of ["M", "F"]) {
  if (JSON.stringify(countries.K04000001[sex]) !== JSON.stringify(heldPyramids.englandAndWales[sex])) fail(`MYEB4 England and Wales ${sex} differs from age-pyramids.json`);
}

// --- Step 4: components, written only where they add up --------------------------------
const KEYS = ["births", "deaths", "natchange", "internal_in", "internal_out", "internal_net", "international_in", "international_out", "international_net", "other_change"];
/** Every year in which a row's parts do not give the published change, with what is wrong. */
function accountFailures(get, hasInternalInOut) {
  const out = [];
  later.forEach((y, i) => {
    const v = (k) => get(`${k}_${y}`);
    const wrong = [];
    const start = get(`population_${years[i]}`);
    const end = start + v("natchange") + v("internal_net") + v("international_net") + v("other_change");
    if (end !== get(`population_${y}`)) wrong.push(`the parts give ${end}, the table gives ${get(`population_${y}`)}`);
    if (v("births") - v("deaths") !== v("natchange")) wrong.push("births minus deaths is not natchange");
    if (hasInternalInOut && v("internal_in") - v("internal_out") !== v("internal_net")) wrong.push("internal in minus out is not internal net");
    if (v("international_in") - v("international_out") !== v("international_net")) wrong.push("international in minus out is not international net");
    if (wrong.length) out.push({ year: y, problems: wrong });
  });
  return out;
}

const councilRefusals = {};
for (const code of snCodes) {
  const r = b3ByCode.get(code);
  const f = accountFailures((k) => r[b3.col(k)], true);
  if (f.length) councilRefusals[code] = f.map((x) => x.year);
}

const changeCountries = {};
const changeRefused = {};
for (const r of b5.rows) {
  const code = clean(r[b5.col("code")]);
  if (!COUNTRY_NAMES[code]) fail(`MYEB5: unexpected row ${code}`);
  const get = (k) => r[b5.col(k)];
  const noData = later.some((y) => get(`internal_in_${y}`) === "NO DATA");
  for (const y of later) for (const k of KEYS) {
    const v = get(`${k}_${y}`);
    if (!(Number.isInteger(v) || (noData && /^internal_(in|out)$/.test(k) && v === "NO DATA"))) fail(`MYEB5 ${code} ${k}_${y}: "${v}"`);
  }
  const failures = accountFailures(get, !noData);
  if (failures.length) {
    changeRefused[code] = { name: COUNTRY_NAMES[code], failures };
    continue;
  }
  changeCountries[code] = {
    name: COUNTRY_NAMES[code],
    sourceName: clean(get("name")),
    population: years.map((y) => get(`population_${y}`)),
    births: later.map((y) => get(`births_${y}`)),
    deaths: later.map((y) => get(`deaths_${y}`)),
    ...(noData
      ? { internalNet: later.map((y) => get(`internal_net_${y}`)) }
      : { internalIn: later.map((y) => get(`internal_in_${y}`)), internalOut: later.map((y) => get(`internal_out_${y}`)) }),
    internationalIn: later.map((y) => get(`international_in_${y}`)),
    internationalOut: later.map((y) => get(`international_out_${y}`)),
    other: later.map((y) => get(`other_change_${y}`))
  };
}

// --- Write -------------------------------------------------------------------------------
const source = {
  publisher: "Office for National Statistics",
  title,
  release,
  published,
  nextPublication,
  consistentWith,
  landing: dataset.landing,
  sourceUrl: dataset.current.sourceUrl,
  fileName: dataset.current.fileName,
  fileSha256,
  notes
};

const pyramids = {
  source: { ...source, tables: { councils: `MYEB1: ${contents.MYEB1}`, countries: `MYEB4: ${contents.MYEB4}` } },
  usage:
    "Estimated usual resident population at 30 June of each year, by sex and single year of age. Each row holds 91 whole numbers: ages 0 to 89, then 90 and over. Rows follow the order of `years`. Values are exactly as published. `totals` is the same area's all-ages population for each year from a second table of the release (MYEB3 for a council, MYEB5 for a country or union), carried so the rows can be checked against it. A council's `locators` give its row in MYEB3 and its first and last rows in MYEB1 (spreadsheet row numbers). `areas` holds the Scottish and Northern Irish councils only: the councils of England and Wales are in age-pyramids.json, which this file was checked against cell for cell. `countries` are ONS's own rows from MYEB4; each was checked to equal the sum of its councils in MYEB1.",
  generatedBy: "scripts/build/build-uk-observed.mjs",
  years,
  reconciliation: {
    englandAndWalesCellsCheckedAgainstAgePyramidsJson: pyramidCells,
    englandAndWalesValuesCheckedAgainstPopulationChangeJson: changeValues,
    councilTotalsCheckedAgainstMyeb3: snCodes.length * years.length,
    countryRowsCheckedAgainstCouncilSums: Object.keys(countries).length,
    countryRowsCheckedAgainstMyeb5: Object.keys(countries).length,
    countriesWhoseCouncilMyeb3TotalsWereCheckedAgainstMyeb5: ["S92000003", "N92000002"]
  },
  countries,
  areas: Object.fromEntries(snCodes.map((code) => [code, {
    name: myeb1.get(code).name,
    totals: years.map((y) => b3ByCode.get(code)[b3.col(`population_${y}`)]),
    locators: (() => {
      const r3 = b3Rows.get(code) ?? [];
      const r1 = b1Rows.get(code) ?? [];
      if (r3.length !== 1) fail(`MYEB3: ${code} on ${r3.length} rows`);
      if (r1.length !== 182 || r1[181] - r1[0] !== 181) fail(`MYEB1: ${code} not on 182 consecutive rows`);
      return { myeb3Row: r3[0], myeb1Rows: [r1[0], r1[181]] };
    })(),
    M: rowsFor(code, "M"),
    F: rowsFor(code, "F")
  }]))
};

const change = {
  source: { ...source, table: `MYEB5: ${contents.MYEB5}` },
  usage:
    "Components of change in the usual resident population of each country or union, each for the twelve months to 30 June, from ONS table MYEB5. `population` has one value per year in `years`; each flow has one value per year after the first. A row is written only if, in every year, population[i] + births - deaths + internal net + (internationalIn - internationalOut) + other = population[i + 1] and every in minus out equals ONS's own net. For a country, internalIn and internalOut are moves between it and the rest of the UK. For the United Kingdom and Great Britain ONS gives no internal in or out, only a net. `refused` lists the rows that fail, with the years and what fails; `councilsRefused` counts, for Scotland and Northern Ireland, the councils whose MYEB3 parts do not add up in at least one year and the council-years affected. No council components are written here.",
  generatedBy: "scripts/build/build-uk-observed.mjs",
  years,
  countries: changeCountries,
  refused: changeRefused,
  // Counted by country, not listed by code: this file holds no council figure, and the
  // build log prints the councils and years.
  councilsRefused: Object.fromEntries([["S", "Scotland"], ["N", "Northern Ireland"]].map(([letter, name]) => {
    const codes = Object.keys(councilRefusals).filter((c) => c.startsWith(letter));
    return [name, { councils: codes.length, of: snCodes.filter((c) => c.startsWith(letter)).length, councilYears: codes.reduce((t, c) => t + councilRefusals[c].length, 0) }];
  }))
};

const emit = (obj, keysOnOneLine) => {
  const head = JSON.stringify(Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, keysOnOneLine.includes(k) ? undefined : v])), null, 2).replace(/\n\}$/, "");
  const blocks = keysOnOneLine.map((k) => `  ${JSON.stringify(k)}: {\n${Object.entries(obj[k]).map(([c, rec]) => `    ${JSON.stringify(c)}: ${JSON.stringify(rec)}`).join(",\n")}\n  }`);
  const text = `${head},\n${blocks.join(",\n")}\n}\n`;
  JSON.parse(text);
  return text;
};

const pyramidsText = emit(pyramids, ["countries", "areas"]);
const changeText = emit(change, ["countries", "refused", "councilsRefused"]);
for (const [code, ys] of Object.entries(councilRefusals)) console.log(`components refused: ${code} ${myeb1.get(code).name}: ${ys.join(", ")}`);
writeFileSync(path.resolve(PYRAMIDS_OUT), pyramidsText);
writeFileSync(path.resolve(CHANGE_OUT), changeText);

console.log(`England and Wales: ${pyramidCells} MYEB1 cells and ${changeValues} MYEB3 values equal the held files`);
console.log(`${PYRAMIDS_OUT}: ${snCodes.length} councils (${scot.length} Scottish, ${ni.length} Northern Irish), ${Object.keys(countries).length} country and union rows, ${(pyramidsText.length / 1e6).toFixed(2)} MB`);
console.log(`${CHANGE_OUT}: written ${Object.keys(changeCountries).join(", ")}; refused ${Object.keys(changeRefused).join(", ")}; council-years refused ${Object.values(councilRefusals).reduce((t, y) => t + y.length, 0)} across ${Object.keys(councilRefusals).length} councils`);
console.log(published);
