/**
 * The DfE School Census file the model reads, and which edition it is.
 *
 * DfE, "Schools, pupils and their characteristics", data set "Pupil characteristics
 * - number of pupils by ethnicity and language" (spc_pupils_ethnicity_and_language).
 * Read by validate_schools.mjs (the calibration, model step 2.1) and
 * integrate_schools_compare.mjs (step 4.10).
 *
 * The edition a v8.1 run reads is declared once, in data/model/INPUTS.json:
 *
 *   "editions": { "schoolCensus": "<input id>" }
 *
 * and that input carries "edition" (for example "2025/26") and "timePeriod" (DfE's
 * time_period code, "202526"). Next year's refresh is a new input entry and a new id
 * on that one line. The edition a page or the methodology prints is read from the
 * file's own time_period column, never from a string in code; a file whose
 * time_period does not match the declared edition stops the run.
 *
 * Columns are found by header name. The 2025/26 file starts with a byte order mark
 * and adds pcon_code and pcon_name before phase_type_grouping, and in every edition
 * some council names are quoted because they hold a comma ("Bristol, City of"), so
 * reading columns by position, as these scripts did until December 2026, shifted
 * those rows and dropped those councils.
 */
import { existsSync, readFileSync } from "node:fs";

export const REQUIRED_COLUMNS = Object.freeze([
  "time_period", "geographic_level", "new_la_code", "la_name",
  "phase_type_grouping", "ethnicity_minor", "language", "headcount",
]);

/** One CSV line into fields, honouring double quotes. */
export function parseCsvLine(line) {
  const out = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { out.push(field); field = ""; }
    else field += ch;
  }
  out.push(field);
  return out;
}

/** "202526" -> "2025/26". Anything else throws. */
export function editionFromTimePeriod(tp) {
  const m = /^(\d{4})(\d{2})$/.exec(String(tp));
  if (!m) throw new Error(`School Census time_period "${tp}" is not of the form yyyyyy (for example 202526)`);
  const start = Number(m[1]);
  if ((start + 1) % 100 !== Number(m[2])) throw new Error(`School Census time_period "${tp}" is not one academic year`);
  return `${m[1]}/${m[2]}`;
}

/**
 * The School Census input a v8.1 run reads, from INPUTS.json's "editions" pointer.
 * Throws if the pointer, the input or its edition fields are missing or disagree.
 */
export function declaredSchoolCensus(manifest) {
  const id = manifest?.editions?.schoolCensus;
  if (!id) throw new Error('data/model/INPUTS.json has no "editions.schoolCensus"');
  const input = (manifest.inputs ?? []).find((i) => i.id === id);
  if (!input) throw new Error(`data/model/INPUTS.json: editions.schoolCensus names ${id}, which is not an input`);
  if (!input.edition || !input.timePeriod) throw new Error(`data/model/INPUTS.json: input ${id} lacks "edition" or "timePeriod"`);
  if (editionFromTimePeriod(input.timePeriod) !== input.edition) {
    throw new Error(`data/model/INPUTS.json: input ${id} says edition ${input.edition} but timePeriod ${input.timePeriod}`);
  }
  return input;
}

/**
 * Read the local authority rows of a pupils by ethnicity and language file.
 *
 * @param {string} file
 * @param {{ edition?: string }} [opts] edition the caller expects ("2025/26"); when
 *   given, a file of any other edition throws
 * The edition is the newest time_period in the file; only its rows are returned.
 * @returns {{ edition: string, timePeriod: string, years: string[], rows: Array<{ laCode: string, laName: string, phase: string, ethnicity: string, language: string, headcount: number }> }}
 */
export function readSchoolCensus(file, { edition } = {}) {
  if (!existsSync(file)) throw new Error(`School Census file not found: ${file}`);
  const lines = readFileSync(file, "utf8").replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error(`${file}: no rows`);
  const header = parseCsvLine(lines[0]).map((h) => h.trim());
  const col = {};
  for (const name of REQUIRED_COLUMNS) {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`${file}: no "${name}" column (header: ${header.join(",")})`);
    col[name] = i;
  }
  const periods = new Set();
  const rows = [];
  for (let n = 1; n < lines.length; n++) {
    const f = parseCsvLine(lines[n]);
    if (f.length !== header.length) throw new Error(`${file}: line ${n + 1} has ${f.length} fields, the header ${header.length}`);
    const period = f[col.time_period].trim();
    periods.add(period);
    if (f[col.geographic_level].trim() !== "Local authority") continue;
    const headcount = f[col.headcount].trim();
    rows.push({
      period,
      laCode: f[col.new_la_code].trim(),
      laName: f[col.la_name].trim(),
      phase: f[col.phase_type_grouping].trim(),
      ethnicity: f[col.ethnicity_minor].trim(),
      language: f[col.language].trim(),
      // DfE suppression markers ("c", "z", "x") count as none, as before.
      headcount: /^\d+$/.test(headcount) ? Number(headcount) : 0,
    });
  }
  // A release carries its earlier years too; its edition is the newest year, and
  // only that year's rows are returned.
  for (const p of periods) editionFromTimePeriod(p);
  const timePeriod = [...periods].sort().at(-1);
  const fileEdition = editionFromTimePeriod(timePeriod);
  if (edition && edition !== fileEdition) {
    throw new Error(`${file} is the ${fileEdition} School Census; the run declares ${edition}`);
  }
  const latest = rows.filter((r) => r.period === timePeriod).map(({ period, ...r }) => r);
  if (latest.length === 0) throw new Error(`${file}: no local authority rows for ${fileEdition}`);
  return { edition: fileEdition, timePeriod, years: [...periods].sort().map(editionFromTimePeriod), rows: latest };
}
