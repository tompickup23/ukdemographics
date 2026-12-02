# Fiscal ledger: inputs and reconciliation harness, December 2026

Steps 0 and 1 of the two sided ledger scope (Reports repo, `Website_Audits/ukd_two_sided_ledger_scope_2026-12-02.md`). No page, nothing public facing, no sitemap entry. Written 2 December 2026.

## 1. What is pinned

| File | What | sha256 | Held |
|---|---|---|---|
| OBR (2026) *Fiscal risks and sustainability, July 2026: charts and tables, Annexes* | Sheets CC.1 to CC.3, tax and spending by age | `03441907650a7a251e403f048ce5ae0577b186d14e3609f27e755353d3dcea71`, 418,445 bytes | `data/raw/obr_frs/` (gitignored); attempts in `data/raw/manifests/obr_frs_annexes.json` |
| OBR (2024) *Fiscal risks and sustainability, September 2024: charts and tables, Chapter 4* | Sheets C4.13 and C4.6, corrected 14 November 2024 | `23136a2777076a080f7a99d3ab7641c5ecfa51c8bf005228a4032f81c8a7da55` | Reports repo research folder, `ledger_sources/` (its `MANIFEST.tsv`) |

Neither workbook is committed. `scripts/build/extract-obr-fiscal-profiles.mjs` copies the rows the engine reads into `src/data/live/obr-fiscal-profiles.json` at full precision, names each workbook's hash, and refuses to write if the bytes on disk have another hash.

**robots.txt.** obr.uk disallows `/dlm_uploads/` for every agent. The landing page links to `https://obr.uk/download/july-2026-fiscal-risks-and-sustainability-charts-and-tables-annexes/`, which redirects (HTTP 302) to `assets.publishing.service.gov.uk/media/6a4cb54cc5aa1b17abab40d7/...Annexes.xlsx`. That host serves no robots.txt (HTTP 404, 2 December 2026). `scripts/fetch/fetch-obr-frs-annexes.mjs` follows each redirect by hand and checks every hop against its own host's robots.txt before requesting it, so it stops rather than request a disallowed path.

To explain the sheets the report text was also read: OBR (2026) *Fiscal risks and sustainability, July 2026*, Annex C "Age profiles", printed pp.128 to 133 (accessible PDF via `obr.uk/download/fiscal-risks-and-sustainability-report-july-2026/`, served from assets.publishing.service.gov.uk, sha256 `3274a2d1373e6093ebd3a14298f873b9efead3d659d2878b64121941c80ea2b3`, scratch copy only, not committed).

## 2. The three step 0 questions

The sheets carry very little text: a title in B2, the row labels, and the values. Units, notes and the price year are on the chart images embedded in each sheet, and in Annex C of the report. Quotations below are from those, as marked.

### 2.1 Single year of age or bands?

**Ten year bands**, in every sheet: `0-9`, `10-19`, `20-29`, `30-39`, `40-49`, `50-59`, `60-69`, `70-79`, `80-89`, `90-99` (header row "Age" in each of CC.1, CC.2, CC.3). There is no band for 100 and over.

The OBR works at single years internally ("These estimate the current level of public spending or tax receipts received or paid by individuals at every age", report para 1.18), but publishes only the bands.

