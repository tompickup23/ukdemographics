/**
 * Build src/data/live/fiscal-observed-lines.json: the observed lines of the two sided
 * ledger (scope: Reports, Website_Audits/ukd_two_sided_ledger_scope_2026-12-02.md, section 6).
 *
 *   node scripts/build/build-fiscal-observed-lines.mjs
 *
 * Three published series, read cell by cell from the files the fetch scripts hold:
 *   1. DWP, State Pension expenditure by country (scripts/fetch/fetch-dwp-state-pension-abroad.mjs)
 *   2. SLC, Student Loans in England, Table 3A and 3B (scripts/fetch/fetch-slc-student-loans.mjs)
 *   3. HMRC, statistical tables on non-domiciled taxpayers (scripts/fetch/fetch-hmrc-non-dom.mjs)
 *
 * Nothing is modelled, multiplied or derived: every value is a printed cell, kept with its
 * sheet and cell reference, as the publisher rounds it. A cell printed as a dash or as
 * text is kept as null with the printed text. The run stops if a raw file's hash differs
 * from its manifest, or if a header or row label is not where this script expects it, so
 * a new edition with a moved table fails loudly instead of being read wrongly.
 *
 * The DWP series is read by /migration/state-pension-paid-abroad/ (src/lib/state-pension-abroad.ts)
 * and, for the overseas total only, by the money sent abroad page. The SLC and HMRC series
 * are not read by any page yet.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { colIndex, encodeCell, openWorkbook, readPublished, readText } from "../lib/published-cell.mjs";

const OUT = path.resolve("src/data/live/fiscal-observed-lines.json");

function held(dataset) {
  const manifestPath = `data/raw/manifests/${dataset}.json`;
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const cur = manifest.current;
  const latest = [...manifest.attempts].reverse().find((a) => a.blob_sha256 === cur.fileSha256);
  const file = path.resolve("data/raw", dataset, cur.fileName);
  const hash = createHash("sha256").update(readFileSync(file)).digest("hex");
  if (hash !== cur.fileSha256) throw new Error(`${file} does not match ${manifestPath}`);
  return {
    wb: openWorkbook(file),
    file: {
      raw_path: `data/raw/${dataset}/${cur.fileName}`,
      manifest: manifestPath,
      sha256: cur.fileSha256,
      url: cur.sourceUrl,
      published_file_name: latest.published_file_name ?? cur.fileName,
      attachment_title: latest.attachment_title,
      retrieved_at: latest.attempted_at
    },
    edition_first_published_at: latest.edition_first_published_at,
    edition_updated_at: latest.edition_updated_at
  };
}

function expect(sheet, sheetName, ref, pattern) {
  const text = readText(sheet, ref);
  if (!pattern.test(text)) throw new Error(`${sheetName}!${ref} reads "${text}", expected ${pattern}`);
  return text;
}

const cols = (from, to) => {
  const out = [];
  for (let c = colIndex(from); c <= colIndex(to); c++) out.push(c);
  return out;
};

function value(sheetName, sheet, ref, fields) {
  const { value: v, printed } = readPublished(sheet, ref);
  const entry = { ...fields, value: v, ref: { sheet: sheetName, cell: ref } };
  if (v === null) entry.printed = printed;
  return entry;
}

// 1. DWP State Pension expenditure by country ------------------------------------------

// Gaps in the publisher's own table that rounding cannot explain, recorded rather than
// corrected. The test requires each to read exactly as recorded, so a new edition that
// changes it fails and is looked at.
const PUBLISHED_GAPS = {
  "overseas_and_unknown.1998/99": {
    total_minus_parts: 2,
    note: "DWP prints 1,184 for overseas and unknown in 1998/99 (SP1_Rounded!E6) but 557 frozen (E7) and 625 non frozen (E8), which add to 1,182. The real terms rows of Table 1b show the same gap (E23 to E25). Not corrected here; to raise with DWP."
  }
};

function buildDwp() {
  const { wb, file, edition_first_published_at, edition_updated_at } = held("dwp_state_pension_abroad");
  const s1n = "SP1_Rounded";
  const s1 = wb.Sheets[s1n];
  expect(s1, s1n, "A1", /^Table 1a\. State Pension expenditure, by country status, 1995\/96 to 2025\/26 \(nominal terms\)$/);
  expect(s1, s1n, "A14", /^Figures in £ million, nominal terms, rounded to nearest million\.$/);
  const rows = [
    [5, "great_britain", "Great Britain", /^Great Britain$/],
    [6, "overseas_and_unknown", "Overseas and unknown, total", /^Overseas and Unknown - Total$/],
    [7, "overseas_frozen", "Overseas and unknown: frozen pensions", /^Of which frozen pensions:$/],
    [8, "overseas_non_frozen", "Overseas and unknown: non frozen pensions", /^Of which non-frozen pensions:$/],
    [9, "overseas_eea", "Overseas and unknown: EEA countries", /^Of which EEA Countries:$/],
    [11, "total_dwp", "Total DWP expenditure on State Pension", /^Total DWP Expenditure$/]
  ];
  const values = [];
  for (const [row, id, label, pattern] of rows) {
    const published = expect(s1, s1n, `A${row}`, pattern);
    for (const c of cols("B", "AF")) {
      const period = readText(s1, encodeCell(2, c));
      if (!/^\d{4}\/\d{2}$/.test(period)) throw new Error(`${s1n} row 2 column ${c}: "${period}" is not a financial year`);
      if (readText(s1, encodeCell(3, c)) !== "outturn") throw new Error(`${s1n} ${period} is not marked outturn`);
      values.push(
        value(s1n, s1, encodeCell(row, c), {
          id: `${id}.${period}`,
          table: "Table 1a",
          row: id,
          label,
          published_label: published,
          period,
          unit: "£ million, nominal"
        })
      );
    }
  }

  const s2n = "SP2_Rounded";
  const s2 = wb.Sheets[s2n];
  expect(s2, s2n, "A1", /^Table 2\. State Pension expenditure, by country detail, 1995\/96 to 2025\/26 \(nominal terms\)$/);
  expect(s2, s2n, "AF3", /^2025\/26$/);
  expect(s2, s2n, "A213", /^Figures in £ million, nominal terms, rounded to nearest £0\.1 million\.$/);
  expect(s2, s2n, "A214", /^\*\* These countries are "Non-Frozen rate" countries/);
  expect(s2, s2n, "A6", /^Great Britain \*\*$/);
  expect(s2, s2n, "A210", /^Total DWP Expenditure$/);
  values.push(
    value(s2n, s2, "AF6", { id: "country.great_britain.2025/26", table: "Table 2", row: "great_britain", label: "Great Britain", published_label: readText(s2, "A6"), period: "2025/26", unit: "£ million, nominal" }),
    value(s2n, s2, "AF210", { id: "country.total_dwp.2025/26", table: "Table 2", row: "total_dwp", label: "Total DWP expenditure on State Pension", published_label: "Total DWP Expenditure", period: "2025/26", unit: "£ million, nominal" })
  );
  const seen = new Set();
  const abroadIds = [];
  for (let row = 8; row <= 208; row++) {
    const published = readText(s2, `A${row}`);
    if (!published) continue;
    const label = published
      .replace(/\*\*|¬\*|\^\*|[¹²³⁴⁵⁶⁷⁸⁹⁰]/g, "")
      .replace(/^Abroad - not known or no information held$/, "Abroad, not known or no information held")
      .replace(/\s+/g, " ")
      .trim();
    const slug = label.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    if (seen.has(slug)) throw new Error(`${s2n} has two rows that read as ${slug}`);
    seen.add(slug);
    const id = `country.${slug}.2025/26`;
    abroadIds.push(id);
    const entry = value(s2n, s2, `AF${row}`, {
      id,
      table: "Table 2",
      row: slug,
      label,
      published_label: published,
      period: "2025/26",
      unit: "£ million, nominal"
    });
    // DWP's own marker, carried as printed: "**" means a non frozen rate country (A214).
    entry.non_frozen_marker = /\*\*/.test(published);
    if (/¬\*/.test(published)) entry.marker_note = "DWP: only the French part of St. Martins is non frozen rate (Table 2 note, A219).";
    values.push(entry);
  }

  // DWP's own notes under the tables, carried verbatim with their cells so the page can
  // quote them (the definition of a non frozen rate country is A214).
  const notes = [
    [s1n, s1, "A13", /^Sources: DWP Accounting Data/],
    [s1n, s1, "A14", /^Figures in £ million, nominal terms/],
    ...["A213", "A214", "A215", "A216", "A217", "A218", "A219", "A220", "A221"].map((ref) => [s2n, s2, ref, /\S/])
  ].map(([name, sheet, ref, pattern]) => {
    const raw = sheet[ref] ? String(sheet[ref].v) : "";
    if (!pattern.test(raw)) throw new Error(`${name}!${ref} reads "${raw}", expected ${pattern}`);
    // Runs of spaces are closed up; every other character is kept as printed.
    return { ref: { sheet: name, cell: ref }, published_text: raw.replace(/\s+/g, " ").trim() };
  });

  return {
    id: "dwp_state_pension_abroad",
    title: "State Pension paid to people living outside Great Britain",
    publisher: "Department for Work and Pensions",
    document: "Benefit expenditure and caseload tables 2026",
    file_title: file.attachment_title,
    tables: [
      "Table 1a. State Pension expenditure, by country status, 1995/96 to 2025/26 (nominal terms), sheet SP1_Rounded",
      "Table 2. State Pension expenditure, by country detail, 1995/96 to 2025/26 (nominal terms), sheet SP2_Rounded"
    ],
    landing: "https://www.gov.uk/government/publications/benefit-expenditure-and-caseload-tables-2026",
    edition_first_published_at,
    edition_updated_at,
    file,
    counts:
      "Money: DWP expenditure on State Pension, in £ million at the prices of each year (nominal), outturn, by where the recipient lives. Table 1a gives Great Britain, overseas and unknown together, and within overseas the frozen and non frozen pensions and the EEA countries; Table 2 gives each country of residence, plus a row for recipients abroad whose country is not known.",
    period: "Financial years 1995/96 to 2025/26 (Table 1a); 2025/26 only is carried from Table 2.",
    coverage:
      "State Pension paid by DWP. The rows are Great Britain, and overseas and unknown; Northern Ireland is not a row of either table. Overseas includes the Channel Islands and the Isle of Man as separate rows of Table 2.",
    does_not_show:
      "It does not count people: State Pension caseload by country of residence is published on DWP Stat-Xplore, which needs an account and an API key, so it is left out. It does not show the recipient's nationality, when they left Great Britain, or how many contribution years they built here. Real terms tables (1b and 3) are not carried. The EEA row is part of the overseas total and overlaps the frozen and non frozen rows, so it is not a further part.",
    rounding:
      "Table 1a is rounded to the nearest £1 million and Table 2 to the nearest £0.1 million, each figure on its own, so parts can differ from printed totals by rounding.",
    note:
      "Counts money paid as State Pension to recipients recorded as living outside Great Britain or whose location is unknown, in £ million nominal, for each financial year 1995/96 to 2025/26, with each country of residence for 2025/26. Covers State Pension paid by DWP; Northern Ireland is not shown. It does not count recipients (that series is on Stat-Xplore only and is left out), and it says nothing about nationality, when people left, or their contribution record.",
    published_notes: notes,
    values,
    checks: [
      ...values
        .filter((v) => v.row === "total_dwp" && v.table === "Table 1a")
        .map((v) => ({
          description: `Table 1a ${v.period}: Great Britain plus overseas and unknown equals total`,
          total: v.id,
          parts: [`great_britain.${v.period}`, `overseas_and_unknown.${v.period}`],
          tolerance: 1.5
        })),
      ...values
        .filter((v) => v.row === "overseas_and_unknown")
        .map((v) => ({
          description: `Table 1a ${v.period}: frozen plus non frozen equals overseas and unknown`,
          total: v.id,
          parts: [`overseas_frozen.${v.period}`, `overseas_non_frozen.${v.period}`],
          tolerance: 1.5,
          ...(PUBLISHED_GAPS[v.id] ? { published_gap: PUBLISHED_GAPS[v.id] } : {})
        })),
      {
        description: "Table 2 2025/26: Great Britain plus every row abroad equals the printed total",
        total: "country.total_dwp.2025/26",
        parts: ["country.great_britain.2025/26", ...abroadIds],
        tolerance: Number((0.05 * (abroadIds.length + 2)).toFixed(2))
      }
    ]
  };
}

