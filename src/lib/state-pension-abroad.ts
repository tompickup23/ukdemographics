/**
 * State Pension paid abroad: readers and charts for /migration/state-pension-paid-abroad/.
 *
 * Reads the DWP series of src/data/live/fiscal-observed-lines.json, built by
 * scripts/build/build-fiscal-observed-lines.mjs cell by cell from DWP's "State Pension
 * expenditure by country 2025 to 2026" (Benefit expenditure and caseload tables 2026).
 * Every value keeps its sheet and cell. Nothing here is converted, adjusted for prices,
 * estimated, or turned into a count of people: the series is money, in £ million in the
 * prices of each year, as DWP prints it. Table 2's countries stay in DWP's own order.
 */
import observed from "../data/live/fiscal-observed-lines.json";

export const SP_ABROAD_PATH = "/migration/state-pension-paid-abroad/";
export const SP_ABROAD_CSV_PATH = "/data/state-pension-paid-abroad.csv";

type Ref = { sheet: string; cell: string };
type Value = {
  id: string;
  table: string;
  row: string;
  label: string;
  published_label: string;
  period: string;
  unit: string;
  value: number | null;
  ref: Ref;
  non_frozen_marker?: boolean;
  marker_note?: string;
};
type Check = { description: string; total: string; parts: string[]; tolerance: number; published_gap?: { total_minus_parts: number; note: string } };
type Note = { ref: Ref; published_text: string };
type Series = {
  id: string;
  title: string;
  publisher: string;
  document: string;
  file_title: string;
  tables: string[];
  landing: string;
  edition_first_published_at: string;
  edition_updated_at: string;
  file: { url: string; sha256: string; retrieved_at: string; attachment_title: string };
  counts: string;
  does_not_show: string;
  published_notes: Note[];
  values: Value[];
  checks: Check[];
};

export const SP = (observed.series as unknown as Series[]).find((s) => s.id === "dwp_state_pension_abroad")!;

const byId = new Map(SP.values.map((v) => [v.id, v]));
const get = (id: string): Value => {
  const v = byId.get(id);
  if (!v || v.value === null) throw new Error(`state-pension-abroad: no value ${id}`);
  return v;
};

/** "Table 1a. State Pension expenditure, ..." split into its number and its title. */
const tableTitle = (prefix: string) => SP.tables.find((t) => t.startsWith(prefix))!.replace(/, sheet \w+$/, "");
export const TABLE_1A = tableTitle("Table 1a");
export const TABLE_2 = tableTitle("Table 2");

/** The edition's last update, as a day. */
export const UPDATED_ISO = SP.edition_updated_at.slice(0, 10);

// Table 1a, by year ------------------------------------------------------------------

export type YearRow = {
  period: string;
  great_britain: Value;
  overseas: Value;
  frozen: Value;
  non_frozen: Value;
  eea: Value;
  total: Value;
};

export const YEARS: YearRow[] = SP.values
  .filter((v) => v.table === "Table 1a" && v.row === "total_dwp")
  .map((t) => ({
    period: t.period,
    great_britain: get(`great_britain.${t.period}`),
    overseas: get(`overseas_and_unknown.${t.period}`),
    frozen: get(`overseas_frozen.${t.period}`),
    non_frozen: get(`overseas_non_frozen.${t.period}`),
    eea: get(`overseas_eea.${t.period}`),
    total: t
  }));

export const FIRST = YEARS[0];
/** The sheets Tables 1a and 2 are read from. */
export const SHEET_1A = YEARS[0].overseas.ref.sheet;
export const SHEET_2 = SP.values.find((v) => v.table === "Table 2")!.ref.sheet;
export const LATEST = YEARS[YEARS.length - 1];
export const num = (v: Value) => v.value as number;

/** Whole millions with thousands separators, or tenths for Table 2. */
export const gbpM = (n: number) => `£${Math.round(n).toLocaleString("en-GB")} million`;
export const fmtTenth = (n: number) => n.toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const cellRef = (v: { ref: Ref }) => `${v.ref.sheet}!${v.ref.cell}`;

/**
 * The one sentence that gives the overseas total, used word for word here and on the
 * money sent abroad page, so the figure never appears in two wordings.
 */
export function overseasSentence(): string {
  return `In ${LATEST.period} the ${SP.publisher} paid ${gbpM(num(LATEST.overseas))} of State Pension to people whose address was outside Great Britain or not known, against ${gbpM(num(FIRST.overseas))} in ${FIRST.period}, in the money of each year.`;
}

// The gap DWP prints in 1998/99 ------------------------------------------------------

