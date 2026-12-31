/**
 * Try a downloaded Scottish census table against its reader and say what was found.
 * It writes nothing.
 *
 *   node scripts/model/read_scotland_census.mjs <uv201a|dc2101sc|s201|age-sex> <file.csv> [--tolerance n]
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import XLSX from "xlsx";
import { readScotlandTable } from "./lib/scotland-census.mjs";

const args = process.argv.slice(2);
const at = args.indexOf("--tolerance");
const tolerance = at >= 0 ? Number(args.splice(at, 2)[1]) : 0;
const [tableId, file] = args;
if (!tableId || !file || !Number.isFinite(tolerance)) {
  console.error("usage: read_scotland_census.mjs <uv201a|dc2101sc|s201|age-sex> <file.csv> [--tolerance n]");
  process.exit(2);
}
const bytes = readFileSync(file);
console.log(`sha256 ${createHash("sha256").update(bytes).digest("hex")}, ${bytes.length} bytes`);
if (!/\.(csv|txt)$/i.test(file)) {
  console.error("Not a CSV file; nothing read. What it holds:");
  if (bytes.subarray(0, 2).toString() === "PK" && !/\.zip$/i.test(file)) {
    const wb = XLSX.read(bytes, { sheetRows: 12 });
    for (const name of wb.SheetNames) {
      console.error(`sheet "${name}"`);
      console.error(XLSX.utils.sheet_to_csv(wb.Sheets[name]));
    }
  } else console.error("a zip or other file: unpack it and give the CSV");
  process.exit(1);
}
try {
  const t = readScotlandTable(tableId, bytes.toString("utf8"), { tolerance });
  console.log(`${t.table}: ${t.councils.size} councils, ${t.ageBands.length} age bands${t.singleYears ? " (single years)" : ""}, ${t.ethnicCodes.length} groups`);
  console.log(`bands: ${t.ageBands.map((b) => b.label).join("; ")}`);
  console.log(JSON.stringify(t.checks));
  for (const line of [...t.preamble, ...t.notes]) console.log(`text: ${line}`);
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
