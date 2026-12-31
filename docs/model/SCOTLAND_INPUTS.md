# Scotland: what the model needs, what is held and what it shows

Updated on 31 December 2026, after the census tables were downloaded and read. "Confirmed" means read in the held file or on the publisher's own page. "Not confirmed" means what it says, and nothing should be built on it.

## Where it stands

- Every census table the model needs is held: ethnic group by sex by age for the 32 councils in 2001, 2011 and 2022, and age by sex for 2011 and 2022. NRS offered all of them ready made, so the Flexible Table Builder is not needed.
- The 2011 and 2001 tables add up exactly. The 2022 tables do not, because NRS changes cells to protect people. The gaps are small and are listed below.
- The base files are built and pass `node scripts/model/run_v81.mjs --nation scotland --check` with no problem. No projection and no back-test has been run.
- **Every figure for a group at a single year of age is fitted, not counted**, for all 32 councils and all three censuses. NRS publishes these groups in age bands. In 2001 the single years for everyone are fitted as well.
- Two lists of merged groups are proposed. The manager session has to accept them before any run, and one point in them needs a decision: "Other Asian" (below).

## Nothing is left for the owner to download

The six files were downloaded in a browser on 31 December 2026, by the manager session, after it accepted NRS's guest terms (Open Government Licence, attribute to National Records of Scotland) with the owner's yes. Format "CSV String Value", all 32 council areas, from <https://www.scotlandscensus.gov.uk/search-the-census>. They are in the `ukd` store (`~/ukdemographics/data/raw/`), not in git, and must not be edited or deleted. `scripts/fetch/adopt-scotland-census.mjs` recorded them in `data/raw/manifests/nrs_census_tables.json` and `data/model/INPUTS.json`; title, area type and footnotes there are read from the files.

| Table | Census | Title in the file | Area type in the file | File | sha256 |
|---|---|---|---|---|---|
| UV201a | 2022 | Ethnic group (21) by sex by age (20) | Council Area 2019 | `nrs_census_2022/uv201a_ca2019_csv_string_2026-12-31.csv` | `1518a589d098...` |
| UV102a | 2022 | Age (single year) by sex | Council Area 2019 | `nrs_census_2022/uv102a_ca2019_csv_string_2026-12-31.csv` | `1f67b1302171...` |
| DC2101SC | 2011 | Ethnic group by sex by age | Scottish Council Area 2011 | `nrs_census_2011/dc2101sc_ca2011_csv_string_2026-12-31.csv` | `48824aee5183...` |
| DC1117SC | 2011 | Age by sex | Scottish Council Area 2011 | `nrs_census_2011/dc1117sc_ca2011_csv_string_2026-12-31.csv` | `b41fe0f4d8fb...` |
| S235 | 2001 | Sex and age by ethnic group | Final council area/LAD | `nrs_census_2001/s235_ca2001_csv_string_2026-12-31.csv` | `8f60df810518...` |
| S201 | 2001 | Sex and age by ethnic group | Final council area/LAD | `nrs_census_2001/s201_ca2001_csv_string_2026-12-31.csv` | `7a12128257dc...` |

**One file would improve 2001 and is not held: UV04, "Age by single year"** (2001, Council Area 2003). It is in NRS's own table list, read on 31 December 2026. Its title does not mention sex, so it may give both sexes together. With it, everyone's single years in 2001 would come from the census and only the split by sex would be fitted, as in Northern Ireland's 2011 base. Not required to run the model.

## What the files contain

`node scripts/model/read_scotland_census.mjs <table> <file>` reads one file and reports it (`uv201a`, `uv102a`, `dc2101sc`, `dc1117sc`, `s235` or `s201`). Every file has 32 councils, all people and both sexes.

| Table | Age bands | Groups | Totals checked | Largest gap |
|---|---|---|---|---|
| UV201a | 20: five year bands to 80 to 84, with 15, 16 to 17 and 18 to 19 apart, then 85 and over | 21, with 5 section totals | 27,552 | 22 by one step, 83 from the smallest cells |
| UV102a | single years 0 to 84, then 85 and over | none | 2,848 | 39 by one step, 48 from the smallest cells |
| DC2101SC | the 20 of UV201a | 19, with 5 section totals | 26,080 | 0 |
| DC1117SC | single years 0 to 84, then 85 to 89, 90 to 94, 95 and over | none | 2,912 | 0 |
| S235 | 23: 0 to 4, 5 to 7, 8 to 9, 10 to 11, 12 to 14, 15, 16 to 17, 18 to 19, five year bands to 85 to 89, 90 and over | 14 | 13,952 | 0 |
| S201 | the 23 of S235 | 5 | 6,464 | 0 |