**Fit with the flows.** The ONS flows (Tables 7a to 7d) use under 16, 16 to 24, 25 to 34, 35 to 44, 45 to 54, 55 to 64 and 65 and over. No boundary is shared: under 16 straddles 0-9 and 10-19, and every ONS band from 16 upwards straddles two OBR bands. A banded profile does not fit directly. Step 2 needs a stated rule (for example, give every single year its OBR band's value, then average across the ONS band with equal weight per year of age), and that rule is a modelling choice to be labelled as ours. The engine has `bandsToSingleYears` for the first half of that rule; nothing in step 1 applies it to the flows.

**The September 2024 bands behave as single year averages.** In the 2024 workbook, a running total of the C4.6 banded net contribution, ten years per band, equals the C4.13 resident line at every band end (ages 9, 19, ... 99) to nine decimal places. The 2024 bands are therefore the plain mean of the single year values. That is a property of the 2024 workbook; it has not been shown for the 2026 sheets, which have no cumulative line to test against.

### 2.2 Which year's prices?

**£ thousand per person in 2030-31.** Chart axis titles: CC.1 "Average spending per person in 2030-31 (£ thousand)"; CC.2 "Average tax liability per person in 2030-31 (£ thousand)"; CC.3 "Net annual fiscal contribution per person in 2030-31 (£ thousand)".

Annex C para C.1 says what that means: "the forecast average spending or tax liability per person at each age in 2030-31", the final year of the March 2026 forecast, which "provides the starting point for the long-term projections". These are forecast levels for 2030-31. Neither the workbook nor Annex C names a price base beyond the year (no "real terms", no deflator). The underlying data years differ by line (education 2025-26, health 2022-23, adult social care 2023-24, welfare 2023-24, income tax 2022-23, CGT 2023-24; Annex C paras C.3 and C.4), scaled to the 2030-31 forecast.

This differs from the 2024 profiles, which are in "2028-29 terms" (ledger notes, section 6). MAC's values are present values with 2022/23 as year 0 (MAC, 2025, p.28). The three price bases are not reconciled in any published text.

### 2.3 What primary spending and receipts include and leave out

From CC.3 and Annex C:

- **Spending lines (CC.3):** Education, Health, Adult social care, Welfare, Other spending. CC.1 shows the first four.
  - Welfare "includes spending on benefits for children, all working-age benefits including universal credit and disability benefits, and the state pension and other pensioner benefits" (para C.3).
  - Education "does not include student loans, which are partially accounted for in 'other' spending" (Annex C footnote, p.129).
  - **Other spending is flat per head**: 7.71 (£ thousand) in every band in CC.3. Annex C, p.129 footnote: "we apportion receipts for which we do not apply a specific age profile equally across working-age adults, and other spending equally across the population." So all spending without its own age profile is charged equally per head. In the scope's terms, the published profile has the "public goods" switch at "charged at average cost"; the neutral setting (not charged per head) needs this line removed or replaced.
- **Receipts (CC.3):** one line, "Tax revenue". CC.2 shows five taxes with their own age profiles: Income tax, NICs, VAT, Inheritance tax, Capital gains tax. Every other receipt is spread equally across working-age adults (same footnote). In CC.3, Tax revenue equals the sum of the five CC.2 taxes from 70-79 upwards (to two decimals) and exceeds it below 70, which is what that rule produces.
- **Left out:** net debt interest, and the effect of economic shocks. CC.3 chart note: "These profiles are constructed on the basis that aggregate primary spending and receipts are broadly in balance, as is the case on average over the medium term in our March 2026 forecast. Therefore, they do not capture the fiscal impact of major economic shocks on public spending and receipts, nor the implications of net debt interest spending."
- **Whole population averages, not per claimant or per taxpayer.** Annex C, p.129 footnote: "As these age profiles are based on the total population, whether they are working or not or in receipt of a specific welfare payment or not, for example, the figures they present differ from other commonly used metrics such as the average tax liability per taxpayer or average benefit spending per welfare claimant."
- **Capital:** neither CC.3 nor Annex C mentions capital spending. The 2024 Chart 4.13 adds £20,000 at arrival (FRS 2024 para 4.32); nothing equivalent is in the 2026 sheets.
- **Inheritance tax** is attributed "to the estate rather than the beneficiaries" (para C.4).

### 2.4 Split by sex?

**No.** No sheet has a sex dimension. The income tax profile is built from SPI data "by age and sex" (para C.4), but only the combined profile is published. The ledger's flows are split by sex; the profiles cannot follow them. The year account must apply the same profile to men and women and say so.

## 3. The engine

`src/lib/fiscal-ledger/`: `types.ts` (typed `Source` and `Sourced` records), `engine.ts` (pure arithmetic), `inputs.ts` (published per person values, volumes and targets, each with publisher, title, locator, date, url, ledger row and source check item), `obr.ts` (typed series over the committed extract), `index.ts`. No DOM or Node imports; a test enforces this. No page imports it.

Every input comes from a `figures_ledger.csv` row marked verified (MAC-01 to MAC-04, MAC-10, MACAR-01, HO-LT-01, IPPR-01, OBR-01 to OBR-03), or from a component re-read in the primary text in `pr186_source_check.md` (items given in each record). Two values are components named in a verified row's notes rather than rows of their own: the Health and Care main applicant route average of plus £54,000 (MAC annual report 2025, Table 1.3, read under MACAR-01) and the Skilled Worker adult dependant value of plus £3,000 (MAC 2025, p.34 and Table 22 p.37, in the notes to MAC-10). Both were re-read in the raw text for this build.

## 4. Harness results

`tests/fiscal-ledger.test.ts`. Run with `npx vitest run tests/fiscal-ledger.test.ts`.

### Tier A (asserted; must pass)

| Target | Engine | Printed | Result |
|---|---|---|---|
| Home Office, care workers | 117,000 × minus £36,000 = minus £4.212bn | £4.2 billion net cost | Pass |
| Home Office, adult dependants | 79,000 × minus £67,000 = minus £5.293bn | £5.3 billion net cost | Pass |
| Home Office, total | minus £9.505bn | £9.5 billion; £10 billion to the nearest billion | Pass |
| IPPR, SW main applicants excl. H&C | 164,000 × £689,000 = £112.996bn | 113 | Pass |
| IPPR, H&C main applicants | 189,000 × £54,000 = £10.206bn | 10 | Pass |
| IPPR, SW adult dependants | 75,000 × £3,000 = £0.225bn | 0 | Pass |
| IPPR, H&C adult dependants | 129,000 × minus £67,000 = minus £8.643bn | -9 | Pass |
| IPPR, total | £114.784bn, from unrounded lines | roughly £115 billion | Pass. The printed rows add to 114; IPPR's table note says "Figures may not sum due to rounding" |
| OBR C4.13 at 82, low / average / high | sum of yearly values from 25 | minus 653 / plus 405 / plus 1,010 (£ thousand) | Pass. Equal to the stored cell to 9 decimals, which is true by construction (see below) |
| OBR C4.13 at 100, low / average / high | sum of yearly values from 25 | minus 1,554.7 / minus 405.0 / plus 251.9 | Pass, as above |
| OBR C4.13 resident line against C4.6 bands (extra) | running total of C4.6 net contribution, ten years per band | C4.13 resident line at 9, 19, ... 99 | Pass to 9 decimals |

No tier A figure failed, so there is no documented expected failure.

**What the OBR tier A test proves, and what it does not.** The C4.13 sheet publishes only the cumulative series; it has no yearly migrant series. The engine takes the yearly values as the year on year differences of the stored cumulative series (the first year, age 25, is the stored value itself, which includes the £20,000 capital cost at arrival), then sums them back. Summing those differences returns the stored value by construction, so for the migrant paths this test checks the engine's age indexing, start age and summation, not the OBR's model. The resident check against C4.6 is the independent one: two sheets, one banded and one cumulative, agree exactly.

### 4.1 What the harness can and cannot detect

Added after the independent source check of this pull request (Reports repo, `Website_Audits/ukd_fiscal_in_v_out_research_2026-12-02/prs_188_189_190_source_check.md`, defects 1 and 2).

**The rounding blind spot.** Tier A compares the engine with totals printed to £0.1 billion (Home Office) or to a whole billion (IPPR). On its own it cannot see an input error whose effect on a line stays inside half a printed step. With the other input of each line held at its stored value, these ranges of a single input all reproduce the printed row:

| Line | Printed | Per person value that still passes | People that still pass |
|---|---|---|---|
| Home Office, care workers | £4.2 billion | minus £35,470.1 to minus £36,324.8 | 115,277.8 to 118,055.6 |
| Home Office, adult dependants | £5.3 billion | minus £66,455.7 to minus £67,721.5 | 78,358.2 to 79,850.7 |
| IPPR, SW main applicants | 113 | £685,975.6 to £692,073.2 | 163,280.1 to 164,731.5 |
| IPPR, H&C main applicants | 10 | £50,264.6 to £55,555.6 | 175,925.9 to 194,444.4 |
| IPPR, SW adult dependants | 0 | minus £6,666.7 to £6,666.7 | any number up to 166,666.7 |
| IPPR, H&C adult dependants | -9 | minus £65,891.5 to minus £73,643.4 | 126,865.7 to 141,791.0 |

Each end is half a printed step divided by the other input; the end values themselves sit on the rounding boundary. So the source check's examples (£689,000 changed to £690,000; 75,000 SW dependants changed to 57,000) pass tier A alone.

**What now closes it** (`tests/fiscal-ledger.test.ts`, "tier A without the rounding"):

1. Every input and target must equal the number printed in its own quoted source words (`source.quoted`), exactly. Any change to a value that does not also change its quotation fails, at any size, including £1 or one person.
2. Every quoted sentence must appear in the held raw text of its document (MAC 2025 report, MAC annual report 2025, Home Office note, IPPR article; Reports research folder). This catches a value changed together with its quotation, when the raw text is present. Bare IPPR table cells ("113", "-9") are too short to locate and are not searched for.
3. Each line's unrounded product is pinned exactly (for example 164,000 × £689,000 = £112,996,000,000), and so are both scenario totals. Any change to any input moves a product and fails.

**What it still cannot detect.**

- A value changed together with its quotation when the held raw text is absent: in CI, where the Reports repo is not checked out, test 2 is skipped and says so by name. Tests 1 and 3 run everywhere, so in CI such an edit needs the value, the quotation and the pinned product all changed together.
- An error in the source document itself, or a quotation taken from the wrong place in the right document. Those are what the source check is for; every value was confirmed there against the raw text.
- Whether IPPR used exactly the MAC values the ledger notes identify (section 5).

**The OBR extract.** The C4.13 test above sums year on year differences of the stored cumulative series, which returns the stored cell whatever the data. Its test names now say so. The cells themselves are checked by `tests/fiscal-ledger-cells.test.ts`, which re-reads 37 cells by fixed address (18 in C4.13, 5 in C4.6, 4 in CC.1, 5 in CC.2, 5 in CC.3), each with its row label and column header, then compares every stored value (484 in the 2024 workbook, 160 in the 2026 one) with its cell. It checks each workbook's sha256 first. A workbook that is absent skips its tests, and the skipped test's name gives the missing path and how to get it; neither workbook is committed, so in CI these tests are skipped and the check is a local one, run before any change to the extract. Raising one C4.13 cell or one CC.3 cell by 5 fails four of its six tests.

### Tier B (reported, not asserted)

**OBR C4.13 paths discounted at 3% real to arrival at 25** (£ thousand; yearly values as above; the value at age a divided by 1.03 to the power a minus 25):

| Path | Plain sum to 82 | At 3% to 82 | Plain sum to 100 | At 3% to 100 |
|---|---|---|---|---|
| Low wage | minus 653.3 | minus 208.9 | minus 1,554.7 | minus 334.5 |
| Average wage | plus 405.4 | plus 359.0 | minus 405.0 | plus 246.6 |
| High wage | plus 1,010.3 | plus 683.5 | plus 251.9 | plus 578.7 |

Discounting alone turns the average wage path at 100 from negative to positive, because the deficits fall late in life. This is not a like for like comparison with MAC: the OBR paths are static 2028-29 profiles with no real growth, while MAC applies 1.8% a year real growth alongside its 3% discount (MAC, 2025, pp.16, 28). At 3% with no growth the late deficits are discounted more heavily than MAC would discount them. The table isolates the discount rate; it does not reproduce MAC.

**MAC route average as a blend of stayers and leavers.** Plus £689,000 sits between plus £931,000 (stayers) and plus £174,000 (leavers) at a stayer weight of 0.6803 (leaver weight 0.3197): (689,000 minus 174,000) divided by (931,000 minus 174,000). Arithmetic only. MAC's exit profile (annual exit rates from Migrant Journey, MAC p.45; "24% gone by year 5", p.27, per ledger notes section 6) is not a verified ledger row, so the harness does not compare the weight with it. A weighted mean of person values need not match a share of people leaving by any one year, because MAC's leaver value averages people who leave at different times.

## 5. What could not be verified

- The volumes 117,000 and 79,000 (Home Office) and 164,000, 75,000, 189,000 and 129,000 (IPPR) are the bodies' own derived figures. Their derivations (settlement forecasts, the 62% and 47% shares, IPPR's use of Migrant Journey and Home Office management information) were not re-checked; the harness takes them as printed.
- The Home Office volumes are printed with their derivation ("189,000 * 62% = 117,000" and "274,000 * 62% * 47% = 79,000", section 2.2). The first agrees with its own arithmetic (117,180 to the nearest thousand). The second does not: 274,000 × 0.62 × 0.47 is 79,843.6, which is 80,000 to the nearest thousand, not 79,000. The note does not say whether it worked from unrounded shares. The harness uses 79,000, the figure the note multiplies by in section 2.3 to reach its £5.3 billion; nothing here changes it.
- IPPR does not print its per person values. The tier A pass shows that the MAC values identified in the ledger notes (section 4, item 6) reproduce every IPPR row; it does not show IPPR used exactly those values. Any per person value from £50,265 to £55,555 for the 189,000 would also round to 10 (pr186 check, N2).
- The 2026 profiles' price base beyond "2030-31" is not stated.
- Whether the 2026 bands are plain means of single years, as the 2024 bands are, cannot be tested from the 2026 workbook.

## 6. Not done here

No register row was added (scope section 8 step 0 asks for one; the register lives in the Reports repo, outside this branch). `data/model/INPUTS.json` was not changed: it lists model inputs checked by the model scripts, and the OBR workbook is not a projection model input; scope section 7 can add it when the year account is built.
