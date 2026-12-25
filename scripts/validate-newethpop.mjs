#!/usr/bin/env node
/**
 * NEWETHPOP against Census 2021: how far the University of Leeds projection's 2021
 * year missed the share of each council's population in its WBI group.
 *
 * This is this site's own computation from NEWETHPOP's published file. The Leeds team
 * compared the projection with the Census for England as a whole (Rees, Norman, Price
 * and Webb, 2024, Table 1). This scores it council by council.
 *
 * Inputs (held outside git, found through data/model/INPUTS.json and checked by sha256):
 *   newethpop_population_2021  NEWETHPOP, Population2021_LEEDS2.csv (UK Data Service
 *                              ReShare 852508): one row per area and ethnic group, persons
 *                              by sex and single year of age, on 2011 council codes.
 *   census2021_ts021           ONS Census 2021 table TS021, ethnic group, by council
 *                              (April 2023 codes), counts of usual residents.
 *
 * The group. NEWETHPOP's own ethnic group document (NewETHPOPEthnicgroups.docx, deposited
 * with ReShare 852508) defines WBI as "White: British, Irish, Gypsy, Irish Traveller" and
 * maps it to the 2011 England and Wales categories White: English/Welsh/Scottish/Northern
 * Irish/British, White: Irish and White: Gypsy or Irish Traveller. So WBI is scored against
 * the Census 2021 count of those three categories together, never against White British
 * alone. The share's denominator is the sum of all twelve NEWETHPOP groups.
 *
 * The areas. Every council with a profile on this site (ethnic-projections.json) is
 * matched to NEWETHPOP's file:
 *   direct     the council's code is in NEWETHPOP's file;
 *   recoded    the council's code was reissued after 2011 with a small boundary change,
 *              so NEWETHPOP holds it under its 2011 code (scripts/model/geography/
 *              lad11-successors.json, the model's own lookup);
 *   merged     the council was formed after 2011 from whole districts: NEWETHPOP's
 *              predecessor districts are summed (the same lookup, with the April 2023
 *              changes from src/data/lookups/lad22-to-lad23.json);
 *   pair       NEWETHPOP projects two councils as one area (City of London with
 *              Westminster, Cornwall with the Isles of Scilly): the pair is scored once,
 *              against the two councils' summed Census figures.
 * The script stops if any council cannot be matched, if any NEWETHPOP group code is not
 * one of the twelve, if an area lacks a group, or if any group sums to zero.
 *
 *   node scripts/validate-newethpop.mjs [--out <file>]
 *
 * Writes src/data/live/newethpop-validation.json by default.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseCsv } from "./lib/csv-parser.mjs";
import { heldPath, loadManifest } from "./model/lib/inputs.mjs";
import { successors2011 } from "./model/lib/geography.mjs";

/** NEWETHPOP's twelve groups, as its ethnic group document lists them. */
export const NEWETHPOP_GROUPS = ["WBI", "WHO", "MIX", "IND", "PAK", "BAN", "CHI", "OAS", "BLA", "BLC", "OBL", "OTH"];

/** The Census 2021 TS021 categories NEWETHPOP's WBI corresponds to. */
export const TS021 = {
  total: "Total: All usual residents",
  whiteBritish: "White: English, Welsh, Scottish, Northern Irish or British",
  whiteIrish: "White: Irish",
  gypsyIrishTraveller: "White: Gypsy or Irish Traveller",
};

export const GROUP_DEFINITION = {
  newethpopGroup: "WBI",
  definition: "White: British, Irish, Gypsy, Irish Traveller",
  census2021Categories: [TS021.whiteBritish, TS021.whiteIrish, TS021.gypsyIrishTraveller],
  source:
    "NEWETHPOP, NewETHPOPEthnicgroups.docx (University of Leeds, UK Data Service ReShare 852508), the document's one table, \"NewETHPOP ethnic groups and how they relate to 2011 ethnic census classifications\", row WBI",
  denominator: "the sum of all twelve NEWETHPOP groups: " + NEWETHPOP_GROUPS.join(", "),
};

export const AREA_RULE =
  "Every council with a profile on this site, matched to NEWETHPOP's file on 2011 codes. Direct: the code is in the file. Recoded: the council's code was reissued after 2011 with a small boundary change, and it is read under its 2011 code (scripts/model/geography/lad11-successors.json). Merged: a council formed after 2011 from whole districts is scored on the sum of NEWETHPOP's predecessor districts. Pair: NEWETHPOP projects City of London with Westminster and Cornwall with the Isles of Scilly as one area each, and each pair is scored once against the two councils' summed Census 2021 counts. Each unit counts once in every summary figure.";

