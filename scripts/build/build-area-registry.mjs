/**
 * Build the area registry: every UK council, and every larger area this site can report
 * as a list of whole councils.
 *
 *   node scripts/fetch/fetch-area-lookups.mjs    (only when ONS issues a new edition)
 *   node scripts/build/build-area-registry.mjs
 *
 * Output: src/data/lookups/area-registry.json, read through src/lib/areas/registry.ts.
 *
 * The registry depends on no dataset. The council list is the 361 codes of the held ONS
 * boundary file; membership of each larger area comes from an ONS lookup held with its
 * sha256 in data/geography/lookups/. Two things ONS does not publish as a lookup are held
 * by hand and named as such: the ceremonial counties (Lieutenancies Act 1997, already in
 * src/data/lookups/ceremonial-county-unitaries.json) and the two councils whose code this
 * site still keys by an earlier issue (src/data/lookups/area-code-aliases.json).
 *
 * The script stops, and writes nothing, if a held file's sha256 has moved, a lookup names
 * a council that is not in the list, a council sits in two areas of one kind, or a country
 * is short of its councils.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const LOOKUP_DIR = "data/geography/lookups";
const OUT = "src/data/lookups/area-registry.json";
const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const fail = (msg) => {
  throw new Error(`build-area-registry: ${msg}`);
};

function heldLookup(key) {
  const text = readFileSync(`${LOOKUP_DIR}/${key}.json`, "utf8");
  const source = read(`${LOOKUP_DIR}/${key}.source.json`);
  const sha = createHash("sha256").update(text).digest("hex");
  if (sha !== source.sha256) fail(`${key}.json does not match the sha256 in its source record`);
  const { rows } = JSON.parse(text);
  if (rows.length !== source.count) fail(`${key}: ${rows.length} rows, source record says ${source.count}`);
  return { rows, source };
}

/** The value of the first field that starts with `prefix` and ends with `suffix`. */
function field(row, prefix, suffix) {
  const key = Object.keys(row).find((k) => k.startsWith(prefix) && k.endsWith(suffix));
  if (!key) fail(`no ${prefix}..${suffix} field in ${Object.keys(row).join(", ")}`);
  return row[key];
}

// 1. The councils -------------------------------------------------------------------
const boundarySource = read("data/geography/lad26-uk-bsc.source.json");
const boundaries = read("data/geography/lad26-uk-bsc.geojson");
const councils = {};
for (const f of boundaries.features) {
  const { LAD26CD: code, LAD26NM: name } = f.properties;
  if (councils[code]) fail(`council ${code} appears twice in the boundary file`);
  councils[code] = { code, name, kind: code.slice(0, 3) };
}
if (Object.keys(councils).length !== boundarySource.count) fail("boundary file count differs from its source record");

const aliases = read("src/data/lookups/area-code-aliases.json").aliases;
for (const [issued, siteCode] of Object.entries(aliases)) {
  if (!councils[issued]) fail(`alias ${issued} is not a current council code`);
  councils[issued].siteCode = siteCode;
}

// 2. Larger areas, each a list of whole councils ------------------------------------
const groups = {};
const sources = [
  {
    role: "council list",
    publisher: boundarySource.publisher,
    title: boundarySource.title,
    edition: boundarySource.date,
    file: "data/geography/lad26-uk-bsc.geojson",
    sha256: boundarySource.sha256,
    count: boundarySource.count
  }
];

function addGroup(code, name, type) {
  if (!groups[code]) groups[code] = { code, name, type, members: [] };
  else if (groups[code].name !== name) fail(`${code} is named both ${groups[code].name} and ${name}`);
  return groups[code];
}

/**
 * Read one lookup into groups of one or more types, and record on each council which
 * group of that type holds it. `typeOf` maps a group code to its type.
 */
function loadLookup(key, groupPrefix, typeOf, councilField) {
  const { rows, source } = heldLookup(key);
  sources.push({
    role: key,
    publisher: source.publisher,
    title: source.title,
    edition: source.edition,
    extent: source.extent,
    file: `${LOOKUP_DIR}/${key}.json`,
    sha256: source.sha256,
    count: source.count
  });
  const seen = new Map();
  for (const row of rows) {
    const lad = field(row, "LAD", "CD");
    const code = field(row, groupPrefix, "CD");
    const name = field(row, groupPrefix, "NM");
    if (!code) continue;
    if (!councils[lad]) fail(`${key}: ${lad} is not in the council list`);
    const before = seen.get(lad);
    if (before && before !== code) fail(`${key}: ${lad} sits in both ${before} and ${code}`);
    if (before) continue; // the police lookup repeats a council once per partnership
    seen.set(lad, code);
    addGroup(code, name, typeOf(code)).members.push(lad);
    councils[lad][councilField(code)] = code;
  }
}