// 2. SLC Student Loans in England, Table 3A and 3B --------------------------------------

const SLC_COLUMNS = [
  ["D", "uk_live_employment_paid", "In the UK tax system: live employment and made a payment", false],
  ["E", "uk_live_employment_not_required", "In the UK tax system: live employment and was not required to make a payment", false],
  ["F", "uk_no_live_employment_under_90_days", "In the UK tax system: no live employment at HMRC under 90 days", false],
  ["G", "uk_no_live_employment_over_90_days", "In the UK tax system: no live employment at HMRC over 90 days", false],
  ["H", "uk_awaiting_first_tax_return", "In the UK tax system: awaiting first year tax return", false],
  ["I", "known_in_uk_not_required", "Known to be in the UK: status that does not require repayment at this point", false],
  ["K", "overseas_above_threshold_repaying", "Resident overseas: above the earnings threshold for that country, repaying", true],
  ["L", "overseas_above_threshold_defaulted", "Resident overseas: above the earnings threshold for that country, defaulted in arrears", true],
  ["M", "overseas_below_threshold", "Resident overseas: below the earnings threshold for that country", true],
  ["N", "overseas_no_income_details", "Resident overseas: no details of income provided so placed in arrears", true],
  ["O", "to_be_confirmed", "Repayment status to be confirmed: not currently repaying, further information being sought", false]
];

