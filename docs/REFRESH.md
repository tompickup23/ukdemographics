# Refreshing the data

The `Refresh data` workflow (`.github/workflows/refresh-data.yml`) runs every Monday at 08:00 UTC and can be started by hand from the Actions tab. It refreshes six public datasets that need no key, tests the result, and commits to main only data that passed. A run that commits dispatches `deploy.yml`; nothing else deploys from it.

`docs/refresh-ledger.md` has one row per run, with the failing step and the fix for each red run.

## What each run does

1. Fetch each dataset's raw file into `data/raw/<dataset>/`, which is gitignored.
2. Run the dataset's Python transform to write `src/data/live/<file>.json`.
3. Decide whether anything substantive changed. Lines that only move `generatedAt`, `generated_at` or `lastUpdated` do not count.
4. Run `npm test` on the refreshed data.
5. Commit the data and its manifests to main, never deleting a data file, then dispatch the deploy.

Each of the six ingests is secondary. If its fetch or transform fails, a restore step puts back that dataset's committed files and its manifest, and the other ingests carry on. Main keeps the last data that passed.

## The six ingests

| Step | Publisher | Where the fetch finds the file | Transform | Output | Cadence |
|---|---|---|---|---|---|
| Stop and search | data.police.uk | `https://data.police.uk/api/crimes-street-dates` names the newest three months and the forces listed for each; then one `https://data.police.uk/api/stops-force?force=<force>&date=<month>` per force-month | `transform_stop_and_search.py` | `stop-and-search.json` | Monthly, refetched weekly |
| Births by parents' country of birth | ONS | The newest edition's workbook linked from `https://www.ons.gov.uk/peoplepopulationandcommunity/birthsdeathsandmarriages/livebirths/datasets/parentscountryofbirth` | `transform_births_by_mother_cob.py` then `transform_births_history.py` | `births-by-mother-cob.json`, `births-history-national.json` | Annual (May) |
| TB notifications | UKHSA | The GOV.UK search API lists UKHSA's official statistics; the edition with the latest end year wins and its England supplementary data tables are fetched | `transform_tb.py` | `tb-notifications.json` | Annual |
| Council Taxbase | MHCLG | The GOV.UK search API finds the newest "Council Taxbase <year> in England" and its local authority level workbook | `transform_council_tax_spd.py` | `council-tax-spd.json` | Annual (November) |
| Adult social care | DHSC | The GOV.UK search API finds the newest "Adult social care finance report, England" and "Adult social care activity report, England" separately, then each one's data tables | `tests/test_asc_schema.py` then `transform_asc.py` | `asc-dashboard.json` | Annual (October, activity can slip) |
| Special educational needs | DfE | The explore education statistics API (`https://api.education.gov.uk/statistics/v1`) finds the newest release of `special-educational-needs-in-england` and queries its two data sets | `transform_send.py` | `send-dashboard.json` | Annual (June) |

Fetch scripts are under `scripts/fetch/`, transforms under `scripts/transform/`, and outputs under `src/data/live/`.

After the ingests, the workflow compares the MP list with the Parliament Members API (`https://members-api.parliament.uk/api`). That step never commits. It keeps one issue, "MP list differs from Parliament", open while the two differ.

## How every fetch behaves

- **One request per file.** A refusal or an error is recorded, not retried. No fetch retries with another user agent.
- **One user agent.** Every request carries `ukdemographics-data-fetch`, set in `scripts/lib/retrieval-log.mjs`.
- **robots.txt first.** Each fetch reads the host's robots.txt before its other requests and stops on a disallow.
- **Every attempt is recorded** in `data/raw/manifests/<dataset>.json`, with the URL, time, outcome, HTTP status, robots status, SHA-256 and size. Stop and search is refetched in full every week, so `police_stops.json` keeps a one-line summary per run and the full per-file attempts of the latest run only.
- **Never the Nomis dataset API.** Its robots.txt disallows it; see `scripts/lib/nomis-guard.mjs`.

Stop and search spaces its requests two seconds apart. On 4 November 2026 data.police.uk answered HTTP 429 to 5 of 92 back-to-back requests. The fetch stops with exit 1 if any listed force-month fails, so no total is published with a force missing.

## When a run goes red

There are two ways, and each opens an issue labelled `refresh-failed`.

