# Northern Ireland inputs for the UK population model

Read on 30 December 2026. This note covers the 11 districts of Northern Ireland only. No data file was downloaded for it, so nothing here is a figure to publish. Each source is marked **confirmed** (read in the publisher's own page, table or metadata) or **not confirmed** (what is missing is stated).

## Verdict

1. **The inputs exist on the 11 current districts for 2011 and for 2021.** Census 2021 has dataset DT-0035 and the 2011 Census has commissioned table CT0156NI. Both are ethnic group by age by sex on Local Government District 2014. A ten year Hamilton-Perry run (census of 27 March 2011 to census of 21 March 2021) can be built with no boundary conversion.
2. **2001 exists only on the 26 older districts**, in standard table S303. The 26 do not nest exactly in the 11 (reasoning below). The back-test needs 2001 to 2011 ratios, so take them for Northern Ireland as a whole, or on the 26 districts, where 2001 (S303), 2011 (DC2101NI) and an approximated 2021 all exist.
3. **District control totals are available by single year of age and sex to mid-2047**, NISRA's 2022-based projections, in data portal table PPMY01T06 (0 to 89 and 90 and over). After 2047 only a Northern Ireland total exists.
4. **White cannot be split.** Northern Ireland publishes one White group. It cannot give White British, White Irish or Other White, so Northern Ireland can join a UK total for White combined and for no White subgroup.
5. **Irish Traveller sits outside White in Northern Ireland's own grouping and inside White in England and Wales.** Any UK group has to settle this first.
6. **Not yet known: whether the DT-0035 totals are consistent, and the exact categories inside the 2011 and 2001 files.** Those need the files on the list below.

## What Tom needs to download

The first five are enough to build and test. Save each file as published, with its own name.

| No. | File | Where | Save to | Why a browser |
|---|---|---|---|---|
| 1 | DT-0035 as CSV | <https://build.nisra.gov.uk/en/standard/DT-0035>, then Download, then CSV | `data/raw/nisra_census_2021/` | See the note on DT-0035 below |
| 2 | `SNPP22_SYA_Age_Bands.xlsx` (7 MB) | <https://www.nisra.gov.uk/publications/2022-based-population-projections-areas-within-northern-ireland>, "Local Government Districts - Population by age and sex (2022-2047)" | `data/raw/nisra_snpp_2022/` | robots.txt disallows `/*.xlsx` for all agents |
| 3 | `census-2011-commissioned-table-ct0156ni.ods` (78 KB) | <https://datavis.nisra.gov.uk/census/2011/census-2011-commissioned-table-ct0156ni.ods> | `data/raw/nisra_census_2011/` | Outside the two downloads this task allowed |
| 4 | `census-2011-dc2101ni-administrative-geographies.zip` (614 KB) | <https://datavis.nisra.gov.uk/census/2011/census-2011-dc2101ni-administrative-geographies.zip> | `data/raw/nisra_census_2011/` | As above |
| 5 | `census-2001-s303-administrative-geographies.zip` (130 KB) | <https://datavis.nisra.gov.uk/census/2001/census-2001-s303-administrative-geographies.zip> | `data/raw/nisra_census_2001/` | As above |

Two custom tables would help and can only be made in a browser, because robots.txt disallows the table builder's own steps:

- Northern Ireland, `ETHNIC_GROUP_INTERMEDIATE` by `AGE_SYOA` by `UR_SEX`. This would give the shape within each five year band. **Not confirmed** that the builder's disclosure checks will return it. Try it by `LGD14` as well.
- `LGD93` (the 26 older districts) by `ETHNIC_GROUP_INTERMEDIATE` by `AGE_BAND_5YR` by `UR_SEX`, for a back-test wholly on the older districts.

**Note on DT-0035.** Its only CSV link is `https://build.nisra.gov.uk/en/custom/table.csv?d=PEOPLE&v=LGD14&v=ETHNIC_GROUP_INTERMEDIATE&v=AGE_BAND_5YR&v=UR_SEX`. The robots.txt of build.nisra.gov.uk names eight paths under `/en/custom/` for all agents (dataset, level, geography, variables, categories, pivotdata, viewdata, rules) and ends `Allow: /`. It does not name `table.csv`, so read literally that path is allowed. The brief for this task said `/en/custom` paths were disallowed, so the file was left alone and the point is one to decide.

**Note on file 2.** The same release is in the NISRA data portal as PPMY01T06, whose host sets no bar to automated reading. A fetch script like `scripts/fetch/fetch-nisra-pc2024-estimates.mjs` could take it, which would make the browser download a cross-check and not a need.

## Sources, one by one

Publisher is the Northern Ireland Statistics and Research Agency (NISRA) unless stated. All were read on 30 December 2026. "Portal" is <https://data.nisra.gov.uk/>, read through its metadata service; only descriptions were read, never the counts.

| Table | Exact title | Edition and date | Geography | Format | Status |
|---|---|---|---|---|---|
| DT-0035 | Ethnic Group by Age (19 Categories) by Sex | Census 2021 ready-made table | 11 districts (`LGD14`) | XLSX, CSV, CSVW, JSON from the Flexible Table Builder | Categories, bands and coverage **confirmed**. Totals **not confirmed** |
| C21002LGD | Single year of age and sex | Census 2021, portal, updated 24 May 2024 | 11 districts | Portal | **Confirmed**: 0 to 99 and 100 and over, female and male |
| C21005LGD | Ethnic group | Census 2021, portal, updated 8 October 2024 | 11 districts | Portal | **Confirmed**: the same 13 categories as DT-0035, all ages |
| PPMY01T06 | Mid-2022 based Population Projections | Published 12 February 2026, portal update 11 March 2026 | 11 districts and Northern Ireland | Portal | **Confirmed**: every year 2022 to 2047, single years 0 to 89 and 90 and over, females, males and all persons |
| `SNPP22_SYA_Age_Bands.xlsx` | Local Government Districts - Population by age and sex (2022-2047) | 2022-based Population Projections for Areas within Northern Ireland, 12 February 2026 | 11 districts | XLSX, 7 MB | Exists. Contents **not confirmed**: file not opened |
| PPMY02T01 | Mid-2024 based Population Projection totals | Published 28 April 2026, portal update 19 May 2026 | Northern Ireland | Portal | **Confirmed**: every year 2024 to 2074, single years 0 to 89 and 90 and over, by sex |
| MYE01T09 | Mid-year population estimates | Portal update 18 November 2026 | 11 districts and Northern Ireland | Portal | **Confirmed**: every year 2001 to 2025, single years 0 to 89 and 90 (top group), by sex |
| CT0156NI | Ethnic group by age by sex | 2011 Census commissioned table | 11 districts (LGD2014) | ODS, 78 KB | Existence, district coverage and population ("All usual residents") **confirmed** in NISRA's 2011 Census table lookup. Categories and bands **not confirmed** |
| DC2101NI | Ethnic group by age by sex (administrative geographies) | 2011 Census Detailed Characteristics. NISRA dates the ethnicity release 28 June 2013 | 26 older districts (LGD1992), health trusts, education boards, NUTS 3, Northern Ireland | ZIP, 614 KB | Existence and coverage **confirmed** in the lookup. Categories and bands **not confirmed** |
| KS201NILGD | Ethnic group | 2011 Census Key Statistics, portal update 7 May 2026 | 11 districts and Northern Ireland | Portal | **Confirmed**: 12 categories, all ages |
| S303 | Sex and Age by Ethnic Group (administrative geographies) | 2001 Census Standard Tables. NISRA dates the report 20 March 2003 | 26 older districts (LGD1992), Assembly Areas of 1998, NUTS 3, boards, Northern Ireland | ZIP, 130 KB | Existence and coverage **confirmed** in NISRA's 2001 Census table lookup. Categories and bands **not confirmed** |
| UK06 | Ethnic group - United Kingdom | Census-based statistics UK, 2021, portal update 4 November 2025 | UK, Great Britain, England and Wales, and each country | Portal | **Confirmed**: 5 groups by 20 age bands by sex |

Addresses. Lookups: <https://datavis.nisra.gov.uk/census/census-2011-table-lookup.html> and <https://datavis.nisra.gov.uk/census/census-2001-table-lookup.html>. Portal tables: `https://ws-data.nisra.gov.uk/public/api.restful/PxStat.Data.Cube_API.ReadDataset/<table>/JSON-stat/2.0/en`. Category lists for Census 2021: <https://build.nisra.gov.uk/en/metadata/variable?d=PEOPLE&v=ETHNIC_GROUP_INTERMEDIATE>, and the same address with `AGE_BAND_5YR`, `AGE_SYOA`, `LGD14`, `LGD93` or `UR_SEX`.

The 2001 lookup lists no ethnic group by age by sex table on the 11 districts. Two Northern Ireland only versions, EXT20040524 (five year age groups) and EXT20061114, are sent on request by NISRA and not published for download.

## DT-0035 in detail

**Ethnic categories (13), in the publisher's order:** White; Irish Traveller; Roma; Indian; Chinese; Filipino; Pakistani; Arab; Other Asian; Black African; Black Other; Mixed; Other ethnicities. NISRA's rule for the list is every tick-box on the form "plus any ethnic group with more counts than the lowest frequency tick-box count".

**Age bands (19):** five year bands from 0-4 to 85-89, then 90+. **Sex:** Female, Male. There is no "all ages", "all persons" or "all groups" row.

**Coverage:** all 11 districts. The page gives the table as 5,434 counts, and 11 districts x 13 groups x 19 bands x 2 sexes is 5,434, so no district or group is missing.

**Totals:** not checked, because the file is not held. When it is, compare for each district (a) the sum over groups, by sex and band, with C21002LGD, and (b) the sum over age and sex, by group, with C21005LGD. Expect small differences and record their size, for the reason in the next section. A difference larger than perturbation can explain means a wrong file.

## Disclosure control

**Census 2021, confirmed.** NISRA's Flexible Table Builder help page lists three methods: record swapping, "to protect persons and household with unique or unusual characteristics"; cell key perturbation, "to protect against disclosure by differencing"; and disclosure checks, "to protect against sparse tables that allow identification". It adds that for a custom table "in some instances to prevent individuals being identified, limited or no results will be returned". Perturbed cells do not have to add up to a separately published total.

**2011 and 2001, not confirmed.** No NISRA statement was found that could be read here. The Census 2021 method paper is a PDF, which robots.txt on nisra.gov.uk disallows.

**What it means for the model.** Most minority cells by district, sex and five year band will be small, so a ratio of two such cells is mostly noise. Ratios for minority groups should be taken for Northern Ireland as a whole, or shrunk hard towards it, and never from a single district.

## Do the 26 older districts nest in the 11?

**No, not exactly. Confirmed by two NISRA statements taken together.** NISRA says Small Areas "nest within the 890 Super Output Areas and the 582 former Electoral Wards", and wards are parts of the 26 older districts. It also says Small Areas "do not nest within the 11 Local Government Districts (LGD2014)". If every older district lay inside one new district, every Small Area would too. So at least one older district is split. Which ones, and by how much, is **not confirmed**: NISRA's `11DC_Lookup.xls` and `11DC_Guidance.pdf` hold the answer and robots.txt disallows both file types.

Going the other way, Census 2021 can be tabulated on the 26 older districts (`LGD93`), but NISRA says that geography "has been approximated by aggregating the Census 2021 Data Zones".
