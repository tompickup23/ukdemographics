# Scotland: what the model needs and where it is published

Publisher web pages read on 30 December 2026. Updated on 31 December 2026: the council projections are now held and checked, the census readers are written, and the UK Data Service was found to refuse automated requests. No census file has been downloaded, no account made and no terms accepted. "Confirmed" means read on the publisher's own page or in the held file. "Not confirmed" means what it says, and nothing should be built on it.

## Checklist for the owner: files that still need a browser

Keep each file as it arrives and do not open and save it in Excel. Files go in the `ukd` store, which is not in git. For items 1 to 5: open <https://www.scotlandscensus.gov.uk/search-the-census>, choose the year and the table, choose the council areas, select all 32, and download as CSV. If there is a choice of layout, take the one with one figure on each row.

1. **UV201a, 2022**, "Ethnic group (21) by sex by age (20)", Council Area 2019. Save to `~/ukdemographics/data/raw/nrs_census_2022/`. Right file: it names UV201a, has all 32 councils, and has Male and Female as well as All people. If there is no Male and Female, stop and use the Table Builder steps under "If UV201a turns out to have no sex" further down.
2. **DC2101SC, 2011**, "Ethnic group by sex by age", Council Area 2011. Save to `~/ukdemographics/data/raw/nrs_census_2011/`. Right file: it names DC2101SC, has all 32 councils, both sexes, and a Polish group (which 2001 did not have).
3. **S201, 2001**, "Sex and age by ethnic group", Council Area 2003. Save to `~/ukdemographics/data/raw/nrs_census_2001/`. Right file: it names S201 (not S235), has all 32 councils, both sexes, and an "Other South Asian" group. If S235 is also easy to take, save it beside it and note whether it differs.
4. **Age by sex, 2022**, UV102a or UV102b, "Age by sex", Council Area 2019. Save to `~/ukdemographics/data/raw/nrs_census_2022/`. Take the one with single years of age; the titles do not say which that is.
5. **Age by sex, 2011**, DC1117SC, "Age by sex", Council Area 2011. Save to `~/ukdemographics/data/raw/nrs_census_2011/`. Right file: it names DC1117SC and has Male and Female for all 32.

Then try each file, from a checkout of this branch. It writes nothing; it either reads the file and reports its age bands and totals, or says what it found and stops:

```bash
node scripts/model/read_scotland_census.mjs uv201a ~/ukdemographics/data/raw/nrs_census_2022/<file>.csv
```

The first word is `uv201a`, `dc2101sc`, `s201` or `age-sex`. A stop that reports the layout is expected if the download is not a one figure per row table: send the message back and the reader is extended from the real layout. For UV201a, if the only complaint is totals that do not add up, that is the 2022 census's cell perturbation: the message gives the largest gap, and `--tolerance <n>` accepts it once judged.

If DC2101SC will not give all 32 councils at once, the whole set is at <https://www.scotlandscensus.gov.uk/census-results/download-data/census-table-data/>, "2011 census table data", Council Area 2011. No browser download is needed for the council projections or the mid-2001 estimates. For 2001 and 2011, where no table has single years of age by sex, the ONS mid-year estimates already held (`ons_mye_uk_timeseries`, table MYEB1, from mid-2011) can do the job for 2011 and 2022.

## Held and checked (31 December 2026)

**NRS 2022-based council projections, as republished by Public Health Scotland.** PHS, Population Projections, "Council Area Projections" (author on the page: National Records of Scotland and the Office for National Statistics), file `ca_pop_proj_01102025.csv`, last modified 7 October 2025, Open Government Licence. These are NRS figures, not PHS's own.

