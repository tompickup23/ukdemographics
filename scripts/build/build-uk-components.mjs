/**
 * Components of population change from the publishers of Northern Ireland and Scotland,
 * written to src/data/live/population-change-publishers.json.
 *
 * New on 23 Dec 2026. ONS's UK workbook (myebtablesuk20112025.xlsx) carries parts for
 * Scotland's councils that miss the change in population by 10 or 20, so the site
 * refused them (population-change-uk.json). The publishers' own tables add up, so the
 * figures here are each publisher's, as published, with the publisher's own categories.
 *
 * Publishers, each read by one function below and held through data/model/INPUTS.json:
 *   nisra  Northern Ireland Statistics and Research Agency, "Mid-2025 population
 *          estimates: components of population change", sheet Flat, Northern Ireland and
 *          its 11 local government districts (scripts/fetch/fetch-nisra-components.mjs).
 *   ons    Office for National Statistics, the UK detailed time series (release MYE25UK),
 *          table MYEB5, the rows for the United Kingdom and Great Britain only. ONS is the
 *          only publisher of these two accounts. Scotland's migration figures in MYEB5 are
 *          whole hundreds, so the UK and Great Britain accounts miss the change in
 *          population by 100 in three years; Tom decided on 23 December 2026 to publish an
 *          account whose gap is within the publisher's stated rounding, with the gap shown
 *          as its own line, and to refuse anything larger.
 *   nrs    National Records of Scotland: not built yet. NRS's robots.txt disallows /media
 *          for all agents, so its workbooks are adopted from a browser download
 *          (scripts/fetch/adopt-nrs-components.mjs); a reader goes here once they are held.
 *
 * The file is written only if, for every publisher:
 *   (a) every area's account adds up in every year, with the publisher's own "other
 *       changes": start + births - deaths + net migration + other = end, exactly for
 *       NISRA; for ONS's UK and Great Britain rows within 100, and only where the same
 *       gap is in ONS's Scotland row and every Scottish migration figure is a whole
 *       hundred. The gap (end minus start and the parts) is written as its own series;
 *   (b) every start and end population equals the figure the site already publishes for
 *       that area and year, from ONS's UK workbook (src/data/live/age-pyramids-uk.json,
 *       table MYEB3 for councils, MYEB4 for countries), so no area has two populations;
 *   (c) the councils sum to the publisher's country row, within the publisher's stated
 *       rounding, in every category that is a flow across the country's boundary.
 *       Moves between councils cancel in the country row, so the internal flows and the
 *       gross totals that include them are recorded as not summed, with the differences.
 *       For ONS, every published cell of the UK row equals England and Wales plus
 *       Scotland plus Northern Ireland, and of the Great Britain row England and Wales
 *       plus Scotland, in the same table.
 * It also records where a publisher's gross in minus out differs from its own net.
 *
 *   node scripts/build/build-uk-components.mjs [--check]
 *
 * --check runs every check and writes nothing.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import XLSX from "xlsx";
import { heldPath, loadManifest } from "../model/lib/inputs.mjs";

const OUT = "src/data/live/population-change-publishers.json";
const checkOnly = process.argv.includes("--check");
const ukObserved = JSON.parse(readFileSync(path.resolve("src/data/live/age-pyramids-uk.json"), "utf8"));
const inputs = loadManifest();
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

function held(id, manifestFile) {
  const input = inputs.inputs.find((i) => i.id === id);
  if (!input) throw new Error(`INPUTS.json has no input ${id}`);
  const manifest = JSON.parse(readFileSync(path.resolve(manifestFile), "utf8"));
  const current = Object.entries(manifest.current ?? {}).find(([, c]) => c.fileSha256 === input.sha256);
  if (!current) throw new Error(`${manifestFile} has no current file with the hash INPUTS.json gives ${id}`);
  const bytes = readFileSync(heldPath(inputs, input));
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== input.sha256) throw new Error(`${input.path}: bytes do not match INPUTS.json`);
  return { input, manifest, fileName: current[0], current: current[1], bytes, sha };
}

// ---------------------------------------------------------------------------------------
// NISRA
// ---------------------------------------------------------------------------------------

/** NISRA's categories in the order of its own "sort" column, with a key for each. */
const NISRA_CATEGORIES = [
  ["start", "Starting population"],
  ["births", "Births"],
  ["deaths", "Deaths"],
  ["natural", "Natural Change"],
  ["internalIn", "Internal Inflows"],
  ["internalOut", "Internal Outflows"],
  ["internalNet", "Internal Net"],
  ["ukIn", "United Kingdom Inflows"],
  ["ukOut", "United Kingdom Outflows"],
  ["ukNet", "United Kingdom Net"],
  ["worldIn", "Rest of world Inflows"],
  ["worldOut", "Rest of world Outflows"],
  ["worldNet", "Rest of world Net"],
  ["totalIn", "Total Inflows"],
  ["totalOut", "Total Outflows"],
  ["totalNet", "Total Net"],
  ["other", "Other changes"],
  ["migrationAndOther", "Migration and other changes"],
  ["end", "End population"]
];

