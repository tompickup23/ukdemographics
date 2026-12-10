/**
 * Build src/data/live/fiscal-estimates-history.json: every UK estimate of the net fiscal
 * effect of immigrants for a stated year or span that could be read in the document
 * itself, with the same study's UK-born figure beside it, plus three tables kept apart
 * from them: OBR migration scenarios, HMRC tax and credits by nationality, and Home
 * Office asylum spending lines.
 *
 *   node scripts/fetch/fetch-fiscal-studies.mjs
 *   node scripts/build/build-fiscal-estimates-history.mjs
 *
 * Every figure is read from a held file (data/raw/fiscal_studies/, gitignored): a table
 * row cut from a PDF page, a spreadsheet cell, or a printed number inside a quoted
 * passage that must appear on the stated PDF page. Nothing is typed without being checked
 * against the document. Figures this script works out (a net from expenditure and revenue,
 * a sum of groups, a ratio of ratios) are computed here from the stored printed figures
 * and marked `derived`, with the formula. The run stops if a quote is not on its page, a
 * row is not where expected, or a file's hash differs from the manifest.
 *
 * Left out because they were seen only in search results or secondary summaries, not in
 * the documents: Rowthorn (2008), the House of Lords Economic Affairs Committee (2008),
 * Rowthorn (2014) and the Economic Journal version of Dustmann and Frattini (2014).
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { openWorkbook, readPublished, readText } from "../lib/published-cell.mjs";
import { heldFile, htmlText, layoutRow, manifest, num, pdfPage, quoteFound, squash } from "../lib/fiscal-studies.mjs";

const OUT = path.resolve("src/data/live/fiscal-estimates-history.json");

// ---------------------------------------------------------------------------------------
// The documents. `cite` is the in-text Harvard form; `reference` the reference list entry.
// ---------------------------------------------------------------------------------------
export const DOCUMENTS = {
  gott_johnston_2002: {
    publisher: "Home Office",
    cite: "Gott and Johnston, 2002",
    title: "The Migrant Population in the UK: Fiscal Effects",
    reference:
      "Gott, C. and Johnston, K. (2002) The Migrant Population in the UK: Fiscal Effects. Home Office Research, Development and Statistics Directorate Occasional Paper 77. London: Home Office. Available at: http://web.archive.org/web/20091207171801/http://www.homeoffice.gov.uk/rds/pdfs/occ77migrant.pdf (Accessed 3 December 2026)."
  },
  migrationwatch_bp1_9: {
    publisher: "Migration Watch UK",
    cite: "Migration Watch UK, n.d.",
    title: "The fiscal contribution of migrants (Briefing Paper 1.9)",
    reference:
      "Migration Watch UK (n.d.) The fiscal contribution of migrants. Briefing Paper 1.9. Available at: https://www.migrationwatchuk.org/pdfs/BP1_9.pdf (Accessed 3 December 2026)."
  },
  ippr_2005: {
    publisher: "Institute for Public Policy Research",
    cite: "Sriskandarajah, Cooley and Reed, 2005",
    title: "Paying their way: the fiscal contribution of immigrants in the UK",
    reference:
      "Sriskandarajah, D., Cooley, L. and Reed, H. (2005) Paying their way: the fiscal contribution of immigrants in the UK. London: Institute for Public Policy Research. Available at: https://ippr-org.files.svdcdn.com/production/Downloads/Paying-Their-Way_1352.pdf (Accessed 3 December 2026)."
  },
  dfh_2010: {
    publisher: "Fiscal Studies",
    cite: "Dustmann, Frattini and Halls, 2010",
    title: "Assessing the Fiscal Costs and Benefits of A8 Migration to the UK",
    reference:
      "Dustmann, C., Frattini, T. and Halls, C. (2010) 'Assessing the Fiscal Costs and Benefits of A8 Migration to the UK', Fiscal Studies, 31(1), pp. 1 to 41. doi: 10.1111/j.1475-5890.2010.00106.x. Authors' copy available at: https://www.homepages.ucl.ac.uk/~uctpb21/Cpapers/DustmannFrattiniHalls2010.pdf (Accessed 3 December 2026)."
  },
  df_2013: {
    publisher: "Centre for Research and Analysis of Migration, UCL",
    cite: "Dustmann and Frattini, 2013",
    title: "The Fiscal Effects of Immigration to the UK (Discussion Paper 22/13)",
    reference:
      "Dustmann, C. and Frattini, T. (2013) The Fiscal Effects of Immigration to the UK. CReAM Discussion Paper 22/13. London: Centre for Research and Analysis of Migration, University College London. Available at: https://www.cream-migration.org/publ_uploads/CDP_22_13.pdf (Accessed 3 December 2026)."
  },
  migrationwatch_2014: {
    publisher: "Migration Watch UK",
    cite: "Migration Watch UK, 2014",
    title: "An Assessment of the Fiscal Effects of Immigration to the UK",
    reference:
      "Migration Watch UK (2014) An Assessment of the Fiscal Effects of Immigration to the UK. Briefing Paper 1.37, 13 March. Available at: https://www.migrationwatchuk.org/pdfs/BP1_37.pdf (Accessed 3 December 2026)."
  },
  migrationwatch_2016: {
    publisher: "Migration Watch UK",
    cite: "Migration Watch UK, 2016",
    title: "The Fiscal Effects of Immigration to the UK 2014/15",
    reference:
      "Migration Watch UK (2016) The Fiscal Effects of Immigration to the UK 2014/15. May. Available at: https://www.migrationwatchuk.org/?p=4361 (Accessed 3 December 2026)."
  },
  oxford_economics_2018: {
    publisher: "Oxford Economics, for the Migration Advisory Committee",
    cite: "Oxford Economics, 2018",
    title: "The Fiscal Impact of Immigration on the UK",
    reference:
      "Oxford Economics (2018) The Fiscal Impact of Immigration on the UK. A report for the Migration Advisory Committee, June. Available at: https://assets.publishing.service.gov.uk/media/5bfd2209e5274a0fce0e285f/The_Fiscal_Impact_of_Immigration_on_the_UK.pdf (Accessed 3 December 2026)."
  },
  obr_fsr_2013: {
    publisher: "Office for Budget Responsibility",
    cite: "OBR, 2013",
    title: "Fiscal sustainability report, July 2013",
    reference:
      "Office for Budget Responsibility (2013) Fiscal sustainability report. July. Cm 8665. Available at: https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/243446/9780108512452.pdf (Accessed 3 December 2026)."
  },
  obr_efo_2016_11: {
    publisher: "Office for Budget Responsibility",
    cite: "OBR, 2016",
    title: "Economic and fiscal outlook, November 2016",
    reference:
      "Office for Budget Responsibility (2016) Economic and fiscal outlook. November. Cm 9346. Available at: https://obr.uk/efo/economic-and-fiscal-outlook-november-2016/ (Accessed 3 December 2026)."
  },
  obr_fsr_2018: {
    publisher: "Office for Budget Responsibility",
    cite: "OBR, 2018",
    title: "Fiscal sustainability report, July 2018",
    reference:
      "Office for Budget Responsibility (2018) Fiscal sustainability report. July. Available at: https://obr.uk/docs/dlm_uploads/FSR-July-2018.pdf (Accessed 3 December 2026)."
  },
  obr_frs_2022: {
    publisher: "Office for Budget Responsibility",
    cite: "OBR, 2022",
    title: "Fiscal risks and sustainability, July 2022",
    reference:
      "Office for Budget Responsibility (2022) Fiscal risks and sustainability. July. Available at: https://obr.uk/docs/dlm_uploads/Fiscal_risks_and_sustainability_2022-1.pdf (Accessed 3 December 2026)."
  },
  obr_frs_2023: {
    publisher: "Office for Budget Responsibility",
    cite: "OBR, 2023",
    title: "Fiscal risks and sustainability, July 2023",
    reference:
      "Office for Budget Responsibility (2023) Fiscal risks and sustainability. July. CP 870. Available at: https://obr.uk/frs/fiscal-risks-and-sustainability-july-2023/ (Accessed 3 December 2026)."
  },
  obr_box_2024_03: {
    publisher: "Office for Budget Responsibility",
    cite: "OBR, 2024",
    title: "The impact of migration on the fiscal forecast (Economic and fiscal outlook, March 2024, Box 4.5)",
    reference:
      "Office for Budget Responsibility (2024) 'The impact of migration on the fiscal forecast', Economic and fiscal outlook, March, Box 4.5. Available at: https://obr.uk/box/the-impact-of-migration-on-the-fiscal-forecast/ (Accessed 3 December 2026)."
  },
  hmrc_2013_2016: {
    publisher: "HM Revenue and Customs",
    cite: "HMRC, 2019a",
    title: "Income Tax, NICs, tax credits and Child Benefit statistics for non-UK nationals: 2013-14 to 2015-16 (workbook)",
    reference:
      "HM Revenue and Customs (2019a) Income Tax, NICs, tax credits and Child Benefit statistics for non-UK nationals: 2013-14, 2014-15 and 2015-16. Workbook, 22 August. Available at: https://www.gov.uk/government/statistics/income-tax-nics-tax-credits-and-child-benefit-statistics-for-non-uk-nationals-2016-to-2017 (Accessed 3 December 2026)."
  },
  hmrc_2016_17: {
    publisher: "HM Revenue and Customs",
    cite: "HMRC, 2019b",
    title: "Income Tax, NICs, tax credits and Child Benefit statistics for non-UK nationals: 2016 to 2017",
    reference:
      "HM Revenue and Customs (2019b) Income Tax, NICs, tax credits and Child Benefit statistics for non-UK nationals: 2016 to 2017. 22 August. Available at: https://www.gov.uk/government/statistics/income-tax-nics-tax-credits-and-child-benefit-statistics-for-non-uk-nationals-2016-to-2017 (Accessed 3 December 2026)."
  },
  hmrc_2017_18: {
    publisher: "HM Revenue and Customs",
    cite: "HMRC, 2020",
    title: "Income Tax, National Insurance Contributions, Tax Credits and Child Benefit Statistics for Non-UK Nationals: 2017 to 2018",
    reference:
      "HM Revenue and Customs (2020) Income Tax, National Insurance Contributions, Tax Credits and Child Benefit Statistics for Non-UK Nationals: 2017 to 2018. 27 August. Available at: https://www.gov.uk/government/statistics/income-tax-nics-tax-credits-and-child-benefit-statistics-for-non-uk-nationals-2017-to-2018 (Accessed 3 December 2026)."
  },
  hmrc_2018_19: {
    publisher: "HM Revenue and Customs",
    cite: "HMRC, 2022a",
    title: "Income Tax, National Insurance contributions, tax credits and Child Benefit statistics for non-UK nationals: 2018 to 2019",
    reference:
      "HM Revenue and Customs (2022a) Income Tax, National Insurance contributions, tax credits and Child Benefit statistics for non-UK nationals: 2018 to 2019. 26 January. Available at: https://www.gov.uk/government/statistics/income-tax-national-insurance-contributions-tax-credits-and-child-benefit-statistics-for-non-uk-nationals-2018-to-2019 (Accessed 3 December 2026)."
  },
  hmrc_2019_20: {
    publisher: "HM Revenue and Customs",
    cite: "HMRC, 2022b",
    title: "Income Tax, National Insurance contributions, tax credits and Child Benefit statistics for non-UK nationals: 2019 to 2020",
    reference:
      "HM Revenue and Customs (2022b) Income Tax, National Insurance contributions, tax credits and Child Benefit statistics for non-UK nationals: 2019 to 2020. 25 August. Available at: https://www.gov.uk/government/statistics/income-tax-national-insurance-contributions-tax-credits-and-child-benefit-statistics-for-non-uk-nationals-2019-to-2020 (Accessed 3 December 2026)."
  },
  ho_ara_2023_24: {
    publisher: "Home Office",
    cite: "Home Office, 2024",
    title: "Home Office annual report and accounts: 2023 to 2024",
    reference:
      "Home Office (2024) Home Office annual report and accounts: 2023 to 2024. HC 77. Available at: https://www.gov.uk/government/publications/home-office-annual-report-and-accounts-2023-to-2024 (Accessed 3 December 2026)."
  },
  ho_ara_2025_26: {
    publisher: "Home Office",
    cite: "Home Office, 2026",
    title: "Home Office annual report and accounts: 2025 to 2026",
    reference:
      "Home Office (2026) Home Office annual report and accounts: 2025 to 2026. Available at: https://www.gov.uk/government/publications/home-office-annual-report-and-accounts-2025-to-2026 (Accessed 3 December 2026)."
  }
};

// ---------------------------------------------------------------------------------------
// Quoted passages. Each must be on its PDF page (or in the HTML page), and every printed
// figure named in `figures` must be inside the quote.
// ---------------------------------------------------------------------------------------
export const QUOTES = [
  {
    id: "gj_headline",
    source: "gott_johnston_2002",
    pdf_page: 17,
    page: "p. 11",
    quote:
      "migrants in the UK contributed £31.2 billion in taxes, and increased public expenditure by £28.8 billion through their receipt of public goods and services, resulting in an estimated net fiscal contribution of around £2.5 billion.",
    figures: { revenue_bn: "31.2", expenditure_bn: "28.8", net_bn: "2.5" }
  },
  {
    id: "gj_uk_born",
    source: "gott_johnston_2002",
    pdf_page: 17,
    page: "p. 11",
    quote:
      "The UK-born population was also estimated to have paid more in taxes than it received in terms of public services and welfare in 1999/2000 (by just under 5%), reflecting a surplus in the public sector accounts.",
    figures: { uk_born_pct: "5" }
  },
  {
    id: "bp19_headline",
    source: "migrationwatch_bp1_9",
    pdf_page: 2,
    page: "para. 8a",
    quote: "migrants actually contributed £200 million less in taxes than they received in benefits and State services in that year.",
    figures: { net_m: "200" }
  },
  {
    id: "df_table5_a",
    source: "df_2013",
    pdf_page: 41,
    page: "Table 5, Panel A",
    quote: "-604,529 8,775 -104,176",
    figures: { natives: "-604,529", eea: "8,775", non_eea: "-104,176" }
  },
  {
    id: "df_table5_b",
    source: "df_2013",
    pdf_page: 41,
    page: "Table 5, Panel B",
    quote: "-624,120 8,978 -86,820 22,106 2,942",
    figures: { natives: "-624,120", eea: "8,978", non_eea: "-86,820", recent_eea: "22,106", recent_non_eea: "2,942" }
  },
  {
    id: "mw14_a",
    source: "migrationwatch_2014",
    pdf_page: 48,
    page: "Table 8, Panel A",
    quote: "MW adjusted -565,254 -13,578 -134,914",
    figures: { natives: "-565,254", eea: "-13,578", non_eea: "-134,914" }
  },
  {
    id: "mw14_b",
    source: "migrationwatch_2014",
    pdf_page: 48,
    page: "Table 8, Panel B",
    quote: "MW adjusted -586,191 -13,353 -116,769 -253 -27,170",
    figures: { natives: "-586,191", eea: "-13,353", non_eea: "-116,769", recent_eea: "-253", recent_non_eea: "-27,170" }
  },
  {
    id: "mw14_para96",
    source: "migrationwatch_2014",
    pdf_page: 48,
    page: "para. 96",
    quote:
      "These adjustments change the fiscal impact of the recent wave of migrants who arrived in the UK since 2000 from Dustmann and Frattini's estimation of a positive contribution of near £25 billion to a negative contribution of £27 billion instead. And the overall fiscal impact of immigration from a cost of £96 billion to a cost of £148 billion.",
    figures: { df_recent_bn: "25", mw_recent_bn: "27", df_all_bn: "96", mw_all_bn: "148" }
  },
  {
    id: "mw16_text",
    source: "migrationwatch_2016",
    page: "section 5.2",
    quote:
      "immigrants from EEA countries made a negative contribution of £1.2 billion in the year while those from non-EEA countries made a negative contribution of £15.6 billion, compared to an overall negative fiscal contribution by the UK-born population of £88 billion.",
    figures: { eea_bn: "1.2", non_eea_bn: "15.6", uk_born_bn: "88" }
  },
  {
    id: "mw16_total",
    source: "migrationwatch_2016",
    page: "section 5.2",
    quote: "the total expenditures on immigrants exceeds revenues by £16.8 bn.",
    figures: { total_bn: "16.8" }
  },
  {
    id: "oe_box3",
    source: "oxford_economics_2018",
    pdf_page: 23,
    page: "Box 3 and Fig. 11, p. 22",
    quote:
      "we estimate that natives contributed £41.4 billion to public sector net borrowing in 2016/17, and that non-EEA migrants contributed £9 billion. Meanwhile, EEA migrants from both older member states and new member states actually reduced the government's borrowing requirements by around £4.4 billion and £0.3 billion respectively",
    figures: { natives_bn: "41.4", non_eea_bn: "9", eea_oms_bn: "4.4", eea_nms_bn: "0.3" }
  },
  {
    id: "oe_box3_deficit",
    source: "oxford_economics_2018",
    pdf_page: 23,
    page: "Box 3, p. 22",
    quote: "In that year, the government ran a budget deficit, spending around £46 billion more than it generated in revenue.",
    figures: { deficit_bn: "46" }
  },
  // OBR
  {
    id: "obr_2013",
    source: "obr_fsr_2013",
    pdf_page: 153,
    page: "para. A.44, p. 148",
    quote:
      "Under our central assumption of 140,000 annual net inward migration from 2016 the public sector net debt to GDP ratio reaches 99 per cent by 2062-63, while assuming zero gross migration increases the net debt to GDP ratio to over 174 per cent.",
    figures: { central: "140,000", debt_central: "99", debt_zero: "174" }
  },
  {
    id: "obr_2016",
    source: "obr_efo_2016_11",
    pdf_page: 247,
    page: "para. B.12, p. 241",
    quote: "This would have increased borrowing over the forecast period, reaching an additional £5.9 billion in 2020-21.",
    figures: { borrowing_bn: "5.9" }
  },
  {
    id: "obr_2018",
    source: "obr_fsr_2018",
    pdf_page: 108,
    page: "para. 3.129, p. 101",
    quote:
      "this would reduce the primary deficit by 0.8 per cent of GDP and net debt by 30 per cent by 2067-68, relative to our baseline projection. If instead net inward migration was in line with the low migration scenario at 85,000 a year, the primary deficit would increase by 1.1 per cent of GDP and net debt by 39 per cent by 2067-68",
    figures: { high_deficit: "0.8", high_debt: "30", low: "85,000", low_deficit: "1.1", low_debt: "39" }
  },
  {
    id: "obr_2018_baseline",
    source: "obr_fsr_2018",
    pdf_page: 108,
    page: "para. 3.129, p. 101",
    quote: "If net inward migration was in line with the ONS high migration scenario at 245,000 a year",
    figures: { high: "245,000" }
  },
  {
    id: "obr_2022",
    source: "obr_frs_2022",
    pdf_page: 161,
    page: "para. 4.60, p. 155",
    quote: "it would be around 217 per cent of GDP in 2071-72 using those projections rather than the 267 per cent in our baseline projection.",
    figures: { debt_interim: "217", debt_baseline: "267" }
  },
  {
    id: "obr_2023",
    source: "obr_frs_2023",
    pdf_page: 131,
    page: "para. 4.48, p. 127",
    quote:
      "the increase in our net migration assumption from 129,000 to 245,000 per year has led to a 1.1 and 30 per cent of GDP reduction in the primary deficit and net debt by 2072-73.",
    figures: { from: "129,000", to: "245,000", deficit: "1.1", debt: "30" }
  },
  {
    id: "obr_2024",
    source: "obr_box_2024_03",
    page: "Box 4.5",
    quote: "Overall, borrowing is estimated to be £19.9 billion lower and debt 3.1 per cent of GDP lower in 2028-29.",
    figures: { borrowing_bn: "19.9", debt: "3.1" }
  },
  {
    id: "obr_2024_del",
    source: "obr_box_2024_03",
    page: "Box 4.5",
    quote: "with borrowing £13.1 billion lower and debt 2.5 per cent of GDP lower by 2028-29.",
    figures: { borrowing_bn: "13.1", debt: "2.5" }
  },
  // HMRC
  {
    id: "hmrc_1617_eea",
    source: "hmrc_2016_17",
    pdf_page: 2,
    page: "Main points, p. 2",
    quote: "Non-UK EEA and Swiss nationals paid £18.1 billion more in Income Tax and National Insurance Contributions than they were paid in tax credits and Child Benefit.",
    figures: { bn: "18.1" }
  },
  {
    id: "hmrc_1617_non",
    source: "hmrc_2016_17",
    pdf_page: 2,
    page: "Main points, p. 2",
    quote: "Non-EEA nationals paid £15.8 billion more in Income Tax and National Insurance than they were paid in tax credits and Child Benefit.",
    figures: { bn: "15.8" }
  },
  {
    id: "hmrc_1718_eea",
    source: "hmrc_2017_18",
    page: "Key points",
    quote: "Swiss nationals paid £20.7 billion more in Income Tax and NICs than they were entitled to in tax credits and Child Benefit.",
    figures: { bn: "20.7" }
  },
  {
    id: "hmrc_1718_non",
    source: "hmrc_2017_18",
    page: "Key points",
    quote: "nationals paid £17.8 billion more in Income Tax and NICs than they were entitled to in tax credits and Child Benefit.",
    figures: { bn: "17.8" }
  },
  {
    id: "hmrc_1819_eea",
    source: "hmrc_2018_19",
    page: "Key points",
    quote: "EEA and Swiss nationals paid £22.4 billion more in Income Tax and NICs than they received in tax credits and Child Benefit payments.",
    figures: { bn: "22.4" }
  },
  {
    id: "hmrc_1819_non",
    source: "hmrc_2018_19",
    page: "Key points",
    quote: "nationals paid £20.0 billion more in Income Tax and NICs than they received in tax credits and Child Benefit payments.",
    figures: { bn: "20.0" }
  },
  {
    id: "hmrc_1920_eea",
    source: "hmrc_2019_20",
    page: "Key points",
    quote: "EEA and Swiss nationals paid £24.4 billion more in Income Tax and NICs than they received in tax credits and Child Benefit payments.",
    figures: { bn: "24.4" }
  },
  {
    id: "hmrc_1920_non",
    source: "hmrc_2019_20",
    page: "Key points",
    quote: "nationals paid £22.8 billion more in Income Tax and NICs than they received in tax credits and Child Benefit payments.",
    figures: { bn: "22.8" }
  },
  {
    id: "hmrc_1617_nics",
    source: "hmrc_2016_17",
    pdf_page: 5,
    page: "Section B title",
    quote: "Section B: Income Tax, Class 1 and 4 NICs",
    figures: {}
  },
  // Home Office
  {
    id: "ho_2324_support",
    source: "ho_ara_2023_24",
    pdf_page: 86,
    page: "p. 82",
    quote: "Asylum support spend was £4.7 billion compared to £3.6 billion in 2022-23.",
    figures: { y2324_bn: "4.7", y2223_bn: "3.6" }
  },
  {
    id: "ho_2324_note",
    source: "ho_ara_2023_24",
    pdf_page: 247,
    page: "note 3, p. 243",
    quote: "Asylum costs 3,999,778 3,999,778 3,046,789 3,046,789",
    figures: { y2324_k: "3,999,778", y2223_k: "3,046,789" }
  },
  {
    id: "ho_2526_note",
    source: "ho_ara_2025_26",
    pdf_page: 281,
    page: "note 2, p. 276",
    quote: "Asylum costs (excluding grants) 2,962,335 2,962,335 3,195,769 3,195,769",
    figures: { y2526_k: "2,962,335", y2425_k: "3,195,769" }
  }
];

const quoteById = (id) => QUOTES.find((q) => q.id === id);
const fig = (id, key) => num(quoteById(id).figures[key]);
const cite = (qid, extra) => ({ source: quoteById(qid).source, locator: extra ?? quoteById(qid).page });

function checkQuotes() {
  for (const q of QUOTES) {
    const found = quoteFound(q);
    if (found === null) throw new Error(`${q.source} is not held; run the fetch script`);
    if (!found) throw new Error(`quote ${q.id} not found in ${q.source}${q.pdf_page ? ` page ${q.pdf_page}` : ""}`);
    for (const [key, printed] of Object.entries(q.figures)) {
      if (!squash(q.quote).includes(printed)) throw new Error(`quote ${q.id}: figure ${key} "${printed}" not in the quote`);
    }
  }
}

// ---------------------------------------------------------------------------------------
// Tables read row by row from PDF pages
// ---------------------------------------------------------------------------------------
export function readIppr() {
  const text = pdfPage("ippr_2005", 14, { layout: true });
  if (!/Appendix 1/.test(text) || !/Topline fiscal contribution results/.test(text)) throw new Error("IPPR Appendix 1 not on PDF page 14");
  const years = ["1999-00", "2000-01", "2001-02", "2002-03", "2003-04"];
  const get = (label) => layoutRow(text, label, 5);
  const rows = {
    migrant_expenditure: get("Expenditure on migrants (millions)"),
    migrant_revenue: get("Revenue from migrants (millions)"),
    uk_born_expenditure: get("Expenditure on UK-born (millions)"),
    uk_born_revenue: get("Revenue from UK-born (millions)"),
    migrant_ratio: get("Migrant NAFI "),
    uk_born_ratio: get("UK-born NAFI "),
    ratio_of_ratios: get("Migrant NAFI/UK-born NAFI")
  };
  const nets = text.split("\n").filter((l) => l.trim().startsWith("Net contribution (millions)"));
  if (nets.length !== 2) throw new Error("IPPR: expected two net contribution rows");
  const cut = (line) => (line.trim().slice("Net contribution (millions)".length).match(/-?\d[\d,]*/g) ?? []).map((c) => ({ printed: c, value: num(c) }));
  rows.migrant_net = cut(nets[0]);
  rows.uk_born_net = cut(nets[1]);
  return years.map((year, i) => {
    const o = { year, start: 1999 + i };
    for (const [k, v] of Object.entries(rows)) o[k] = v[i];
    return o;
  });
}