function slcBlock(wb, sheetName, titlePattern, row, table, sector) {
  const s = wb.Sheets[sheetName];
  expect(s, sheetName, "B1", titlePattern);
  expect(s, sheetName, "B3", /^Effective Date: 30th April 2026$/);
  expect(s, sheetName, "K8", /^Resident overseas$/);
  expect(s, sheetName, "K9", /^Above earnings threshold for that country \(of which\)$/);
  expect(s, sheetName, "K10", /^Repaying$/);
  expect(s, sheetName, "L10", /^Defaulted in arrears$/);
  expect(s, sheetName, "M9", /^Below earnings threshold for that country$/);
  expect(s, sheetName, "N9", /^No details of income provided so placed in arrears$/);
  expect(s, sheetName, "O8", /^Repayment status to be confirmed$/);
  expect(s, sheetName, "P8", /^Total \(still owing\)$/);
  expect(s, sheetName, `B${row}`, /^Borrowers who have become liable to repay$/);
  const values = SLC_COLUMNS.map(([col, id, label, overseas]) =>
    value(sheetName, s, `${col}${row}`, {
      id: `${sector}.${id}`,
      table,
      row: "borrowers_liable_to_repay",
      label,
      published_label: `${readText(s, `${col}9`) || readText(s, "K9")}${col === "K" || col === "L" ? `: ${readText(s, `${col}10`)}` : ""}`,
      resident_overseas: overseas,
      period: "30 April 2026",
      unit: "thousand borrowers"
    })
  );
  values.push(
    value(sheetName, s, `P${row}`, {
      id: `${sector}.total_still_owing`,
      table,
      row: "borrowers_liable_to_repay",
      label: "Total borrowers still owing who have become liable to repay",
      published_label: "Total (still owing)",
      resident_overseas: false,
      period: "30 April 2026",
      unit: "thousand borrowers"
    })
  );
  return values;
}