- Input `phs_council_projections_2022` in `data/model/INPUTS.json`; sha256 `7849648bdb4e7981d09ab91a17c77a0fc9ddeaa6fadaf2e732e2665f54748418`, 1,124,218 bytes; manifest `data/raw/manifests/phs_council_projections.json`; fetched by `scripts/fetch/fetch-phs-council-projections.mjs`.
- robots.txt of www.opendata.nhs.scot, read 31 December 2026 and kept in the manifest: disallows `/dataset/rate/`, `/revision/`, `/dataset/*/history`, `/api/` and `/user/`, crawl delay 10 seconds. The file path is none of these.
- Contents: 2022 to 2047; Scotland and all 32 councils; Female, Male and All; single years 0 to 89 and 90 and over.
- Checks, all exact, in `scripts/model/lib/scotland-projections.mjs`: each row's ages add to its AllAges; Female plus Male equals All; the 32 councils add to the file's Scotland row for every year, sex and age.
- The PHS page says the sub-national projections are 2022-based. It also says "All data is presented for calendar years", which does not fit a mid-year projection; the 2022 rows equal ONS's mid-2022 estimates (below), so they are read as mid-year.

**Mid-2022 cross-check** (`node scripts/model/check_scotland_mid2022.mjs`): the 2022 rows against ONS, *Population estimates, detailed time series 2011 to 2025, United Kingdom*, table MYEB1, release MYE25UK, published 1 October 2026. All 32 council totals are the same (difference 0), both give 5,447,000 for the sum of the councils, and all 5,824 cells by council, sex and single year of age are the same. Nothing was adjusted. This shows the two files carry the same NRS mid-2022 estimate; it is not an independent check of that estimate.

**Not fetched: the UK Data Service copy of UV201a.** On 31 December 2026 `statistics.ukdataservice.ac.uk` answered 403 to a request for its robots.txt and to the dataset page, so automated download is not plainly allowed. Its terms were not read. Nothing on that host should be scripted. So the sex split, the age bands, the group labels as printed and the presence of every council in UV201a are all still not confirmed.

**For the model runner.** `node scripts/model/build_scotland_council_projections.mjs` writes `data/model/nations/scotland/council_projections.json` (not in git) in the shape of `UK_NATION_INPUT_CONTRACT.md`. The census files that page asks for are not built: they need the downloads above, and single years of age within each band.

