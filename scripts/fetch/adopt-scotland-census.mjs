/**
 * Records the Scotland's Census tables that were downloaded in a browser. It makes no
 * request of any kind and never writes to a downloaded file.
 *
 * The tables come from the census site's own table tool, which asks a person to accept
 * NRS's guest terms, so no script here requests them. A person downloads each one ("CSV
 * String Value", all 32 council areas) into the "ukd" store and this script records it: the
 * title, area type and footnotes are read from the file itself, not typed.
 *
 *   node scripts/fetch/adopt-scotland-census.mjs --downloaded-at <date> --downloaded-by "<who, and how>" [--dry-run]
 *
 * The facts go to data/raw/manifests/nrs_census_tables.json and one input for each file goes
 * into data/model/INPUTS.json. A file whose sha256 differs from one already recorded is refused.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadManifest, MANIFEST_PATH, storeRoot } from "../model/lib/inputs.mjs";
import { FOUND_GAPS, readScotlandTable, TABLES } from "../model/lib/scotland-census.mjs";

export const SOURCE_PAGE = "https://www.scotlandscensus.gov.uk/search-the-census";
export const FORMAT = "CSV String Value";
/** Table -> [input id, folder and file under the raw folder of the store]. */
export const FILES = Object.freeze({
  uv201a: ["nrs_census2022_uv201a", "nrs_census_2022/uv201a_ca2019_csv_string_2026-12-31.csv"],
  uv102a: ["nrs_census2022_uv102a", "nrs_census_2022/uv102a_ca2019_csv_string_2026-12-31.csv"],
  dc2101sc: ["nrs_census2011_dc2101sc", "nrs_census_2011/dc2101sc_ca2011_csv_string_2026-12-31.csv"],
  dc1117sc: ["nrs_census2011_dc1117sc", "nrs_census_2011/dc1117sc_ca2011_csv_string_2026-12-31.csv"],
  s235: ["nrs_census2001_s235", "nrs_census_2001/s235_ca2001_csv_string_2026-12-31.csv"],
  s201: ["nrs_census2001_s201", "nrs_census_2001/s201_ca2001_csv_string_2026-12-31.csv"],
});
const MANIFEST = "data/raw/manifests/nrs_census_tables.json";
const sha = (b) => createHash("sha256").update(b).digest("hex");

/** What a downloaded file says about itself. */
export function describe(tableId, bytes) {
  const t = readScotlandTable(tableId, bytes.toString("utf8"), { tolerance: FOUND_GAPS[tableId] ?? 0 });
  const title = t.preamble.find((l) => /\bTable \S+/.test(l));
  // The line under the title says what the table is broken down by, the area type first.
  const breakdown = t.preamble[t.preamble.indexOf(title) + 1];
  return { title, breakdown, areaType: breakdown.split(" by ")[0], counting: t.constant, footnotes: t.notes, councils: t.councils.size };
}

function main() {
  const args = process.argv.slice(2);
  const value = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const downloadedAt = value("--downloaded-at"), downloadedBy = value("--downloaded-by");
  if (!downloadedAt || Number.isNaN(Date.parse(downloadedAt)) || !downloadedBy) {
    console.error('usage: adopt-scotland-census.mjs --downloaded-at <date> --downloaded-by "<who, and how>" [--dry-run]');
    process.exit(2);
  }
  const inputs = loadManifest(), root = storeRoot(inputs, "ukd");
  const current = {}, entries = [];
  for (const [tableId, [id, file]] of Object.entries(FILES)) {
    const bytes = readFileSync(path.join(root, "raw", file));
    const sha256 = sha(bytes), known = inputs.inputs.find((i) => i.id === id);
    if (known && known.sha256 !== sha256) throw new Error(`${file} has changed: ${sha256}, recorded as ${known.sha256}`);
    const says = describe(tableId, bytes);
    current[tableId] = {
      inputId: id, fileName: path.basename(file), fileSha256: sha256, sizeBytes: bytes.length, heldAt: `~/ukdemographics/data/raw/${path.dirname(file)}`,
      census: TABLES[tableId].edition, table: TABLES[tableId].table, title: says.title, breakdown: says.breakdown, areaType: says.areaType,
      counting: says.counting, format: FORMAT, sourceUrl: SOURCE_PAGE, downloadedAt, downloadedBy, footnotes: says.footnotes,
    };
    entries.push({
      id, path: `data/raw/${file}`, store: "ukd", storePath: `raw/${file}`, sha256, bytes: bytes.length, role: "raw", models: [],
      publisher: TABLES[tableId].publisher, title: says.title, edition: TABLES[tableId].edition, areaType: says.areaType, sourceUrl: SOURCE_PAGE,
      manifest: MANIFEST, obtained: `${downloadedBy}, ${downloadedAt}, format "${FORMAT}"; recorded by scripts/fetch/adopt-scotland-census.mjs`,
      usedBy: ["scripts/model/build_scotland_base.mjs"],
    });
    console.log(`${id}  ${sha256}  ${bytes.length} bytes  ${says.councils} councils  ${says.title}`);
  }
  if (args.includes("--dry-run")) return;
  writeFileSync(MANIFEST, JSON.stringify({
    dataset: "nrs_census_tables",
    publisher: "National Records of Scotland",
    licence: "Open Government Licence; attribute to National Records of Scotland",
    landing: SOURCE_PAGE,
    cadence: "once; census tables",
    note: "Downloaded in a browser after a person accepted the guest terms, so no script requests them. Title, area type and footnotes are as the file prints them. Never edit or delete the held files.",
    current,
  }, null, 2) + "\n");
  const doc = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  doc.inputs = [...doc.inputs.filter((i) => !entries.some((e) => e.id === i.id)), ...entries];
  writeFileSync(MANIFEST_PATH, JSON.stringify(doc, null, 2) + "\n");
  console.log(`recorded in ${MANIFEST} and ${MANIFEST_PATH}`);
}

if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) main();