function buildSlc() {
  const { wb, file, edition_first_published_at, edition_updated_at } = held("slc_student_loans");
  const he = slcBlock(wb, "Table 3A (i)(ii)", /^Table 3A\. Higher Education - England & EU: ICR Student Loans borrowers with a loan balance by repayment cohort and repayment status/, 41, "Table 3A (i)", "he_england_eu");
  const fe = slcBlock(wb, "Table 3A (iii)(iv)", /^Table 3A\. Further Education - England & EU: ICR Student Loans borrowers with a loan balance by repayment cohort and repayment status/, 25, "Table 3A (iii)", "fe_england_eu");
  const eu = slcBlock(wb, "Table 3B", /^Table 3B: Higher Education - EU: ICR Student Loans borrowers with a loan balance by repayment cohort and repayment status/, 34, "Table 3B (i)", "he_eu_tuition");
  const values = [...he, ...fe, ...eu];
  // The notes on counting, checked where they sit so the counts text below cites real cells.
  // Footnote [10] is attached to the heading over every column carried (D7, merged D7:R7).
  for (const [sheetName, fn10, fn14] of [["Table 3A (i)(ii)", 92, 94], ["Table 3A (iii)(iv)", 60, 62], ["Table 3B", 78, 80]]) {
    const s = wb.Sheets[sheetName];
    expect(s, sheetName, "D7", /^Number of borrowers with a loan balance \(000s\) \[10\]$/);
    expect(s, sheetName, `B${fn10}`, /^\[10\]$/);
    expect(s, sheetName, `C${fn10}`, /The repayment status may be different for each loan account\. Numbers in the Total ICR loans column count each borrower once only\./);
    expect(s, sheetName, `B${fn14}`, /^\[14\]$/);
    expect(s, sheetName, `C${fn14}`, /^Borrowers with income contingent loans are shown in the table by their known status at the end of the financial year\./);
  }
  const check = (sector, name) => ({
    description: `${name}: every repayment status adds to the printed total still owing`,
    total: `${sector}.total_still_owing`,
    parts: SLC_COLUMNS.map(([, id]) => `${sector}.${id}`),
    tolerance: Number((0.05 * (SLC_COLUMNS.length + 1)).toFixed(2))
  });
  return {
    id: "slc_borrowers_overseas",
    title: "Student loan borrowers living overseas, by repayment status",
    publisher: "Student Loans Company",
    document: "Student Loans in England: Financial Year 2025-26",
    file_title: file.attachment_title,
    tables: [
      "Table 3A (i) Higher Education, England and EU: number of ICR Student Loans borrowers (000s)",
      "Table 3A (iii) Further Education, England and EU: number of ICR Student Loans borrowers (000s)",
      "Table 3B (i) Higher Education, EU: number of ICR Tuition Fee Loan borrowers (000s)"
    ],
    landing: "https://www.gov.uk/government/statistics/student-loans-in-england-2025-to-2026",
    edition_first_published_at,
    edition_updated_at,
    file,
    counts:
      "People: borrowers with an outstanding income contingent repayment (ICR) loan balance who have become liable to repay, in thousands, by the repayment status SLC held for them at 30 April 2026. Four statuses are under SLC's heading Resident overseas: above the earnings threshold for their country and repaying; above it and defaulted in arrears; below it; and no details of income provided, so placed in arrears. The other statuses and the printed total are carried so the parts can be checked against the total. On counting, SLC's footnote [10], attached to the heading over every column carried, says each borrower has a loan account for each academic year and that the repayment status may be different for each loan account; its sentence that numbers count each borrower once only refers to a Total ICR loans column, which these tables do not have. Footnote [14] says borrowers are shown by their known status at the end of the financial year. The publication does not say how a borrower whose loan accounts have different statuses is placed. Notes: Table 3A (i)(ii) cells C92 and C94, Table 3A (iii)(iv) C60 and C62, Table 3B C78 and C80.",
    period: "Position at 30 April 2026 (effective date printed on each table).",
    coverage:
      "England: borrowers who took loans as England domiciled students studying in the UK, or as EU domiciled students studying in England (Table 3A). Table 3B is the part of the higher education figures that is EU domiciled tuition fee loan borrowers, so it is inside Table 3A (i), not added to it. Borrowers funded by Scotland, Wales or Northern Ireland are not included.",
    does_not_show:
      "It does not show money: balances owed and amounts repaid by borrowers overseas are not in Table 3A, and the repayments SLC collects directly (Table 4C and others) mix overseas borrowers with voluntary repayments, so no overseas amount is carried. It does not show the country of residence or the nationality of borrowers, and overseas borrowers include EU domiciled students who went home (see Table 3B). Borrowers whose status is still to be confirmed (column O) may include people abroad but SLC does not count them as overseas. Counts by repayment cohort are in the table but only the all cohorts row is carried.",
    rounding:
      "SLC rounds to 0.1 thousand and calculates totals from unrounded numbers (footnote 6), so parts can differ from the total by rounding. A dash means nil or negligible, under 0.1 thousand (footnote 7), and is kept as null.",
    correction:
      "SLC corrected the Future cohorts row of Tables 3A and 3B on 2 July 2026 (correction note on the publication page). The row carried here, Borrowers who have become liable to repay, is not the corrected row.",
    note:
      "Counts borrowers, in thousands, with an income contingent student loan balance who have become liable to repay and whom SLC records as resident overseas, split by repayment status, at 30 April 2026. Covers loans to England domiciled students and EU domiciled students studying in England. It does not show amounts owed or repaid, country of residence or nationality; overseas borrowers include EU students who returned home.",
    values,
    checks: [
      check("he_england_eu", "Table 3A (i) higher education"),
      check("fe_england_eu", "Table 3A (iii) further education"),
      check("he_eu_tuition", "Table 3B (i) higher education, EU domiciled")
    ]
  };
}

