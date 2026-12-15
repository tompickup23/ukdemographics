/**
 * Build src/data/live/internal-migration.json: where moves within the UK into each
 * council in England and Wales come from, and where moves out go.
 *
 * New on 14 Dec 2026. Input is ONS, Internal migration in England and Wales: the yearly
 * tables workbooks from mid-2022 and the back series for mid-2012 to mid-2021, held
 * outside git and found through data/model/INPUTS.json (ids ons_internal_migration_*),
 * each checked by sha256 before it is read. Two tables are read for every year:
 *
 *   IM<yyyy>-T1 (T1a in the back series): moves in, moves out and net for each council.
 *   IM<yyyy>-T2 (T2a in the back series): the square matrix of moves between the 318
 *     councils of April 2023, Scotland and Northern Ireland. Rows are destinations and
 *     columns origins, as ONS's own note on the table says.
 *
 *   node scripts/build/build-internal-migration.mjs
 *
 * What the file holds, for each council: ONS's moves in and out (T1) for every year; the
 * moves in from and out to each English region, Wales, Scotland and Northern Ireland for
 * every year, each the sum of the matrix cells for that area's councils; and the matrix
 * row for the latest year in full (moves in from every other council and from Scotland
 * and Northern Ireland). Moves out to a council in the latest year are read from the
 * other councils' rows. Nothing is estimated, smoothed or filled.
 *
 * The build refuses to write unless, for every council and every year:
 *   1. T1 and T2 hold exactly the councils of population-change.json, Scotland and
 *      Northern Ireland, with "-" on the diagonal and no other gap;
 *   2. ONS's net column equals in minus out to within 1 move (in five council-years of
 *      the back series it differs by 1: the net is rounded on its own);
 *   3. the matrix row and column for the council add up to ONS's T1 moves in and out to
 *      within half a move for each cell added, because every cell is rounded on its own;
 *   4. T1's net equals the internal net of table MYEB3 (population-change.json) to within
 *      1 move, the most that rounding in and out separately can leave;
 *   5. T1's moves in and moves out each equal MYEB3's to within 1, except for the eleven
 *      councils formed by merging councils since 2011 (src/data/live/
 *      census-2011-successors.json). For those the two tables differ by up to
 *      MERGED_GROSS_LIMIT moves in a year, by the same amount in both directions, so rule
 *      4 still holds. This is what the 2026 editions show; ONS does not say why.
 * The largest gap found under each rule is written into the file.
 */

import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import XLSX from "xlsx";
import { heldPath, loadManifest } from "../model/lib/inputs.mjs";

const OUTPUT = "src/data/live/internal-migration.json";
const INPUT_PREFIX = "ons_internal_migration_";
const SCOTLAND = "S92000003";
const NORTHERN_IRELAND = "N92000002";
const WALES = "W92000004";
const MERGED_GROSS_LIMIT = 20;
const SIZE_LIMIT = 3_000_000;
const LANDING =
  "https://www.ons.gov.uk/peoplepopulationandcommunity/populationandmigration/populationestimates/datasets/internalmigrationinenglandandwales";

const readJson = (p) => JSON.parse(readFileSync(path.resolve(p), "utf8"));
const change = readJson("src/data/live/population-change.json");
const registry = readJson("src/data/lookups/area-registry.json");
const merged = new Set(Object.keys(readJson("src/data/live/census-2011-successors.json").areas));
const fetchManifest = readJson("data/raw/manifests/ons_internal_migration.json");

// ---------------------------------------------------------------------------
// Inputs, by hash.
// ---------------------------------------------------------------------------
const inputs = loadManifest();
const held = inputs.inputs.filter((i) => i.id.startsWith(INPUT_PREFIX));
if (held.length === 0) throw new Error("INPUTS.json has no ons_internal_migration input");
const books = held.map((input) => {
  const file = heldPath(inputs, input);
  const bytes = readFileSync(file);
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== input.sha256) throw new Error(`${input.path} does not match its INPUTS.json hash`);
  const name = path.basename(input.path);
  if (fetchManifest.current?.[name]?.fileSha256 !== sha) throw new Error(`${name}: the fetch manifest records a different file`);
  return { input, name, sha, wb: XLSX.read(bytes, { type: "buffer" }) };
});

