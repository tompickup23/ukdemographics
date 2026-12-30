# Scotland: what the model needs and where it is published

Read on 30 December 2026. Publisher web pages only: no data file was downloaded, no account made and no terms accepted. "Confirmed" means read on the publisher's own page that day. "Not confirmed" means what it says, and nothing should be built on it.

## Verdict: possible with limits

- **The sex question is answered by NRS's own table list.** The census site lists table **UV201a** for 2022 as "Ethnic group (21) by sex by age (20)". The UK Data Service entry for the same table leaves the word sex out of its title ("Ethnic group (21 Categories) by Age (20 categories)"), which is where the earlier doubt came from. The same list has **DC2101SC** for 2011, "Ethnic group by sex by age", and **S201** for 2001, "Sex and age by ethnic group". All three are listed for council areas. So every census the model needs has a ready-made table, and the Flexible Table Builder is not needed for a base in age bands.
- **What still has to be seen in the files:** the exact age bands, the group labels in 2011 and 2001, and that every council has every group. Nobody here has opened the files.
- **Age is banded, not single year.** Twenty age groups in 2022. The model works in single years, so the bands have to be split. The repo already does this for the thirteen authorities ONS withholds from its single-year dataset (`scripts/model/lib/rm032-fallback.mjs`: group by band by sex, fitted to single year by sex). Scotland can use the same method with UV201a and an age by sex table (job 4). It is a fitted base, not a direct count, for all 32 councils, and the methodology page would have to say so.
- **Groups.** England and Wales categories do not map one to one. Scotland has one Mixed group and separate African and Caribbean or Black sections, and African and Caribbean or Black can be compared between 2011 and 2022 only as whole sections.
- **Dates.** Scotland's census was on 20 March 2022, not 21 March 2021, so the gap from 27 March 2011 is a week short of eleven years, not ten.
- **Council control totals.** NRS 2022-based projections run to mid-2047, so 2051 and 2061 have no NRS council total. The 2024-based edition is not out: NRS gives "Winter 2026/27" with no day.

## Tom's browser downloads, in order

Files go in the `ukd` store, which is not in git: `~/ukdemographics/data/raw/`. Keep each file as it arrives and do not open and save it in Excel.

### 1. Ethnic group by sex by age, 2022, council areas

1. Open <https://www.scotlandscensus.gov.uk/search-the-census>.
2. Choose year **2022**, topic "Ethnic group, national identity, language and religion", table **UV201a, Ethnic group (21) by sex by age (20)**.
3. Choose **Council Area 2019** and select all 32.
4. Download as CSV if offered, otherwise the plainest format there is. Save to `~/ukdemographics/data/raw/nrs_census_2022/`.
5. Check there is a Male and a Female block as well as All people. If there is not, stop and send a note back: use the Flexible Table Builder steps at the foot of this page.

The same table from the UK Data Service entry below, "Local authority (CA2019)", should be the same figures. Download one, not both.

### 2. Ethnic group by sex by age, 2011, council areas (for the back-test)

- Page: <https://www.scotlandscensus.gov.uk/search-the-census>, year **2011**, table **DC2101SC, Ethnic group by sex by age**, **Council Area 2011**, all 32. Download as CSV.
- If the page will not take all 32 at once: <https://www.scotlandscensus.gov.uk/census-results/download-data/census-table-data/>, "2011 census table data", **Council Area 2011** (every council table in one file).
- Save to `~/ukdemographics/data/raw/nrs_census_2011/`.

### 3. Ethnic group by sex by age, 2001, council areas (for the back-test)

- Same page, year **2001**, table **S201, Sex and age by ethnic group**, **Council Area 2003**, all 32. Download as CSV.
- Note whether S235, which has the same title, differs. Save to `~/ukdemographics/data/raw/nrs_census_2001/`.

### 4. Age by sex for the same councils (to split the age bands into single years)

- Same page, council areas, all 32: **UV102a** and **UV102b, Age by sex** (2022), **DC1117SC, Age by sex** (2011). For 2001 the list has UV04, Age by single year, which has no sex in its title.
- Take the version that has single years of age. The titles do not say which one does. If none has single years by sex, the ONS mid-year estimates already held here (`ons_mye_uk_timeseries` in `INPUTS.json`, table MYEB1, every council by single year and sex from mid-2011) can do the job for 2011 and 2022.
- Save beside the census files of the same year.

### 5. NRS council projections, 2022-based: no browser needed

