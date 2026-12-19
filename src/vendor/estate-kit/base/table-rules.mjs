// I061. The rules the table recipe applies, shared by the rehype plugin
// (Markdown and raw HTML tables) and DataTable.astro.

// Published tables use these marks for no value, the two long dash marks among them, written
// as escapes so that no dash character sits in the file a site vendors.
const EMPTY = /^(|n\/a|na|none|nil|not published|not held|\u2013|\u2014|-|\.\.|:)$/i;

// A cell is numeric when, footnote marks aside, it is one number with an
// optional sign, currency, unit or range end: 1,204  £3.2m  -4.1%  (12)  2025/26.
const NUMBER = /^\(?[-+−]?\s*[£$€]?\s*\d[\d,]*(\.\d+)?\s*(%|p|pp|m|bn|k|x|million|billion|trillion|per cent)?\)?$/i;
// A financial year may be typed with a hyphen or with the short dash mark, written as an escape.
const YEAR_SPAN = /^\d{4}[/\u2013-]\d{2,4}$/;
// A bracketed mark counts only after a value: "(5)" alone is an accounting negative.
const MARKS = /[*†‡§]+$|\[\d+\]$|(?<=\S\s*)\(\w\)$/;

/** True when a cell's text is a number a reader would compare down a column. */
export function isNumeric(text) {
  const t = String(text).replace(/ /g, " ").trim().replace(MARKS, "").trim();
  return NUMBER.test(t) || YEAR_SPAN.test(t);
}

/** True when a cell holds no value, which neither makes nor breaks a numeric column. */
export function isEmpty(text) {
  return EMPTY.test(String(text).replace(/ /g, " ").trim());
}

/**
 * Which columns are numeric: every cell with a value is a number, and at least one has a value.
 * The first column is never numeric when it is the row label (a year or rank still labels its row).
 * @param {string[][]} rows body rows as cell text
 * @returns {boolean[]}
 */
export function numericColumns(rows) {
  const width = Math.max(0, ...rows.map((r) => r.length));
  return Array.from({ length: width }, (_, i) => {
    const cells = rows.map((r) => r[i] ?? "").filter((c) => !isEmpty(c));
    return cells.length > 0 && cells.every(isNumeric);
  });
}

/** A table sticks its first column from this many columns up. */
export const STICKY_FROM = 4;

/** A paragraph that is the table's source line. */
export const SOURCE_LINE = /^\s*sources?\s*:/i;