const rows = (wb, sheet) => XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: "", raw: true });
const clean = (s) => String(s).replace(/\s+/g, " ").trim();

// Which book holds which year: read from the sheet names, never from the file name.
const byYear = new Map();
for (const book of books) {
  for (const sheet of book.wb.SheetNames) {
    const m = /^IM(\d{4})-T1a?$/.exec(sheet.trim());
    if (!m) continue;
    const year = Number(m[1]);
    if (byYear.has(year)) throw new Error(`mid-${year} is in two workbooks`);
    const t2 = book.wb.SheetNames.find((n) => new RegExp(`^IM${year}-T2a?$`).test(n.trim()));
    if (!t2) throw new Error(`${book.name}: ${sheet} has no matching square matrix`);
    byYear.set(year, { book, t1: sheet, t2 });
  }
}
const years = [...byYear.keys()].sort((a, b) => a - b);
for (let i = 1; i < years.length; i++) if (years[i] !== years[i - 1] + 1) throw new Error(`no tables for mid-${years[i - 1] + 1}`);
const latest = years.at(-1);

// population-change.json: flow index i is the twelve months to mid-(change.years[0] + i + 1).
const changeIndex = (year) => {
  const i = change.years.indexOf(year) - 1;
  if (i < 0) throw new Error(`population-change.json has no year to mid-${year}`);
  return i;
};

// ---------------------------------------------------------------------------
// Geography: each council's region from the area registry, by the code ONS uses here.
// ---------------------------------------------------------------------------
const gaps = { onsNetColumn: 0, rowRounding: 0, netVsMyeb3: 0, grossVsMyeb3: 0, grossVsMyeb3Merged: 0 };
const councilByCode = new Map();
for (const c of Object.values(registry.councils)) {
  councilByCode.set(c.code, c);
  if (c.siteCode) councilByCode.set(c.siteCode, c);
}
const siteCodes = Object.keys(change.areas).sort();
const siteSet = new Set(siteCodes);
/** The region (England) or country (Wales) a council is in, or the country itself for Scotland and Northern Ireland. */
function areaOf(code) {
  if (code === SCOTLAND || code === NORTHERN_IRELAND) return code;
  const c = councilByCode.get(code);
  if (!c) throw new Error(`area registry: no council ${code}`);
  if (c.country === WALES) return WALES;
  if (!c.region) throw new Error(`area registry: ${code} has no region`);
  return c.region;
}

// ---------------------------------------------------------------------------
// Reading the two tables for one year.
// ---------------------------------------------------------------------------
function readT1(book, sheet) {
  const r = rows(book.wb, sheet);
  const h = r.findIndex((x) => clean(x[0]) === "LA code");
  if (h < 0) throw new Error(`${sheet}: no "LA code" header`);
  const head = r[h].map(clean);
  const col = (label) => {
    const i = head.indexOf(label);
    if (i < 0) throw new Error(`${sheet}: no "${label}" column`);
    return i;
  };
  const [cIn, cOut, cNet] = [col("Inflow"), col("Outflow"), col("Net")];
  const out = new Map();
  for (const x of r.slice(h + 1)) {
    const code = clean(x[0]);
    if (!/^[EW]0\d{7}$/.test(code)) continue;
    const v = { name: clean(x[1]), in: x[cIn], out: x[cOut], net: x[cNet] };
    for (const k of ["in", "out", "net"]) if (typeof v[k] !== "number") throw new Error(`${sheet} ${code}: ${k} is not a number`);
    const netGap = Math.abs(v.in - v.out - v.net);
    if (netGap > 1 + 1e-9) throw new Error(`${sheet} ${code}: net is not in minus out`);
    gaps.onsNetColumn = Math.max(gaps.onsNetColumn, Math.round(netGap * 1e4) / 1e4);
    out.set(code, v);
  }
  return out;
}