- Public Health Scotland republishes these NRS figures as open data: <https://www.opendata.nhs.scot/dataset/population-projections>, "Council Area Projections", CSV. Its page says council area, "by sex and single year of age", 2022-based, 2022 to 2047. The file is `ca_pop_proj_01102025.csv` (<https://www.opendata.nhs.scot/dataset/9e00b589-817e-45e6-b615-46c935bbace0/resource/63d8e0b9-32e2-4847-9353-177f8d931c10/download/ca_pop_proj_01102025.csv>) and its column list has year, council area, sex and one column for each year of age from `Age0` to `Age90plus`. Its robots.txt bars `/api/` but not the dataset pages or their files, so a script here may fetch it. That is a job for the next wave and has not been done.
- If you want NRS's own copy as a check: <https://www.nrscotland.gov.uk/publications/subnational-population-projections-2022-based/>, "File downloads", **2022-based subnational population projections: council area data** (ZIP, 6.35 MB), saved to `~/ukdemographics/data/raw/nrs_snpp_2022/`. This one needs a browser.
- Do not wait for the 2024-based edition, and do not mix the two.

## What is published

| Need | Publisher, title and table | Edition and date | Where | Format | Status |
|---|---|---|---|---|---|
| 2022, group by sex by age, council | NRS, Scotland's Census 2022, **UV201a**, "Ethnic group (21) by sex by age (20)" | Census day 20 March 2022 | [Census search](https://www.scotlandscensus.gov.uk/search-the-census), year 2022. Also [UK Data Service](https://statistics.ukdataservice.ac.uk/dataset/scotland-s-census-2022-uv201a-ethnic-group-21-categories-by-age-20-categories), "Local authority (CA2019)" | CSV at the UK Data Service | Confirmed in NRS's table list, with sex, for Council Area 2019. Also listed for electoral wards, not for data zones. Contents not opened |
| 2011, group by sex by age, council | NRS, Scotland's Census 2011, **DC2101SC**, "Ethnic group by sex by age" | Census day 27 March 2011, Release 3A in 2014 | Census search, year 2011. [Archived release page](https://web.archive.org/web/20241126212550/https://www.nrscotland.gov.uk/news/2014/census-2011-release-3a) | Not confirmed | Confirmed in the table list for Council Area 2011. Age bands not opened |
| 2001, group by sex by age, council | General Register Office for Scotland, Census 2001, **S201**, "Sex and age by ethnic group" (S235 has the same title) | Census day 29 April 2001 | Census search, year 2001 | Not confirmed | Both confirmed in the table list for Council Area 2003. Age bands not opened |
| Any other combination, 2022 | NRS, Scotland's Census 2022, Flexible Table Builder | Release 1, 27 November 2024; release 2, 26 March 2025 | [Tool](https://www.scotlandscensus.gov.uk/webapi/home), [guide](https://www.scotlandscensus.gov.uk/about/2022-census/flexible-table-builder-user-guide) | Several | Not confirmed for this combination. Needed only for finer ages |
| Age by sex, council | NRS, UV102a and UV102b (2022), DC1117SC (2011), "Age by sex" | As above | Census search | Not confirmed | Confirmed in the table list for council areas. Single years not confirmed |
| 2001, a modelled alternative | Sabater and Simpson, Population Estimates by Single Year of Age, Sex and Ethnic Group for Council Areas in Scotland, 1991-2001, SN 6044 | 2009 | [doi.org/10.5255/UKDA-SN-6044-1](https://doi.org/10.5255/UKDA-SN-6044-1) | Not read | Exists, confirmed. Needs registration and a UK university affiliation. Estimates, not census counts |
| Council projections by sex and age | NRS, Subnational Population Projections: 2022-based | 30 September 2025, mid-2022 to mid-2047 | [Publication page](https://www.nrscotland.gov.uk/publications/subnational-population-projections-2022-based/) | XLSX 2.08 MB, ZIP 6.35 MB | Edition and files confirmed |
| The same, as open data | Public Health Scotland, Population Projections, "Council Area Projections" (author: NRS and ONS) | 2022-based, 2022 to 2047; page updated 19 May 2026 | [Dataset page](https://www.opendata.nhs.scot/dataset/population-projections) | CSV, Open Government Licence | Confirmed by sex and single year of age. File not opened |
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

- The contents of all three tables: age bands, labels, and how S201 differs from S235.
- Which age by sex table has single years.
- The council projections file has not been fetched or opened.