// 3. HMRC non-domiciled taxpayers -----------------------------------------------------

const HMRC_TABLES = [
  ["Table_1", "Table 1", "combined", "Non-domiciled and deemed domiciled taxpayers combined", /^Table 1 UK Tax Statistics for all non-domiciled and deemed domiciled taxpayers combined/],
  ["Table_2", "Table 2", "non_dom", "Non-domiciled taxpayers, UK resident and non-UK resident", /^Table 2 UK Tax Statistics for all non-domiciled taxpayers which include UK resident and non-UK resident/],
  ["Table_3", "Table 3", "non_dom_uk_resident", "Non-domiciled UK resident taxpayers", /^Table 3 Non-domiciled UK resident taxpayers, between/],
  ["Table_4", "Table 4", "deemed_dom", "Deemed domicile taxpayers", /^Table 4 Deemed domicile taxpayers, between/]
];
const HMRC_MEASURES = [
  ["C", "individuals", "Number of individuals", "individuals", /^Number of individuals$/],
  ["D", "income_tax", "Total UK Income Tax", "£ million", /^Total UK Income Tax \(£ million\)$/],
  ["E", "cgt", "Capital Gains Tax", "£ million", /^Capital Gains Tax \(£ million\)$/],
  ["F", "nics", "National Insurance contributions", "£ million", /^National Insurance contributions \(£ million\)$/],
  ["G", "total_liabilities", "Total tax and NICs liabilities", "£ million", /^Total Tax and NICs liabilities \(£ million\)$/]
];