const sumAges = (row, ageColumns) => {
  let t = 0;
  for (const c of ageColumns) {
    const v = row[c] === "" ? NaN : Number(row[c]);
    if (!Number.isFinite(v)) throw new Error(`NEWETHPOP: ${row["LAD.code"]} ${row["ETH.group"]} column ${c} is not a number: ${row[c]}`);
    t += v;
  }
  return t;
};

/**
 * NEWETHPOP's file as a map from its area code (which may join two codes with "+") to
 * the name and the persons in each of the twelve groups. Throws on an unknown group, an
 * area without all twelve groups, a repeated group, or a group that sums to zero.
 */
export function readNewethpop(text) {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error("NEWETHPOP: the file has no rows");
  const header = Object.keys(rows[0]);
  for (const col of ["LAD.name", "LAD.code", "ETH.group"]) {
    if (!header.includes(col)) throw new Error(`NEWETHPOP: no ${col} column`);
  }
  const ageColumns = header.filter((h) => /^[MF]\d+p?$/.test(h));
  if (ageColumns.length !== 202) throw new Error(`NEWETHPOP: expected 202 sex and age columns, found ${ageColumns.length}`);
  const areas = new Map();
  const totals = Object.fromEntries(NEWETHPOP_GROUPS.map((g) => [g, 0]));
  for (const row of rows) {
    const code = row["LAD.code"];
    const g = row["ETH.group"];
    if (!code) throw new Error("NEWETHPOP: a row has no area code");
    if (!NEWETHPOP_GROUPS.includes(g)) throw new Error(`NEWETHPOP: group code ${g} (area ${code}) is not one of ${NEWETHPOP_GROUPS.join(", ")}`);
    if (!areas.has(code)) areas.set(code, { name: row["LAD.name"], groups: {} });
    const a = areas.get(code);
    if (a.name !== row["LAD.name"]) throw new Error(`NEWETHPOP: ${code} is named both ${a.name} and ${row["LAD.name"]}`);
    if (g in a.groups) throw new Error(`NEWETHPOP: ${code} has group ${g} twice`);
    a.groups[g] = sumAges(row, ageColumns);
    totals[g] += a.groups[g];
  }
  for (const [code, a] of areas) {
    const missing = NEWETHPOP_GROUPS.filter((g) => !(g in a.groups));
    if (missing.length) throw new Error(`NEWETHPOP: ${code} lacks ${missing.join(", ")}`);
  }
  const zero = NEWETHPOP_GROUPS.filter((g) => !(totals[g] > 0));
  if (zero.length) throw new Error(`NEWETHPOP: group ${zero.join(", ")} sums to zero across the file`);
  return areas;
}

/** TS021 counts by council: total and the three categories WBI corresponds to. */
export function readTs021(text) {
  const out = new Map();
  const wanted = new Map(Object.entries(TS021).map(([k, v]) => [v, k]));
  for (const row of parseCsv(text)) {
    const key = wanted.get(row.C2021_ETH_20_NAME);
    if (!key) continue;
    const code = row.GEOGRAPHY_CODE;
    if (!out.has(code)) out.set(code, { name: row.GEOGRAPHY_NAME });
    const v = Number(row.OBS_VALUE);
    if (!Number.isInteger(v)) throw new Error(`TS021: ${code} ${row.C2021_ETH_20_NAME} is not a count`);
    out.get(code)[key] = v;
  }
  for (const [code, c] of out) {
    for (const k of Object.keys(TS021)) if (c[k] == null) throw new Error(`TS021: ${code} has no ${TS021[k]}`);
  }
  return out;
}

const sumGroups = (list) => {
  const g = Object.fromEntries(NEWETHPOP_GROUPS.map((k) => [k, 0]));
  for (const a of list) for (const k of NEWETHPOP_GROUPS) g[k] += a.groups[k];
  return g;
};

/**
 * Units to score: every council in `councils` once, joined to NEWETHPOP's areas by the
 * rules in AREA_RULE. Throws when a council cannot be matched or a NEWETHPOP area would
 * be used twice.
 *
 * @param {Map<string, {name:string, groups:Record<string,number>}>} nep
 * @param {Record<string,string>} councils code -> name
 * @param {Record<string,string[]>} successors current code -> 2011 codes
 */