export function readDf() {
  const text = pdfPage("df_2013", 39, { layout: true });
  if (!/Table 4a: Overall expenditures and revenues/.test(text)) throw new Error("D and F Table 4a not on PDF page 39");
  const out = [];
  for (let y = 1995; y <= 2011; y++) {
    const cells = layoutRow(text, String(y), y < 2001 ? 6 : 12);
    const pair = (i) => ({ expenditure: cells[i], revenue: cells[i + 1] });
    const row = { year: y, natives: pair(0), eea: pair(2), non_eea: pair(4) };
    if (y >= 2001) Object.assign(row, { recent_eea: pair(6), recent_non_eea: pair(8) });
    out.push(row);
  }
  return out;
}

export function readDfh() {
  const text = pdfPage("dfh_2010", 27, { layout: true });
  if (!/TABLE 6/.test(text)) throw new Error("DFH Table 6 not on PDF page 27");
  return ["2005", "2006", "2007", "2008"].map((y, i) => {
    const label = `${y}–${String(Number(y.slice(2)) + 1).padStart(2, "0")}`;
    const cells = layoutRow(text, label, 10);
    return { year: `${y}-${String(Number(y.slice(2)) + 1).padStart(2, "0")}`, start: Number(y), a8_ratio: cells[8], natives_ratio: cells[9] };
  });
}