loadLookup("lad-to-country", "CTRY", () => "country", () => "country");
loadLookup("lad-to-region", "RGN", () => "region", () => "region");
const COUNTY_TYPES = { E10: "county", E11: "metropolitan-county", E13: "london-area" };
loadLookup(
  "lad-to-county",
  "CTY",
  (code) => COUNTY_TYPES[code.slice(0, 3)] ?? fail(`unknown county code type ${code}`),
  () => "county"
);
loadLookup("lad-to-combined-authority", "CAUTH", () => "combined-authority", () => "combinedAuthority");
loadLookup("lad-to-police-force-area", "PFA", () => "police-force-area", () => "policeForceArea");

for (const council of Object.values(councils)) {
  if (!council.country) fail(`${council.code} has no country`);
  if (council.code.startsWith("E") && !council.region) fail(`${council.code} is in England with no region`);
}

// 3. Ceremonial counties: the county council area and the unitary councils the
//    Lieutenancies Act 1997 puts with it. Only the 21 counties that still have a county
//    council are covered; the rest of England's ceremonial counties are not built here.
const ceremonial = read("src/data/lookups/ceremonial-county-unitaries.json");
sources.push({
  role: "ceremonial counties",
  publisher: "legislation.gov.uk",
  title: ceremonial.source,
  file: "src/data/lookups/ceremonial-county-unitaries.json",
  note: "Held by hand: ONS publishes no lookup from councils to ceremonial counties."
});
for (const county of Object.values(groups).filter((g) => g.type === "county")) {
  const entry = ceremonial.counties[county.code];
  const unitaries = (entry?.unitaries ?? []).map((u) => u.code);
  for (const code of unitaries) if (!councils[code]) fail(`ceremonial ${county.name}: ${code} is not a council`);
  const group = addGroup(`CER-${county.code}`, county.name, "ceremonial-county");
  group.members = [...county.members, ...unitaries];
  group.basis = entry ? entry.legislationText : county.name;
  group.countyCouncilArea = county.code;
}

// 4. Unions of countries, under the codes ONS uses for them ---------------------------
const membersOfCountry = (code) => groups[code]?.members ?? fail(`country ${code} missing`);
const [ENGLAND, WALES, SCOTLAND, NI] = ["E92000001", "W92000004", "S92000003", "N92000002"];
const unions = [
  ["K04000001", "England and Wales", [ENGLAND, WALES]],
  ["K03000001", "Great Britain", [ENGLAND, WALES, SCOTLAND]],
  ["K02000001", "United Kingdom", [ENGLAND, WALES, SCOTLAND, NI]]
];
for (const [code, name, parts] of unions) {
  const group = addGroup(code, name, "union");
  group.members = parts.flatMap(membersOfCountry);
  group.countries = parts;
}

const expected = { [ENGLAND]: 296, [WALES]: 22, [SCOTLAND]: 32, [NI]: 11 };
for (const [code, n] of Object.entries(expected)) {
  if (membersOfCountry(code).length !== n) fail(`${code} has ${membersOfCountry(code).length} councils, expected ${n}`);
}

for (const group of Object.values(groups)) {
  group.members.sort();
  if (new Set(group.members).size !== group.members.length) fail(`${group.code} lists a council twice`);
}

const sortedCouncils = Object.fromEntries(Object.keys(councils).sort().map((k) => [k, councils[k]]));
const sortedGroups = Object.fromEntries(Object.keys(groups).sort().map((k) => [k, groups[k]]));
const countByType = {};
for (const g of Object.values(groups)) countByType[g.type] = (countByType[g.type] ?? 0) + 1;

writeFileSync(
  OUT,
  JSON.stringify(
    {
      dataset: "area_registry",
      built_by: "scripts/build/build-area-registry.mjs",
      note:
        "Every UK council on the codes of the May 2026 boundary file, and every larger area as a list of whole councils. " +
        "Depends on no dataset. A council's siteCode is the earlier code this site still keys its records by.",
      sources,
      counts: { councils: Object.keys(councils).length, groups: countByType },
      councils: sortedCouncils,
      groups: sortedGroups
    },
    null,
    1
  ) + "\n"
);
console.log(`${Object.keys(councils).length} councils; groups ${JSON.stringify(countByType)}`);