- **An ingest failed.** The workflow keeps one open issue titled "Data refresh: an ingest failed". It names each failed ingest and quotes the end of its fetch and transform logs. Each fetch names the publisher and the URL it could not use. The issue is rewritten on every failing run and closed by the first run in which all six ingests pass.
- **The refreshed data failed `npm test`.** The data is pushed to a `data/refresh-failed-<date>` branch instead of main, and an issue titled "Data refresh failed the tests (<date>)" links the run and the branch.

A new edition fails the tests on purpose. `tests/section-dates.test.ts` checks that each series' row in `src/data/lookups/release-calendar.json` carries the same edition date as the refreshed data file, and that row is kept by hand: its label, source page and the publisher's statement of the next release have to be read from the publisher, not from the data. When the log shows a new edition, check it on the publisher's page, then move that row (label, `lastUpdated`, `lastUpdatedNote`, `sourceUrl` and `next`, with the quote and the date it was read) in the same PR as the parked data. The 23 November 2026 run is the worked example: Council Taxbase 2026 in England, first published 18 November 2026.

To tell whose fix it is, open the publisher's page named in the log. A moved file, a renamed sheet or column, or a new edition's layout is the script's to fix: change the script and add a fixture test for the new shape, as `tests/test_asc_schema.py` does for the DHSC workbook. A withdrawn file, a gated page or a refusal is the publisher's: the fetch should fail with a message naming the publisher and the URL, and the dataset waits.

## Running it locally

Use Node 22 and Python 3.11 with the workflow's packages:

```bash
python3 -m pip install pandas==2.2.3 odfpy==1.4.1 openpyxl==3.1.5
```

Then run each fetch and its transform in the workflow's order, and `npm test` last. For example:

```bash
node scripts/fetch/fetch-dhsc-asc.mjs
```

```bash
python3 -m unittest discover -s tests -p test_asc_schema.py
```

```bash
python3 scripts/transform/transform_asc.py
```

A local run writes to the manifests. Commit them only with the data they describe, as the workflow does.

## Datasets refreshed by hand: arrivals and departures

Four datasets added in December 2026 for the arrivals and departures section are not in the weekly workflow and not in `release-calendar.json`. Each is refreshed by hand when its publisher releases a new edition, and the diff is read before it is committed. Raw files stay out of git; the folder for each new source holds its own `.gitignore`.

| Output | Publisher and source | Fetch | Transform | Test | Next release |
|---|---|---|---|---|---|
| `migration-flows.json` | ONS, Long-term international migration, provisional, Tables 7a to 7d (immigration, emigration and net migration by age and sex for British, EU+ visa, EU+ settled and non-EU+ nationals) | None. Uses the workbook already held for `ons-ltim.json`, `data/raw/ons_ltim/ltim-ye-jun-2026-nov2026publication.xlsx` | `transform_ons_ltim_flows.py`, run after `transform_ons_ltim.py`, whose cover facts and `RELEASE_NOTES` it imports | `tests/migration-flows.test.ts` | 27 May 2027 |
| `visa-holder-paye.json` | Home Office, Visa holder earnings, employment and Income Tax statistics, tables ME_EC01, PROP_EC04, IT_EC07 and ME_EXT01, PROP_EXT04, IT_EXT07 | `fetch-ho-visa-earnings.mjs`: the GOV.UK search API finds the newest "year ending" edition, its content record gives the one ODS and the user guide | `transform_ho_visa_earnings.py` | `tests/visa-holder-paye.test.ts` | To be confirmed by the Home Office (cover sheet) |
| `uc-immigration-status.json` | DWP, Universal Credit immigration status and nationality statistics, Tables 1 and 2, an attachment to each quarterly Universal Credit statistics release | `fetch-dwp-uc-immigration-status.mjs`: the GOV.UK search API finds the newest Universal Credit statistics release, its content record gives the attachment | `transform_dwp_uc_immigration_status.py` | `tests/uc-immigration-status.test.ts` | 16 February 2027 (Contents sheet), then quarterly |
| `migrant-journey.json` | Home Office, Migrant journey report, detailed table MJ_D01 | `fetch-ho-migrant-journey.mjs`: the GOV.UK search API finds the newest "Migrant journey: <year> report", its content record gives the detailed datasets workbook (72.7 MB for 2025) and the HTML report | `transform_ho_migrant_journey.py` (streams about 950,000 rows; about a minute) | `tests/migrant-journey.test.ts` | 21 May 2027 (cover sheet) |