export function readMw2016() {
  const text = squash(htmlText("migrationwatch_2016"));
  const at = text.indexOf("Table 1 Overall fiscal impact (£ million)");
  if (at < 0) throw new Error("MW 2016 Table 1 not found");
  const block = text.slice(at, at + 900);
  const rows = {};
  for (const label of ["Native", "A10 pre-2001", "Other EEA pre-2001", "non-EEA pre-2001", "recent A10", "recent EEA other", "recent non-EEA"]) {
    const m = block.match(new RegExp(`${label} (-?[\\d,]+) (-?[\\d,]+) ([\\d.]+) ([\\d.]+) (-?[\\d,]+)`));
    if (!m) throw new Error(`MW 2016 Table 1 row ${label} not found`);
    rows[label] = {
      expenditure: { printed: m[1], value: num(m[1]) },
      revenue: { printed: m[2], value: num(m[2]) },
      ratio: { printed: m[3], value: num(m[3]) },
      relative_ratio: { printed: m[4], value: num(m[4]) },
      net: { printed: m[5], value: num(m[5]) }
    };
  }
  return rows;
}

// ---------------------------------------------------------------------------------------
// HMRC workbook cells, 2013-14 to 2015-16
// ---------------------------------------------------------------------------------------
const HMRC_CELLS = {
  "2013-14": { eea: { sheet: "B1 (2013-14)", row: 38, label: "Total EEA and Switzerland" }, non_eea: { sheet: "B5 (2013-14)", row: 74, label: "Total non-EEA" } },
  "2014-15": { eea: { sheet: "B1 (2014-15)", row: 38, label: "Total EEA and Switzerland" }, non_eea: { sheet: "B5 (2014-15)", row: 74, label: "Total non-EEA" } },
  "2015-16": { eea: { sheet: "B1 (2015-16)", row: 41, label: "Total EEA and Switzerland" }, non_eea: { sheet: "B5 (2015-16)", row: 74, label: "Total non-EEA" } }
};
const HMRC_COLS = { income_tax: "E", nics: "H", tax_credits: "K", child_benefit: "N" };

