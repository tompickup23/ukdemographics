#!/usr/bin/env node
/**
 * Build the national control totals for the UK model: England, Wales, Scotland
 * and Northern Ireland by sex, single year of age (0 to 89, 90 meaning 90 and
 * over) and year, mid-2024 to mid-2061, from the ONS 2024-based national
 * population projections, principal projection.
 *
 *   node scripts/model/link_inputs.mjs --id ons_npp_2024_england_zip --id ons_npp_2024_wales_zip \
 *       --id ons_npp_2024_scotland_zip --id ons_npp_2024_northern_ireland_zip \
 *       --id ons_npp_2024_uk_zip --id ons_npp_2024_gb_zip
 *   node scripts/model/build_uk_national_totals.mjs [--to 2061] [--out data/model/uk_national_totals.json]
 *
 * Every value is ONS's own, unrounded and unadjusted; the only arithmetic is the
 * sum of ages 90 and over, done by readNppPopulation() as build_control_totals.mjs
 * does it. The output is gitignored; its hash goes in the run record of any run
 * that reads it. Nothing in the live v8.1 model reads it yet.
 *
 * The build stops, and writes nothing, unless:
 *   1. each file's bytes match the sha256 in data/model/INPUTS.json;
 *   2. each workbook's own cover names the edition, the area and the principal
 *      projection expected of it;
 *   3. every nation, sex, age and year is present, a number and not negative;
 *   4. the four nations add up to ONS's UK file, and England, Wales and Scotland
 *      to its Great Britain file, in every cell (SUM_TOLERANCE is nought);
 *   5. England here equals what build_control_totals.mjs reads, cell for cell.
 *
 * The method and the comparison with the mid-year estimates are in
 * docs/model/UK_NATIONAL_TOTALS.md.
 */
import { LAST_YEAR } from "./lib/projection-years.mjs";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listZip, readNppPopulation, unzipMember } from "./lib/control-totals-sources.mjs";
import { loadManifest } from "./lib/inputs.mjs";

export const EDITION = "2024-based";
export const SEXES = ["M", "F"];
export const AGES = Array.from({ length: 91 }, (_, i) => i);
export const NATIONS = ["England", "Wales", "Scotland", "Northern Ireland"];

/** The six files, each with the coverage its own cover must state, word for word. */
export const FILES = {
  England: { id: "ons_npp_2024_england_zip", coverage: "England", code: "E92000001" },
  Wales: { id: "ons_npp_2024_wales_zip", coverage: "Wales", code: "W92000004" },
  Scotland: { id: "ons_npp_2024_scotland_zip", coverage: "Scotland", code: "S92000003" },
  "Northern Ireland": { id: "ons_npp_2024_northern_ireland_zip", coverage: "Northern Ireland", code: "N92000002" },
  "United Kingdom": { id: "ons_npp_2024_uk_zip", coverage: "United Kingdom (UK)", code: "K02000001" },
  "Great Britain": { id: "ons_npp_2024_gb_zip", coverage: "Great Britain (GB)", code: "K03000001" },
};

/** ONS's own larger areas, each with the nations that must add up to it. */
export const UNIONS = {
  "United Kingdom": ["England", "Wales", "Scotland", "Northern Ireland"],
  "Great Britain": ["England", "Wales", "Scotland"],
};

/**
 * The largest gap allowed, in persons, between a sum of nations and ONS's own
 * figure for one sex, age and year: none. ONS's covers warn that data in its
 * tables "may not sum to totals because of rounding", but these six files do add
 * up: every cell to mid-2124 was equal when they were first read (30 December
 * 2026), at 90 and over too. So any gap at all means a wrong file or a wrong read.
 */
export const SUM_TOLERANCE = 0;

/** The value of a "Label: value" line on a workbook's cover sheet. */
export function coverValue(cover, label) {
  const line = cover.find((l) => l.toLowerCase().startsWith(`${label.toLowerCase()}:`));
  return line ? line.slice(label.length + 1).trim() : null;
}

/** Stop unless a workbook's own cover says it is the edition, area and variant expected. */
export function checkCover(cover, { coverage, where }) {
  const title = cover[0] ?? "";
  const got = { coverage: coverValue(cover, "Coverage"), projection: coverValue(cover, "Projection"), published: coverValue(cover, "Date published") };
  if (!title.includes(EDITION)) throw new Error(`${where}: expected the ${EDITION} edition, the cover says "${title}"`);
  if (got.coverage !== coverage) throw new Error(`${where}: expected coverage ${coverage}, the cover says "${got.coverage}"`);
  if (!/^principal projection$/i.test(got.projection ?? "")) throw new Error(`${where}: expected the principal projection, the cover says "${got.projection}"`);
  if (!got.published) throw new Error(`${where}: no publication date on the cover`);
  return { title, ...got };
}