"One step" adds up one thing at a time (the sexes, the ages, the groups, or the groups of a section) with everything else left as printed. "The smallest cells" adds every sex, age and group from the bottom.

**The 2022 gaps are what was found in these two files. NRS states no limit**, so they are not a rule about any other table. They are held in `FOUND_GAPS` in `scripts/model/lib/scotland-census.mjs`, and a file with a larger gap is refused. The largest by one step in UV201a are 22 for the ages (White Irish, East Dunbartonshire), 16 for the groups (Edinburgh, aged 55 to 59), 14 for a section (White, Scottish Borders) and 11 for the sexes (Arab, Edinburgh, aged 65 to 69). The groups of UV201a differ from everyone in UV102a by at most **19 people** in any council, sex and band (Midlothian, males aged 45 to 49: 1,280 bands compared, 136 equal). That 19 is the tolerance the 2022 base is held to. The 2011 and 2001 bases are allowed none.

What the files say about it, word for word:

- 2022, both: "Cells in this table have been randomly adjusted to avoid the release of confidential data." and "In order to protect against disclosure of personal information, Statistical Disclosure Control has been applied to the data/outputs. Cells might not sum to sub totals and totals due to these Statistical Disclosure Controls."
- 2011, both: "In order to protect against disclosure of personal information, some records have been swapped between different geographic areas. Some cell values will be affected, particularly small values at the most detailed geographies."
- 2001, both: nothing beyond "Crown copyright". NRS's page says a small number of records were swapped before the 2001 tables were made ([NRS, 2001 census: Confidentiality](https://www.scotlandscensus.gov.uk/about/2001-census/2001-census-confidentiality/), read 30 December 2026).

**S201 against S235.** S201 prints five groups: White, Indian, Pakistani and other South Asian, Chinese, Other. In all 7,360 cells (32 councils, two sexes, 23 bands, five groups) they equal the sums of S235's fourteen. S201's "Pakistani and other South Asian" is Pakistani, Bangladeshi and Other South Asian; its "Other" is Caribbean, African, Black, Mixed and Other together. S235 is used. S201 is a check and has no scheme.

## Councils, and whether the 2001 areas are today's

Each file prints 32 names and no codes, and each name goes to exactly one of today's 32 codes in `src/data/lookups/area-registry.json`. A name that does not is refused. The spellings that differ from today's are "Eilean Siar", "Edinburgh, City of", "Argyll & Bute", "Dumfries & Galloway" and "Perth & Kinross" (2001 and 2011).

**The 2001 and 2011 areas are not exactly today's for four councils.** Public Health Scotland records "two minor boundary changes to council areas since early 2018": Keltybridge and Fife Environmental Energy Park at Westfield (Fife, and Perth and Kinross, in force 2 February 2018) and the Cardowan and Stepps areas (Glasgow City and North Lanarkshire, in force 1 April 2019). Those four got new codes ([PHS, official data release information, hospital activity, quarter ending 31 December 2019](https://www.publichealthscotland.scot/publications/acute-hospital-activity-and-nhs-beds-information-quarterly/acute-hospital-activity-and-nhs-beds-information-quarterly-quarter-ending-31-december-2019/official-data-release-information/), read 31 December 2026). PHS calls them minor. How many people moved is not confirmed, and no table held here can show it. The other 28 have the same names and, on this evidence, the same areas; matching names alone would not prove it. The census figures are used as printed and nothing is moved between councils.

The council totals in S235 (census day, 29 April 2001) were compared with NRS's mid-2001 estimates on 2019 boundaries. They are different dates and bases and were not made equal. Scotland is 5,062,011 in S235 and 5,064,200 in the estimates. No council differs by more than 0.20 per cent. The largest are Glasgow City (841 more in the estimate, 0.15 per cent), Edinburgh (396), Fife (341) and West Lothian (316, 0.20 per cent). In the four changed councils the differences are Fife 341, Perth and Kinross 1, Glasgow City 841 and North Lanarkshire 113, so nothing points to a large move. All 32 are in `docs/model/scotland-base-record.json`.

## Groups