function readT2(book, sheet) {
  const r = rows(book.wb, sheet);
  const h = r.findIndex((x) => clean(x[0]) === "INLA" && clean(x[1]) === "OUTLA");
  if (h < 0) throw new Error(`${sheet}: no INLA/OUTLA header`);
  const origins = r[h].slice(2).map(clean);
  const total = origins.indexOf("");
  const cols = origins.slice(0, total < 0 ? origins.length : total);
  const matrix = new Map();
  for (const x of r.slice(h + 1)) {
    const dest = clean(x[1]);
    if (!/^[EWSN]\d{8}$/.test(dest)) continue;
    const cells = new Map();
    cols.forEach((origin, i) => {
      const v = x[2 + i];
      if (origin === dest) {
        if (clean(v) !== "-") throw new Error(`${sheet}: ${dest} to itself is not "-"`);
        return;
      }
      if (typeof v !== "number" || !Number.isInteger(v) || v < 0) throw new Error(`${sheet}: ${origin} to ${dest} is ${JSON.stringify(v)}`);
      cells.set(origin, v);
    });
    matrix.set(dest, cells);
  }
  return { cols, matrix };
}

// ---------------------------------------------------------------------------
// The groups: English regions, Wales, Scotland and Northern Ireland, in the order ONS's
// own region matrix for the latest year lists them.
// ---------------------------------------------------------------------------
const latestBook = byYear.get(latest).book;
const t6Name = latestBook.wb.SheetNames.find((n) => n.trim() === `IM${latest}-T6`);
if (!t6Name) throw new Error(`no IM${latest}-T6`);
const t6 = rows(latestBook.wb, t6Name);
const t6h = t6.findIndex((x) => clean(x[0]) === "InRegion");
if (t6h < 0) throw new Error(`IM${latest}-T6: no InRegion header`);
const groupCodes = t6[t6h].slice(2).map(clean).filter((c) => /^[EWSN]\d{8}$/.test(c));
const groupName = (code) => {
  const g = registry.groups[code];
  if (!g) throw new Error(`area registry: no area ${code}`);
  return g.name;
};
const groups = groupCodes.map((code) => ({ code, name: groupName(code) }));
const regionCodes = new Set(Object.values(registry.groups).filter((g) => g.type === "region").map((g) => g.code));
if (groups.length !== regionCodes.size + 3 || ![WALES, SCOTLAND, NORTHERN_IRELAND].every((c) => groupCodes.includes(c))) {
  throw new Error(`IM${latest}-T6 lists ${groupCodes.join(", ")}, not the regions, Wales, Scotland and Northern Ireland`);
}
const gIndex = new Map(groupCodes.map((c, i) => [c, i]));

// ---------------------------------------------------------------------------
// Every year: read, check, reduce.
// ---------------------------------------------------------------------------
const areas = Object.fromEntries(
  siteCodes.map((code) => [code, { name: change.areas[code].name, in: [], out: [], groupsIn: [], groupsOut: [] }])
);

const editions = new Map();
let latestMatrix = null;