/** Stop on a missing, non-numeric or negative cell. Returns the number of cells checked. */
export function checkCells(population, years, where) {
  let cells = 0;
  for (const s of SEXES) {
    for (const y of years) {
      const row = population[s]?.[y];
      if (!row) throw new Error(`${where}: no figures for ${s} mid-${y}`);
      if (row.length !== AGES.length) throw new Error(`${where}: ${s} mid-${y} has ${row.length} ages, expected ${AGES.length}`);
      for (const a of AGES) {
        const v = row[a];
        if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${where}: ${s} age ${a} mid-${y} is not a number`);
        if (v < 0) throw new Error(`${where}: ${s} age ${a} mid-${y} is negative (${v})`);
        cells += 1;
      }
    }
  }
  return cells;
}

/**
 * Compare a sum of nations with ONS's own figure in every cell. Stops on the
 * first cell outside the tolerance, naming it; otherwise returns what was compared.
 */
export function checkSum(nations, union, unionPopulation, parts, years) {
  let cells = 0;
  let largestGap = 0;
  for (const y of years) {
    for (const s of SEXES) {
      for (const a of AGES) {
        const sum = parts.reduce((acc, n) => acc + nations[n][s][y][a], 0);
        const own = unionPopulation[s][y][a];
        const gap = Math.abs(sum - own);
        // Written so that a figure that is not a number stops the build too.
        if (!(gap <= SUM_TOLERANCE)) throw new Error(`${union}: ${s} age ${a} mid-${y}: ${parts.join(" + ")} is ${sum}, ONS's own figure is ${own}`);
        largestGap = Math.max(largestGap, gap);
        cells += 1;
      }
    }
  }
  return { union, parts, cells, largestGap };
}

const sumOf = (a) => a.reduce((x, y) => x + y, 0);

/**
 * The projection's own figure beside the published mid-year estimate, for the
 * years both cover. The projection's base is mid-2024 as first estimated, so
 * later revisions of the estimates show here as differences: reported, not failed.
 */
export function compareWithEstimates(nations, estimates, years) {
  const out = {};
  for (const [nation, population] of Object.entries(nations)) {
    const rec = estimates.countries[FILES[nation].code];
    if (!rec) throw new Error(`the held estimates have no ${nation} (${FILES[nation].code})`);
    out[nation] = {};
    for (const y of years) {
      const i = estimates.years.indexOf(y);
      if (i < 0 || !population.M[y]) continue;
      let largest = { gap: 0, sex: null, age: null };
      let equal = 0;
      const byAge = { "0 to 17": 0, "18 to 34": 0, "35 to 64": 0, "65 and over": 0 };
      for (const s of SEXES) {
        for (const a of AGES) {
          const gap = population[s][y][a] - rec[s][i][a];
          if (gap === 0) equal += 1;
          if (Math.abs(gap) > Math.abs(largest.gap)) largest = { gap, sex: s, age: a };
          byAge[a < 18 ? "0 to 17" : a < 35 ? "18 to 34" : a < 65 ? "35 to 64" : "65 and over"] += gap;
        }
      }
      const projection = sumOf(population.M[y]) + sumOf(population.F[y]);
      const estimate = sumOf(rec.M[i]) + sumOf(rec.F[i]);
      out[nation][y] = { projection, estimate, difference: projection - estimate, differencePercent: Math.round(((projection - estimate) / estimate) * 1e6) / 1e4, differenceByAge: byAge, equalCells: equal, cells: AGES.length * 2, largestCell: largest };
    }
  }
  return out;
}

/** Read the principal projection from one ONS zip, checked against its own cover. */
export function readPrincipal(zipPath, coverage) {
  const members = listZip(zipPath).filter((m) => /(^|\/)[a-z]+_ppp_machine_readable\.xlsx$/i.test(m));
  if (members.length !== 1) throw new Error(`${zipPath}: expected one principal projection workbook, found ${members.length}`);
  const npp = readNppPopulation(unzipMember(zipPath, members[0]), members[0]);
  return { member: members[0], cover: checkCover(npp.cover, { coverage, where: members[0] }), years: npp.years, population: npp.population };
}

