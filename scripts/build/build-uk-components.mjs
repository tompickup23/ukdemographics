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
 *   nrs    National Records of Scotland: not built yet. NRS's robots.txt disallows /media
 *          for all agents, so its workbooks are adopted from a browser download
 *          (scripts/fetch/adopt-nrs-components.mjs); a reader goes here once they are held.
 *
 * The file is written only if, for every publisher:
 *   (a) every area's account adds up exactly in every year, with the publisher's own
 *       "other changes": start + births - deaths + net migration + other = end;
 *   (b) every start and end population equals the figure the site already publishes for
 *       that area and year, from ONS's UK workbook (src/data/live/age-pyramids-uk.json,
 *       table MYEB3 for councils, MYEB4 for countries), so no area has two populations;
 *   (c) the councils sum to the publisher's country row, within the publisher's stated
 *       rounding, in every category that is a flow across the country's boundary.
 *       Moves between councils cancel in the country row, so the internal flows and the
 *       gross totals that include them are recorded as not summed, with the differences.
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
// Checks, the same for every publisher.
// ---------------------------------------------------------------------------------------

const publishers = [readNisra()];
const failures = [];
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
  const c = { accounts: 0, accountFailures: 0, derived: 0, derivedFailures: 0, populations: 0, populationFailures: 0, countrySums: 0, countrySumFailures: 0, notSummed: [], grossNet: [], continuity: 0 };

  const codes = Object.keys(p.areas).sort();
  if (!codes.includes(p.countryCode)) throw new Error(`${p.id}: no country row ${p.countryCode}`);
  const councils = codes.filter((k) => k.startsWith(p.councilPrefix));
  const ukCouncils = Object.keys(ukObserved.areas).filter((k) => k.startsWith(p.councilPrefix)).sort();
  if (JSON.stringify(councils) !== JSON.stringify(ukCouncils)) {
    throw new Error(`${p.id}: councils ${councils.join(",")} differ from age-pyramids-uk.json's ${ukCouncils.join(",")}`);
  }
  if (codes.length !== councils.length + 1) throw new Error(`${p.id}: areas other than the country and its councils: ${codes.join(",")}`);

  for (const code of codes) {
    const a = p.areas[code];
    const ons = code === p.countryCode ? ukObserved.countries[code] : ukObserved.areas[code];
    if (!ons) throw new Error(`${p.id}: ${code} is not in age-pyramids-uk.json`);
    if (clean(a.sourceName).toLowerCase() !== ons.name.toLowerCase()) throw new Error(`${p.id}: ${code} is "${a.sourceName}", ONS calls it "${ons.name}"`);
    const values = Object.fromEntries(keys.map((k) => [k, []]));
    const rowsOf = Object.fromEntries(keys.map((k) => [k, []]));
    for (const to of tos) {
      const y = a.byYear[to];
      if (!y) throw new Error(`${p.id}: ${code} has no year to mid-${to}`);
      for (const k of keys) {
        if (!y[k]) throw new Error(`${p.id}: ${code} to mid-${to} has no ${k}`);
        values[k].push(y[k].value);
        rowsOf[k].push(y[k].row);
      }
      const v = (k) => y[k].value;
      // (a) the account.
      const sum = v("start") + p.account.add.reduce((t, k) => t + v(k), 0) - p.account.subtract.reduce((t, k) => t + v(k), 0);
      c.accounts++;
      if (sum !== v("end")) {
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
    out.areas[code] = { publisher: p.id, name: ons.name, sourceName: a.sourceName, kind: code === p.countryCode ? "country" : "council", values, rows: rowsOf };
  }

  // (c) the councils against the country row.
  const country = out.areas[p.countryCode];
  for (const k of keys) {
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
  for (const k of ["internalIn", "internalOut", "internalNet"]) {
    if (country.values[k]?.some((v) => v !== 0)) failures.push(`(c) ${p.id}: the country row has internal moves`);
  }

  const { areas: _a, years: _y, ...rest } = p;
  out.publishers[p.id] = { ...rest, councils: councils.length };
  checks[p.id] = c;
  console.log(`${p.id}: (a) ${c.accounts} area-years, ${c.accountFailures} fail; ${c.derived} published totals, ${c.derivedFailures} fail; ${c.continuity} year joins`);
  console.log(`${p.id}: (b) ${c.populations} populations against ONS, ${c.populationFailures} differ`);
  console.log(`${p.id}: (c) ${c.countrySums} country sums within ${p.countryTolerance}, ${c.countrySumFailures} outside; ${c.notSummed.length} not-summed year-categories differ, as expected`);
  console.log(`${p.id}: gross in minus out differs from the published net in ${c.grossNet.length} area-year-flows`);
}

if (failures.length) {
  console.error(`Refusing to write ${OUT}:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}

const file = {
  dataset: "population_change_publishers",
  generatedBy: "scripts/build/build-uk-components.mjs",
  note: "Components of population change from each country's own publisher, as published, for the areas whose parts add up exactly in every year and whose populations equal ONS's UK workbook. values hold the publisher's figures, rows the sheet row of each figure, both one entry per year in toMidYears.",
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