To refresh one of the three fetched datasets, run its fetch, then its transform, then its test:

```bash
node scripts/fetch/fetch-ho-visa-earnings.mjs
```

```bash
uv run --with pandas --with odfpy python scripts/transform/transform_ho_visa_earnings.py
```

```bash
npx vitest run tests/visa-holder-paye.test.ts
```

The DWP transform runs the same way (`uv run --with pandas --with odfpy`); the Migrant journey transform needs only `uv run --with openpyxl`. Each fetch records every attempt in `data/raw/manifests/<dataset>.json` (`ho_visa_earnings`, `dwp_uc_immigration_status`, `ho_migrant_journey`) and each transform refuses a file whose sha256 is not the manifest's current one. The visa and Migrant journey manifests also record the HTML document the caveats are quoted from (`guide_current`, `report_current`).

What to read in the diff:

- **Visa holder PAYE.** A new edition may add or drop visa type subgroups, or a year. The transform stops on an unrecognised column or a row that is in one table but not the others. Each test pins the year ending March 2026 edition only while that edition is held; for a new edition, check one row by hand against the workbook and pin it.
- **Universal Credit.** Each quarter adds three months and revises earlier ones (notes 5 and 6), so the whole series changes. The transform stops if Table 2 is published by anything other than DWP's four nationality groups. A `[u]` cell is kept as null; the workbook does not define it, so ask DWP before a page explains it.
- **Migrant journey.** Each report adds a cohort and a year for every earlier cohort, and figures for earlier years can change because the data is extracted from live systems (note 17). The transform checks its sums against the publisher's own pivot on the MJ_D01 sheet and stops if they differ.
- **Migration flows.** Refresh `ons-ltim.json` first; see the `transform_ons_ltim.py` row in `CLAUDE.md`.

## Constituency population: one browser download a year

`src/data/live/pcon-population.json` holds the ONS estimate of population by single year of age and sex for each Westminster constituency in England and Wales (register row R629). It is not part of the weekly run and no script fetches it.

Why not a fetch script. On 25 November 2024 ONS stopped releasing constituency estimates as workbooks on ons.gov.uk; the dataset page there says the latest estimates are on Nomis. The Nomis dataset is "Population estimates - small area" (reference PESTOA2021, `nomisweb.co.uk/datasets/pestoa2021`), and its only download routes are the query tool and the dataset interface. Nomis's robots.txt disallows both for all agents (read 27 November 2026). So no script in this repo requests the table. It comes from one query a year in the query tool, in a browser.

Who makes the query is recorded with the file. On 27 November 2026 Tom chose to have the mid-2024 sample made in his own Chrome by Claude: one query, no sign-in, 105,800 cells, a CSV of 467 KB. That sample proved the reader and is not published or committed. The mid-2025 table was queried the same way on 12 December 2026 (one query, one download of 452,925 bytes, sha256 `73a7c7f8…4160e62`); the record is in `data/raw/manifests/ons_pcon_estimates.json`, and the raw file stays out of git.

On the day of the release (mid-2025: 1 December 2026 at 9:30am, per the ONS release page):

1. Check the ONS release page is published and copy its title and date.
2. Open `nomisweb.co.uk/datasets/pestoa2021`, choose "Query data", then:
   - Geography: set "Westminster Parliamentary Constituencies (July 2024)" to "All" (575 seats).
   - Date: the new mid-year.
   - Age: under "Individual ages and 5 year age bands", tick the third quick-select box, "Select all Individual age at this level (91 selections)". That is Age 0 to Age 89 and Aged 90+. "All Ages" may stay ticked.
   - Sex: tick Male and Female, untick Total.
   - Format / Layout: "Comma separated values (.csv)", columns Age, rows geography, round to nearest 0, and tick "Include area codes". Leave the page by its own button, not the side menu: on 12 December 2026 the tick was lost when the page was left through "Summary Of Selections", and the file came without codes. Before downloading, the page should say the query gives 105,800 cells (575 seats, 92 ages, two sexes).
   - "Download Data", then the "Download data (.csv)" link.
3. Record the file, then build:

