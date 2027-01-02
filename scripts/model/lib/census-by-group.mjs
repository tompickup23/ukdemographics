/**
 * Census 2021 tenure and general health by ethnic group, for every council in
 * ethnic-projections.json, from the two tables this repo holds as committed JSON:
 *
 *   housingTenure  RM134 Tenure by ethnic group, Household Reference Persons
 *                  (src/data/live/census-tenure-ethnic.json)
 *   health         RM043 General health by ethnic group by age, all ages
 *                  (src/data/live/census-health-ethnic.json)
 *
 * Until 2 January 2027 integrate_socioeconomic.mjs worked these out from raw extracts by
 * looking for words inside the Census labels. "Asian, Asian British or Asian Welsh" and
 * "Black, Black British, ..." hold the word British, so those rows were added into White
 * British; "Not good health" holds the word good, so everyone counted as in good health.
 * Here every label is matched whole, and one that is not listed stops the run.
 *
 * A council formed in April 2023 has no row in either table. Its figure is the sum of every
 * district it replaced, never an estimate.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

/** Every ethnic group label in RM134 and RM043, whole, and the group it belongs to. */
export const GROUP_OF_LABEL = Object.freeze({
  "White: English, Welsh, Scottish, Northern Irish or British": "White British",
  "White: Irish": "White Other",
  "White: Gypsy or Irish Traveller, Roma or Other White": "White Other",
  "Asian, Asian British or Asian Welsh": "Asian",
  "Black, Black British, Black Welsh, Caribbean or African": "Black",
  "Mixed or Multiple ethnic groups": "Mixed",
  "Other ethnic group": "Other",
});
/** Rows that add up other rows. They are checked against, never counted as a group. */
const SUM_ROWS = Object.freeze(["Total", "White"]);
export const GROUPS = Object.freeze([...new Set(Object.values(GROUP_OF_LABEL))]);

/** The group a Census label belongs to, or null for a row that is a sum. Stops on any other label. */
export function groupOf(label) {
  if (Object.hasOwn(GROUP_OF_LABEL, label)) return GROUP_OF_LABEL[label];
  if (SUM_ROWS.includes(label)) return null;
  throw new Error(`"${label}" is not an ethnic group label this site knows: add it to GROUP_OF_LABEL, do not guess`);
}

const pct = (part, whole) => Math.round((part / whole) * 1000) / 10;

/** The two blocks: the field, the table, and the parts that must add up to a row's Total. */
export const BLOCKS = Object.freeze([
  {
    field: "housingTenure",
    table: "ONS, Census 2021, RM134 Tenure by ethnic group, Household Reference Persons",
    file: "src/data/live/census-tenure-ethnic.json",
    parts: ["Owned", "Rented: Social rented", "Rented: Private rented or lives rent free"],
    rates: (n) => ({
      ownershipRate: pct(n.Owned, n.Total),
      socialRentRate: pct(n["Rented: Social rented"], n.Total),
      privateRentRate: pct(n["Rented: Private rented or lives rent free"], n.Total),
    }),
  },
  {
    field: "health",
    table: "ONS, Census 2021, RM043 General health by ethnic group by age, all ages",
    file: "src/data/live/census-health-ethnic.json",
    parts: ["Good health", "Not good health"],
    rates: (n) => ({ goodHealthPct: pct(n["Good health"], n.Total), notGoodHealthPct: pct(n["Not good health"], n.Total) }),
  },
]);

const SUCCESSORS = "src/data/lookups/lad22-to-lad23.json";
const json = (root, file) => JSON.parse(readFileSync(path.join(root, file), "utf8"));

/** One council's rates by group. `rows` is a list of areas' byEthnic records, added together. */
export function ratesByGroup({ field, parts, rates }, rows, where) {
  const keys = ["Total", ...parts], empty = () => Object.fromEntries(keys.map((k) => [k, 0]));
  const count = Object.fromEntries(GROUPS.map((g) => [g, empty()])), total = empty();
  for (const row of rows) {
    for (const [label, cells] of Object.entries(row)) {
      const group = groupOf(label), into = group ? count[group] : label === "Total" ? total : null;
      for (const k of keys) {
        if (!Number.isInteger(cells[k])) throw new Error(`${where}: ${field} has no count for "${label}", "${k}"`);
        if (into) into[k] += cells[k];
      }
    }
  }
  for (const k of keys) {
    const added = GROUPS.reduce((s, g) => s + count[g][k], 0);
    if (added !== total[k]) throw new Error(`${where}: the six groups add up to ${added} for "${k}", and the Total row says ${total[k]}`);
  }
  for (const [g, n] of [...Object.entries(count), ["Total", total]]) {
    const added = parts.reduce((s, k) => s + n[k], 0);
    if (added !== n.Total) throw new Error(`${where}: ${g} adds up to ${added}, and its total is ${n.Total}`);
  }
  return Object.fromEntries(GROUPS.filter((g) => count[g].Total > 0).map((g) => [g, rates(count[g])]));
}

/** For each field in BLOCKS, the rates of every council asked for. Stops on a council with no row. */
export function censusByGroup(codes, root = process.cwd()) {
  const successors = json(root, SUCCESSORS).successors;
  return Object.fromEntries(BLOCKS.map((block) => {
    const { areas } = json(root, block.file);
    return [block.field, Object.fromEntries(codes.map((code) => {
      const from = areas[code] ? [code] : (successors[code]?.predecessors ?? []).map((p) => p.code);
      if (!from.length || from.some((c) => !areas[c])) throw new Error(`${code}: no row in ${block.file}, and no full set of earlier districts`);
      return [code, ratesByGroup(block, from.map((c) => areas[c].byEthnic), `${code} in ${block.file}`)];
    }))];
  }));
}