function readNisra() {
  const h = held("nisra_components_2025", "data/raw/manifests/nisra_components.json");
  const wb = XLSX.read(h.bytes, { sheets: ["Contents", "Flat", "Metadata"] });
  const rows = (name) => {
    if (!wb.Sheets[name]) throw new Error(`NISRA: sheet ${name} missing`);
    return XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null });
  };
  const contents = rows("Contents").map((r) => clean(r[0]));
  const title = contents[0];
  if (!/^MID-2025 POPULATION ESTIMATES: Components of population change$/.test(title)) throw new Error(`NISRA: unexpected title "${title}"`);
  // The Contents sheet's own notes on the data, quoted whole, each joined across the lines it spans.
  const notesStart = contents.indexOf("Notes on data:-");
  if (notesStart < 0) throw new Error("NISRA: Contents has no notes");
  const notes = [];
  for (const line of contents.slice(notesStart + 1)) {
    if (!line) continue;
    if (/^\d+\. /.test(line)) notes.push(line);
    else if (notes.length) notes[notes.length - 1] += ` ${line}`;
  }
  const note = (n) => {
    const t = notes.find((x) => x.startsWith(`${n}. `));
    if (!t) throw new Error(`NISRA: Contents note ${n} missing`);
    return t.replace(/^\d+\. /, "");
  };
  const meta = rows("Metadata").map((r) => clean(r[0]));
  const publishedLine = meta.find((l) => /were published on \d{1,2} [A-Z][a-z]+ \d{4}\.$/.test(l));
  if (!publishedLine) throw new Error("NISRA: Metadata has no publication sentence");
  const nextLine = meta.find((l) => /^The next mid-year estimates will be released in /.test(l));
  if (!nextLine) throw new Error("NISRA: Metadata has no next release sentence");
  // Metadata note 2 on migration, joined across its lines up to the bulletin reference.
  const m2 = meta.findIndex((l) => l.startsWith("2. The migration element"));
  if (m2 < 0) throw new Error("NISRA: Metadata note 2 missing");
  let migrationNote = "";
  for (const l of meta.slice(m2)) {
    if (!l || /webpage$/.test(l)) break;
    migrationNote += (migrationNote ? " " : "") + l;
  }
  migrationNote = migrationNote.replace(/^2\. /, "").replace(/ Further information is available in the Limitations section of the statistical bulletin:$/, "");

  const flat = rows("Flat");
  const header = flat[0].map(clean);
  const expected = ["area", "area_code", "area_name", "year", "category", "sort", "MYE"];
  if (JSON.stringify(header) !== JSON.stringify(expected)) throw new Error(`NISRA: Flat header is ${JSON.stringify(header)}`);
  const keyOf = new Map(NISRA_CATEGORIES.map(([k, label], i) => [label, { key: k, sort: i + 1 }]));
  const areas = {};
  const years = new Set();
  flat.slice(1).forEach((r, i) => {
    if (r.every((v) => v == null)) return;
    const [area, code, name, period, category, sort, value] = r;
    const m = /^(\d{4})\/(\d{4})$/.exec(clean(period));
    if (!m || Number(m[2]) !== Number(m[1]) + 1) throw new Error(`NISRA: Flat row ${i + 2}: period "${period}"`);
    const to = Number(m[2]);
    if (to < FIRST_TO) return;
    const cat = keyOf.get(clean(category));
    if (!cat || cat.sort !== Number(sort)) throw new Error(`NISRA: Flat row ${i + 2}: category "${category}" sort ${sort}`);
    if (!Number.isInteger(value)) throw new Error(`NISRA: Flat row ${i + 2}: value ${value} is not a whole number`);
    years.add(to);
    const a = (areas[code] ??= { sourceName: clean(name), group: clean(area), byYear: {} });
    const y = (a.byYear[to] ??= {});
    if (y[cat.key]) throw new Error(`NISRA: ${code} ${period} ${category} given twice`);
    y[cat.key] = { value, row: i + 2 };
  });

  const notice = h.current.pageNotice;
  if (!notice || !/error was identified/i.test(notice)) throw new Error("NISRA: the manifest holds no correction notice for the REVISED file");
  const corrected = /\((\d{1,2} [A-Z][a-z]+ \d{4})\)\.?$/.exec(notice)?.[1];
  if (!corrected) throw new Error("NISRA: the notice gives no date");
  // The notice names the workbook by its listed title, which holds a dash; the page quotes
  // the sentences after it, which say what was wrong and what changed.
  const what = /(A processing issue .*? no other outputs were impacted\.)/.exec(notice)?.[1];
  if (!what) throw new Error("NISRA: the notice no longer says what was corrected in the words this build quotes");

  return {
    id: "nisra",
    countryCode: "N92000002",
    councilPrefix: "N09",
    source: {
      publisher: "Northern Ireland Statistics and Research Agency",
      short: "NISRA",
      title: "Mid-2025 population estimates: components of population change",
      workbookTitle: title,
      sheet: "Flat",
      fileName: h.fileName,
      fileSha256: h.sha,
      sourceUrl: h.current.sourceUrl,
      landing: h.manifest.landing,
      methodologyUrl: "https://datavis.nisra.gov.uk/population/2025-methodology-report.html",
      licence: "Open Government Licence v3.0",
      licenceUrl: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
      published: /(\d{1,2} [A-Z][a-z]+ \d{4})/.exec(publishedLine)[1],
      publishedSentence: publishedLine,
      corrected,
      correctionNotice: what,
      nextPublication: nextLine,
      notes: { rounded: note(1), mayNotSum: note(2), precision: note(3) },
      migrationNote,
      rounding: 1
    },
    categories: NISRA_CATEGORIES.map(([key, label]) => ({ key, label })),
    // start + births - deaths + each net + other = end.
    account: { add: ["births", "internalNet", "ukNet", "worldNet", "other"], subtract: ["deaths"] },
    // Each gross pair and the net NISRA gives for it.
    flows: [["internalIn", "internalOut", "internalNet"], ["ukIn", "ukOut", "ukNet"], ["worldIn", "worldOut", "worldNet"], ["totalIn", "totalOut", "totalNet"]],
    // Totals NISRA publishes beside the parts, each checked as the sum it says it is.
    derived: [["natural", ["births"], ["deaths"]], ["totalNet", ["internalNet", "ukNet", "worldNet"], []], ["migrationAndOther", ["totalNet", "other"], []]],
    // Moves between districts cancel in the Northern Ireland row (NISRA gives 0 there), so
    // the internal flows and the totals that hold them are not summed.
    notSummed: ["internalIn", "internalOut", "totalIn", "totalOut"],
    countryTolerance: 0,
    areas,
    years: [...years].sort((a, b) => a - b)
  };
}