```sh
node scripts/fetch/adopt-ons-pcon-estimates.mjs --adopt <file.csv> \
  --reference-date 2025-06-30 --retrieved-at <iso time of the download> \
  --retrieved-by "<who made the query, and how>"
node scripts/build/build-pcon-population.mjs --published 2026-12-01 \
  --release-title "<title copied from the ONS release page>" --release-url <the ONS release page>
npm test
```

The reader (`scripts/lib/pcon-population.mjs`) takes the query tool's CSV: a block per sex, and in each a row per seat with its name, code, a figure for all ages and a column per age. When the file has no code column, each row is matched to its 2024 code by name from `pcon-dataset.json` (accents and case ignored), and the read stops unless every row matches exactly one seat; the build records this in `source.codesMatchedByName`. It also takes a long table (a row per seat, sex and age). If it stops it prints the first lines it found: adjust the reader, never the file.

The build writes nothing unless all 575 seats have 91 ages for both sexes, each row's ages add to its own figure for all ages, and the seats in each country add exactly to that country's mid-year estimate in `population-estimates.json`. The last check held on the mid-2024 sample: its seats add to 58,620,101 for England and 3,186,581 for Wales, the mid-2024 estimates as ONS published them in July 2025 (held in `population-estimates.json` under `revisions`). If it fails on a new edition, find out why before publishing anything.