The categories as printed are in `TABLES` in `scripts/model/lib/scotland-census.mjs`, and `scotlandSchemes()` puts each census in the form `group-schemes.mjs` requires. African, and Caribbean or Black, go to Black. Arab and Other go to Other. Both were decided by the manager session on the owner's delegation, 31 December 2026.

### Where the three censuses do not line up

Persons are the printed council totals added up. For 2022 that sum carries NRS's small changes to cells, so it is close to, and not the same as, a published Scotland figure.

| Category | 2001 (S235) | 2011 (DC2101SC) | 2022 (UV201a) | Problem |
|---|---|---|---|---|
| Polish | none | 61,201 | 90,737 | No 2001 category. Merged with Other White for the back-test |
| Gypsy/Traveller | none | 4,212 | 3,349 | The same |
| Roma; Showperson | none | none | 3,223; 1,692 | 2022 only. NRS says many Showpeople and some Roma may have ticked Gypsy/Traveller in 2011 |
| Other White | 78,150 | 102,117 | 158,686 | Holds the three rows above wherever they had no box |
| Other Asian | 6,196, "Other South Asian" | 21,097 | 32,187 | **The 2001 category is narrower.** Decision needed, below |
| African | 5,118 | 29,186, and Other African 452 | 5,902, and Other African 52,739 | The two boxes traded places between 2011 and 2022, so neither can be followed alone |
| Caribbean | 1,778 | 3,430 | 2,215 | The box changed in 2022 |
| Black | 1,129, "Black Scottish or other Black" | 2,380, and Other Caribbean or Black 730 | 552, and Other Caribbean or Black 4,013 | The same |
| Arab | none | 9,366 | 22,311 | No 2001 category |
| Other | 9,571 | 4,959 | 27,311 | In 2001 it may hold Arab people and Asian people outside the printed Asian categories |
| Mixed | 12,764, "Any Mixed Background" | 19,815 | 60,899 | One category each time, but three times as many people in 2022 as in 2011. Why is not confirmed. A ratio cannot tell real growth from people answering differently |

White Scottish, Other White British, White Irish, Indian, Pakistani, Bangladeshi and Chinese are in all three.

### Proposed lists

- **Back-test, 12 groups:** White Scottish; Other White British; White Irish; Other White with Polish, Gypsy/Traveller, Roma and Showperson; Mixed; Pakistani; Indian; Bangladeshi; Chinese; Other Asian; African, Caribbean and Black; Other with Arab.
- **Forecast, 14 groups:** the same, with White Polish and Arab on their own, because 2011 and 2022 both have them.

All six broad groups survive in both lists (White British, White Other, Mixed, Asian, Black, Other). No merge crosses a broad group; the build refuses one that does. African, Caribbean and Black are one group because NRS advises "that users compare the sum of all African or Caribbean/Black categories when comparing 2011 and 2022 data", and the table above shows why.

**For the manager session to decide: Other Asian.** In 2001 the Asian categories were Indian, Pakistani, Bangladeshi, Other South Asian and Chinese. By the labels, someone Filipino or Japanese had no Asian category and may have been counted in Other; where NRS put them is not confirmed. So part of the rise in Asian from 2001 to 2011, and part of any fall in Other, may be a change of category.

1. **Keep Other Asian in Asian** (what the files do now). All six broad groups are scored and match England and Wales. The back-test's ratios for Other Asian and Other then carry a change of category as if it were a change of people, and the result must say so.
2. **Move Other Asian into Other for the back-test.** The lines match better, but the broad group Asian would leave out Other Asian and Other would take it in. Neither would be the published broad group, nor comparable with the England and Wales limits. This is the kind of merge that loses a published group, so it was not made.

The build recommends the first.

## The base files

`node scripts/model/build_scotland_base.mjs` writes `groups.json` and the census files for the forecast and the back-test into `data/model/nations/scotland/` (not in git), and `docs/model/scotland-base-record.json` (in git) with every source, check, gap and output sha256. It writes nothing unless every check passes.