// The first year shown: the twelve months to mid-2012, the first year of ONS's series.
const FIRST_TO = 2012;

// ---------------------------------------------------------------------------------------
// ONS, table MYEB5 of the UK detailed time series: the UK and Great Britain rows.
// ---------------------------------------------------------------------------------------

const ONS_CATEGORIES = [
  // key, ONS's column name stem
  ["start", "population"],
  ["births", "births"],
  ["deaths", "deaths"],
  ["natural", "natchange"],
  ["internalNet", "internal_net"],
  ["internationalIn", "international_in"],
  ["internationalOut", "international_out"],
  ["internationalNet", "international_net"],
  ["other", "other_change"],
  ["end", "population"]
];
const UK = "K02000001";
const GB = "K03000001";
const EW = "K04000001";
const SCOTLAND = "S92000003";
const NI = "N92000002";
// Scotland's migration figures in MYEB5 are whole hundreds: the most an account holding
// them can miss its change by, and the most this build accepts.
const ONS_ROUNDING = 100;

function readOnsMyeb5() {
  const manifestFile = "data/raw/manifests/ons_mye_uk_timeseries.json";
  const input = inputs.inputs.find((i) => i.id === "ons_mye_uk_timeseries");
  if (!input) throw new Error("INPUTS.json has no input ons_mye_uk_timeseries");
  const manifest = JSON.parse(readFileSync(path.resolve(manifestFile), "utf8"));
  if (manifest.current?.fileSha256 !== input.sha256) throw new Error(`${manifestFile} and INPUTS.json name different files`);
  const bytes = readFileSync(heldPath(inputs, input));
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== input.sha256) throw new Error(`${input.path}: bytes do not match INPUTS.json`);
  if (ukObserved.source.fileSha256 !== sha) throw new Error("age-pyramids-uk.json was built from another edition of the UK workbook");
  const wb = XLSX.read(bytes, { sheets: ["Cover sheet", "Contents", "Notes", "MYEB5"] });
  const ws = (name) => wb.Sheets[name] ?? (() => { throw new Error(`ONS: sheet ${name} missing`); })();
  const cell = (name, r, c) => ws(name)[XLSX.utils.encode_cell({ r, c })]?.v;

  // The notes this page quotes, found by their number in column A, with the cell of the text.
  const notesWs = ws("Notes");
  const notesRange = XLSX.utils.decode_range(notesWs["!ref"]);
  const note = (n, startsWith) => {
    for (let r = notesRange.s.r; r <= notesRange.e.r; r++) {
      if (String(cell("Notes", r, 0) ?? "").trim() !== String(n)) continue;
      const text = clean(cell("Notes", r, 1));
      if (!text.startsWith(startsWith)) throw new Error(`ONS: note ${n} does not start "${startsWith}"`);
      return { number: n, text, sheet: "Notes", cell: XLSX.utils.encode_cell({ r, c: 1 }) };
    }
    throw new Error(`ONS: no note ${n}`);
  };
  const countryNotSum = note(12, "Inconsistency between country level and aggregated local authority estimates:");
  const internalMigration = note(13, "Internal migration:");
  const comparing = note(7, "Comparing mid-year population estimates changes:");

  const cover = XLSX.utils.sheet_to_json(ws("Cover sheet"), { header: 1, defval: null }).map((r) => clean(r[0])).filter(Boolean);
  const title = String(cell("Cover sheet", 0, 0)).split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join(". ");
  if (title !== ukObserved.source.title) throw new Error(`ONS: cover title "${title}" is not the one age-pyramids-uk.json gives`);
  const publishedSentence = cover.find((l) => /originally published/i.test(l));
  const nextPublication = cover.find((l) => /next publication/i.test(l));
  const consistentWith = cover.find((l) => /^The estimates contained here are consistent with/i.test(l));
  if (!publishedSentence || !nextPublication || !consistentWith) throw new Error("ONS: cover sheet sentences missing");
  const published = /(\d{1,2} [A-Z][a-z]+ \d{4})/.exec(publishedSentence)?.[1];
  if (!published) throw new Error("ONS: no publication date");
  const contents = XLSX.utils.sheet_to_json(ws("Contents"), { header: 1, defval: null }).find((r) => clean(r[0]) === "MYEB5");
  if (!contents) throw new Error("ONS: Contents has no MYEB5");

  // MYEB5: one row per country or union, a column per category and year.
  const range = XLSX.utils.decode_range(ws("MYEB5")["!ref"]);
  let headerRow = -1;
  for (let r = range.s.r; r <= range.s.r + 10 && headerRow < 0; r++) if (clean(cell("MYEB5", r, 0)) === "Code") headerRow = r;
  if (headerRow < 0) throw new Error("ONS: MYEB5 has no header row");
  const header = [];
  for (let c = range.s.c; c <= range.e.c; c++) header[c] = clean(cell("MYEB5", headerRow, c));
  const colOf = (name) => {
    const c = header.indexOf(name);
    if (c < 0) throw new Error(`ONS: MYEB5 has no column ${name}`);
    return c;
  };
  const rowOf = new Map();
  for (let r = headerRow + 1; r <= range.e.r; r++) {
    const code = clean(cell("MYEB5", r, 0));
    if (code) rowOf.set(code, r);
  }
  for (const code of [UK, GB, EW, SCOTLAND, NI]) if (!rowOf.has(code)) throw new Error(`ONS: MYEB5 has no row ${code}`);
  const lastTo = Number(/(\d{4})$/.exec(header.filter(Boolean).at(-1))?.[1]);
  const tos = [];
  for (let to = FIRST_TO; to <= lastTo; to++) tos.push(to);
  const columnFor = (key, stem, to) => `${stem}_${key === "start" ? to - 1 : to}`;
  const value = (code, column) => cell("MYEB5", rowOf.get(code), colOf(column));

  const areas = {};
  for (const code of [UK, GB]) {
    const r = rowOf.get(code);
    const a = (areas[code] = { sourceName: clean(cell("MYEB5", r, 1)), group: "MYEB5", byYear: {} });
    for (const to of tos) {
      const y = (a.byYear[to] = {});
      for (const [key, stem] of ONS_CATEGORIES) {
        const column = columnFor(key, stem, to);
        const v = value(code, column);
        if (!Number.isInteger(v)) throw new Error(`ONS: MYEB5 ${code} ${column} is ${v}, not a whole number`);
        y[key] = { value: v, row: r + 1, cell: XLSX.utils.encode_cell({ r, c: colOf(column) }) };
      }
      // ONS gives no gross internal moves for the UK or Great Britain: the cells say so.
      for (const stem of ["internal_in", "internal_out"]) {
        const v = value(code, `${stem}_${to}`);
        if (v !== "NO DATA") throw new Error(`ONS: MYEB5 ${code} ${stem}_${to} is ${v}; this build expects "NO DATA"`);
      }
    }
  }

  // (c) for ONS: the unions are the sums of the countries in every published cell.
  const unionChecks = { cells: 0, failures: 0 };
  const members = { [UK]: [EW, SCOTLAND, NI], [GB]: [EW, SCOTLAND] };
  for (const [code, parts] of Object.entries(members)) {
    for (let c = 2; c < header.length; c++) {
      if (!header[c]) continue;
      const u = value(code, header[c]);
      if (u === "NO DATA") continue;
      const s = parts.reduce((t, p) => t + value(p, header[c]), 0);
      unionChecks.cells++;
      if (s !== u) {
        unionChecks.failures++;
        failures.push(`(c) ons ${code} ${header[c]}: ONS gives ${u}, its countries give ${s}`);
      }
    }
  }

  // The reason the rounding is 100: every Scottish migration figure is a whole hundred, and
  // Scotland's own row misses its change in the same years and by the same amounts.
  const scotMigration = header.filter((h) => /^(internal|international)_(in|out|net)_\d{4}$/.test(h));
  const notHundreds = scotMigration.filter((h) => value(SCOTLAND, h) % ONS_ROUNDING !== 0);
  if (notHundreds.length) failures.push(`(a) ons: Scotland's migration in MYEB5 is not all whole hundreds (${notHundreds.join(", ")}), so a gap of ${ONS_ROUNDING} is not its rounding`);
  const scotlandGap = Object.fromEntries(tos.map((to) => {
    const v = (stem) => value(SCOTLAND, `${stem}_${to}`);
    return [to, value(SCOTLAND, `population_${to}`) - (value(SCOTLAND, `population_${to - 1}`) + v("births") - v("deaths") + v("internal_net") + v("international_net") + v("other_change"))];
  }));

  return {
    id: "ons",
    countryCode: UK,
    councilPrefix: null,
    countries: [UK, GB],
    source: {
      publisher: "Office for National Statistics",
      short: "ONS",
      title: "Population estimates, detailed time series 2011 to 2025, United Kingdom",
      workbookTitle: title,
      tableTitle: clean(contents[1]),
      sheet: "MYEB5",
      fileName: manifest.current.fileName,
      fileSha256: sha,
      sourceUrl: manifest.current.sourceUrl,
      landing: manifest.landing,
      licence: "Open Government Licence v3.0",
      licenceUrl: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
      release: ukObserved.source.release,
      published,
      publishedSentence,
      nextPublication,
      consistentWith,
      quotedNotes: { countryNotSum, internalMigration, comparing },
      rounding: ONS_ROUNDING,
      roundedArea: SCOTLAND,
      roundedSentence: `Every migration figure for Scotland in table MYEB5, moves in, moves out and net, within the UK and to and from outside it, in every year, is a whole number of hundreds.`
    },
    // ONS's own column names, without the year: "population" heads both the start and the end.
    categories: ONS_CATEGORIES.map(([key, stem]) => ({ key, label: stem })),
    account: { add: ["births", "internalNet", "internationalNet", "other"], subtract: ["deaths"] },
    flows: [["internationalIn", "internationalOut", "internationalNet"]],
    derived: [["natural", ["births"], ["deaths"]]],
    notSummed: [],
    countryTolerance: 0,
    gapTolerance: ONS_ROUNDING,
    scotlandGap,
    unionChecks,
    areas,
    years: tos
  };
}