export function readHmrcWorkbook() {
  const file = heldFile("hmrc_2013_2016");
  if (!file) return null;
  const wb = openWorkbook(file);
  const out = [];
  for (const [year, groups] of Object.entries(HMRC_CELLS)) {
    for (const [group, at] of Object.entries(groups)) {
      const sh = wb.Sheets[at.sheet];
      if (readText(sh, `B${at.row}`) !== at.label) throw new Error(`${at.sheet}!B${at.row} is not "${at.label}"`);
      const parts = {};
      for (const [k, col] of Object.entries(HMRC_COLS)) {
        const ref = `${col}${at.row}`;
        const { value, printed } = readPublished(sh, ref);
        if (value === null) throw new Error(`${at.sheet}!${ref} not a number: ${printed}`);
        parts[k] = { printed, value, ref: { sheet: at.sheet, cell: ref } };
      }
      out.push({ year, group, parts });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------
// Assemble
// ---------------------------------------------------------------------------------------
const bn = (x) => Math.round(x * 1000);

export function build() {
  checkQuotes();
  const ippr = readIppr();
  const df = readDf();
  const dfh = readDfh();
  const mw16 = readMw2016();
  const hmrcWb = readHmrcWorkbook();

  // Check IPPR's printed nets against its own revenue less expenditure (rounding of 1).
  for (const r of ippr) {
    if (Math.abs(r.migrant_revenue.value - r.migrant_expenditure.value - r.migrant_net.value) > 1) throw new Error(`IPPR ${r.year} migrant net does not reconcile`);
    if (Math.abs(r.uk_born_revenue.value - r.uk_born_expenditure.value - r.uk_born_net.value) > 1) throw new Error(`IPPR ${r.year} UK-born net does not reconcile`);
  }

  const dfNet = (p) => p.revenue.value - p.expenditure.value;
  const dfSeries = df.map((r) => {
    const all = { expenditure: r.eea.expenditure.value + r.non_eea.expenditure.value, revenue: r.eea.revenue.value + r.non_eea.revenue.value };
    const row = {
      year: r.year,
      cells: r,
      net: {
        natives: dfNet(r.natives),
        eea: dfNet(r.eea),
        non_eea: dfNet(r.non_eea),
        all_immigrants: all.revenue - all.expenditure,
        ...(r.recent_eea ? { recent_eea: dfNet(r.recent_eea), recent_non_eea: dfNet(r.recent_non_eea) } : {})
      },
      ratio: {
        natives: r.natives.revenue.value / r.natives.expenditure.value,
        all_immigrants: all.revenue / all.expenditure
      }
    };
    row.ratio.relative = row.ratio.all_immigrants / row.ratio.natives;
    return row;
  });

  const mwEea = ["A10 pre-2001", "Other EEA pre-2001", "recent A10", "recent EEA other"];
  const mwNon = ["non-EEA pre-2001", "recent non-EEA"];
  const sum = (labels) => labels.reduce((a, l) => a + mw16[l].net.value, 0);

  // One register row per study and year or span. value_m is £ million; null where the
  // study prints no money figure. uk_born is the same study's figure for the same period.
  const register = [];
  register.push({
    id: "gj_1999",
    study: "gott_johnston_2002",
    period: { label: "1999/2000", start: 1999, end: 1999 },
    kind: "single_year",
    population: "People born abroad living in the UK, with the dependent children of two foreign-born parents wherever born",
    group: "all_immigrants",
    value_m: bn(fig("gj_headline", "net_bn")),
    printed: "around £2.5 billion",
    uk_born: { value_m: null, printed: "positive, by just under 5% of what the UK-born received", quote: "gj_uk_born" },
    price_basis: "Prices of the year",
    ...cite("gj_headline"),
    note: "The public accounts were in surplus that year, so the UK-born were net contributors too (p. 11). The paper calls its estimate subject to a wide margin of error (footnote 7)."
  });
  register.push({
    id: "bp19_1999",
    study: "migrationwatch_bp1_9",
    period: { label: "1999/2000", start: 1999, end: 1999 },
    kind: "single_year",
    population: "As Gott and Johnston, but children of one UK-born and one foreign-born parent split between the two groups",
    group: "all_immigrants",
    value_m: -fig("bp19_headline", "net_m"),
    printed: "£200 million less in taxes than they received",
    uk_born: { value_m: null, printed: "Not given" },
    price_basis: "Prices of the year",
    ...cite("bp19_headline"),
    note: "A re-run of the Home Office figures with one change to how children are counted."
  });
  for (const r of ippr) {
    register.push({
      id: `ippr_${r.start}`,
      study: "ippr_2005",
      period: { label: r.year.replace("-", "/"), start: r.start, end: r.start },
      kind: "single_year",
      population: "People born abroad living in the UK, with children whose parents are both foreign-born or who have one foreign-born lone parent",
      group: "all_immigrants",
      value_m: r.migrant_net.value,
      printed: r.migrant_net.printed,
      uk_born: { value_m: r.uk_born_net.value, printed: r.uk_born_net.printed },
      ratio_of_ratios: { value: r.ratio_of_ratios.value, printed: r.ratio_of_ratios.printed, derived: false },
      price_basis: "Not stated in the appendix",
      source: "ippr_2005",
      locator: "Appendix 1, PDF p. 14"
    });
  }
  for (const r of dfSeries) {
    register.push({
      id: `df_${r.year}`,
      study: "df_2013",
      period: { label: String(r.year), start: r.year, end: r.year },
      kind: "single_year",
      population: "People born abroad living in the UK and all their children under 16 wherever born; EEA and non-EEA added together here",
      group: "all_immigrants",
      value_m: r.net.all_immigrants,
      printed: null,
      derived: "Revenue less expenditure for EEA plus non-EEA immigrants, from the printed cells of Table 4a, added here",
      parts: { eea: r.net.eea, non_eea: r.net.non_eea },
      uk_born: { value_m: r.net.natives, printed: null, derived: "Revenue less expenditure for natives, Table 4a" },
      ratio_of_ratios: { value: Math.round(r.ratio.relative * 100) / 100, derived: true },
      price_basis: "Prices of the year",
      source: "df_2013",
      locator: "Table 4a, PDF p. 39"
    });
  }
  register.push({
    id: "mw16_2014",
    study: "migrationwatch_2016",
    period: { label: "2014/15", start: 2014, end: 2014 },
    kind: "single_year",
    population: "People born abroad living in the UK, split by when they arrived",
    group: "all_immigrants",
    value_m: sum(mwEea) + sum(mwNon),
    printed: "£16.8 bn",
    printed_value_m: -bn(fig("mw16_total", "total_bn")),
    parts: { eea: sum(mwEea), non_eea: sum(mwNon) },
    parts_text: { eea_m: -bn(fig("mw16_text", "eea_bn")), non_eea_m: -bn(fig("mw16_text", "non_eea_bn")) },
    derived: "Sum of the net figures in Table 1 for the four EEA rows and the two non-EEA rows",
    uk_born: { value_m: mw16.Native.net.value, printed: mw16.Native.net.printed },
    ratio_of_ratios: null,
    price_basis: "Prices of the year",
    source: "migrationwatch_2016",
    locator: "Table 1 and section 5.2",
    note: `Table 1's four EEA rows add to minus £${Math.abs(sum(mwEea)).toLocaleString("en-GB")} million, but the text says minus £${quoteById("mw16_text").figures.eea_bn} billion. Both are shown; neither is chosen.`
  });

  const oeEea = bn(fig("oe_box3", "eea_oms_bn")) + bn(fig("oe_box3", "eea_nms_bn"));
  const oeNon = -bn(fig("oe_box3", "non_eea_bn"));
  register.push({
    id: "oe_2016",
    study: "oxford_economics_2018",
    period: { label: "2016/17", start: 2016, end: 2016 },
    kind: "single_year",
    population:
      "Adults born abroad living in UK private households, each carrying a share of the costs of the children they care for, wherever the children were born (the study's accountable adult)",
    group: "all_immigrants",
    value_m: oeEea + oeNon,
    printed: null,
    derived: "EEA migrants from older and newer member states plus non-EEA migrants, from the printed figures in Box 3, added here",
    parts: { eea: oeEea, non_eea: oeNon },
    uk_born: { value_m: -bn(fig("oe_box3", "natives_bn")), printed: "£41.4 billion added to borrowing" },
    ratio_of_ratios: null,
    price_basis: "Not stated for these totals; they are for the 2016/17 year",
    ...cite("oe_box3"),
    note: `The study's own focus is each group's figure per adult against the UK average, because in a year when the government spent around £${quoteById("oe_box3_deficit").figures.deficit_bn} billion more than it raised almost every group comes out negative (Box 3). It also gives lifetime figures, which are compared in the finding on fiscal estimates.`
  });

  // Totals over a span, £ million at 2011 prices.
  const spans = [
    {
      id: "df_span_all",
      study: "df_2013",
      period: { label: "1995 to 2011", start: 1995, end: 2011 },
      group: "all_immigrants",
      value_m: fig("df_table5_a", "eea") + fig("df_table5_a", "non_eea"),
      parts: { eea: fig("df_table5_a", "eea"), non_eea: fig("df_table5_a", "non_eea") },
      uk_born_m: fig("df_table5_a", "natives"),
      derived: "EEA plus non-EEA, Table 5 Panel A",
      ...cite("df_table5_a", "Table 5, Panel A, PDF p. 41")
    },
    {
      id: "mw14_span_all",
      study: "migrationwatch_2014",
      period: { label: "1995 to 2011", start: 1995, end: 2011 },
      group: "all_immigrants",
      value_m: fig("mw14_a", "eea") + fig("mw14_a", "non_eea"),
      parts: { eea: fig("mw14_a", "eea"), non_eea: fig("mw14_a", "non_eea") },
      uk_born_m: fig("mw14_a", "natives"),
      derived: "EEA plus non-EEA, Table 8 Panel A",
      ...cite("mw14_a", "Table 8, Panel A, p. 48")
    },
    {
      id: "df_span_recent",
      study: "df_2013",
      period: { label: "2001 to 2011", start: 2001, end: 2011 },
      group: "recent",
      value_m: fig("df_table5_b", "recent_eea") + fig("df_table5_b", "recent_non_eea"),
      parts: { eea: fig("df_table5_b", "recent_eea"), non_eea: fig("df_table5_b", "recent_non_eea") },
      uk_born_m: fig("df_table5_b", "natives"),
      derived: "Recent EEA plus recent non-EEA, Table 5 Panel B",
      ...cite("df_table5_b", "Table 5, Panel B, PDF p. 41")
    },
    {
      id: "mw14_span_recent",
      study: "migrationwatch_2014",
      period: { label: "2001 to 2011", start: 2001, end: 2011 },
      group: "recent",
      value_m: fig("mw14_b", "recent_eea") + fig("mw14_b", "recent_non_eea"),
      parts: { eea: fig("mw14_b", "recent_eea"), non_eea: fig("mw14_b", "recent_non_eea") },
      uk_born_m: fig("mw14_b", "natives"),
      derived: "Recent EEA plus recent non-EEA, Table 8 Panel B",
      ...cite("mw14_b", "Table 8, Panel B, p. 48")
    }
  ];
  // Migration Watch's own rounded text figures for the same totals, as a check.
  const mwText = { df_all: -fig("mw14_para96", "df_all_bn"), mw_all: -fig("mw14_para96", "mw_all_bn"), df_recent: fig("mw14_para96", "df_recent_bn"), mw_recent: -fig("mw14_para96", "mw_recent_bn") };
  const near = (m, b) => Math.abs(m / 1000 - b) < 1;
  if (!near(spans[0].value_m, mwText.df_all) || !near(spans[1].value_m, mwText.mw_all) || !near(spans[2].value_m, mwText.df_recent) || !near(spans[3].value_m, mwText.mw_recent))
    throw new Error("span totals do not match Migration Watch's own rounded figures in para. 96");

  const a8 = dfh.map((r) => ({
    id: `dfh_${r.start}`,
    study: "dfh_2010",
    period: { label: r.year.replace("-", "/"), start: r.start },
    population: "Nationals of the eight countries that joined the EU in 2004 who arrived in 2004 or later",
    a8_ratio: r.a8_ratio,
    natives_ratio: r.natives_ratio,
    ratio_of_ratios: { value: Math.round((r.a8_ratio.value / r.natives_ratio.value) * 100) / 100, derived: true },
    source: "dfh_2010",
    locator: "Table 6, p. 27"
  }));

  const obr = [
    {
      id: "obr_2013",
      edition: "Fiscal sustainability report, July 2013",
      horizon: "50 years, to 2062-63",
      comparison: `Net inward migration of ${quoteById("obr_2013").figures.central} a year against no migration in or out`,
      effect: `Net debt ${fig("obr_2013", "debt_central")} per cent of GDP by 2062-63, against over ${fig("obr_2013", "debt_zero")} per cent with no migration`,
      ...cite("obr_2013")
    },
    {
      id: "obr_2016",
      edition: "Economic and fiscal outlook, November 2016",
      horizon: "5 years, to 2020-21",
      comparison: "The ONS principal migration assumption used after the referendum, against the ONS high migration variant that would otherwise have been used",
      effect: `Borrowing £${quoteById("obr_2016").figures.borrowing_bn} billion higher in 2020-21`,
      ...cite("obr_2016")
    },
    {
      id: "obr_2018",
      edition: "Fiscal sustainability report, July 2018",
      horizon: "50 years, to 2067-68",
      comparison: `${quoteById("obr_2018_baseline").figures.high} or ${quoteById("obr_2018").figures.low} a year against the baseline`,
      effect: `At the higher figure the primary deficit ${quoteById("obr_2018").figures.high_deficit} per cent of GDP and net debt ${quoteById("obr_2018").figures.high_debt} per cent of GDP lower by 2067-68; at the lower figure ${quoteById("obr_2018").figures.low_deficit} and ${quoteById("obr_2018").figures.low_debt} higher`,
      ...cite("obr_2018")
    },
    {
      id: "obr_2022",
      edition: "Fiscal risks and sustainability, July 2022",
      horizon: "50 years, to 2071-72",
      comparison: "Net migration of 205,000 a year in the ONS interim projections, against 129,000 in the OBR baseline",
      effect: `Net debt around ${quoteById("obr_2022").figures.debt_interim} per cent of GDP in 2071-72, against ${quoteById("obr_2022").figures.debt_baseline} per cent in the baseline`,
      ...cite("obr_2022")
    },
    {
      id: "obr_2023",
      edition: "Fiscal risks and sustainability, July 2023",
      horizon: "50 years, to 2072-73",
      comparison: `Assumption raised from ${quoteById("obr_2023").figures.from} to ${quoteById("obr_2023").figures.to} a year`,
      effect: `Primary deficit ${quoteById("obr_2023").figures.deficit} and net debt ${quoteById("obr_2023").figures.debt} per cent of GDP lower by 2072-73`,
      ...cite("obr_2023")
    },
    {
      id: "obr_2024",
      edition: "Economic and fiscal outlook, March 2024 (Box 4.5)",
      horizon: "5 years, to 2028-29",
      comparison: "Higher migration scenario against the central forecast",
      effect: `Borrowing £${quoteById("obr_2024").figures.borrowing_bn} billion lower and debt ${quoteById("obr_2024").figures.debt} per cent of GDP lower in 2028-29; £${quoteById("obr_2024_del").figures.borrowing_bn} billion and ${quoteById("obr_2024_del").figures.debt} per cent if spending on public services rises with the population. The lower scenario is the same in reverse`,
      ...cite("obr_2024")
    }
  ];

  const hmrc = [];
  if (hmrcWb) {
    for (const year of Object.keys(HMRC_CELLS)) {
      for (const group of ["eea", "non_eea"]) {
        const r = hmrcWb.find((x) => x.year === year && x.group === group);
        const p = r.parts;
        hmrc.push({
          year,
          group,
          run: "first",
          value_m: p.income_tax.value + p.nics.value - p.tax_credits.value - p.child_benefit.value,
          derived: "Income Tax plus NICs less tax credits less Child Benefit, from the workbook's total rows",
          parts: p,
          source: "hmrc_2013_2016",
          locator: `sheets ${HMRC_CELLS[year].eea.sheet.split(" ")[0]} and ${HMRC_CELLS[year].non_eea.sheet.split(" ")[0]}, ${year}`
        });
      }
    }
  }
  for (const [year, eea, non] of [
    ["2016-17", "hmrc_1617_eea", "hmrc_1617_non"],
    ["2017-18", "hmrc_1718_eea", "hmrc_1718_non"],
    ["2018-19", "hmrc_1819_eea", "hmrc_1819_non"],
    ["2019-20", "hmrc_1920_eea", "hmrc_1920_non"]
  ]) {
    for (const [group, qid] of [["eea", eea], ["non_eea", non]]) {
      hmrc.push({ year, group, run: "second", value_m: bn(fig(qid, "bn")), printed: `£${quoteById(qid).figures.bn} billion`, ...cite(qid) });
    }
  }

  const asylum = [
    { id: "ho_support_2223", year: "2022-23", label: "Asylum support spend", value_m: bn(fig("ho_2324_support", "y2223_bn")), printed: "£3.6 billion", ...cite("ho_2324_support") },
    { id: "ho_support_2324", year: "2023-24", label: "Asylum support spend", value_m: bn(fig("ho_2324_support", "y2324_bn")), printed: "£4.7 billion", ...cite("ho_2324_support") },
    { id: "ho_note_2223", year: "2022-23", label: "Asylum costs (expenditure note)", value_k: fig("ho_2324_note", "y2223_k"), ...cite("ho_2324_note") },
    { id: "ho_note_2324", year: "2023-24", label: "Asylum costs (expenditure note)", value_k: fig("ho_2324_note", "y2324_k"), ...cite("ho_2324_note") },
    { id: "ho_note_2425", year: "2024-25", label: "Asylum costs (excluding grants) (expenditure note, restated)", value_k: fig("ho_2526_note", "y2425_k"), ...cite("ho_2526_note") },
    { id: "ho_note_2526", year: "2025-26", label: "Asylum costs (excluding grants) (expenditure note)", value_k: fig("ho_2526_note", "y2526_k"), ...cite("ho_2526_note") }
  ];

  const docs = manifest().documents;
  const sources = Object.fromEntries(
    Object.entries(DOCUMENTS).map(([id, d]) => [
      id,
      {
        ...d,
        url: docs[id].url,
        original_url: docs[id].original_url ?? null,
        sha256: docs[id].current.sha256,
        retrieved_at: docs[id].current.retrieved_at,
        held_copy: !!docs[id].current.held_copy
      }
    ])
  );

  return {
    dataset: "fiscal_estimates_history",
    built_by: "scripts/build/build-fiscal-estimates-history.mjs",
    note: "UK estimates of the net fiscal effect of immigrants for a stated year or span, read from the documents, each with the same study's UK-born figure. OBR scenarios, HMRC tax by nationality and Home Office asylum spending are kept as separate tables. Money in £ million unless a field says otherwise.",
    built_at: new Date().toISOString().slice(0, 10),
    sources,
    quotes: QUOTES,
    register,
    spans,
    a8,
    series: {
      df_2013: dfSeries.map((r) => ({ year: r.year, all_immigrants: r.net.all_immigrants, natives: r.net.natives, eea: r.net.eea, non_eea: r.net.non_eea, relative_ratio: Math.round(r.ratio.relative * 100) / 100 })),
      df_2013_cells: df,
      ippr_2005: ippr
    },
    mw_2016_table1: mw16,
    obr,
    hmrc,
    asylum,
    left_out: [
      { what: "Rowthorn (2008), Oxford Review of Economic Policy", why: "Paywalled; its figures were seen only as quoted by others." },
      { what: "House of Lords Economic Affairs Committee (2008), The Economic Impact of Immigration", why: "The report page could not be read (HTTP 403)." },
      { what: "Rowthorn (2014), Civitas", why: "The report could not be reached; its figures were seen only in a later summary." },
      { what: "Dustmann and Frattini (2014), Economic Journal", why: "The published version is paywalled. Its totals differ from the 2013 discussion paper used here." },
      { what: "Estimates of what arrivals pay and receive over their lifetimes, including those in Oxford Economics (2018) and later studies", why: "These count different things, over a lifetime rather than a year, and are compared on one basis in the finding on fiscal estimates." }
    ]
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = build();
  writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
  console.log(`wrote ${path.relative(process.cwd(), OUT)}: ${out.register.length} register rows, ${out.spans.length} spans, ${out.obr.length} OBR, ${out.hmrc.length} HMRC, ${out.asylum.length} asylum`);
}