export function buildUnits(nep, councils, successors) {
  const pairOf = new Map();
  for (const code of nep.keys()) {
    if (code.includes("+")) for (const part of code.split("+")) pairOf.set(part, code);
  }
  const used = new Map();
  const units = [];
  const done = new Set();
  const use = (nepCode, council) => {
    if (used.has(nepCode) && used.get(nepCode) !== council) {
      throw new Error(`NEWETHPOP area ${nepCode} would be scored for both ${used.get(nepCode)} and ${council}`);
    }
    used.set(nepCode, council);
  };
  for (const code of Object.keys(councils).sort()) {
    if (done.has(code)) continue;
    if (nep.has(code)) {
      use(code, code);
      units.push({ id: code, join: "direct", members: [code], newethpopCodes: [code] });
    } else if (pairOf.has(code)) {
      const nepCode = pairOf.get(code);
      const members = nepCode.split("+");
      const absent = members.filter((m) => !(m in councils));
      if (absent.length) throw new Error(`NEWETHPOP pair ${nepCode}: ${absent.join(", ")} has no profile on this site`);
      use(nepCode, nepCode);
      units.push({ id: nepCode, join: "pair", members, newethpopCodes: [nepCode] });
      for (const m of members) done.add(m);
    } else if (successors[code]) {
      const preds = successors[code];
      const absent = preds.filter((p) => !nep.has(p));
      if (absent.length) throw new Error(`${code} ${councils[code]}: NEWETHPOP has no ${absent.join(", ")}`);
      for (const p of preds) use(p, code);
      units.push({ id: code, join: preds.length === 1 ? "recoded" : "merged", members: [code], newethpopCodes: [...preds] });
    } else {
      throw new Error(`${code} ${councils[code]}: not in NEWETHPOP's file, in no NEWETHPOP pair and in no successor lookup`);
    }
    done.add(code);
  }
  return units;
}

const r3 = (n) => Math.round(n * 1000) / 1000;

/** Score every unit and summarise. Census counts by council come from `ts021`. */
export function score(units, nep, ts021, councils) {
  const rows = units.map((u) => {
    const g = sumGroups(u.newethpopCodes.map((c) => nep.get(c)));
    const predictedTotal = NEWETHPOP_GROUPS.reduce((t, k) => t + g[k], 0);
    const census = { total: 0, whiteBritish: 0, whiteIrish: 0, gypsyIrishTraveller: 0 };
    for (const m of u.members) {
      const c = ts021.get(m);
      if (!c) throw new Error(`TS021 has no ${m} ${councils[m]}`);
      for (const k of Object.keys(census)) census[k] += c[k];
    }
    const actualWBI = census.whiteBritish + census.whiteIrish + census.gypsyIrishTraveller;
    const predictedWBIPct = (g.WBI / predictedTotal) * 100;
    const actualWBIPct = (actualWBI / census.total) * 100;
    const error = predictedWBIPct - actualWBIPct;
    return {
      id: u.id,
      areaName: u.members.map((m) => councils[m]).join(" with "),
      join: u.join,
      members: u.members,
      newethpopCodes: u.newethpopCodes,
      newethpopNames: u.newethpopCodes.map((c) => nep.get(c).name),
      predictedWBI: r3(predictedWBIPct),
      actualWBI: r3(actualWBIPct),
      errorWBI: r3(error),
      error,
      predictedTotal: Math.round(predictedTotal),
      predictedGroups: Object.fromEntries(NEWETHPOP_GROUPS.map((k) => [k, Math.round(g[k])])),
      census2021: census,
    };
  });
  const n = rows.length;
  const abs = rows.map((r) => Math.abs(r.error));
  const within = (t) => abs.filter((e) => e <= t).length;
  const byError = [...rows].sort((a, b) => b.error - a.error);
  const pick = (r) => ({ id: r.id, areaName: r.areaName, predicted: r.predictedWBI, actual: r.actualWBI, error: r.errorWBI });
  const summary = {
    unitsScored: n,
    councilsCovered: rows.reduce((t, r) => t + r.members.length, 0),
    byJoin: Object.fromEntries(["direct", "recoded", "merged", "pair"].map((j) => [j, rows.filter((r) => r.join === j).length])),
    meanAbsoluteErrorWBI: r3(abs.reduce((t, e) => t + e, 0) / n),
    meanErrorWBI: r3(rows.reduce((t, r) => t + r.error, 0) / n),
    rmseWBI: r3(Math.sqrt(rows.reduce((t, r) => t + r.error * r.error, 0) / n)),
    overPredictCount: rows.filter((r) => r.error > 0).length,
    underPredictCount: rows.filter((r) => r.error < 0).length,
    within1pp: within(1),
    within2pp: within(2),
    within5pp: within(5),
    over10pp: abs.filter((e) => e > 10).length,
    largestOverPredictions: byError.slice(0, 5).map(pick),
    largestUnderPrediction: pick(byError[byError.length - 1]),
  };
  return { summary, rows: rows.map(({ error, ...rest }) => rest) };
}

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

