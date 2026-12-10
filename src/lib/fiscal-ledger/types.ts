/**
 * Types for the fiscal ledger engine. Pure TypeScript: no DOM and no Node imports, so the
 * same code runs in the unit tests, at build time and in the browser.
 */

/** Where a published value comes from. Every input the engine reads carries one. */
export interface Source {
  publisher: string;
  title: string;
  /** Page, paragraph, table or sheet and cell range, as the document numbers them. */
  locator: string;
  /** Publication date, and correction date where there is one. */
  date: string;
  url: string;
  /** Row id in figures_ledger.csv (Reports repo, ukd_fiscal_in_v_out_research_2026-12-02). */
  ledgerRow?: string;
  /** Item numbers in pr186_source_check.md where the value was re-read in the primary text. */
  sourceCheck?: string;
  /** The words of the source that carry the value, quoted from the raw text. */
  quoted?: string;
}

/** One published number with its unit, what it counts, and its source. */
export interface Sourced {
  value: number;
  unit: string;
  countOf: string;
  source: Source;
}

/** A published total the engine must reproduce, and the precision it was printed to. */
export interface PublishedTarget extends Sourced {
  /** Printed rounding step in the same unit as value, for example 1e9 for "to the nearest billion". */
  printedStep: number;
}

/** A number of people multiplied by a per person value: one line of a published calculation. */
export interface GroupLine {
  label: string;
  people: Sourced;
  perPerson: Sourced;
}

/** A per year series by single year of age, from a named sheet. Null where the sheet has no value. */
export interface AgeSeries {
  label: string;
  /** ages[i] is the age of values[i]. */
  ages: number[];
  values: (number | null)[];
  unit: string;
  source: Source;
}
