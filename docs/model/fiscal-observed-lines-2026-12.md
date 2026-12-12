# Fiscal ledger: the observed lines (December 2026)

Step 3 of the two sided ledger scope (Reports, `Website_Audits/ukd_two_sided_ledger_scope_2026-12-02.md`, sections 6 and 8), data only. The DWP series is shown on `/migration/state-pension-paid-abroad/` (from 12 December 2026, through `src/lib/state-pension-abroad.ts`, which also takes DWP's table notes from `published_notes`); the SLC and HMRC series are not shown on any page yet.

The observed lines are published figures for money or people the state records as crossing the border. They are read cell by cell, nothing is modelled or derived, and they are never added to the scenario figures.

## Files

| What | Where |
|---|---|
| Fetch scripts | `scripts/fetch/fetch-dwp-state-pension-abroad.mjs`, `fetch-slc-student-loans.mjs`, `fetch-hmrc-non-dom.mjs`, sharing `scripts/lib/govuk-attachment.mjs` |
| Manifests (sha256, every attempt) | `data/raw/manifests/dwp_state_pension_abroad.json`, `slc_student_loans.json`, `hmrc_non_dom.json` |
| Raw files (gitignored) | `data/raw/dwp_state_pension_abroad/`, `data/raw/slc_student_loans/`, `data/raw/hmrc_non_dom/` |
| Build | `scripts/build/build-fiscal-observed-lines.mjs`, reading cells with `scripts/lib/published-cell.mjs` |
| Output | `src/data/live/fiscal-observed-lines.json` |
| Tests | `tests/fiscal-observed-lines.test.ts` |

Run the three fetch scripts, then the build. Each value is the cell's printed figure (the publisher's rounding), with its sheet and cell. The build stops if a hash, a title, a header or a row label is not as expected.

Robots: `www.gov.uk/robots.txt` allows the content API path used to find each file; `assets.publishing.service.gov.uk` has no robots.txt (HTTP 404). Requests use the generic agent `ukdemographics-data-fetch`. No key is used.

## The three series

**1. State Pension paid abroad (DWP, 2026).** Counts money: State Pension expenditure in £ million, nominal, outturn, by where the recipient lives. Table 1a gives Great Britain, overseas and unknown, and within that frozen, non frozen and EEA, for each financial year 1995/96 to 2025/26. Table 2 gives each country of residence; 2025/26 only is carried. In 2025/26 DWP spent £5,670 million on recipients overseas or with an unknown address, of which £1,600 million on frozen pensions (SP1_Rounded, cells AF6 and AF7). Northern Ireland is not a row. DWP's marker for non frozen rate countries (`**`) is carried as printed.

**2. Student loan borrowers overseas (SLC, 2026).** Counts people, in thousands: borrowers with an income contingent loan balance who have become liable to repay, by repayment status at 30 April 2026. Four statuses sit under SLC's heading Resident overseas. For higher education (Table 3A (i), row 41): 61.1 thousand above their country's threshold and repaying, 89.1 thousand above it and defaulted in arrears, 98.6 thousand below it, and 44.6 thousand with no income details given, so placed in arrears. Further education (Table 3A (iii)) and the EU domiciled tuition fee loan part of higher education (Table 3B (i)) are carried too. The scope named Table 3A; the workbook confirms it, in the edition updated 2 July 2026.

**3. Non-domiciled taxpayers (HMRC, 2026).** Counts people and liabilities: individuals claiming non-domiciled status, or deemed domiciled, and their UK Income Tax, Capital Gains Tax and NICs liabilities in £ million, Tables 1 to 4, tax years ending 2008 to 2025. In the tax year ending 2025, 73,400 claimed non-domiciled status, with liabilities of £9,682 million (Table_2, cells C25 and G25). Liabilities are not receipts, and none of this is money crossing the border; it is carried because the scope names it as the line for a mobile group of taxpayers.

## Left out, and why

