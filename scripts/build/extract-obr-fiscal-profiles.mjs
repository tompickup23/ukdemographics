/**
 * Extract the OBR age profiles the fiscal ledger engine reads into one small committed JSON,
 * src/data/live/obr-fiscal-profiles.json. Neither workbook is committed; each extract names the
 * workbook's sha256, and the script refuses to write if the bytes on disk have another hash.
 *
 *   node scripts/build/extract-obr-fiscal-profiles.mjs --frs2024 <path to obr_frs2024_ch4_charts.xlsx>
 *
 * 1. OBR, Fiscal risks and sustainability, September 2024: charts and tables, Chapter 4, sheets
 *    C4.13 (cumulative fiscal impact of representative migrants, corrected 14 November 2024) and
 *    C4.6 (primary receipts and spending by age, net fiscal contribution row). The workbook is
 *    held in the Reports repo research folder (ledger_sources/, recorded in its MANIFEST.tsv).
 * 2. OBR, Fiscal risks and sustainability, July 2026: charts and tables, Annexes, sheets CC.1 to
 *    CC.3, fetched by scripts/fetch/fetch-obr-frs-annexes.mjs into data/raw/obr_frs/.
 *
 * Values are copied as stored in the workbooks (full precision, £ thousand per person). Nothing
 * is rounded, derived or filled here.
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import XLSX from "xlsx";

const args = process.argv.slice(2);
const argValue = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};

// Recorded in ukd_fiscal_in_v_out_research_2026-12-02/ledger_sources/MANIFEST.tsv, retrieved
// 2026-12-02T11:02Z from the OBR download link below.
const FRS2024_SHA256 = "23136a2777076a080f7a99d3ab7641c5ecfa51c8bf005228a4032f81c8a7da55";
const FRS2024_URL = "https://obr.uk/download/september-2024-fiscal-risks-and-sustainability-charts-and-tables-chapter-4/";
const frs2024Path = argValue("--frs2024");
if (!frs2024Path) {
  console.error("--frs2024 <path> is required: the held OBR September 2024 Chapter 4 workbook");
  process.exit(2);
}

const annexManifest = JSON.parse(readFileSync(path.resolve("data/raw/manifests/obr_frs_annexes.json"), "utf8"));
const annexPath = path.resolve("data/raw/obr_frs", annexManifest.current.fileName);
const outPath = path.resolve("src/data/live/obr-fiscal-profiles.json");

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

function load(file, expected) {
  const bytes = readFileSync(file);
  const got = sha256(bytes);
  if (got !== expected) {
    console.error(`Refusing: ${file} has sha256 ${got}, expected ${expected}`);
    process.exit(1);
  }
  return XLSX.read(bytes, { type: "buffer" });
}

const cell = (ws, ref) => ws[ref]?.v ?? null;
const addr = (r, c) => XLSX.utils.encode_cell({ r: r - 1, c: c - 1 });

/** Read a block whose header row holds "Age" in column B and labels below it in column B. */
function readBlock(ws, headerRow, firstCol, lastCol) {
  if (cell(ws, addr(headerRow, 2)) !== "Age") throw new Error(`No "Age" header at B${headerRow}`);
  const columns = [];
  for (let c = firstCol; c <= lastCol; c += 1) columns.push(cell(ws, addr(headerRow, c)));
  const rows = {};
  for (let r = headerRow + 1; cell(ws, addr(r, 2)) !== null; r += 1) {
    const label = String(cell(ws, addr(r, 2)));
    if (label.startsWith("Correction")) break;
    const values = [];
    for (let c = firstCol; c <= lastCol; c += 1) values.push(cell(ws, addr(r, c)));
    rows[label] = values;
  }
  return { columns, rows };
}

const wb24 = load(frs2024Path, FRS2024_SHA256);
const c413 = wb24.Sheets["C4.13"];
const c46 = wb24.Sheets["C4.6"];
const c413Block = readBlock(c413, 24, 3, 103);
const c46Block = readBlock(c46, 24, 3, 12);

const wb26 = load(annexPath, annexManifest.current.fileSha256);
const cc = {
  "CC.1": readBlock(wb26.Sheets["CC.1"], 47, 3, 12),
  "CC.2": readBlock(wb26.Sheets["CC.2"], 69, 3, 12),
  "CC.3": readBlock(wb26.Sheets["CC.3"], 25, 3, 12)
};

const out = {
  schema: 1,
  note: "Copied as stored in the OBR workbooks, £ thousand per person, full precision. Not rounded, derived or filled. Read by src/lib/fiscal-ledger/obr.ts.",
  frs2024: {
    publisher: "Office for Budget Responsibility",
    title: "Fiscal risks and sustainability, September 2024: charts and tables, Chapter 4",
    date: "12 September 2024; Chart 4.13 and Chart 4.6 corrected 14 November 2024",
    url: FRS2024_URL,
    workbookSha256: FRS2024_SHA256,
    chart413: {
      sheet: "C4.13",
      title: cell(c413, "B2"),
      unit: "£ thousand, cumulative from birth (resident) or from arrival at age 25 (migrants)",
      correctionNote: cell(c413, "B30"),
      ages: c413Block.columns,
      series: c413Block.rows
    },
    chart46: {
      sheet: "C4.6",
      title: cell(c46, "B2"),
      unit: "£ thousand per person a year",
      correctionNote: cell(c46, "B34"),
      bands: c46Block.columns,
      series: c46Block.rows
    }
  },
  frs2026: {
    publisher: "Office for Budget Responsibility",
    title: "Fiscal risks and sustainability, July 2026: charts and tables, Annexes",
    date: "July 2026",
    url: annexManifest.current.sourceUrl,
    workbookSha256: annexManifest.current.fileSha256,
    unit: "£ thousand per person in 2030-31 (chart axis titles; the sheets themselves carry no unit)",
    sheets: Object.fromEntries(
      Object.entries(cc).map(([sheet, block]) => [
        sheet,
        { title: String(cell(wb26.Sheets[sheet], "B2")).trim(), bands: block.columns, series: block.rows }
      ])
    )
  }
};

writeFileSync(outPath, JSON.stringify(out, null, 2) + "\n");
console.log(`wrote ${path.relative(process.cwd(), outPath)}`);