- **Method.** The repo's own (`scripts/model/lib/rm032-fallback.mjs`): each group's bands and everyone's single years by sex are met together, the bands last. White Scottish starts from everyone's ages in the council. Every other category starts from a straight line through its own bands for Scotland. From age 75 all start from everyone's. The fit is on the printed categories, which are then added up.
- **2022:** UV201a's bands, scaled to UV102a. UV102a stops at 85 and over, so 85 to 89 by year and 90 and over are split with the shape of NRS's mid-2022 estimate.
- **2011:** DC2101SC's bands exactly, fitted to DC1117SC. Its 85 to 89 is split into years with the shape of the mid-2011 estimate; 90 and over is counted.
- **2001:** S235's bands exactly. Everyone's single years are S235's own total for each sex and band, with the shape of the mid-2001 estimate inside.
- **Result.** In every file the groups add to everyone at every age, and every group keeps its bands. Against the totals UV201a prints for each council and category, the 2022 base is at most 72 people away (White Scottish, North Ayrshire: 118,785 printed). As a share of a council the largest is 0.07 percentage points (White Scottish, Shetland Islands).
- **What nothing here tests** is the shape inside a band. A group's figure at one age is a model's, and the student ages carry the most risk.

**Small groups.** With the floor of 1,000 people at the 2022 census, the councils with no figure would be: White British 0, White Other 3, Asian 8, Mixed 15, Black 22, Other 22, of 32.

## Council projections and estimates, held and checked

**NRS 2022-based council projections, as republished by Public Health Scotland.** PHS, Population Projections, "Council Area Projections" (author on the page: National Records of Scotland and the Office for National Statistics), file `ca_pop_proj_01102025.csv`, last modified 7 October 2025, Open Government Licence. These are NRS figures, not PHS's own.

- Input `phs_council_projections_2022` in `data/model/INPUTS.json`; sha256 `7849648bdb4e7981d09ab91a17c77a0fc9ddeaa6fadaf2e732e2665f54748418`, 1,124,218 bytes; manifest `data/raw/manifests/phs_council_projections.json`; fetched by `scripts/fetch/fetch-phs-council-projections.mjs`.
- robots.txt of www.opendata.nhs.scot, read 31 December 2026 and kept in the manifest: disallows `/dataset/rate/`, `/revision/`, `/dataset/*/history`, `/api/` and `/user/`, crawl delay 10 seconds. The file path is none of these.
- Contents: 2022 to 2047; Scotland and all 32 councils; Female, Male and All; single years 0 to 89 and 90 and over.
- Checks, all exact, in `scripts/model/lib/scotland-projections.mjs`: each row's ages add to its AllAges; Female plus Male equals All; the 32 councils add to the file's Scotland row for every year, sex and age.
- The PHS page says the sub-national projections are 2022-based. It also says "All data is presented for calendar years", which does not fit a mid-year projection; the 2022 rows equal ONS's mid-2022 estimates (below), so they are read as mid-year.

**Mid-2022 cross-check** (`node scripts/model/check_scotland_mid2022.mjs`): the 2022 rows against ONS, *Population estimates, detailed time series 2011 to 2025, United Kingdom*, table MYEB1, release MYE25UK, published 1 October 2026. All 32 council totals are the same (difference 0), both give 5,447,000 for the sum of the councils, and all 5,824 cells by council, sex and single year of age are the same. Nothing was adjusted. This shows the two files carry the same NRS mid-2022 estimate; it is not an independent check of that estimate.

**For the model runner.** `node scripts/model/build_scotland_council_projections.mjs` writes `data/model/nations/scotland/council_projections.json` (not in git) in the shape of `UK_NATION_INPUT_CONTRACT.md`.

