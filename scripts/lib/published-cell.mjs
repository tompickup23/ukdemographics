/**
 * Read one spreadsheet cell as the publisher prints it.
 *
 * The value taken is the cell's displayed text (SheetJS `w`), not its stored number:
 * DWP and SLC hold unrounded floats behind figures they publish rounded (to £0.1
 * million, to 0.1 thousand borrowers), and the published figure is the rounded one.
 * Thousands separators and padding are removed. A dash ("nil or negligible"), "n/a",
 * "[disclosive]" or any other text gives null, with the text kept as `printed`.
 *
 * Used by scripts/build/build-fiscal-observed-lines.mjs and re-used by
 * tests/fiscal-observed-lines.test.ts, so the build and the check read cells one way.
 */
import XLSX from "xlsx";
import * as xlsxFs from "node:fs";

// The ESM build of xlsx 0.20 reads files only through the fs module it is given.
XLSX.set_fs(xlsxFs);

export function readPublished(sheet, ref) {
  const cell = sheet[ref];
  const printed = cell ? String(cell.w ?? cell.v ?? "").trim() : "";
  const plain = printed.replace(/,/g, "");
  if (/^-?\d+(\.\d+)?$/.test(plain)) return { value: Number(plain), printed };
  return { value: null, printed };
}

export function readText(sheet, ref) {
  const cell = sheet[ref];
  return cell ? String(cell.v ?? "").replace(/\s+/g, " ").trim() : "";
}

export function openWorkbook(file) {
  return XLSX.readFile(file);
}

export const encodeCell = (row, col) => XLSX.utils.encode_cell({ r: row - 1, c: col });
export const colIndex = (letters) => XLSX.utils.decode_col(letters);
