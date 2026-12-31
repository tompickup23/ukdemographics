/**
 * The 2001 and 2011 census tables of England and Wales, read on their own and put
 * in the nation contract's shape, for the tests that hold the nation path to
 * validate_out_of_sample.mjs. Needs the held inputs and a v8.1 run.
 */
import { existsSync, readFileSync } from "node:fs";
import { AGES } from "../scripts/model/lib/nation-inputs.mjs";
import { successors2011 } from "../scripts/model/lib/geography.mjs";

const SEXES = ["M", "F"];
export const HELD = {
  st101: "data/raw/census_2001_ethnicity_age/st101_ethnicity_sex_age_la.csv",
  dc2101: "data/raw/census_2011_ethnicity_age/dc2101ew_ethnicity_sex_age_la.csv",
  base: "data/model/v81/inputs/base_single_year_2021_v81.json",
  oos: "data/model/v81/raw/out-of-sample.json",
};
export const haveHeld = Object.values(HELD).every((f) => existsSync(f));
const BROAD = { WBI: "white_british", WIR: "white_other", WHO: "white_other", MWC: "mixed", MWF: "mixed", MWA: "mixed", MOM: "mixed", IND: "asian", PAK: "asian", BAN: "asian", OAS: "asian", CHI: "asian", BCA: "black", BAF: "black", OBL: "black", OTH: "other" };
export const G16 = Object.keys(BROAD), groupList = G16.map((code) => ({ code, broad: BROAD[code] }));
const E01 = [, "WBI", "WIR", "WHO", "MWC", "MWF", "MWA", "MOM", "IND", "PAK", "BAN", "OAS", "BCA", "BAF", "OBL", "CHI", "OTH"];
const E11 = { 2: "WBI", 3: "WIR", 4: "WHO", 5: "WHO", 7: "MWC", 8: "MWF", 9: "MWA", 10: "MOM", 12: "IND", 13: "PAK", 14: "BAN", 15: "CHI", 16: "OAS", 18: "BAF", 19: "BCA", 20: "OBL", 22: "OTH", 23: "OTH" };
const STARTS = [0, 5, 8, 10, 15, 16, 18, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 91];
const FIVE = [0.19, 0.2, 0.22, 0.2, 0.19], INFANT = [0.22, 0.21, 0.2, 0.19, 0.18];
const empty = () => Object.fromEntries(G16.map((g) => [g, Object.fromEntries(SEXES.map((s) => [s, Object.fromEntries([...AGES.map((a) => [a, 0]), ["total", 0]])]))]));
const add = (r, a, v) => { r[a] += v; r.total += v; };
function read(file, eth, lastBand) {
  const areas = {};
  for (const line of readFileSync(file, "utf8").split("\n").slice(1)) {
    const f = line.match(/("[^"]*"|[^,]*)(,|$)/g)?.map((x) => x.replace(/,$/, "").replace(/^"|"$/g, "").trim());
    if (!f || !/^[EW]/.test(f[0]) || !eth[Number(f[2])] || !(Number(f[6]) >= 1 && Number(f[6]) <= lastBand)) continue;
    const b = Number(f[6]), lo = STARTS[b - 1], hi = b === lastBand ? 90 : STARTS[b] - 1, width = hi - lo + 1;
    const r = (areas[f[0]] ??= empty())[eth[Number(f[2])]][f[4] === "1" ? "M" : "F"];
    for (let k = 0; k < width; k++) add(r, lo + k, Number(f[8]) * (width === 5 ? (lo ? FIVE : INFANT)[k] : 1 / width));
  }
  for (const [succ, preds] of Object.entries(successors2011())) {
    if (areas[succ] || !preds.length || preds.some((p) => !areas[p])) continue;
    areas[succ] = empty();
    for (const p of preds) for (const g of G16) for (const s of SEXES) for (const a of AGES) add(areas[succ][g][s], a, areas[p][g][s][a]);
  }
  return areas;
}
export const load = () => {
  const oos = JSON.parse(readFileSync(HELD.oos, "utf8")), codes = oos.areas.map((r) => r.code);
  const pick = (areas) => Object.fromEntries(codes.map((c) => [c, areas[c]]));
  const b = JSON.parse(readFileSync(HELD.base, "utf8")).areas;
  const to16 = { ...Object.fromEntries(G16.map((g) => [g, g])), WGT: "WHO", WRO: "WHO", ARB: "OTH", OOT: "OTH" };
  const actual = Object.fromEntries(codes.map((c) => {
    const out = empty();
    for (const [g, by] of Object.entries(b[c])) if (to16[g]) for (const s of SEXES) { for (const a of AGES) out[to16[g]][s][a] += Number(by[s][a]) || 0; out[to16[g]][s].total += by[s].total; }
    return [c, out];
  }));
  return { oos, start: pick(read(HELD.st101, E01, 22)), base: pick(read(HELD.dc2101, E11, 21)), actual };
};
