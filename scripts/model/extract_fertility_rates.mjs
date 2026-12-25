/**
 * Extract births by ethnic group and deprivation from ONS Linked Births 2024.
 *
 * Extracts from two tables:
 * - Table 5: births by area of residence and ethnicity (regional level)
 * - Table 8: quarterly births by ethnicity × IMD decile × age of mother
 *
 * Produces:
 * 1. Child-woman ratios from Census 2021, children aged 0 to 4 (not the model's: see below)
 * 2. Births by IMD deprivation decile
 * 3. Regional birth distribution from Table 5
 *
 * It computes no fertility rate from the 2024 births: see the note further down.
 *
 * NOTE: Table 8 provides ethnicity × all, IMD × all, and age × all as separate
 * marginal summaries (not a full cross-tab), so births by IMD cover all ethnic groups.
 *
 * Output: src/data/live/fertility-rates.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import xlsx from "xlsx";
import * as xlsxFs from "node:fs";

// The ESM build of xlsx 0.20 reads files only through the fs module it is given.
xlsx.set_fs(xlsxFs);

const BIRTHS_2024 = path.resolve("data/raw/ons_births/2024birthslinked.xlsx");
const BASE_POP = path.resolve("data/model/base_single_year_2021.json");
const OUTPUT = path.resolve("src/data/live/fertility-rates.json");

// Map ONS birth ethnicity labels to our 6-group model
const BIRTH_ETH_MAP = {
  "Bangladeshi": "asian",
  "Indian": "asian",
  "Pakistani": "asian",
  "Any other Asian background": "asian",
  "Black African": "black",
  "Black Caribbean": "black",
  "Any other Black background": "black",
  "Mixed/multiple ethnic groups": "mixed",
  "Any other ethnic group": "other",
  "White British": "white_british",
  "Any other White background": "white_other",
  "Not stated": null
};

// Age bands of the mother in Table 8
const AGE_BAND_MAP = {
  "Under 20": { label: "15-19", midpoint: 17.5, width: 5 },
  "20 to 24": { label: "20-24", midpoint: 22.5, width: 5 },
  "25 to 29": { label: "25-29", midpoint: 27.5, width: 5 },
  "30 to 34": { label: "30-34", midpoint: 32.5, width: 5 },
  "35 to 39": { label: "35-39", midpoint: 37.5, width: 5 },
  "40 to 44": { label: "40-44", midpoint: 42.5, width: 5 },
  "45 and over": { label: "45-49", midpoint: 47.5, width: 5 }
};

function safeInt(v) {
  return parseInt(String(v).replace(/,/g, "").trim()) || 0;
}

console.log("Reading ONS Linked Births 2024...");
const wb2024 = xlsx.readFile(BIRTHS_2024);

// ── TABLE 5: births by region and ethnicity ──
const table5 = xlsx.utils.sheet_to_json(wb2024.Sheets["Table_5"], { header: 1, raw: false, defval: "" });
console.log(`  Table_5: ${table5.length} rows`);

const birthsByEthnicity = {};
for (let i = 0; i < table5.length; i++) {
  const row = table5[i];
  if (!row) continue;
  const code = String(row[0] || "").trim();
  if (code !== "E92000001") continue; // England only
  const ethnicity = String(row[3] || "").trim();
  if (ethnicity === "All ethnic groups" || !ethnicity) continue;
  const births = safeInt(row[4]);
  if (births > 0 && BIRTH_ETH_MAP.hasOwnProperty(ethnicity)) {
    birthsByEthnicity[ethnicity] = births;
  }
}

let totalBirths = 0;
console.log("\nEngland-level births by ethnicity (Table 5):");
for (const [eth, births] of Object.entries(birthsByEthnicity)) {
  console.log(`  ${eth}: ${births.toLocaleString()}`);
  totalBirths += births;
}
console.log(`  Total: ${totalBirths.toLocaleString()}`);

// Also extract regional births by ethnicity
const regionalBirths = {};
for (let i = 0; i < table5.length; i++) {
  const row = table5[i];
  if (!row) continue;
  const code = String(row[0] || "").trim();
  const region = String(row[1] || "").trim();
  if (!code.startsWith("E12")) continue; // Region codes
  const ethnicity = String(row[3] || "").trim();
  if (ethnicity === "All ethnic groups" || !ethnicity) continue;
  const births = safeInt(row[4]);
  if (births > 0 && BIRTH_ETH_MAP.hasOwnProperty(ethnicity)) {
    if (!regionalBirths[region]) regionalBirths[region] = {};
    regionalBirths[region][ethnicity] = births;
  }
}

// ── TABLE 8: quarterly births by ethnicity/IMD/age ──
const table8 = xlsx.utils.sheet_to_json(wb2024.Sheets["Table_8"], { header: 1, raw: false, defval: "" });
console.log(`\n  Table_8: ${table8.length} rows`);

// Table 8 has marginal summaries (not full cross-tab):
// - Ethnicity rows: specific ethnicity, "All groups" IMD, "All ages"
// - IMD rows: "All ethnic groups", specific decile, "All ages"
// - Age rows: "All ethnic groups", "All groups" IMD, specific age band

// Sum across all 4 quarters for annual totals
const annualBirthsByEthnicity = {};  // ethnicity → annual births
const annualBirthsByIMD = {};        // decile → annual births
const annualBirthsByAge = {};        // age band → annual births

for (let i = 6; i < table8.length; i++) {
  const row = table8[i];
  const [quarter, eth, imd, age, gest, mats, liveBirths] = row;
  if (!quarter || !eth) continue;
  const births = safeInt(liveBirths);
  if (births === 0) continue;

  // Only use "All gestational ages" rows to avoid double-counting
  if (gest && gest !== "All gestational ages") continue;

  // Ethnicity marginal: specific ethnicity, all IMD, all ages
  if (eth !== "All ethnic groups" && eth !== "Not stated" &&
      imd === "All groups" && age === "All ages") {
    annualBirthsByEthnicity[eth] = (annualBirthsByEthnicity[eth] || 0) + births;
  }

  // IMD marginal: all ethnicities, specific decile, all ages
  if (eth === "All ethnic groups" && imd !== "All groups" && age === "All ages") {
    annualBirthsByIMD[imd] = (annualBirthsByIMD[imd] || 0) + births;
  }

  // Age marginal: all ethnicities, all IMD, specific age band
  if (eth === "All ethnic groups" && imd === "All groups" &&
      age !== "All ages" && age !== "Not stated" && AGE_BAND_MAP[age]) {
    annualBirthsByAge[age] = (annualBirthsByAge[age] || 0) + births;
  }
}

console.log("\nTable 8 annual births by ethnicity (4 quarters summed):");
for (const [eth, births] of Object.entries(annualBirthsByEthnicity)) {
  console.log(`  ${eth}: ${births.toLocaleString()}`);
}

// ── Load Census 2021 base population ──
console.log("\nLoading Census 2021 female population ...");
const basePop = JSON.parse(readFileSync(BASE_POP, "utf8"));

// Compute national female population by age band and ethnic group
const femalePop = {};       // eth → total women 15-44
const childPop = {};        // eth → children 0-4

for (const [code, area] of Object.entries(basePop.areas)) {
  for (const eth of basePop.ethnicGroups) {
    const femData = area[eth]?.F;
    if (!femData) continue;

    if (!femalePop[eth]) femalePop[eth] = 0;
    if (!childPop[eth]) childPop[eth] = 0;

    for (let age = 15; age <= 44; age++) {
      femalePop[eth] += femData[age] || 0;
    }
    for (let age = 0; age <= 4; age++) {
      childPop[eth] += (area[eth]?.M?.[age] || 0) + (femData[age] || 0);
    }
  }
}

// ── Compute Census child-woman ratios ──
// Children aged 0 to 4 over women aged 15 to 44, added up over the councils in the dataset. The
// projection does not read these: scripts/model/lib/hp-core.mjs takes children aged 0 to 9 over
// women aged 15 to 44, council by council. Neither is a fertility rate, because children are
// counted by their own recorded group and women by theirs.
console.log("\nCensus 2021 child-woman ratios (children 0 to 4 per woman 15 to 44):");
const censusCWR = {};
for (const eth of basePop.ethnicGroups) {
  const women = femalePop[eth] || 0;
  const children = childPop[eth] || 0;
  censusCWR[eth] = women > 0 ? Math.round(children / women * 10000) / 10000 : 0;
  if (censusCWR[eth] > 0) console.log(`  ${eth}: ${censusCWR[eth]}`);
}

// No fertility rate is computed from the 2024 births. ONS counts them by "the baby's ethnic
// group as defined by the mother" (cover sheet), so dividing by women of the same group
// matches two different populations. The rates this script used to write (White British 1.31,
// Pakistani 2.52 and others) were withdrawn on 25 December 2026. The rates by age divided 2024
// births by women at Census 2021 and went with them: use the rates ONS publishes.

// ── Births by IMD deprivation decile ──
console.log("\nBirths by IMD deprivation decile (all ethnicities, 2024):");
const fertilityByIMD = {};
const totalIMDBirths = Object.values(annualBirthsByIMD).reduce((s, v) => s + v, 0);
// Every live birth in England. The age rows leave out the births with no age stated, so they add
// up to less; that shorter total (567,412) was published as the whole until 25 December 2026.
if (totalIMDBirths !== totalBirths) {
  throw new Error(`Table 8 deciles add up to ${totalIMDBirths} births and Table 5 to ${totalBirths}`);
}
for (const [decile, births] of Object.entries(annualBirthsByIMD)) {
  const decileNum = parseInt(decile.replace("Decile ", ""));
  const pctOfBirths = Math.round(births / totalIMDBirths * 1000) / 10;
  fertilityByIMD[decile] = { births, pctOfBirths, decile: decileNum };
  console.log(`  ${decile}: ${births.toLocaleString()} (${pctOfBirths}% of births)`);
}

// Compute deprivation gradient (most deprived quintile vs least)
const q1Births = (annualBirthsByIMD["Decile 1"] || 0) + (annualBirthsByIMD["Decile 2"] || 0);
const q5Births = (annualBirthsByIMD["Decile 9"] || 0) + (annualBirthsByIMD["Decile 10"] || 0);
const deprivationRatio = Math.round(q1Births / Math.max(q5Births, 1) * 100) / 100;
console.log(`\n  Most deprived quintile: ${q1Births.toLocaleString()} births`);
console.log(`  Least deprived quintile: ${q5Births.toLocaleString()} births`);
console.log(`  Ratio: ${deprivationRatio}x`);

// ── Regional birth shares ──
const regionalShares = {};
for (const [region, eths] of Object.entries(regionalBirths)) {
  const total = Object.values(eths).reduce((s, v) => s + v, 0);
  const wbi = eths["White British"] || 0;
  regionalShares[region] = {
    totalBirths: total,
    wbiPct: Math.round(wbi / total * 1000) / 10,
    nonWbiPct: Math.round((total - wbi) / total * 1000) / 10
  };
}

// ── Build output ──
const output = {
  generatedAt: new Date().toISOString(),
  source: "ONS Births Linked 2024 (Tables 5 & 8) + Census 2021 custom dataset",
  methodology: "censusCWR is children aged 0 to 4 over women aged 15 to 44 by recorded ethnic group at Census 2021, added up over the councils in the ONS custom dataset. The projection does not use it: the projection takes children aged 0 to 9 over women aged 15 to 44, council by council. Births by IMD decile from Table 8 marginals. No fertility rate is computed from the 2024 births: ONS counts them by the baby's ethnic group, not the mother's, and this file holds no 2024 count of women.",
  censusCWR,
  totalBirths2024: totalIMDBirths,
  fertilityByIMD,
  deprivationGradient: {
    mostDeprivedQuintileBirths: q1Births,
    leastDeprivedQuintileBirths: q5Births,
    // A ratio of BIRTH COUNTS, not of fertility rates. Table 8 gives births by
    // IMD decile and no denominator, so there is no count of women aged 15-44
    // per decile to divide by. Deprived deciles have younger age structures and
    // therefore more women of childbearing age, so an unknown part of this ratio
    // is age composition rather than fertility. This field previously read
    // "women in the most deprived quintile have 1.66x more births", which is a
    // rate claim the source cannot support, and the finding published it.
    birthCountRatio: deprivationRatio,
    denominator: null,
    insight: `The most deprived quintile records ${deprivationRatio}x as many births as the least deprived. This is a ratio of birth counts and not a fertility rate: Table 8 publishes no count of women aged 15-44 per decile, so the age composition of each decile is not controlled for. Deprivation and ethnicity are strongly confounded, with Pakistani and Bangladeshi populations concentrated in deprived areas, so neither gradient can be read as the independent effect of the other.`
  },
  regionalBirthShares: regionalShares,
  onsBirths2024ByEthnicity: birthsByEthnicity,
  note: "The projection uses no figure in this file. Table 8 provides ethnicity, IMD and age as separate marginals, not a full cross-tabulation."
};

writeFileSync(OUTPUT, JSON.stringify(output, null, 2), "utf8");
console.log(`\nWritten ${OUTPUT}`);