const gapCheck = SP.checks.find((c) => c.published_gap)!;
const gapPeriod = gapCheck.total.split(".").slice(1).join(".");
export const GAP = {
  period: gapPeriod,
  total: get(gapCheck.total),
  frozen: get(gapCheck.parts[0]),
  non_frozen: get(gapCheck.parts[1]),
  difference: gapCheck.published_gap!.total_minus_parts
};
/** Every other year: the largest difference between the overseas total and its two parts. */
export const OTHER_YEARS_MAX_GAP = Math.max(
  ...YEARS.filter((y) => y.period !== GAP.period).map((y) => Math.abs(num(y.overseas) - num(y.frozen) - num(y.non_frozen)))
);

// DWP's own notes --------------------------------------------------------------------

export const note = (cell: string) => SP.published_notes.find((n) => n.ref.cell === cell && n.ref.sheet === "SP2_Rounded")!;
/** DWP's definition of a non frozen rate country (Table 2 note, SP2_Rounded!A214). */
export const NON_FROZEN_NOTE = note("A214");
/** DWP's sources line under Table 1a (SP1_Rounded!A13). */
export const SOURCES_NOTE = SP.published_notes.find((n) => n.ref.sheet === "SP1_Rounded" && n.ref.cell === "A13")!;
/** Table 2's footnotes on renamed and merged rows, quoted as printed (A215 to A219). */
export const ROW_NOTES = ["A215", "A216", "A217", "A218", "A219"].map(note);

/** DWP's rounding lines under each table (SP1_Rounded!A14 and SP2_Rounded!A213). */
export const ROUNDING_1A = SP.published_notes.find((n) => n.ref.sheet === "SP1_Rounded" && n.ref.cell === "A14")!;
export const ROUNDING_2 = note("A213");
/** The real terms tables DWP publishes beside these, which this page does not carry. */
export const REAL_TERMS_TABLES = "Tables 1b and 3";

/** The year from which DWP counts "Tours" in the not known row (A220), read from its note. */
export const TOURS_FROM = /From (\d{4}\/\d{2}), these cases/.exec(note("A220").published_text)![1];
/** The year from which the not known row holds "Not yet recorded" cases (A221). */
export const NOT_YET_RECORDED_FROM = /figures from (\d{4}\/\d{2}) onwards/.exec(note("A221").published_text)![1];

/** GOV.UK's guide on who gets yearly increases abroad, quoted as it reads. */
export const GOVUK_INCREASES = {
  publisher: "GOV.UK",
  title: "State Pension if you retire abroad",
  part: "How your pension is affected",
  url: "https://www.gov.uk/state-pension-if-you-retire-abroad/rates-of-state-pension",
  updated: "2024-11-06",
  lead: "Your State Pension will only increase each year if you live in:",
  places: [
    "the European Economic Area (EEA)",
    "Gibraltar",
    "Switzerland",
    "countries that have a social security agreement with the UK (but you cannot get increases in Canada or New Zealand)"
  ],
  after: "You will not get yearly increases if you live outside these countries."
} as const;

// Table 2, 2025/26, in DWP's order ---------------------------------------------------

export type CountryRow = { label: string; printed: string; value: number; nonFrozen: boolean; ref: Ref; kind: "gb" | "abroad" | "total" };

/** Rows in the order DWP prints them: Great Britain, every row abroad, then the total. */
export const COUNTRY_ROWS: CountryRow[] = (() => {
  const t2 = SP.values.filter((v) => v.table === "Table 2");
  const gb = t2.find((v) => v.row === "great_britain")!;
  const total = t2.find((v) => v.row === "total_dwp")!;
  const abroad = t2.filter((v) => v !== gb && v !== total);
  // The values were read top to bottom of the sheet; this guards that order.
  const rowNum = (v: Value) => Number(v.ref.cell.replace(/^[A-Z]+/, ""));
  abroad.forEach((v, i) => {
    if (i && rowNum(v) <= rowNum(abroad[i - 1])) throw new Error(`Table 2 rows out of DWP's order at ${v.ref.cell}`);
  });
  const row = (v: Value, kind: CountryRow["kind"]): CountryRow => ({
    label: v.label,
    printed: v.published_label,
    value: v.value as number,
    nonFrozen: Boolean(v.non_frozen_marker),
    ref: v.ref,
    kind
  });
  return [row(gb, "gb"), ...abroad.map((v) => row(v, "abroad")), row(total, "total")];
})();
export const ABROAD_ROWS = COUNTRY_ROWS.filter((r) => r.kind === "abroad");
export const T2_PERIOD = SP.values.find((v) => v.table === "Table 2")!.period;
/** The sheet column Table 2's figures for that year are read from. */
export const T2_COLUMN = SP.values.find((v) => v.table === "Table 2")!.ref.cell.replace(/\d+$/, "");
/** Footnote marks DWP prints after a country's name (¹ to ⁴, ¬* and ^*), kept beside the label. */
export const footMarks = (printed: string) => (printed.match(/[¹²³⁴]|¬\*|\^\*/g) ?? []).join(" ");