function buildHmrc() {
  const { wb, file, edition_first_published_at, edition_updated_at } = held("hmrc_non_dom");
  const values = [];
  const checks = [];
  const years = {};
  const tableTitles = [];
  for (const [sheetName, table, group, groupLabel, titlePattern] of HMRC_TABLES) {
    const s = wb.Sheets[sheetName];
    const published_title = expect(s, sheetName, "A1", titlePattern);
    expect(s, sheetName, "A7", /^Tax Year Ending$/);
    expect(s, sheetName, "B7", /^Data Status$/);
    for (const [col, , , , pattern] of HMRC_MEASURES) expect(s, sheetName, `${col}7`, pattern);
    years[group] = [];
    for (let row = 8; readText(s, `A${row}`); row++) {
      const year = expect(s, sheetName, `A${row}`, /^20\d{2}$/);
      const status = expect(s, sheetName, `B${row}`, /^(final|revised|provisional)$/);
      years[group].push(year);
      for (const [col, measure, label, unit] of HMRC_MEASURES) {
        values.push(
          value(sheetName, s, `${col}${row}`, {
            id: `${group}.${measure}.${year}`,
            table,
            row: group,
            label: `${groupLabel}: ${label}`,
            published_label: readText(s, `${col}7`),
            period: `tax year ending ${year}`,
            data_status: status,
            unit
          })
        );
      }
      checks.push({
        description: `${table} tax year ending ${year}: Income Tax, CGT and NICs add to the printed total liabilities`,
        total: `${group}.total_liabilities.${year}`,
        parts: ["income_tax", "cgt", "nics"].map((m) => `${group}.${m}.${year}`),
        tolerance: 1.5
      });
    }
    const entry = { table, sheet: sheetName, cell: "A1", published_title };
    const range = /between tax year ending (\d{4}) and tax year ending (\d{4})$/.exec(published_title);
    if (!range) throw new Error(`${sheetName}!A1 has no year range: ${published_title}`);
    const [first, last] = [years[group][0], years[group].at(-1)];
    if (range[1] !== first || range[2] !== last) {
      const at = (col) => readText(s, `${col}8`);
      entry.note = `HMRC's own title (${sheetName}!A1) says between tax year ending ${range[1]} and tax year ending ${range[2]}, but its rows run from tax year ending ${first} to ${last}. The first row (${sheetName}!A8, data status ${at("B")}) gives ${at("C")} individuals and £${at("G")} million total tax and NICs liabilities. The rows are carried as printed; the mismatch is in HMRC's table and is not corrected here.`;
    }
    tableTitles.push(entry);
  }
  // Table 1 is the published total of the two groups in Tables 2 and 4.
  for (const year of years.combined) {
    if (!years.non_dom.includes(year) || !years.deemed_dom.includes(year)) continue;
    checks.push(
      {
        description: `Tax year ending ${year}: Table 1 individuals equal Table 2 plus Table 4`,
        total: `combined.individuals.${year}`,
        parts: [`non_dom.individuals.${year}`, `deemed_dom.individuals.${year}`],
        tolerance: 150
      },
      {
        description: `Tax year ending ${year}: Table 1 total liabilities equal Table 2 plus Table 4`,
        total: `combined.total_liabilities.${year}`,
        parts: [`non_dom.total_liabilities.${year}`, `deemed_dom.total_liabilities.${year}`],
        tolerance: 1.5
      }
    );
  }
  return {
    id: "hmrc_non_dom",
    title: "Non-domiciled and deemed domiciled taxpayers and their UK tax liabilities",
    publisher: "HM Revenue and Customs",
    document: "Statistics on non-domiciled taxpayers in the UK: statistical tables",
    file_title: file.attachment_title,
    tables: HMRC_TABLES.map(([sheetName, table]) => `${table}, sheet ${sheetName}`),
    table_titles: tableTitles,
    landing: "https://www.gov.uk/government/statistics/statistics-on-non-domiciled-taxpayers-in-the-uk",
    edition_first_published_at,
    edition_updated_at,
    file,
    counts:
      "People and liabilities: individuals who claimed non-domiciled status (Tables 2 and 3) or were deemed domiciled (Table 4), and the two together (Table 1), with their UK Income Tax, Capital Gains Tax and National Insurance contributions liabilities in £ million. Liabilities are the tax due on returns, not tax received, and not money moving abroad.",
    period:
      "Tax years ending 2008 to 2025 (Table 2), 2015 to 2025 (Table 3), 2018 to 2025 (Table 4) and 2019 to 2025 (Table 1). Each year carries HMRC's data status: final, revised or provisional. Tax year ending 2025 is the last year of the regime that ended on 5 April 2025, and is provisional.",
    coverage: "United Kingdom. Table 2 includes UK resident and non-UK resident non-domiciled taxpayers; Table 3 is the UK resident part.",
    does_not_show:
      "It does not count people leaving the UK: no figures after the regime ended have been published, and HMRC says a final update in 2027 will give breakdowns for tax year ending 2025. It does not show foreign income or gains kept offshore. Table 13 (new arrivals by year of stay) and the commentary's figure for people leaving the non-domiciled population (people who stopped claiming the status, for any reason) are not carried. Tables 5 to 12 (remittance basis, regions, Business Investment Relief) are not carried.",
    rounding:
      "Numbers of individuals are rounded to the nearest 100, and money to the nearest £1 million; HMRC notes components may not sum to totals because of rounding. Tax year ending 2023 is adjusted for late filing (HMRC note on each table).",
    note:
      "Counts individuals claiming non-domiciled status or deemed domiciled, and their UK Income Tax, CGT and NICs liabilities in £ million, for UK tax years ending 2008 to 2025, with 2024 and 2025 provisional. These are tax liabilities of a group, not payments and not money crossing the border, and they do not show anyone leaving the UK.",
    values,
    checks
  };
}