**NRS council mid-year estimates, as republished by Public Health Scotland** (added for the back-test's mid-2001 figures). PHS, Population Estimates, "Council Area (2019) Population Estimates", file `ca2019_pop_est_20072026.csv`, Open Government Licence; input `phs_council_estimates_2025`, sha256 `5f20f82f5e44f29785ce04198a2ff09ae86f2176adfcec39fa907d3f69782718`, 1,924,907 bytes; same host and robots.txt rules as the projections. Mid-1981 to mid-2025 on today's council codes. `node scripts/model/build_scotland_estimates_2001.mjs` writes `data/model/nations/scotland/backtest/estimates_2001.json` from the 2001 rows, after the same checks as the projections: the 32 councils add exactly to the file's Scotland row (5,064,200 persons). PHS's page says the series is "Based on 2011 and 2022 census data"; which revision the 2001 figures last had is not confirmed. Every cell by council, sex and single year of age for mid-2011 to mid-2025 in this file equals ONS table MYEB1 (release MYE25UK); ONS starts at mid-2011, so mid-2001 itself has no second source here.

## Readers written for the census files

`scripts/model/lib/scotland-census.mjs`, tested on synthetic fixtures only (`tests/scotland-inputs.test.ts`). It reads a CSV with one figure on each row, finding the columns by their contents. It refuses an unknown label, a missing council or cell, a table with no Male and Female, age bands with a gap, a file with no total, and a total that differs from the sum of its parts (exactly, unless a tolerance is given). Any other shape is reported and not read. No real layout is known, so expect to extend it once.

Each census gets its own Scotland scheme in the form `group-schemes.mjs` requires (21 categories for 2022, 19 for 2011, 14 for 2001), with labels from NRS's metadata page, not yet from the tables. Both of Scotland's sections "African" and "Caribbean or Black" are placed in the UK group Black, "Arab" and "Other" in Other. That placing is a decision to be reviewed.

## Verdict: possible with limits

- **The sex question is answered by NRS's own table list.** The census site lists table **UV201a** for 2022 as "Ethnic group (21) by sex by age (20)". The UK Data Service entry for the same table leaves the word sex out of its title ("Ethnic group (21 Categories) by Age (20 categories)"), which is where the earlier doubt came from. The same list has **DC2101SC** for 2011, "Ethnic group by sex by age", and **S201** for 2001, "Sex and age by ethnic group". All three are listed for council areas. So every census the model needs has a ready-made table, and the Flexible Table Builder is not needed for a base in age bands.
- **What still has to be seen in the files:** the exact age bands, the group labels in 2011 and 2001, and that every council has every group. Nobody here has opened the files.
- **Age is banded, not single year.** Twenty age groups in 2022. The model works in single years, so the bands have to be split. The repo already does this for the thirteen authorities ONS withholds from its single-year dataset (`scripts/model/lib/rm032-fallback.mjs`: group by band by sex, fitted to single year by sex). Scotland can use the same method with UV201a and an age by sex table (job 4). It is a fitted base, not a direct count, for all 32 councils, and the methodology page would have to say so.
- **Groups.** England and Wales categories do not map one to one. Scotland has one Mixed group and separate African and Caribbean or Black sections, and African and Caribbean or Black can be compared between 2011 and 2022 only as whole sections.
- **Dates.** Scotland's census was on 20 March 2022, not 21 March 2021, so the gap from 27 March 2011 is a week short of eleven years, not ten.
- **Council control totals.** NRS 2022-based projections run to mid-2047, so 2051 and 2061 have no NRS council total. The 2024-based edition is not out: NRS gives "Winter 2026/27" with no day.

## What is published

| Need | Publisher, title and table | Edition and date | Where | Format | Status |
|---|---|---|---|---|---|
| 2022, group by sex by age, council | NRS, Scotland's Census 2022, **UV201a**, "Ethnic group (21) by sex by age (20)" | Census day 20 March 2022 | [Census search](https://www.scotlandscensus.gov.uk/search-the-census), year 2022. Also [UK Data Service](https://statistics.ukdataservice.ac.uk/dataset/scotland-s-census-2022-uv201a-ethnic-group-21-categories-by-age-20-categories), "Local authority (CA2019)" | CSV at the UK Data Service | Confirmed in NRS's table list, with sex, for Council Area 2019. Also listed for electoral wards, not for data zones. Contents not opened. The UK Data Service refuses automated requests |
| 2011, group by sex by age, council | NRS, Scotland's Census 2011, **DC2101SC**, "Ethnic group by sex by age" | Census day 27 March 2011, Release 3A in 2014 | Census search, year 2011. [Archived release page](https://web.archive.org/web/20241126212550/https://www.nrscotland.gov.uk/news/2014/census-2011-release-3a) | Not confirmed | Confirmed in the table list for Council Area 2011. Age bands not opened |
| 2001, group by sex by age, council | General Register Office for Scotland, Census 2001, **S201**, "Sex and age by ethnic group" (S235 has the same title) | Census day 29 April 2001 | Census search, year 2001 | Not confirmed | Both confirmed in the table list for Council Area 2003. Age bands not opened |
| Any other combination, 2022 | NRS, Scotland's Census 2022, Flexible Table Builder | Release 1, 27 November 2024; release 2, 26 March 2025 | [Tool](https://www.scotlandscensus.gov.uk/webapi/home), [guide](https://www.scotlandscensus.gov.uk/about/2022-census/flexible-table-builder-user-guide) | Several | Not confirmed for this combination. Needed only for finer ages |
| Age by sex, council | NRS, UV102a and UV102b (2022), DC1117SC (2011), "Age by sex" | As above | Census search | Not confirmed | Confirmed in the table list for council areas. Single years not confirmed |
| 2001, a modelled alternative | Sabater and Simpson, Population Estimates by Single Year of Age, Sex and Ethnic Group for Council Areas in Scotland, 1991-2001, SN 6044 | 2009 | [doi.org/10.5255/UKDA-SN-6044-1](https://doi.org/10.5255/UKDA-SN-6044-1) | Not read | Exists, confirmed. Needs registration and a UK university affiliation. Estimates, not census counts |
| Council projections by sex and age | NRS, Subnational Population Projections: 2022-based | 30 September 2025, mid-2022 to mid-2047 | [Publication page](https://www.nrscotland.gov.uk/publications/subnational-population-projections-2022-based/) | XLSX 2.08 MB, ZIP 6.35 MB | Edition and files confirmed |
| The same, as open data | Public Health Scotland, Population Projections, "Council Area Projections" (author: NRS and ONS) | 2022-based, 2022 to 2047; page updated 19 May 2026 | [Dataset page](https://www.opendata.nhs.scot/dataset/population-projections) | CSV, Open Government Licence | Held and checked, see above |
| The next edition | NRS, Subnational Population Projections: 2024-based | "Winter 2026/27" | [Upcoming publications](https://www.nrscotland.gov.uk/statistics-and-data/upcoming-publications/), updated 14 December 2026 | None yet | Not out, confirmed |
| Scotland total | NRS, Projected Population of Scotland: 2024-based | 28 April 2026, 25 years to mid-2049 | [Publication page](https://www.nrscotland.gov.uk/publications/projected-population-of-scotland-2024-based/) | Not read | Confirmed. The ONS files used for the national totals run further |

The table list is the one the census search page itself loads (`/search-the-census/api/topics`, filtered by census year and area type), read on 30 December 2026. The filter was checked: it drops UV201a for data zones and DC2101SC for output areas.

NRS's robots.txt disallows `/media` for all agents, where its files sit, so no script here may fetch them. The census site's robots.txt has no such rule, but the Table Builder sits behind terms that a person has to accept.

## The Flexible Table Builder: what is known

From NRS's user guide (last updated 4 February 2025) and its disclosure control page:

- At most **four variables** in one table. Council area, ethnic group, sex and age are four, so nothing else can be added.
- At most **61,640 cells**.
- The guide's list of variable folders includes "Demography (Age, sex etc.)", "Ethnic group, national identity, language and religion" and "Geography", and it names two versions of the ethnic group variable, one of 21 groups and one of 8.
- NRS restricts "specific combinations of variables (particularly in relation to special category data)" and gives religion, ethnicity and sexual orientation as examples. It also checks tables for too many small or empty cells. A table of 21 groups in a small council such as Orkney will be mostly empty, so this check is the likeliest reason for a refusal.
- It holds 2022 only. Data for 2011 and 2001 is on the census search pages.

| Table | Cells | Fits in one table |
|---|---|---|
| 32 councils, 21 groups, 2 sexes, 20 age bands | 26,880 | Yes |
| The same with totals for all four | 45,738 | Yes |
| 32 councils, 21 groups, 2 sexes, 101 single years | 135,744 | No. Eight councils at a time with totals is 60,588 |

## Ethnic group wording

**2022 (21 categories, NRS variable ETHNIC_CAT_P):** White Scottish; Other White British; White Irish; Gypsy/Traveller; White Polish; Roma; Showperson; Other White; Mixed or multiple ethnic group; Pakistani, Pakistani Scottish or Pakistani British; Indian, Indian Scottish or Indian British; Bangladeshi, Bangladeshi Scottish or Bangladeshi British; Chinese, Chinese Scottish or Chinese British; Other Asian; African, African Scottish or African British; Other African; Caribbean, Caribbean Scottish or Caribbean British; Black, Black Scottish or Black British; Other Caribbean or Black; Arab, Arab Scottish or Arab British; Other Ethnic Group.

**2011 (question 15):** White: Scottish; Other British; Irish; Gypsy/Traveller; Polish; Other white ethnic group. Mixed: any mixed or multiple ethnic groups. Asian, Asian Scottish or Asian British: Pakistani; Indian; Bangladeshi; Chinese; Other. African: African, African Scottish or African British; Other. Caribbean or Black: Caribbean; Black; Other. Other ethnic group: Arab; Other.

**2001 (14 groups, ETHGRPS):** White Scottish; Other White British; White Irish; Other White; Mixed or multiple ethnic group; Indian; Pakistani; Bangladeshi; Other South Asian; Caribbean; African; Black Scottish or Other Black; Chinese; Other Ethnic Group.

Source for all three: NRS, Scotland's Census, metadata page [Ethnic group](https://www.scotlandscensus.gov.uk/metadata/ethnic-group/), read 30 December 2026.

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

NRS says it advises "that users compare the sum of all African or Caribbean/Black categories when comparing 2011 and 2022 data". For the back-test that means African, Caribbean and Black as one group, or two whole sections if 2001 to 2011 supports it.

## Lining the dates up: ONS has done this already

ONS published UK census figures for March 2021 by moving Scotland's 2022 figures back a year ([ONS, *Quality and methods guide for census-based statistics, UK: 2021*](https://www.ons.gov.uk/peoplepopulationandcommunity/populationandmigration/populationestimates/methodologies/qualityandmethodsguideforcensusbasedstatisticsuk2021), read 30 December 2026). It took each cell, giving the example "number of females aged 40 to 44 in each ethnic group", 10/11 of the way from 2011 to 2022, then fitted the result to Scotland's population by age and sex for March 2021.

- The example shows that Scotland's figures by ethnic group, sex and five year age exist for both 2011 and 2022, and ONS says all its source datasets were already public.
- It is a published precedent for putting Scotland on the same base year as England and Wales. It works on cells in a straight line, not on cohorts, so it is a check on our method and not the method itself.
- ONS's own tables are for Scotland as a whole and not for councils. Its Scotland column is a ready check on the sum of the 32 council bases: [ONS, *Census-based statistics UK, 2021*](https://www.ons.gov.uk/peoplepopulationandcommunity/populationandmigration/populationestimates/datasets/censusbasedstatisticsuk2021). The ethnic group table's name and categories are not confirmed, because the workbook was not opened.
- ONS says these are "not actual census statistics". Anything built this way is an estimate and has to be labelled as one.

## Disclosure control

- **2022:** records of some households are swapped between nearby areas, and the Table Builder adds small random changes to cells ("cell key perturbation"). The same cell always gets the same change, and totals are changed separately, so parts will not add up exactly to totals. Fit to published totals; never expect an exact sum.
- **2011:** record swapping was the main method (NRS, *Scotland's Census 2022: census outputs consultation*, section 2.2.1).
- **2001:** a small number of records were swapped before the tables were made. Small cell adjustment was used only for a few workplace tables ([NRS, 2001 census: Confidentiality](https://www.scotlandscensus.gov.uk/about/2001-census/2001-census-confidentiality/), read 30 December 2026).

## If UV201a turns out to have no sex: steps in the Flexible Table Builder

1. Open <https://www.scotlandscensus.gov.uk/webapi/home>. Read the terms and accept them if you are content.
2. Open the **person** dataset. Add Council area and Ethnic group (21 groups) to **Row**, Sex and Age to **Column**. Use five year ages.
3. Press **Retrieve data**. If it fills in, download as CSV to `~/ukdemographics/data/raw/nrs_census_2022/`, and keep the Share / Save Table link.
4. If it refuses, copy the exact message, then try Ethnic group (8 groups), then 21 groups without Sex, and send the results back. NRS's guide says to send a special request for data the tool will not give.

If the tool does offer single years of age, that is worth having in its own right: try eight councils at a time.

## Not finished

- The contents of the three census tables: age bands, labels as printed, and how S201 differs from S235.
- Which age by sex table has single years.
- The readers have not met a real file.
- NRS's own ZIP of the council projections has not been compared with the PHS copy. It would be a browser download from <https://www.nrscotland.gov.uk/publications/subnational-population-projections-2022-based/>, saved to `~/ukdemographics/data/raw/nrs_snpp_2022/`, and is not needed to run the model.
