/**
 * Read National Records of Scotland's 2022-based council area population projections, as
 * republished by Public Health Scotland (input phs_council_projections_2022 in
 * data/model/INPUTS.json, held file ca_pop_proj_01102025.csv).
 *
 * Returns persons by council, projection year, sex and single year of age 0 to 89, with
 * 90 and over as the last entry. Nothing is adjusted. It refuses unless every cell is a
 * whole number, each row adds to its own AllAges, the two sexes add to All, all 32
 * councils are there for every year, and the 32 add to the file's own Scotland row for
 * every year, sex and age.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseCsv } from "../../lib/csv-parser.mjs";
import { heldPath, loadManifest } from "./inputs.mjs";
import { SCOTLAND_CODE, scottishCouncils } from "./scotland-councils.mjs";

export const PHS_INPUT_ID = "phs_council_projections_2022";
export const PROJECTION_YEARS = Object.freeze(Array.from({ length: 26 }, (_, i) => 2022 + i));
export const PROJECTION_AGES = 91;

const AGE_COLUMNS = [...Array.from({ length: 90 }, (_, a) => `Age${a}`), "Age90plus"];
const COLUMNS = ["Year", "CA", "CAQF", "Sex", "SexQF", "AllAges", ...AGE_COLUMNS];
const SEXES = { Female: "F", Male: "M", All: "All" };

export function parsePhsProjections(text, { councils = scottishCouncils(), years = PROJECTION_YEARS } = {}) {
  const records = parseCsv(String(text).replace(/^\uFEFF/, ""));
  if (!records.length) throw new Error("the projections file is empty");
  const header = Object.keys(records[0]);
  if (JSON.stringify(header) !== JSON.stringify(COLUMNS)) {
    throw new Error(`unexpected columns: ${header.join(", ")}`);
  }
  const rows = new Map();
  for (const [i, r] of records.entries()) {
    const where = `line ${i + 2}`;
    const year = Number(r.Year);
    if (!years.includes(year)) throw new Error(`${where}: unexpected year "${r.Year}"`);
    if (r.CA !== SCOTLAND_CODE && !councils.has(r.CA)) throw new Error(`${where}: unknown council code "${r.CA}"`);
    if (!Object.hasOwn(SEXES, r.Sex)) throw new Error(`${where}: unknown sex "${r.Sex}"`);
    const ages = AGE_COLUMNS.map((c) => {
      if (!/^\d+$/.test(r[c])) throw new Error(`${where} ${c}: "${r[c]}" is not a whole number`);
      return Number(r[c]);
    });
    const total = ages.reduce((t, v) => t + v, 0);
    if (String(total) !== r.AllAges) throw new Error(`${where}: ages add to ${total}, AllAges says ${r.AllAges}`);
    const k = `${r.CA}|${year}|${SEXES[r.Sex]}`;
    if (rows.has(k)) throw new Error(`${where}: a second row for ${r.CA} ${year} ${r.Sex}`);
    rows.set(k, ages);
  }

  const get = (code, year, sex) => {
    const row = rows.get(`${code}|${year}|${sex}`);
    if (!row) throw new Error(`no row for ${code} ${year} ${sex}`);
    return row;
  };
  /** @returns {{ M: Record<number, number[]>, F: Record<number, number[]> }} */
  const area = () => ({ M: {}, F: {} });
  const scotland = area();
  const out = new Map([...councils.keys()].sort().map((code) => [code, area()]));
  for (const year of years) {
    for (const [code, rec] of [[SCOTLAND_CODE, scotland], ...out]) {
      const f = get(code, year, "F");
      const m = get(code, year, "M");
      const all = get(code, year, "All");
      for (let a = 0; a < PROJECTION_AGES; a++) {
        if (f[a] + m[a] !== all[a]) throw new Error(`${code} ${year} age ${a}: Female ${f[a]} and Male ${m[a]} do not add to All ${all[a]}`);
      }
      rec.F[year] = f;
      rec.M[year] = m;
    }
    for (const sex of ["F", "M"]) {
      for (let a = 0; a < PROJECTION_AGES; a++) {
        let sum = 0;
        for (const rec of out.values()) sum += rec[sex][year][a];
        if (sum !== scotland[sex][year][a]) {
          throw new Error(`${year} ${sex} age ${a}: the 32 councils add to ${sum}, the Scotland row says ${scotland[sex][year][a]}`);
        }
      }
    }
  }
  return { years: [...years], councils: out, scotland };
}

/** The held file, checked against its sha256 in data/model/INPUTS.json. */
export function loadPhsProjections(manifest = loadManifest()) {
  const input = manifest.inputs.find((i) => i.id === PHS_INPUT_ID);
  if (!input) throw new Error(`INPUTS.json has no input ${PHS_INPUT_ID}`);
  const bytes = readFileSync(heldPath(manifest, input));
  if (createHash("sha256").update(bytes).digest("hex") !== input.sha256) {
    throw new Error(`${input.storePath} does not match the sha256 in INPUTS.json`);
  }
  return parsePhsProjections(bytes.toString("utf8"));
}
