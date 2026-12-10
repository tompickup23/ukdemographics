/**
 * Cell level check of the committed OBR extract, src/data/live/obr-fiscal-profiles.json,
 * against the two OBR workbooks it was copied from. Added after the source check of PR 188
 * (Reports repo, Website_Audits/ukd_fiscal_in_v_out_research_2026-12-02/prs_188_189_190_source_check.md,
 * defect 1): until then a hand edit to a stored cell would have passed every test.
 *
 * The workbooks are not committed. When one is absent, its tests are skipped and the skipped
 * test's name says which file is missing and how to get it. When one is present, its sha256
 * must match the hash the extract records, or the test fails.
 *
 * Cells are located here by fixed address (sheet, cell), written out by hand from the workbooks,
 * not by the extract script's own block reader, so a fault in that reader is not repeated.
 *
 *   2024 workbook: OBR_FRS2024_XLSX, else data/raw/obr_frs/obr_frs2024_ch4_charts.xlsx, else the
 *     Reports research folder ledger_sources/obr_frs2024_ch4_charts.xlsx under the home folder.
 *   2026 workbook: data/raw/obr_frs/obr_frs_july2026_annexes.xlsx (node scripts/fetch/fetch-obr-frs-annexes.mjs).
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import XLSX from "xlsx";
import extract from "../src/data/live/obr-fiscal-profiles.json";

const FRS2024_CANDIDATES = [
  process.env.OBR_FRS2024_XLSX,
  path.resolve("data/raw/obr_frs/obr_frs2024_ch4_charts.xlsx"),
  path.join(os.homedir(), "reports/Website_Audits/ukd_fiscal_in_v_out_research_2026-12-02/ledger_sources/obr_frs2024_ch4_charts.xlsx")
].filter((p): p is string => Boolean(p));
const frs2024Path = FRS2024_CANDIDATES.find((p) => fs.existsSync(p));
const frs2026Path = path.resolve("data/raw/obr_frs/obr_frs_july2026_annexes.xlsx");
const frs2026Present = fs.existsSync(frs2026Path);

const sha256 = (file: string) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const value = (ws: XLSX.WorkSheet, ref: string) => ws[ref]?.v ?? null;

type Series = Record<string, (number | null)[]>;

/**
 * One sampled cell: where it is in the workbook, and where the extract stores it.
 * labelRef and headerRef are the row label (column B) and the column header (age or band)
 * the extract files the value under; they are checked too, so a value copied from the right
 * place but filed under the wrong label or age fails.
 */
interface Sample {
  sheet: string;
  ref: string;
  labelRef: string;
  headerRef: string;
  label: string;
  header: number | string;
}

// C4.13: header row 24 (ages 0 to 100 in C24 to CY24); rows 25 resident, 26 average wage,
// 27 high wage, 28 low wage. Column for age a is the (a + 3)th: C = 0, L = 9, AB = 25, BL = 61 ... CY = 100.
const c413 = (row: number, label: string, col: string, age: number): Sample => ({
  sheet: "C4.13",
  ref: `${col}${row}`,
  labelRef: `B${row}`,
  headerRef: `${col}24`,
  label,
  header: age
});
const C413_SAMPLES: Sample[] = [
  c413(25, "Representative UK resident", "C", 0),
  c413(25, "Representative UK resident", "L", 9),
  c413(25, "Representative UK resident", "AB", 25),
  c413(25, "Representative UK resident", "BK", 60),
  c413(25, "Representative UK resident", "CG", 82),
  c413(25, "Representative UK resident", "CY", 100),
  c413(26, "Average-wage migrant", "AB", 25),
  c413(26, "Average-wage migrant", "BK", 60),
  c413(26, "Average-wage migrant", "CG", 82),
  c413(26, "Average-wage migrant", "CY", 100),
  c413(27, "High-wage migrant", "AB", 25),
  c413(27, "High-wage migrant", "BK", 60),
  c413(27, "High-wage migrant", "CG", 82),
  c413(27, "High-wage migrant", "CY", 100),
  c413(28, "Low-wage migrant", "AB", 25),
  c413(28, "Low-wage migrant", "BK", 60),
  c413(28, "Low-wage migrant", "CG", 82),
  c413(28, "Low-wage migrant", "CY", 100)
];

// Banded sheets: band columns C to L hold 0-9 to 90-99.
const band = (sheet: string, headerRow: number, row: number, label: string, col: string, header: string): Sample => ({
  sheet,
  ref: `${col}${row}`,
  labelRef: `B${row}`,
  headerRef: `${col}${headerRow}`,
  label,
  header
});
const C46_SAMPLES: Sample[] = [
  band("C4.6", 24, 31, "Net fiscal contribution", "C", "0-9"),
  band("C4.6", 24, 31, "Net fiscal contribution", "H", "50-59"),
  band("C4.6", 24, 31, "Net fiscal contribution", "L", "90-99"),
  band("C4.6", 24, 25, "Tax revenue", "E", "20-29"),
  band("C4.6", 24, 29, "Welfare", "I", "60-69")
];
const CC_SAMPLES: Sample[] = [
  band("CC.1", 47, 48, "Education", "D", "10-19"),
  band("CC.1", 47, 49, "Health", "L", "90-99"),
  band("CC.1", 47, 50, "Adult social care", "K", "80-89"),
  band("CC.1", 47, 51, "Welfare", "I", "60-69"),
  band("CC.2", 69, 70, "Income tax", "G", "40-49"),
  band("CC.2", 69, 71, "NICs", "F", "30-39"),
  band("CC.2", 69, 72, "VAT", "H", "50-59"),
  band("CC.2", 69, 73, "Inheritance tax", "L", "90-99"),
  band("CC.2", 69, 74, "Capital gains tax", "J", "70-79"),
  band("CC.3", 25, 26, "Tax revenue", "F", "30-39"),
  band("CC.3", 25, 31, "Other spending", "C", "0-9"),
  band("CC.3", 25, 32, "Net fiscal contribution", "E", "20-29"),
  band("CC.3", 25, 28, "Health", "J", "70-79"),
  band("CC.3", 25, 30, "Welfare", "L", "90-99")
];