for (const year of years) {
  const { book, t1: t1Name, t2: t2Name } = byYear.get(year);
  const t1 = readT1(book, t1Name);
  const { cols, matrix } = readT2(book, t2Name);
  const where = (code) => `mid-${year} ${code}`;
  const expected = [...siteCodes, SCOTLAND, NORTHERN_IRELAND].sort();
  if (JSON.stringify([...t1.keys()].sort()) !== JSON.stringify(siteCodes)) throw new Error(`${t1Name}: councils differ from population-change.json`);
  if (JSON.stringify([...cols].sort()) !== JSON.stringify(expected)) throw new Error(`${t2Name}: origins differ from the councils, Scotland and Northern Ireland`);
  if (JSON.stringify([...matrix.keys()].sort()) !== JSON.stringify(expected)) throw new Error(`${t2Name}: destinations differ from the councils, Scotland and Northern Ireland`);
  const ci = changeIndex(year);
  for (const code of siteCodes) {
    const t = t1.get(code);
    const a = change.areas[code];
    const rowCells = [...matrix.get(code).values()];
    const colCells = [...matrix.entries()].filter(([d]) => d !== code).map(([, cells]) => cells.get(code));
    const rowSum = rowCells.reduce((s, v) => s + v, 0);
    const colSum = colCells.reduce((s, v) => s + v, 0);
    // Rule 3.
    const rowGap = Math.abs(rowSum - t.in);
    const colGap = Math.abs(colSum - t.out);
    if (rowGap > rowCells.length / 2 || colGap > colCells.length / 2) throw new Error(`${where(code)}: matrix gives ${rowSum} in and ${colSum} out, T1 ${t.in} and ${t.out}`);
    gaps.rowRounding = Math.max(gaps.rowRounding, rowGap, colGap);
    // Rule 4.
    const netGap = Math.abs(t.net - (a.internalIn[ci] - a.internalOut[ci]));
    if (netGap > 1) throw new Error(`${where(code)}: T1 net ${t.net}, MYEB3 net ${a.internalIn[ci] - a.internalOut[ci]}`);
    gaps.netVsMyeb3 = Math.max(gaps.netVsMyeb3, netGap);
    // Rule 5.
    const gross = Math.max(Math.abs(t.in - a.internalIn[ci]), Math.abs(t.out - a.internalOut[ci]));
    if (merged.has(code)) {
      if (gross > MERGED_GROSS_LIMIT) throw new Error(`${where(code)}: T1 and MYEB3 moves differ by ${gross}`);
      gaps.grossVsMyeb3Merged = Math.max(gaps.grossVsMyeb3Merged, gross);
    } else {
      if (gross > 1) throw new Error(`${where(code)}: T1 ${t.in} in, ${t.out} out; MYEB3 ${a.internalIn[ci]} in, ${a.internalOut[ci]} out`);
      gaps.grossVsMyeb3 = Math.max(gaps.grossVsMyeb3, gross);
    }
    // Reduce: ONS's own totals, and the matrix summed by area.
    const area = areas[code];
    area.in.push(t.in);
    area.out.push(t.out);
    const gin = groupCodes.map(() => 0);
    const gout = groupCodes.map(() => 0);
    for (const [origin, v] of matrix.get(code)) gin[gIndex.get(areaOf(origin))] += v;
    for (const [dest, cells] of matrix) if (dest !== code) gout[gIndex.get(areaOf(dest))] += cells.get(code);
    area.groupsIn.push(gin);
    area.groupsOut.push(gout);
  }
  if (year === latest) latestMatrix = { cols, matrix };
  if (!editions.has(book.name)) editions.set(book.name, { book, years: [] });
  editions.get(book.name).years.push(year);
}

// ---------------------------------------------------------------------------
// Words, quoted from the latest workbook only.
// ---------------------------------------------------------------------------
const coverLines = rows(latestBook.wb, latestBook.wb.SheetNames[0]).map((x) => clean(x[0])).filter(Boolean);
const coverLine = (pattern, what) => {
  const line = coverLines.find((l) => pattern.test(l));
  if (!line) throw new Error(`IM${latest} cover sheet: no line stating ${what}`);
  return line;
};
const notesSheet = latestBook.wb.SheetNames.find((n) => /^notes/i.test(n.trim()));
const notes = Object.fromEntries(
  rows(latestBook.wb, notesSheet)
    .filter((x) => typeof x[0] === "number")
    .map((x) => [x[0], clean(x[1])])
);
const note = (pattern, what) => {
  const found = Object.values(notes).find((t) => pattern.test(t));
  if (!found) throw new Error(`IM${latest} notes: no note on ${what}`);
  return found.replace(/^[A-Z][a-z -]+:\s*/, "");
};
const sentence = (text, pattern) => {
  const s = text.split(/(?<=\.)\s+/).find((x) => pattern.test(x));
  if (!s) throw new Error(`no sentence matching ${pattern}`);
  return s;
};
const definitionText = note(/^Migration definitions/i, "definitions");
const methods = note(/^Data sources and methods/i, "data sources");