Until the build has run the file says `"status": "awaiting"` and constituency pages are unchanged. Once it has, each English and Welsh constituency page shows the ONS figure in place of the snapshot estimated from council figures (Tom's decision, 27 November 2026). Scottish seats are not in the release. Ynys Môn (W07000112) is in the release and has had a page since PR 179 (merged 10 December 2026).

## Population change for Northern Ireland and Scotland: the publishers' own tables

`src/data/live/population-change-publishers.json` holds births, deaths, migration and other changes as each country's own publisher gives them. It is built by `scripts/build/build-uk-components.mjs`. It is not part of the weekly run. The raw workbooks stay out of git, held through `data/model/INPUTS.json`.

The build writes nothing unless three checks pass for every publisher. (a) Every area's account adds up exactly in every year, using the publisher's own other changes. (b) Every start and end population equals the ONS figure the site already shows (`age-pyramids-uk.json`). (c) The councils sum to the publisher's country row within its stated rounding. The internal flows are the one exception, because moves between councils cancel in the country row. If a check fails on a new edition, find out why before publishing anything. Run `node scripts/build/build-uk-components.mjs --check` first to see the counts without writing.

**Northern Ireland (NISRA).** Each summer NISRA publishes its mid-year estimates:

```sh
node scripts/fetch/fetch-nisra-components.mjs
```

The script reads NISRA's robots.txt, finds the "Components of Population Change" workbook on the publication page and records any correction notice the page gives. On 17 December 2026 NISRA replaced the mid-2025 file with `MYE25-COC_NI_LGD_REVISED.xlsx` and said so on the page. Put the printed hash in the `nisra_components_2025` entry of `INPUTS.json` (or add a new entry for a new edition and point `readNisra()` at it). Then run the build and `npm test`.

**Scotland (NRS): one browser download per workbook.** NRS's robots.txt says `Disallow: /media` for all agents (read 23 December 2026). Both workbooks are under `/media/`, so no script requests them. Someone downloads each in a browser from its publication page:

1. The rebased series, mid-2011 to mid-2022: "Rebased population estimates, Scotland, mid-2011 to mid-2021", data table 2 (components of change by administrative area), on `nrscotland.gov.uk/publications/rebased-population-estimates-scotland-mid-2011-to-mid-2021/`.
2. The latest years, mid-2022 to mid-2025: the "Mid-Year Population Estimates for Scotland: Mid-2025" data workbook (Table 2, Annex A, Annex B), on `nrscotland.gov.uk/publications/mid-2025-population-estimates/`.

Then record each file. The script makes no request:

```sh
node scripts/fetch/adopt-nrs-components.mjs --adopt <file.xlsx> --which rebased \
  --source-url <the file's address> --title "<title as the page gives it>" \
  --edition "<edition>" --downloaded-at <iso time of the download> --downloaded-by "<who, and how>"
```

Run it with `--which mid2025` for the second file. Add both to `INPUTS.json` (ids `nrs_components_rebased` and `nrs_components_mid2025`) with the printed hashes. Then add a `readNrs()` reader beside `readNisra()` in the build script, and add Scotland to the country refusal in `src/lib/publisher-change.ts`. NRS rounds council populations and migration to the nearest 10, and its other changes include the effect of rounding. Set the reader's `countryTolerance` from NRS's own notes and state it on the page. Codes and spellings of council names change between NRS editions, so match each one to the area registry and check the match.

## Northern Ireland constituencies: NISRA estimates and the 2024 result

`src/data/live/ni-pcon-dataset.json` holds Northern Ireland's 18 Westminster constituencies (since 23 December 2026), built by `scripts/build/build-ni-pcon-dataset.mjs`. It is not part of the weekly run. Great Britain's 632 seats are in `pcon-dataset.json` and are not touched by any step here.

Population and age come from NISRA, *Mid-Year Population Estimates for Small Geographical Areas within Northern Ireland*, tables MYE01T023 (single year of age and sex), MYE01T019 (median age) and MYE01T021 (totals, rounded and unrounded), by Assembly Area (2024), which in Northern Ireland are the 2024 Westminster constituencies. `scripts/fetch/fetch-nisra-pc2024-estimates.mjs` reads them from NISRA's data portal API (`ws-data.nisra.gov.uk`, which serves no robots.txt) into the `ukd` store, with a record in `data/raw/manifests/nisra_mye_pc2024_*.json`; their hashes are in `data/model/INPUTS.json`.

NISRA publishes each edition first as workbooks on nisra.gov.uk, whose robots.txt disallows `*.xlsx`, and puts it on the portal months later (mid-2024: published 11 December 2025, on the portal 6 May 2026). Mid-2025 was published on 17 December 2026 and was not on the portal on 23 December 2026. Each year, in December and again in the spring:

1. Run `node scripts/fetch/fetch-nisra-pc2024-estimates.mjs`. If a table comes back `replaced_upstream`, the portal has a new edition: put the new hashes in `INPUTS.json`, then run the build. It stops if a table holds the year named in `NEWER_EDITION` at the top of the build script; set that to `null`, change the release date the build checks in NISRA's note, and build again.
2. If the portal still has the old edition and the page should move sooner, Tom downloads "All areas - Population by sex and single year of age", "All areas - Median age" and "All areas - Population totals" from the NISRA publication page in a browser and records each with `node scripts/fetch/adopt-nisra-pc-workbooks.mjs --adopt <file.xlsx> --edition <yyyy> --landing <page> --retrieved-at <iso> --retrieved-by "<who, and how>"`. No build reads the workbooks yet: write a reader that records sheet and cell for every figure, with the same checks, before publishing from them.
3. `node scripts/build/build-ni-pcon-dataset.mjs`, then `npm run build` and `npx vitest run tests/ni-pcon.test.ts`, and update the pinned NISRA cells in that test from the new tables.

The build refuses to write unless every seat's single years of age add to its all ages figure for each sex and year, that figure equals MYE01T021's unrounded total, and the 18 seats add to NISRA's Northern Ireland figure in every year. The 2024 result (House of Commons Library candidacies, as for Great Britain) and the council lookup (the ONS Postcode Directory counts in UK Elections' crosswalk) do not change between general elections. A sitting MP listed under a different party from the one that won the seat needs an entry in `src/data/lookups/ni-mp-party-changes.json`, from the Members API's own party record, or `tests/ni-pcon.test.ts` fails.

## Northern Ireland: Census 2021 ethnic group

`src/data/live/ni-census-ethnic-group.json` holds NISRA's Census 2021 count of usual residents by ethnic group for the 11 local government districts and Northern Ireland (since 31 December 2026). A census table, so it is fetched again only if NISRA corrects it:

1. `node scripts/fetch/fetch-nisra-census-ethnic-group.mjs` holds tables C21005LGD, C21005NI and C21001LGD from NISRA's data portal API and NISRA's Census 2021 questions and answers page. `ws-data.nisra.gov.uk` serves no robots.txt. The workbook MS-B01 on nisra.gov.uk is not requested, because that site's robots.txt disallows `*.xlsx`. Put any new hash in `data/model/INPUTS.json`.
2. `node scripts/build/build-ni-census-ethnic-group.mjs`, with `--check` first to see the differences without writing.

