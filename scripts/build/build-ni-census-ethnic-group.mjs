/**
 * Build Northern Ireland's Census 2021 count of usual residents by ethnic group, for
 * each of the 11 local government districts and for Northern Ireland as a whole:
 * src/data/live/ni-census-ethnic-group.json.
 *
 *   node scripts/build/build-ni-census-ethnic-group.mjs [--check]
 *
 * New on 31 December 2026. Observed census counts only: no projection. NISRA's own 13
 * categories, with NISRA's labels in NISRA's order, never mapped to the England and
 * Wales groups. Inputs, each read through data/model/INPUTS.json and checked by sha256
 * (scripts/fetch/fetch-nisra-census-ethnic-group.mjs): tables C21005LGD, C21005NI and
 * C21001LGD of the NISRA data portal, and NISRA's Census 2021 questions and answers.
 *
 * Counts are written as NISRA published them and never adjusted. They do not add up
 * exactly, because NISRA adds noise to every table (disclosure control): the districts
 * miss the Northern Ireland row in some categories, and a district's categories miss its
 * published total, which comes from another table. The build records every difference
 * and refuses to write when one is over LARGEST_DIFFERENCE_FOUND. That figure is the
 * largest difference found in these three tables on 31 December 2026. It is not a limit
 * NISRA states. tests/ni-census-ethnic-group.test.ts pins every difference as found.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { cellIndex, readJsonStat } from "../lib/json-stat.mjs";
import { heldPath, loadManifest } from "../model/lib/inputs.mjs";

const OUT = "src/data/live/ni-census-ethnic-group.json";
const NI = "N92000002";
const YEAR = "2021";
const CENSUS_DAY = "2021-03-21";
const GROUP = "ETHNIC_GROUP_INTERMEDIATE";
/** The largest difference found in these tables, not a limit NISRA states. */
const LARGEST_DIFFERENCE_FOUND = 3;

const inputs = loadManifest();
function held(id) {
  const input = inputs.inputs.find((i) => i.id === id);
  if (!input) throw new Error(`INPUTS.json has no ${id} input`);
  const bytes = readFileSync(heldPath(inputs, input));
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== input.sha256) throw new Error(`${input.path} does not match its INPUTS.json hash`);
  const record = JSON.parse(readFileSync(input.manifest, "utf8"));
  if (record.current?.fileSha256 !== sha) throw new Error(`${input.manifest} records a different file`);
  const read = record.attempts.find((a) => a.blob_sha256 === sha).attempted_at.slice(0, 10);
  return { input, record, bytes, sha, read };
}

const lgd = held("nisra_census_2021_ethnic_group_lgd");
const ni = held("nisra_census_2021_ethnic_group_ni");
const totals = held("nisra_census_2021_ethnic_group_district_totals");
const faq = held("nisra_census_2021_faq");
const tLgd = readJsonStat(lgd.bytes);
const tNi = readJsonStat(ni.bytes);
const tTot = readJsonStat(totals.bytes);
for (const [t, matrix] of [[tLgd, "C21005LGD"], [tNi, "C21005NI"], [tTot, "C21001LGD"]]) {
  if (t.matrix !== matrix) throw new Error(`expected table ${matrix}, the file holds ${t.matrix}`);
  if (t.label("STATISTIC", "UR_POP") !== "All usual residents") throw new Error(`${matrix}: not a count of all usual residents`);
}

function cell(table, coords) {
  const index = cellIndex(table, { STATISTIC: "UR_POP", "TLIST(A1)": YEAR, ...coords });
  const value = table.values[index];
  if (!Number.isInteger(value) || value < 0) throw new Error(`${table.matrix} ${JSON.stringify(coords)}: ${value} is not a count`);
  return { value, index };
}
const sum = (list) => list.reduce((s, v) => s + v, 0);

const ids = tLgd.categories(GROUP);
const categories = ids.map((id) => ({ id, label: tLgd.label(GROUP, id) }));
const niIds = tNi.categories(GROUP);
if (JSON.stringify(niIds.map((id) => [id, tNi.label(GROUP, id)])) !== JSON.stringify(categories.map((c) => [c.id, c.label]))) {
  throw new Error("C21005LGD and C21005NI do not hold the same categories");
}

const registry = JSON.parse(readFileSync("src/data/lookups/area-registry.json", "utf8"));
const registryNames = new Map(Object.entries(registry.councils).filter(([, c]) => c.country === NI).map(([code, c]) => [code, c.name]));
const codes = [...tLgd.categories("LGD2014")].sort();
if (JSON.stringify(codes) !== JSON.stringify([...registryNames.keys()].sort())) throw new Error("C21005LGD does not hold the registry's 11 districts");
if (JSON.stringify(codes) !== JSON.stringify([...tTot.categories("LGD2014")].sort())) throw new Error("C21001LGD does not hold the same districts");

const over = [];
const check = (what, difference) => { if (Math.abs(difference) > LARGEST_DIFFERENCE_FOUND) over.push(`${what}: ${difference}`); };