**NRS council mid-year estimates, as republished by Public Health Scotland** (added for the back-test's mid-2001 figures). PHS, Population Estimates, "Council Area (2019) Population Estimates", file `ca2019_pop_est_20072026.csv`, Open Government Licence; input `phs_council_estimates_2025`, sha256 `5f20f82f5e44f29785ce04198a2ff09ae86f2176adfcec39fa907d3f69782718`, 1,924,907 bytes; same host and robots.txt rules as the projections. Mid-1981 to mid-2025 on today's council codes. `node scripts/model/build_scotland_estimates_2001.mjs` writes `data/model/nations/scotland/backtest/estimates_2001.json` from the 2001 rows, after the same checks as the projections: the 32 councils add exactly to the file's Scotland row (5,064,200 persons). PHS's page says the series is "Based on 2011 and 2022 census data"; which revision the 2001 figures last had is not confirmed. Every cell by council, sex and single year of age for mid-2011 to mid-2025 in this file equals ONS table MYEB1 (release MYE25UK); ONS starts at mid-2011, so mid-2001 itself has no second source here.

## What can be compared

| Group | 2001 to 2011 to 2022 in Scotland | With England and Wales |
|---|---|---|
| White British | White Scottish plus Other White British, in all three | The nearest match to White: English, Welsh, Scottish, Northern Irish or British. Different questions, so say so |
| White Irish | All three | Yes |
| White Polish | Own box in 2011 and 2022. In 2001 inside Other White | Not an output group in the England and Wales model: add to Other White |
| Gypsy/Traveller, Roma, Showperson | Not comparable. NRS says many Showpeople and some Roma may have ticked Gypsy/Traveller in 2011 | Add to Other White for any joint total |
| Roma 2022 | NRS warns that 1,200 of 3,200 were born in Italy, and believes some may have ticked it in error | Never show on its own |
| Mixed | One group in all three | England and Wales has four. Only the total compares |
| Indian, Pakistani, Bangladeshi, Chinese | All three | Yes |
| Other Asian | 2001 says "Other South Asian", so the scope differs | With care |
| African, and Caribbean or Black | Use whole sections only. One write-in box in 2022 replaced two and three boxes in 2011, and NRS advises comparing the sum | Scotland's African section and its Caribbean or Black section do not match England and Wales one to one. The safest joint group is all of them added together |
| Arab | Own box in 2011 and 2022. In 2001 inside Other Ethnic Group | Yes from 2011 |

NRS says it advises "that users compare the sum of all African or Caribbean/Black categories when comparing 2011 and 2022 data". The proposed lists use one group for all of them.

## Lining the dates up: ONS has done this already

ONS published UK census figures for March 2021 by moving Scotland's 2022 figures back a year ([ONS, *Quality and methods guide for census-based statistics, UK: 2021*](https://www.ons.gov.uk/peoplepopulationandcommunity/populationandmigration/populationestimates/methodologies/qualityandmethodsguideforcensusbasedstatisticsuk2021), read 30 December 2026). It took each cell, giving the example "number of females aged 40 to 44 in each ethnic group", 10/11 of the way from 2011 to 2022, then fitted the result to Scotland's population by age and sex for March 2021.

- The example shows that Scotland's figures by ethnic group, sex and five year age exist for both 2011 and 2022, and ONS says all its source datasets were already public.
- It is a published precedent for putting Scotland on the same base year as England and Wales. It works on cells in a straight line, not on cohorts, so it is a check on our method and not the method itself.
- ONS's own tables are for Scotland as a whole and not for councils. Its Scotland column is a ready check on the sum of the 32 council bases: [ONS, *Census-based statistics UK, 2021*](https://www.ons.gov.uk/peoplepopulationandcommunity/populationandmigration/populationestimates/datasets/censusbasedstatisticsuk2021). The ethnic group table's name and categories are not confirmed, because the workbook was not opened.
- ONS says these are "not actual census statistics". Anything built this way is an estimate and has to be labelled as one.

## Other sources looked at

- **Not used: the UK Data Service copy of UV201a.** On 31 December 2026 `statistics.ukdataservice.ac.uk` answered 403 to a request for its robots.txt and to the dataset page. Nothing on that host should be scripted.
- **A modelled alternative for 2001:** Sabater and Simpson, Population Estimates by Single Year of Age, Sex and Ethnic Group for Council Areas in Scotland, 1991-2001, SN 6044 ([doi.org/10.5255/UKDA-SN-6044-1](https://doi.org/10.5255/UKDA-SN-6044-1)). It needs registration and a UK university affiliation. Estimates, not census counts. Not read.
- **The next council projections:** NRS, Subnational Population Projections: 2024-based, "Winter 2026/27" with no day ([Upcoming publications](https://www.nrscotland.gov.uk/statistics-and-data/upcoming-publications/), updated 14 December 2026). The 2022-based edition runs to mid-2047, so 2051 and 2061 have no NRS council total.
- NRS's robots.txt disallows `/media` for all agents, where its files sit, so no script here may fetch them.

## Not finished

- The merged lists need the manager session's acceptance, and Other Asian a decision.
- No back-test and no projection has been run.
- The people moved by the 2018 and 2019 boundary changes are not known here.
- The 2022 sums have not been held against a published Scotland table by ethnic group. ONS's Scotland column (above) is one candidate.
- NRS's own ZIP of the council projections has not been compared with the PHS copy. It would be a browser download from <https://www.nrscotland.gov.uk/publications/subnational-population-projections-2022-based/> and is not needed to run the model.