NISRA adds noise to its tables, so they do not add up exactly: the districts miss the Northern Ireland row in six categories, and eight districts' categories miss their published total. The build records every difference and refuses one over 3. That is the largest found in these tables, not a limit NISRA states. `tests/ni-census-ethnic-group.test.ts` pins each difference. If one changes, read the tables before changing the test. Counts are never adjusted, and the Northern Ireland figure is NISRA's own row, never the sum of the districts.

## Scotland: Census 2022 ethnic group

`src/data/live/scotland-census-ethnic-group.json` holds National Records of Scotland's (NRS) Census 2022 count of usual residents by ethnic group for the 32 council areas (since 31 December 2026). It is built again only if NRS corrects the table:

1. Download table UV201a, "Ethnic group (21) by sex by age (20)", for Council Area 2019 in the format "CSV String Value" from <https://www.scotlandscensus.gov.uk/search-the-census>, in a browser: a person accepts NRS's guest terms (Open Government Licence), so no script asks for it. Put it in `data/raw/nrs_census_2022/` in the `ukd` store under a name with the date, never over the file already there, and record it in `data/model/INPUTS.json` (`nrs_census2022_uv201a`) and `data/raw/manifests/nrs_census_2022_uv201a.json`.
2. `node scripts/fetch/fetch-nrs-census-ethnic-group-pages.mjs` holds the two NRS pages quoted: the ethnic group variable page (the definition and the caution about Roma) and the 2022 report (the census day and the date of publication). Put any new hash in `data/model/INPUTS.json`.
3. `node scripts/build/build-scotland-census-ethnic-group.mjs`, with `--check` first to see the differences without writing.

NRS adjusts cells and totals at random, so they do not add up exactly. The build records every difference and refuses one over the largest found in this file: 10 between the 21 categories and the total of all people (East Ayrshire), 14 between a section total and its categories (White, Scottish Borders) and 7 between the section totals and the total of all people (Renfrewshire). These are what was found, not limits NRS states. The table has no row for Scotland: that is the 32 councils added together, held to the shares for White Scottish (77.7%) and Other White British (9.4%) in NRS's report.

## Datasets that need a key

The workflow sets no secrets and none of the steps below runs in it today. Adding a repository secret on its own changes nothing: a workflow step that reads it has to be added as well.

### DWP Stat-Xplore: `STATXPLORE_API_KEY`

Five fetch scripts read this environment variable and stop with exit 2 when it is missing.

| Fetch | Raw file | Transform | Output |
|---|---|---|---|
| `fetch-nino-totals.mjs` | `data/raw/supplementary/nino-totals/nino-{geography,uk}-by-{quarter,period}-<from>-<to>.json` | `transform_nino_totals.py` | `nino-totals.json` |
| `fetch-nino-uk-nationality.mjs` | `data/raw/supplementary/nino-totals/nino-uk-nationality-by-period-<from>-<to>.json` | `transform_nino_uk_nationality.py` | `nino-uk-by-nationality.json` |
| `fetch-nino.mjs` | `data/raw/supplementary/nino-statxplore-cube.json` | `transform_nino.py` | `nino-dashboard.json` |
| `fetch-nino-demographic.mjs` | `data/raw/supplementary/nino-demographic-cube.json` | `transform_nino_demographic.py` | `nino-demographic-profile.json` |
| `fetch-nino-historical.mjs` | `data/raw/supplementary/nino-by-year/<year>.json` | `transform_nino_historical.py` | `nino-historical.json`, `nino-nationality-history.json` |
| `fetch-pip-pcon.mjs` | `data/raw/supplementary/pip-pcon-latest.json` | `transform_pip_pcon.py` | `pip-pcon.json` |

#### NINo registrations: totals first, then the breakdowns

Every NINo total on the site comes from `nino-totals.json`: one Stat-Xplore cell per area and period from a query with no nationality dimension. DWP alters every cell with small random error, so a total summed from nationality, age or sex cells falls short of DWP's own count; that was the error corrected on 23 December 2026. The breakdown transforms read `nino-totals.json` and take every total and share from it, so run them in this order after DWP's release (annual since 2026; the next is due September 2027, per the DWP collection page):