// CSV --------------------------------------------------------------------------------

export const CSV_COLUMNS = [
  "table", "row", "row_label_as_printed", "period", "gbp_million_nominal", "non_frozen_rate_marker", "sheet", "cell", "source", "source_date"
] as const;

export function csvRows(): Array<Record<string, string | number>> {
  const source = `${SP.publisher}, ${SP.document}, ${SP.file_title}`;
  return SP.values.map((v) => ({
    table: v.table,
    row: v.row,
    row_label_as_printed: v.published_label,
    period: v.period,
    gbp_million_nominal: v.value as number,
    // DWP's "**" as printed after the row's name in Table 2 (defined in SP2_Rounded!A214).
    non_frozen_rate_marker: v.table === "Table 2" && /\*\*/.test(v.published_label) ? "**" : "",
    sheet: v.ref.sheet,
    cell: v.ref.cell,
    source,
    source_date: UPDATED_ISO
  }));
}

// Charts -----------------------------------------------------------------------------

const r1 = (n: number) => Math.round(n * 10) / 10;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function niceMax(v: number): number {
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
const tick = (v: number) => (v === 0 ? "£0" : v >= 1000 ? `£${(v / 1000).toLocaleString("en-GB")}bn` : `£${v}m`);

/** Frozen and non frozen pensions abroad, two lines, £ million by financial year. */
export function renderSplitSvg(idBase: string): string {
  const W = 480, H = 270, L = 50, R = 12, T = 14, B = 40;
  const pw = W - L - R, ph = H - T - B;
  const n = YEARS.length;
  const hi = niceMax(Math.max(...YEARS.map((y) => Math.max(num(y.frozen), num(y.non_frozen)))));
  const x = (i: number) => r1(L + (i / (n - 1)) * pw);
  const y = (v: number) => r1(T + ph - (v / hi) * ph);
  const path = (pick: (r: YearRow) => Value) => YEARS.map((r, i) => `${i ? "L" : "M"}${x(i)} ${y(num(pick(r)))}`).join(" ");
  const parts: string[] = [];
  parts.push(`<svg class="sp-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${idBase}-t ${idBase}-d">`);
  parts.push(`<title id="${idBase}-t">State Pension paid abroad: frozen and non frozen pensions, ${FIRST.period} to ${LATEST.period}, £ million</title>`);
  parts.push(
    `<desc id="${idBase}-d">${esc(
      `Non frozen pensions rose from ${gbpM(num(FIRST.non_frozen))} in ${FIRST.period} to ${gbpM(num(LATEST.non_frozen))} in ${LATEST.period}. Frozen pensions rose from ${gbpM(num(FIRST.frozen))} to ${gbpM(num(LATEST.frozen))}. Money of each year. Every value is in the table below the charts.`
    )}</desc>`
  );
  for (let i = 0; i <= 4; i++) {
    const v = (hi / 4) * i;
    parts.push(`<line class="${i ? "sp-grid" : "sp-axis"}" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" />`);
    parts.push(`<text class="sp-tick" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${tick(v)}</text>`);
  }
  YEARS.forEach((r, i) => {
    if (i % 6 !== 0) return;
    const nearEnd = x(i) + r.period.length * 3.6 > W - 2;
    parts.push(`<text class="sp-tick" x="${nearEnd ? W - 2 : x(i)}" y="${H - B + 18}" text-anchor="${nearEnd ? "end" : "middle"}">${r.period}</text>`);
  });
  parts.push(`<path class="sp-line sp-line-non" d="${path((r) => r.non_frozen)}" />`);
  parts.push(`<path class="sp-line sp-line-frozen" d="${path((r) => r.frozen)}" />`);
  parts.push(`<text class="sp-label sp-label-non" x="${x(n - 1) - 4}" y="${y(num(LATEST.non_frozen)) - 10}" text-anchor="end">Non frozen</text>`);
  parts.push(`<text class="sp-label sp-label-frozen" x="${x(n - 1) - 4}" y="${y(num(LATEST.frozen)) - 10}" text-anchor="end">Frozen</text>`);
  parts.push(`</svg>`);
  return parts.join("");
}