/** Where the extract files a sample, and the stored value. */
function stored(sample: Sample): { headers: (number | string)[]; series: Series } {
  if (sample.sheet === "C4.13") return { headers: extract.frs2024.chart413.ages, series: extract.frs2024.chart413.series as Series };
  if (sample.sheet === "C4.6") return { headers: extract.frs2024.chart46.bands, series: extract.frs2024.chart46.series as Series };
  const sheet = (extract.frs2026.sheets as Record<string, { bands: string[]; series: Series }>)[sample.sheet];
  return { headers: sheet.bands, series: sheet.series };
}

function checkSamples(wb: XLSX.WorkBook, samples: Sample[]) {
  for (const s of samples) {
    const ws = wb.Sheets[s.sheet];
    const where = `${s.sheet}!${s.ref}`;
    expect(value(ws, s.labelRef), `${where} row label`).toBe(s.label);
    expect(value(ws, s.headerRef), `${where} column header`).toBe(s.header);
    const { headers, series } = stored(s);
    const col = headers.indexOf(s.header);
    expect(col, `${where}: extract has no column ${s.header}`).toBeGreaterThanOrEqual(0);
    expect(series[s.label], `${where}: extract has no row ${s.label}`).toBeDefined();
    // Exact: the extract copies the stored double, and JSON keeps it to the last bit.
    expect(series[s.label][col], where).toBe(value(ws, s.ref));
  }
}

/** Every stored value of a block, against the workbook, locating rows by their label in column B. */
function sweep(ws: XLSX.WorkSheet, headerRow: number, headers: (number | string)[], series: Series) {
  let n = 0;
  for (const [label, values] of Object.entries(series)) {
    let row = headerRow + 1;
    while (value(ws, `B${row}`) !== label && row < headerRow + 40) row += 1;
    expect(value(ws, `B${row}`), `row ${label}`).toBe(label);
    headers.forEach((h, i) => {
      const col = XLSX.utils.encode_col(2 + i);
      expect(value(ws, `${col}${headerRow}`), `header ${col}${headerRow}`).toBe(h);
      expect(values[i], `${label} at ${h} (${col}${row})`).toBe(value(ws, `${col}${row}`));
      n += 1;
    });
  }
  return n;
}

const missing2024 = `SKIPPED: OBR September 2024 Chapter 4 workbook absent (looked in ${FRS2024_CANDIDATES.join("; ")}); set OBR_FRS2024_XLSX`;
const missing2026 = `SKIPPED: OBR July 2026 Annexes workbook absent at ${frs2026Path}; run node scripts/fetch/fetch-obr-frs-annexes.mjs`;

describe("OBR extract against the September 2024 workbook (sheets C4.13, C4.6)", () => {
  if (!frs2024Path) {
    it.skip(missing2024, () => {});
    return;
  }
  const wb = XLSX.read(fs.readFileSync(frs2024Path), { type: "buffer" });

  it("the workbook on disk has the hash the extract records", () => {
    expect(sha256(frs2024Path)).toBe(extract.frs2024.workbookSha256);
  });

  it(`${C413_SAMPLES.length + C46_SAMPLES.length} sampled cells, read by fixed address, equal the stored values`, () => {
    checkSamples(wb, [...C413_SAMPLES, ...C46_SAMPLES]);
  });

  it("every stored C4.13 and C4.6 value equals its workbook cell", () => {
    const n =
      sweep(wb.Sheets["C4.13"], 24, extract.frs2024.chart413.ages, extract.frs2024.chart413.series as Series) +
      sweep(wb.Sheets["C4.6"], 24, extract.frs2024.chart46.bands, extract.frs2024.chart46.series as Series);
    expect(n).toBe(4 * 101 + 8 * 10);
  });
});

describe("OBR extract against the July 2026 Annexes workbook (sheets CC.1 to CC.3)", () => {
  if (!frs2026Present) {
    it.skip(missing2026, () => {});
    return;
  }
  const wb = XLSX.read(fs.readFileSync(frs2026Path), { type: "buffer" });

  it("the workbook on disk has the hash the extract records", () => {
    expect(sha256(frs2026Path)).toBe(extract.frs2026.workbookSha256);
  });

  it(`${CC_SAMPLES.length} sampled cells, read by fixed address, equal the stored values`, () => {
    checkSamples(wb, CC_SAMPLES);
  });

  it("every stored CC.1, CC.2 and CC.3 value equals its workbook cell", () => {
    const sheets = extract.frs2026.sheets as Record<string, { bands: string[]; series: Series }>;
    const headerRows: Record<string, number> = { "CC.1": 47, "CC.2": 69, "CC.3": 25 };
    let n = 0;
    for (const [name, sheet] of Object.entries(sheets)) n += sweep(wb.Sheets[name], headerRows[name], sheet.bands, sheet.series);
    expect(n).toBe((4 + 5 + 7) * 10);
  });
});