/** Read a held input named in data/model/INPUTS.json, refusing changed bytes. */
function readInput(manifest, id) {
  const input = manifest.inputs.find((i) => i.id === id);
  if (!input) throw new Error(`data/model/INPUTS.json has no input ${id}`);
  const file = existsSync(path.resolve(input.path)) ? path.resolve(input.path) : heldPath(manifest, input);
  if (!existsSync(file)) throw new Error(`${id}: neither ${input.path} nor ${file} exists`);
  const buf = readFileSync(file);
  const got = sha256(buf);
  if (got !== input.sha256) throw new Error(`${id}: sha256 ${got} is not the ${input.sha256} INPUTS.json pins`);
  return { text: buf.toString("utf8"), input };
}

function main(argv) {
  const outIdx = argv.indexOf("--out");
  const out = path.resolve(outIdx >= 0 ? argv[outIdx + 1] : "src/data/live/newethpop-validation.json");
  const manifest = loadManifest();
  const nepIn = readInput(manifest, "newethpop_population_2021");
  const tsIn = readInput(manifest, "census2021_ts021");
  const nep = readNewethpop(nepIn.text);
  const ts021 = readTs021(tsIn.text);
  const projections = JSON.parse(readFileSync(path.resolve("src/data/live/ethnic-projections.json"), "utf8"));
  const councils = Object.fromEntries(Object.entries(projections.areas).map(([c, a]) => [c, a.areaName]));
  for (const c of Object.keys(councils)) {
    if (!ts021.has(c)) throw new Error(`TS021 has no ${c} ${councils[c]}`);
    const wb = projections.areas[c].current?.groups_absolute?.white_british;
    if (wb != null && wb !== ts021.get(c).whiteBritish) {
      throw new Error(`${c}: TS021 White British ${ts021.get(c).whiteBritish} differs from ethnic-projections.json ${wb}`);
    }
  }
  const units = buildUnits(nep, councils, successors2011());
  const { summary, rows } = score(units, nep, ts021, councils);
  if (summary.councilsCovered !== Object.keys(councils).length) {
    throw new Error(`scored ${summary.councilsCovered} councils, but ${Object.keys(councils).length} have a profile`);
  }
  const doc = {
    source:
      "This site's own computation: NEWETHPOP's 2021 projection (University of Leeds, LEEDS2 variant, UK Data Service ReShare 852508) against ONS Census 2021 table TS021, council by council. The Leeds team compared the projection with the Census for England as a whole (Rees, Norman, Price and Webb, 2024, Table 1).",
    generated: new Date().toISOString().slice(0, 10),
    script: "scripts/validate-newethpop.mjs",
    inputs: [nepIn.input, tsIn.input].map((i) => ({ id: i.id, title: i.title, publisher: i.publisher, path: i.path, sha256: i.sha256 })),
    groupDefinition: GROUP_DEFINITION,
    areaRule: AREA_RULE,
    measure:
      "Error = NEWETHPOP's projected WBI share of its 2021 population minus the Census 2021 share of usual residents who are White British, White Irish or White Gypsy or Irish Traveller, in percentage points. Positive means NEWETHPOP projected the share too high.",
    summary,
    units: Object.fromEntries(rows.map((r) => [r.id, r])),
  };
  writeFileSync(out, JSON.stringify(doc, null, 2) + "\n", "utf8");
  console.log(`Wrote ${out}: ${summary.unitsScored} units covering ${summary.councilsCovered} councils`);
  console.log(JSON.stringify(summary, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) main(process.argv.slice(2));