function main() {
  const args = process.argv.slice(2);
  const flag = (name, fallback) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : fallback;
  };
  const OUT = path.resolve(flag("out", "data/model/uk_national_totals.json"));
  const TO = Number(flag("to", LAST_YEAR));
  const ESTIMATES = "src/data/live/age-pyramids-uk.json";
  if (existsSync(OUT) && lstatSync(OUT).isSymbolicLink()) throw new Error(`refusing to write through a symlink: ${OUT}`);

  const manifest = loadManifest();
  const read = {};
  const sources = [];
  for (const [area, file] of Object.entries(FILES)) {
    const input = manifest.inputs.find((i) => i.id === file.id);
    if (!input) throw new Error(`${file.id} is not in data/model/INPUTS.json`);
    if (!existsSync(input.path)) throw new Error(`input missing: ${input.path} (run node scripts/model/link_inputs.mjs --id ${file.id})`);
    const sha256 = createHash("sha256").update(readFileSync(input.path)).digest("hex");
    if (sha256 !== input.sha256) throw new Error(`${input.path}: sha256 ${sha256.slice(0, 12)}... is not the ${input.sha256.slice(0, 12)}... in INPUTS.json`);
    read[area] = readPrincipal(input.path, file.coverage);
    sources.push({ id: file.id, area, file: input.path, sha256, member: read[area].member, ...read[area].cover });
    console.log(`  read ${area}: ${read[area].member}, ${read[area].years[0]} to ${read[area].years.at(-1)}`);
  }

  const first = read.England.years[0];
  const years = Array.from({ length: TO - first + 1 }, (_, i) => first + i);
  let cells = 0;
  for (const [area, r] of Object.entries(read)) cells += checkCells(r.population, years, `${area} (${r.member})`);
  const populations = Object.fromEntries(NATIONS.map((n) => [n, read[n].population]));
  const sums = Object.entries(UNIONS).map(([union, parts]) => checkSum(populations, union, read[union].population, parts, years));
  for (const s of sums) console.log(`  ${s.parts.length} nations against ONS's ${s.union}: ${s.cells} cells compared, largest gap ${s.largestGap}`);

  // England as build_control_totals.mjs reads it: its own path and member name, through the same reader.
  const englandZip = "data/raw/ons_npp_england/en1.zip";
  const v81Member = listZip(englandZip).find((m) => /^en_ppp_machine_readable\.xlsx$/i.test(m));
  const v81 = readNppPopulation(unzipMember(englandZip, v81Member), v81Member).population;
  for (const s of SEXES) for (const y of years) for (const a of AGES) {
    if (v81[s][y][a] !== read.England.population[s][y][a]) throw new Error(`England ${s} age ${a} mid-${y} is not what build_control_totals.mjs reads`);
  }

  const estimates = JSON.parse(readFileSync(ESTIMATES, "utf8"));
  const comparison = compareWithEstimates(Object.fromEntries(Object.keys(FILES).map((a) => [a, read[a].population])), estimates, years);

  const doc = {
    label: "ONS 2024-based national population projections, principal projection, by nation, sex and single year of age",
    meta: {
      builtAt: new Date().toISOString(),
      script: "scripts/model/build_uk_national_totals.mjs",
      construction: "ONS's own published figures, unrounded and unadjusted. The only arithmetic is the sum of ages 90 and over.",
      sources,
      checks: {
        cellsChecked: cells,
        tolerance: SUM_TOLERANCE,
        sums,
        englandEqualsControlTotalsReader: true,
      },
      estimates: { file: ESTIMATES, title: estimates.source.title, release: estimates.source.release, sha256: estimates.source.fileSha256, comparison },
    },
    years,
    ages: AGES,
    ageNote: "90 means 90 and over",
    sexes: SEXES,
    nations: Object.fromEntries(NATIONS.map((n) => [n, { code: FILES[n].code, ...Object.fromEntries(SEXES.map((s) => [s, Object.fromEntries(years.map((y) => [y, read[n].population[s][y]]))])) }])),
  };
  mkdirSync(path.dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(doc));
  console.log(`Written ${OUT} (${NATIONS.length} nations, mid-${years[0]} to mid-${TO})`);
  for (const [area, byYear] of Object.entries(comparison)) {
    for (const [y, c] of Object.entries(byYear)) {
      console.log(`  ${area} mid-${y}: projection ${c.projection.toLocaleString("en-GB")}, estimate ${c.estimate.toLocaleString("en-GB")}, difference ${c.difference.toLocaleString("en-GB")} (${c.differencePercent}%); ${c.equalCells} of ${c.cells} cells equal; ${c.equalCells === c.cells ? "no gap" : `largest gap ${c.largestCell.gap} at ${c.largestCell.sex} ${c.largestCell.age}`}`);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