- State Pension caseload by country of residence. Published only on DWP Stat-Xplore, which needs an account and an API key. Left out; expenditure is not converted into a count of people.
- The frozen rate count of about 480,000 (March 2022, 5% sample), from DWP (2023). A different publication and date; not substituted.
- Balances owed and repayments made by overseas student loan borrowers. Not published as an overseas figure; SLC's direct repayments (Table 4C and others) mix overseas borrowers with voluntary repayments.
- HMRC Table 13 (new arrivals by year of stay), the commentary's count of people leaving the non-domiciled population (people who stopped claiming the status, for any reason, not people who left the UK), and Tables 5 to 12.
- Anything after the non-domiciled regime ended on 5 April 2025. HMRC says a final update in 2027 will give breakdowns for the tax year ending 2025.

## Unverified, or to raise

- **DWP Table 1a, 1998/99.** Overseas and unknown is printed as 1,184 (SP1_Rounded!E6) but frozen 557 (E7) and non frozen 625 (E8) add to 1,182. Real terms Table 1b shows the same gap. Rounding to the nearest million cannot explain a gap of 2. Recorded in the JSON as `published_gap` and not corrected; the test requires it to read exactly so. Worth a question to DWP.
- Table 2's country rows for 2025/26 add to £5,669.2 million against £5,670 million in Table 1a; that is within rounding of 167 rows each to £0.1 million.
- SLC's overseas counts include EU domiciled students who returned home, so they are not a count of British emigrants. Table 3B gives the EU domiciled part for higher education tuition fee loans only.
- The SLC correction of 2 July 2026 changed the Future cohorts row, not the row carried here.
- SLC does not say each borrower is counted once across the repayment statuses. Footnote [10], attached to the heading over every column carried (D7), says a borrower has a loan account for each academic year and the repayment status may be different for each account; its sentence that numbers count each borrower once only refers to a Total ICR loans column, which Tables 3A and 3B do not have. Footnote [14] says borrowers are shown by their known status at the end of the financial year. How a borrower whose accounts have different statuses is placed is not stated (Table 3A (i)(ii) C92 and C94; Table 3A (iii)(iv) C60 and C62; Table 3B C78 and C80). An earlier draft said each borrower was counted once; that claim had no source and was removed after the source check.
- HMRC's Table 4 title (Table_4!A1) says between tax year ending 2019 and tax year ending 2025, but its rows start at tax year ending 2018 (8,500 individuals, £2,326 million total liabilities, final). The data file stores every table title verbatim (`table_titles`) with a note on this mismatch, and carries the rows as printed.

## References

Department for Work and Pensions (2023) *Estimated costs of uprating State Pension in frozen rate countries: 2024 to 2028*. 19 July. Available at: https://www.gov.uk/government/statistics/estimated-cost-of-uprating-uk-state-pensions-in-frozen-rate-countries-2024-to-2028 (Accessed 2 December 2026).

Department for Work and Pensions (2026) *Benefit expenditure and caseload tables 2026: State Pension expenditure by country 2025 to 2026*, Tables 1a and 2. Published 14 April 2026, updated 24 November 2026. Available at: https://www.gov.uk/government/publications/benefit-expenditure-and-caseload-tables-2026 (Accessed 2 December 2026).

HM Revenue and Customs (2026) *Statistics on non-domiciled taxpayers in the UK: statistical tables* (NONDOMTABLES.ods), Tables 1 to 4. Updated 30 July 2026. Available at: https://www.gov.uk/government/statistics/statistics-on-non-domiciled-taxpayers-in-the-uk (Accessed 2 December 2026).

Student Loans Company (2026) *Student Loans in England: Financial Year 2025-26*, Tables 3A and 3B (slcsp012026.xlsx). Published 18 June 2026, corrected 2 July 2026. Available at: https://www.gov.uk/government/statistics/student-loans-in-england-2025-to-2026 (Accessed 2 December 2026).