// ---------------------------------------------------------------------------------------
// Checks, the same for every publisher.
// ---------------------------------------------------------------------------------------

const failures = [];
const publishers = [readNisra(), readOnsMyeb5()];
const out = { publishers: {}, areas: {} };
const checks = {};
let years = null;

for (const p of publishers) {
  const tos = p.years;
  if (tos[0] !== FIRST_TO) throw new Error(`${p.id}: first year to mid-${tos[0]}, expected mid-${FIRST_TO}`);
  for (let i = 1; i < tos.length; i++) if (tos[i] !== tos[i - 1] + 1) throw new Error(`${p.id}: years not consecutive`);
  const ys = [tos[0] - 1, ...tos];
  if (years && JSON.stringify(years) !== JSON.stringify(ys)) throw new Error(`${p.id}: years differ from the other publishers'`);
  years = ys;
  const keys = p.categories.map((c) => c.key);
  const c = { accounts: 0, accountFailures: 0, derived: 0, derivedFailures: 0, populations: 0, populationFailures: 0, countrySums: 0, countrySumFailures: 0, notSummed: [], grossNet: [], continuity: 0, gaps: [] };
  if (p.unionChecks) c.unionCells = p.unionChecks.cells, c.unionFailures = p.unionChecks.failures;

  const codes = Object.keys(p.areas).sort();
  if (!codes.includes(p.countryCode)) throw new Error(`${p.id}: no country row ${p.countryCode}`);
  const countryCodes = p.countries ?? [p.countryCode];
  // A publisher with no councils here (ONS's UK and Great Britain rows) has only its countries.
  const councils = p.councilPrefix ? codes.filter((k) => k.startsWith(p.councilPrefix)) : [];
  if (p.councilPrefix) {
    const ukCouncils = Object.keys(ukObserved.areas).filter((k) => k.startsWith(p.councilPrefix)).sort();
    if (JSON.stringify(councils) !== JSON.stringify(ukCouncils)) {
      throw new Error(`${p.id}: councils ${councils.join(",")} differ from age-pyramids-uk.json's ${ukCouncils.join(",")}`);
    }
  }
  if (codes.length !== councils.length + countryCodes.length) throw new Error(`${p.id}: areas other than the countries and councils: ${codes.join(",")}`);

  for (const code of codes) {
    const a = p.areas[code];
    const isCountry = countryCodes.includes(code);
    const ons = isCountry ? ukObserved.countries[code] : ukObserved.areas[code];
    if (!ons) throw new Error(`${p.id}: ${code} is not in age-pyramids-uk.json`);
    if (clean(a.sourceName).toLowerCase() !== ons.name.toLowerCase()) throw new Error(`${p.id}: ${code} is "${a.sourceName}", ONS calls it "${ons.name}"`);
    const values = Object.fromEntries(keys.map((k) => [k, []]));
    const rowsOf = Object.fromEntries(keys.map((k) => [k, []]));
    const cellsOf = Object.fromEntries(keys.map((k) => [k, []]));
    const gap = [];
    for (const to of tos) {
      const y = a.byYear[to];
      if (!y) throw new Error(`${p.id}: ${code} has no year to mid-${to}`);
      for (const k of keys) {
        if (!y[k]) throw new Error(`${p.id}: ${code} to mid-${to} has no ${k}`);
        values[k].push(y[k].value);
        rowsOf[k].push(y[k].row);
        if (y[k].cell) cellsOf[k].push(y[k].cell);
      }
      const v = (k) => y[k].value;
      // (a) the account.
      const sum = v("start") + p.account.add.reduce((t, k) => t + v(k), 0) - p.account.subtract.reduce((t, k) => t + v(k), 0);
      c.accounts++;
      const g = v("end") - sum;
      gap.push(g);
      // A gap is accepted only within the publisher's stated rounding, and for ONS only where
      // Scotland's own row has the same gap in the same year.
      const withinRounding = g !== 0 && p.gapTolerance > 0 && Math.abs(g) <= p.gapTolerance && p.scotlandGap?.[to] === g;
      if (withinRounding) c.gaps.push({ code, name: ons.name, to, gap: g });
      else if (g !== 0) {
        c.accountFailures++;
        failures.push(`(a) ${p.id} ${code} to mid-${to}: the parts give ${sum}, the end population is ${v("end")}`);
      }
      for (const [k, plus, minus] of p.derived) {
        c.derived++;
        const s = plus.reduce((t, x) => t + v(x), 0) - minus.reduce((t, x) => t + v(x), 0);
        if (s !== v(k)) {
          c.derivedFailures++;
          failures.push(`(a) ${p.id} ${code} to mid-${to}: ${k} is ${v(k)}, its parts give ${s}`);
        }
      }
      for (const [i, o, n] of p.flows) {
        const d = v(i) - v(o) - v(n);
        if (d !== 0) c.grossNet.push({ code, name: ons.name, to, flow: n, inMinusOut: v(i) - v(o), net: v(n) });
      }
      // (b) the populations ONS publishes for the same area and year.
      const yi = ukObserved.years.indexOf(to);
      if (yi < 1) throw new Error(`age-pyramids-uk.json has no mid-${to}`);
      for (const [k, onsValue, label] of [["start", ons.totals[yi - 1], `mid-${to - 1}`], ["end", ons.totals[yi], `mid-${to}`]]) {
        c.populations++;
        if (v(k) !== onsValue) {
          c.populationFailures++;
          failures.push(`(b) ${p.id} ${code} ${label}: ${p.source.short} ${v(k)}, ONS ${onsValue}`);
        }
      }
    }
    // Each year starts where the last ended.
    for (let i = 1; i < tos.length; i++) {
      c.continuity++;
      if (values.start[i] !== values.end[i - 1]) failures.push(`(a) ${p.id} ${code}: mid-${tos[i] - 1} ends at ${values.end[i - 1]}, the next year starts at ${values.start[i]}`);
    }
    out.areas[code] = { publisher: p.id, name: ons.name, sourceName: a.sourceName, kind: isCountry ? "country" : "council", values, rows: rowsOf };
    if (Object.values(cellsOf).some((x) => x.length)) out.areas[code].cells = cellsOf;
    // The gap, worked out here as the end population minus the start and the parts: only
    // for a publisher whose accounts may miss by its rounding. It is not a published figure.
    if (p.gapTolerance > 0) out.areas[code].gap = gap;
  }

  // (c) the councils against the country row.
  const country = out.areas[p.countryCode];
  for (const k of councils.length ? keys : []) {
    tos.forEach((to, i) => {
      const s = councils.reduce((t, code) => t + out.areas[code].values[k][i], 0);
      const d = s - country.values[k][i];
      if (p.notSummed.includes(k)) {
        if (d !== 0) c.notSummed.push({ key: k, to, councils: s, country: country.values[k][i] });
        return;
      }
      c.countrySums++;
      if (Math.abs(d) > p.countryTolerance) {
        c.countrySumFailures++;
        failures.push(`(c) ${p.id} ${k} to mid-${to}: the councils give ${s}, the country row ${country.values[k][i]}`);
      }
    });
  }
  // The country row's internal flows are nil: moves between councils stay inside it.
  // ONS's UK row prints an internal net, which its note 13 explains, so this holds for councils' countries only.
  if (councils.length) for (const k of ["internalIn", "internalOut", "internalNet"]) {
    if (country.values[k]?.some((v) => v !== 0)) failures.push(`(c) ${p.id}: the country row has internal moves`);
  }

  const { areas: _a, years: _y, unionChecks: _u, ...rest } = p;
  out.publishers[p.id] = { ...rest, councils: councils.length };
  checks[p.id] = c;
  console.log(`${p.id}: (a) ${c.accounts} area-years, ${c.accountFailures} fail; ${c.derived} published totals, ${c.derivedFailures} fail; ${c.continuity} year joins`);
  console.log(`${p.id}: (b) ${c.populations} populations against ONS, ${c.populationFailures} differ`);
  console.log(`${p.id}: (c) ${c.countrySums} country sums within ${p.countryTolerance}, ${c.countrySumFailures} outside; ${c.notSummed.length} not-summed year-categories differ, as expected`);
  console.log(`${p.id}: gross in minus out differs from the published net in ${c.grossNet.length} area-year-flows`);
  if (p.gapTolerance > 0) console.log(`${p.id}: ${c.gaps.length} area-years miss the change within ${p.gapTolerance}: ${c.gaps.map((g) => `${g.code} ${g.to} ${g.gap}`).join(", ")}`);
  if (p.unionChecks) console.log(`${p.id}: (c) ${p.unionChecks.cells} union cells against the countries' sum, ${p.unionChecks.failures} differ`);
}

if (failures.length) {
  console.error(`Refusing to write ${OUT}:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}

const file = {
  dataset: "population_change_publishers",
  generatedBy: "scripts/build/build-uk-components.mjs",
  note: "Components of population change from each country's own publisher, as published, for the areas whose parts add up in every year (exactly, or for ONS's UK and Great Britain rows within the 100 to which Scotland's migration is rounded) and whose populations equal ONS's UK workbook. values hold the publisher's figures, rows the sheet row of each figure and cells, where given, its cell; gap, where given, is end minus start and the parts, worked out by this build. Each is one entry per year in toMidYears.",
  years,
  toMidYears: years.slice(1),
  publishers: out.publishers,
  checks,
  areas: Object.fromEntries(Object.entries(out.areas).sort(([a], [b]) => a.localeCompare(b)))
};
if (checkOnly) {
  console.log("--check: every check passed; nothing written");
} else {
  writeFileSync(path.resolve(OUT), JSON.stringify(file, null, 1) + "\n");
  console.log(`wrote ${OUT}`);
}
