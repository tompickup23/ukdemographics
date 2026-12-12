/**
 * OBR age profiles as typed, sourced series, read from the committed extract
 * src/data/live/obr-fiscal-profiles.json (built by scripts/build/extract-obr-fiscal-profiles.mjs).
 * A JSON import only: no DOM and no Node imports.
 */

import raw from "../../data/live/obr-fiscal-profiles.json";
import type { AgeSeries, PublishedTarget, Source } from "./types";

type Frs2024Series = "Representative UK resident" | "Average-wage migrant" | "High-wage migrant" | "Low-wage migrant";
export type MigrantPath = "Low-wage migrant" | "Average-wage migrant" | "High-wage migrant";

export const OBR_EXTRACT = raw;

const frs2024 = raw.frs2024;

function frs2024Source(sheet: string, locator: string): Source {
  return {
    publisher: frs2024.publisher,
    title: frs2024.title,
    locator: `Sheet ${sheet}, ${locator}; workbook sha256 ${frs2024.workbookSha256}`,
    date: frs2024.date,
    url: frs2024.url
  };
}

/** One row of sheet C4.13, cumulative, as stored in the workbook. */
export function chart413Cumulative(label: Frs2024Series): AgeSeries {
  const values = (frs2024.chart413.series as Record<string, (number | null)[]>)[label];
  if (!values) throw new Error(`No row "${label}" in C4.13`);
  return {
    label,
    ages: frs2024.chart413.ages as number[],
    values,
    unit: frs2024.chart413.unit,
    source: frs2024Source("C4.13", `row '${label}', columns for ages 0 to 100`)
  };
}

/** Sheet C4.6, net fiscal contribution by ten year band, £ thousand per person a year. */
export function chart46NetByBand(): { bands: string[]; values: number[]; unit: string; source: Source } {
  return {
    bands: frs2024.chart46.bands as string[],
    values: frs2024.chart46.series["Net fiscal contribution"] as number[],
    unit: frs2024.chart46.unit,
    source: frs2024Source("C4.6", "row 'Net fiscal contribution'")
  };
}

const C413_UNIT = "£ thousand, cumulative net fiscal impact of one representative migrant from arrival at 25";

function c413Target(ledgerRow: string | undefined, label: MigrantPath, age: number, value: number, printedStep: number, quoted: string): PublishedTarget {
  return {
    value,
    printedStep,
    unit: C413_UNIT,
    countOf: `${label}, cumulative to age ${age}`,
    source: { ...frs2024Source("C4.13", `row '${label}', column for age ${age}`), ledgerRow, sourceCheck: ledgerRow ? "item 61" : "second pass, owner note on age 82", quoted }
  };
}

/**
 * The Chart 4.13 readings the harness must reproduce. Age 82: ledger rows OBR-01 to OBR-03,
 * printed to the nearest £1,000. Age 100: the workbook values as read in pr186_source_check.md,
 * printed there to one decimal of £ thousand.
 */
export const OBR_C413_TARGETS: { label: MigrantPath; age: number; target: PublishedTarget }[] = [
  { label: "Low-wage migrant", age: 82, target: c413Target("OBR-01", "Low-wage migrant", 82, -653, 1, "Low-wage -653.33") },
  { label: "Average-wage migrant", age: 82, target: c413Target("OBR-02", "Average-wage migrant", 82, 405, 1, "Average-wage 405.36") },
  { label: "High-wage migrant", age: 82, target: c413Target("OBR-03", "High-wage migrant", 82, 1010, 1, "High-wage 1010.33") },
  { label: "Low-wage migrant", age: 100, target: c413Target(undefined, "Low-wage migrant", 100, -1554.7, 0.1, "low minus 1,554.7") },
  { label: "Average-wage migrant", age: 100, target: c413Target(undefined, "Average-wage migrant", 100, -405.0, 0.1, "average minus 405.0") },
  { label: "High-wage migrant", age: 100, target: c413Target(undefined, "High-wage migrant", 100, 251.9, 0.1, "high plus 251.9") }
];
