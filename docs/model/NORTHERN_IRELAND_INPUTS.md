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