const areas = {};
for (const code of codes) {
  const name = tLgd.label("LGD2014", code);
  if (name !== registryNames.get(code)) throw new Error(`${code}: NISRA calls it "${name}", the registry "${registryNames.get(code)}"`);
  const cells = ids.map((id) => cell(tLgd, { LGD2014: code, [GROUP]: id }));
  const total = cell(tTot, { LGD2014: code });
  const counts = cells.map((c) => c.value);
  const sumOfCategories = sum(counts);
  const difference = sumOfCategories - total.value;
  check(`${name}, categories minus C21001LGD`, difference);
  areas[code] = { name, counts, cells: cells.map((c) => c.index), sumOfCategories, publishedTotal: total.value, publishedTotalCell: total.index, difference };
}

const niCells = ids.map((id) => cell(tNi, { NI, [GROUP]: id }));
const niCounts = niCells.map((c) => c.value);
const byCategory = ids.map((id, i) => {
  const districts = sum(codes.map((c) => areas[c].counts[i]));
  const difference = districts - niCounts[i];
  check(`${categories[i].label}, districts minus Northern Ireland`, difference);
  return { id, districts, northernIreland: niCounts[i], difference };
});
if (over.length) throw new Error(`differences over ${LARGEST_DIFFERENCE_FOUND}, the largest found when this was built; read the tables again before publishing:\n${over.join("\n")}`);

// NISRA's words, taken from the bytes held and never typed.
const plain = (html) => html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const page = faq.bytes.toString("utf8");
const section = /<h3>(When I add up data for lower geographies[\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/.exec(page);
if (!section) throw new Error("NISRA's questions and answers no longer hold the one on adding up smaller areas");
const quote = /^Census information released by NISRA[\s\S]*?disclosure of information on individuals/.exec(plain(section[2]));
if (!quote) throw new Error("NISRA's answer on adding up smaller areas has changed; read it again");
const pageTitle = plain(/<title>([\s\S]*?)<\/title>/.exec(page)[1]);
if (!/The most recent census took place on Sunday 21 March 2021/.test(plain(page.slice(page.indexOf('<div id="what-is-a-census"'), page.indexOf('<div id="who-runs-the-census"'))))) {
  throw new Error("NISRA's questions and answers do not give the census day as 21 March 2021");
}
const definition = tLgd.noteLine(/^A person's ethnic group as stated in the census/);
if (!definition || definition !== tNi.noteLine(/^A person's ethnic group/)) throw new Error("NISRA's definition is missing or differs between the two tables");

const source = (h, t) => ({
  table: t.matrix,
  label: JSON.parse(h.bytes.toString("utf8")).label,
  updated: t.updated.slice(0, 10),
  landing: h.record.landing,
  sourceUrl: h.input.sourceUrl,
  fileName: h.record.current.fileName,
  fileSha256: h.sha,
  read: h.read,
});

const out = {
  about: "Census 2021, usual residents by ethnic group, Northern Ireland and its 11 local government districts, as NISRA published them. Built by scripts/build/build-ni-census-ethnic-group.mjs. cells are the positions of each figure in the table's value array.",
  publisher: "Northern Ireland Statistics and Research Agency",
  title: "Census 2021",
  censusDay: CENSUS_DAY,
  sources: { districts: source(lgd, tLgd), northernIreland: source(ni, tNi), districtTotals: source(totals, tTot) },
  definition,
  disclosure: { pageTitle, url: faq.input.sourceUrl, read: faq.read, fileSha256: faq.sha, quote: quote[0] },
  categories,
  northernIreland: { code: NI, name: tNi.label("NI", NI), counts: niCounts, cells: niCells.map((c) => c.index), sumOfCategories: sum(niCounts) },
  areas,
  differences: {
    note: "Worked out by UK Demographics. largestFound is the largest difference found in these tables, not a limit NISRA states.",
    largestFound: Math.max(...byCategory.map((d) => Math.abs(d.difference)), ...codes.map((c) => Math.abs(areas[c].difference))),
    districtsMinusNorthernIreland: byCategory,
    categoriesMinusPublishedTotal: codes.map((code) => ({ code, difference: areas[code].difference })),
  },
};
console.log("districts minus Northern Ireland:", byCategory.map((d, i) => `${categories[i].label} ${d.difference}`).join(", "));
console.log("categories minus C21001LGD:", codes.map((c) => `${areas[c].name} ${areas[c].difference}`).join("; "));
if (process.argv.includes("--check")) console.log("checked, not written");
else {
  // One line per list of numbers, so a diff shows one area at a time.
  const json = JSON.stringify(out, null, 1).replace(/\[\s+(-?\d+(?:,\s+-?\d+)*)\s+\]/g, (_, list) => `[${list.replace(/\s+/g, " ")}]`);
  writeFileSync(OUT, `${json}\n`);
  console.log(`wrote ${OUT}`);
}