// Every council's partners in the latest year, as one shared list of codes: councils A to
// Z by ONS's name, then Scotland and Northern Ireland.
const latestT1 = readT1(latestBook, byYear.get(latest).t1);
const partnerCodes = [
  ...[...siteCodes].sort((a, b) => latestT1.get(a).name.localeCompare(latestT1.get(b).name, "en-GB")),
  SCOTLAND,
  NORTHERN_IRELAND
];
for (const code of siteCodes) {
  const cells = latestMatrix.matrix.get(code);
  areas[code].latestIn = partnerCodes.map((p) => (p === code ? 0 : cells.get(p)));
}

const out = {
  source: {
    publisher: "Office for National Statistics",
    dataset: "Internal migration in England and Wales",
    title: coverLines[0],
    tables: `IM${latest}-T1 and IM${latest}-T2, and the same two tables for each earlier year`,
    published: coverLine(/originally published/i, "the publication date"),
    release: coverLine(/^Release number/i, "the release number"),
    geography: note(/^Geography/i, "geography"),
    licence: "Open Government Licence v3.0",
    licenceUrl: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
    landing: LANDING,
    editions: [...editions.values()].map(({ book, years: ys }) => ({
      file: book.name,
      years: ys,
      published: (() => {
        const all = book.wb.SheetNames.slice(0, 4).flatMap((n) => rows(book.wb, n).map((x) => clean(x[0])));
        return all.find((l) => /originally published|^Date published/i.test(l)) ?? all.find((l) => /revised backseries published/i.test(l)) ?? null;
      })(),
      sha256: book.sha,
      sourceUrl: book.input.sourceUrl
    }))
  },
  quotes: {
    definition: sentence(definitionText, /^Internal migration is defined/),
    excludes: sentence(definitionText, /exclude any moves within a single LA/),
    methods: sentence(methods, /administrative data/),
    crossBorder: sentence(note(/^Cross-border flows/i, "cross-border flows"), /agreed with/),
    matrix: sentence(note(/^Interpreting the table: Columns show the origin local authority/i, "the square matrix"), /^Columns show/)
  },
  usage:
    "Moves within the UK, each for the twelve months to 30 June of the year in `years`. For each council, `in` and `out` are ONS's own totals (table T1); `groupsIn` and `groupsOut` give, per year, the moves in from and out to each area in `groups`, each the sum of the rounded cells of the square matrix (table T2) for that area's councils, so they can differ from `in` and `out` by rounding. `latestIn` is the matrix row for the last year in full: moves in from each code in `partners`, 0 for the council itself. Moves out to a partner council in the last year are that council's `latestIn` entry for this one.",
  generatedBy: "scripts/build/build-internal-migration.mjs",
  years,
  latestYear: latest,
  groups,
  partners: partnerCodes,
  reconciliation: {
    rule:
      "For every council and year, ONS's net moves within the UK in the internal migration tables (T1) equal the net in table MYEB3 of the population estimates to within 1 move. Moves in and moves out each agree to within 1 move as well, except for the councils formed by merging councils since 2011, where both differ by the same few moves, so the net still agrees. The matrix cells for a council add up to its T1 moves in and out to within the rounding of each cell.",
    mergedCouncils: [...merged].sort(),
    mergedGrossLimit: MERGED_GROSS_LIMIT,
    largestGaps: gaps
  },
  areas
};

const text = JSON.stringify(out) + "\n";
if (/[\u2013\u2014]/.test(text)) throw new Error("output carries a dash character");
if (text.length > SIZE_LIMIT) throw new Error(`output is ${text.length} bytes, over ${SIZE_LIMIT}`);
writeFileSync(path.resolve(OUTPUT), text);
console.log(`wrote ${OUTPUT}: ${siteCodes.length} councils, mid-${years[0]} to mid-${latest}, ${statSync(path.resolve(OUTPUT)).size} bytes`);
console.log("largest gaps", gaps);