const series = [buildDwp(), buildSlc(), buildHmrc()];
const out = {
  dataset: "fiscal_observed_lines",
  built_by: "scripts/build/build-fiscal-observed-lines.mjs",
  note:
    "The observed lines of the two sided ledger: published counts read cell by cell from three files, with no modelling and nothing derived. Each value keeps its sheet and cell. They sit beside any scenario and are never added to it. The DWP series is shown on /migration/state-pension-paid-abroad/; the SLC and HMRC series are not shown on any page yet.",
  series,
  left_out: [
    {
      line: "State Pension caseload by country of residence (DWP)",
      reason:
        "Published only on DWP Stat-Xplore, which needs an account and an API key. No key is used, so the caseload is left out and no count of recipients is given. Expenditure by country is published openly and is carried instead; it is not converted to a caseload."
    },
    {
      line: "Recipients of a frozen State Pension, about 480,000 at March 2022 (DWP)",
      reason:
        "From a different publication (Estimated costs of uprating State Pension in frozen rate countries: 2024 to 2028, 19 July 2023), a 5% sample at an earlier date. Not substituted for the missing caseload."
    },
    {
      line: "Balances owed and amounts repaid by student loan borrowers overseas (SLC)",
      reason: "Not published in Student Loans in England 2025-26 as an overseas figure."
    },
    {
      line: "Non-domiciled taxpayers after the regime ended on 5 April 2025 (HMRC)",
      reason: "Not published. HMRC's page says a final update in 2027 will include breakdowns for tax year ending 2025."
    }
  ]
};

// One value or check per line keeps the file small and its diffs readable.
function format(node, indent = "") {
  const next = indent + "  ";
  if (Array.isArray(node)) {
    if (!node.length) return "[]";
    const rowLike = node.every((x) => x && typeof x === "object" && ("ref" in x || "parts" in x));
    const items = node.map((x) => (rowLike ? JSON.stringify(x) : format(x, next)));
    return `[\n${items.map((t) => next + t).join(",\n")}\n${indent}]`;
  }
  if (node && typeof node === "object") {
    const items = Object.entries(node).map(([k, v]) => `${next}${JSON.stringify(k)}: ${format(v, next)}`);
    return `{\n${items.join(",\n")}\n${indent}}`;
  }
  return JSON.stringify(node);
}
const text = format(out);
writeFileSync(OUT, text + "\n");
const n = series.reduce((a, s) => a + s.values.length, 0);
console.log(`wrote ${path.relative(process.cwd(), OUT)}: ${series.length} series, ${n} values`);