1. `node scripts/fetch/fetch-nino-totals.mjs --to <last calendar year> --last-quarter <yyyymm>`, for example `--to 2025 --last-quarter 202603`. It writes four files to `data/raw/supplementary/nino-totals/` (geography and UK, by quarter and by period: each calendar year, and the latest year ending and the one before, as recode groups so each period is one cell) and records each with its sha256 in `data/raw/manifests/dwp_nino_totals.json`. Geography is `MASTERGEOG21_LA_TO_REGION_NI`; DWP retired the 2011 valueset in 2026 and requests for it return 422.
2. `uv run python scripts/transform/transform_nino_totals.py`. It stops if any period is not four consecutive quarters, any UK cell is zero, any council is zero in every period, or the councils with Abroad and Unknown miss the UK cell by more than 100.
3. Check the UK cells against DWP's bulletin (section 1, rounded to two significant figures) and run `npx vitest run tests/nino-totals.test.ts`; update the bulletin figures in `src/lib/nino-caveat.ts` and the test.
4. The breakdowns, each with the same `--last-quarter`: `fetch-nino.mjs`, `fetch-nino-demographic.mjs`, `fetch-nino-historical.mjs` for any new year, then `transform_nino.py`, `transform_nino_demographic.py` and `transform_nino_historical.py`. Each stops if its quarters do not match the totals.
5. The UK by nationality, with the same arguments: `node scripts/fetch/fetch-nino-uk-nationality.mjs --to <last calendar year> --last-quarter <yyyymm>`, then `uv run python scripts/transform/transform_nino_uk_nationality.py`. It asks for the UK with no geography, each nationality and period one cell, and stops unless every period's nationalities add up to the UK cell in `nino-totals.json` within 100. Check the five largest against DWP's bulletin (sections 5 and 6, two significant figures) and update `tests/nino-uk-by-nationality.test.ts`.
6. The transforms that join NINo by nationality to other sources read `nino-uk-by-nationality.json` (through `scripts/lib/nino_uk_nationality.py`) for the latest year ending, never the council cube: `transform_visa_routes.py`, `transform_asylum_bridge.py` and `transform_payroll_by_nationality.py` (`uv run --with pandas --with openpyxl --with odfpy python ...`; payroll needs the HMRC workbook from `fetch-hmrc-payroll.mjs`). Then `transform_country_of_birth.py`, which reads `nino-dashboard.json`, and the `dwp-nino` series in `src/data/lookups/release-calendar.json`.

To create the key:

1. Register for a free account at `https://stat-xplore.dwp.gov.uk/webapi/jsf/login.xhtml`.
2. Confirm the account from the email Stat-Xplore sends.
3. Sign in, open Tools, then Open Data API, and copy the key.

To store it, open the repository's Settings, then Secrets and variables, then Actions. Choose New repository secret, name it `STATXPLORE_API_KEY` and paste the key. Nobody else needs to see the value, and it should never be printed in a log or a file.

Once the secret exists, a step can pass it to these five scripts with `env: STATXPLORE_API_KEY: ${{ secrets.STATXPLORE_API_KEY }}`. Wire each one as a secondary ingest like the six above: a fetch, a transform and a restore step, all listed in the ingest-failed issue step. Before they run weekly, these scripts should be moved onto the shared fetch helper. They do not yet send the neutral user agent or write a manifest.

### Companies House: no key name

No script reads a Companies House key. `scripts/fetch_transform_companies_house_psc.py` downloads the free persons with significant control bulk snapshot from `download.companieshouse.gov.uk` without one. Its URL names one snapshot date (28 April 2026), and it is not in the workflow. A Companies House REST API key comes from `https://developer.company-information.service.gov.uk/`. If a script ever uses one, that script sets the secret's name.

### HM Land Registry: no key name

No script in this repository fetches from HM Land Registry, so there is no key name to set. If one is added, the script sets the secret's name and this page should list it.

### Withheld projection years in `ethnic-projections.json`

`node scripts/model/publish_v81.mjs --publish` adds the flag itself. After any other change to `src/lib/projection-plausibility.ts`, run `node scripts/model/annotate_withheld_years.mjs` (exits 1 if the file is out of date) and then with `--write`; it adds `withheldYears`, `withheldBecause`, `withholding` and the `other_group_carry_forward` limitation, refuses unless the file without them is byte for byte the run's published file, and records itself under `annotations` in `docs/model/v81-publish-record.json`. `tests/projection-withheld.test.ts` fails if the file and the rule disagree. The note for sister sites is `docs/projection-withheld-years.md`.
