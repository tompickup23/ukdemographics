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

These five, with the portal tables named below, are enough to build and test. Save each file as published, with its own name.

| No. | File | Where | Save to | Why a browser |
|---|---|---|---|---|
| 1 | DT-0035 as CSV | <https://build.nisra.gov.uk/en/standard/DT-0035>, then Download, then CSV | `data/raw/nisra_census_2021/` | See the note on DT-0035 below |
| 2 | `SNPP22_SYA_Age_Bands.xlsx` (7 MB) | <https://www.nisra.gov.uk/publications/2022-based-population-projections-areas-within-northern-ireland>, "Local Government Districts - Population by age and sex (2022-2047)" | `data/raw/nisra_snpp_2022/` | robots.txt disallows `/*.xlsx` for all agents |
| 3 | `census-2011-commissioned-table-ct0156ni.ods` (78 KB) | <https://datavis.nisra.gov.uk/census/2011/census-2011-commissioned-table-ct0156ni.ods> | `data/raw/nisra_census_2011/` | Not among the two downloads this task allowed. The host publishes no robots.txt rules, so a script could fetch it |
| 4 | `census-2011-dc2101ni-administrative-geographies.zip` (614 KB) | <https://datavis.nisra.gov.uk/census/2011/census-2011-dc2101ni-administrative-geographies.zip> | `data/raw/nisra_census_2011/` | As above |
| 5 | `census-2001-s303-administrative-geographies.zip` (130 KB) | <https://datavis.nisra.gov.uk/census/2001/census-2001-s303-administrative-geographies.zip> | `data/raw/nisra_census_2001/` | As above |

Two custom tables would help and can only be made in a browser, because robots.txt disallows the table builder's own steps:

- Northern Ireland, `ETHNIC_GROUP_INTERMEDIATE` by `AGE_SYOA` by `UR_SEX`. This would give the shape within each five year band. **Not confirmed** that the builder's disclosure checks will return it. Try it by `LGD14` as well.
- `LGD93` (the 26 older districts) by `ETHNIC_GROUP_INTERMEDIATE` by `AGE_BAND_5YR` by `UR_SEX`, for a back-test wholly on the older districts.

**Note on DT-0035.** Its only CSV link is `https://build.nisra.gov.uk/en/custom/table.csv?d=PEOPLE&v=LGD14&v=ETHNIC_GROUP_INTERMEDIATE&v=AGE_BAND_5YR&v=UR_SEX`. The robots.txt of build.nisra.gov.uk names eight paths under `/en/custom/` for all agents (dataset, level, geography, variables, categories, pivotdata, viewdata, rules) and ends `Allow: /`. It does not name `table.csv`, so read literally that path is allowed. The brief for this task said `/en/custom` paths were disallowed, so the file was left alone and the point is one to decide. The ready-made page itself redirects to `/en/custom/data`, which robots.txt does not name either; it was opened once to read the table description.

**Note on file 2.** The same release is in the NISRA data portal as PPMY01T06, whose host sets no bar to automated reading. A fetch script like `scripts/fetch/fetch-nisra-pc2024-estimates.mjs` could take it, which would make the browser download a cross-check and not a need.

## Sources, one by one

Publisher is the Northern Ireland Statistics and Research Agency (NISRA) unless stated. All were read on 30 December 2026. "Portal" is <https://data.nisra.gov.uk/>, read through its metadata service; only descriptions were read, not the counts.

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

**2011 by single year.** The 2011 lookup also lists "Usually resident population by single year of age and sex" on both the 11 and the 26 districts, for everyone and not by ethnic group. It is an XLSX file on nisra.gov.uk, so Tom would need to download it: <https://www.nisra.gov.uk/system/files/statistics/census-2011-usually-resident-population-by-single-year-of-age-and-sex-table.xlsx>. It is the 2011 partner of C21002LGD. Contents **not confirmed**.

**No single year table by ethnic group was found** in NISRA's Census 2021 table lookup, nor one for all ages in the 2011 lookup.

**2001 on the 11 districts.** The 2001 lookup lists no ethnic group by age by sex table on the 11 districts. It does list KS06 Ethnic Group, all ages, on both the 11 and the 26, which would check district totals in a back-test. Two Northern Ireland only versions, EXT20040524 (five year age groups) and EXT20061114, are sent on request by NISRA and not published for download.

## DT-0035 in detail

**Ethnic categories (13), in the publisher's order:** White; Irish Traveller; Roma; Indian; Chinese; Filipino; Pakistani; Arab; Other Asian; Black African; Black Other; Mixed; Other ethnicities. NISRA's rule for the list is every group with a tick-box on the form, and any other group with a larger count than the smallest tick-box.

**Age bands (19):** five year bands from 0-4 to 85-89, then 90+. **Sex:** Female, Male. There is no "all ages", "all persons" or "all groups" row.

**Coverage:** all 11 districts. The page gives the table as 5,434 counts, and 11 districts x 13 groups x 19 bands x 2 sexes is 5,434, so no district or group is missing.

**Totals:** not checked, because the file is not held. When it is, compare for each district (a) the sum over groups, by sex and band, with C21002LGD, and (b) the sum over age and sex, by group, with C21005LGD. Expect small differences and record their size, for the reason in the next section. A difference larger than perturbation can explain means a wrong file.

## Disclosure control

**Census 2021, confirmed.** NISRA's Flexible Table Builder help page (<https://www.nisra.gov.uk/ftb-help>) lists three methods: record swapping for people and households with unusual characteristics; cell key perturbation, which stops one table being subtracted from another to find a person; and disclosure checks against sparse tables. It warns that a custom table may come back with some results missing or none. Perturbed cells do not have to add up to a separately published total.

**2011 and 2001, not confirmed.** No NISRA statement was found that could be read here. The Census 2021 method paper is a PDF, which robots.txt on nisra.gov.uk disallows.

**What it means for the model.** Most minority cells by district, sex and five year band will be small, so a ratio of two such cells is mostly noise. Ratios for minority groups should be taken for Northern Ireland as a whole, or shrunk hard towards it, and never from a single district.

## Do the 26 older districts nest in the 11?

**No, not exactly. Confirmed by two NISRA statements taken together.** NISRA's Small Areas page (<https://www.nisra.gov.uk/support/output-geography-census-2011/small-areas>) says the 2011 Small Areas nest within the 582 former electoral wards, and wards are parts of the 26 older districts. The same page says Small Areas do not nest within the 11 districts. If every older district lay inside one new district, every Small Area would too. So at least one older district is split. Which ones, and by how much, is **not confirmed**: NISRA's `11DC_Lookup.xls` and `11DC_Guidance.pdf` hold the answer and robots.txt disallows both file types.

Going the other way, Census 2021 can be tabulated on the 26 older districts (`LGD93`), but NISRA says it is an approximation, made by adding up Census 2021 Data Zones.

## How the categories compare with Great Britain and with 2011

The 2021 list is DT-0035. The 2011 list is KS201NILGD. The England and Wales codes are the model's own (`scripts/model/run_hp_single_year.mjs`). **The matching below is read from the labels. NISRA's rules for coding written answers were not found, so it is a proposal and not confirmed.**

| Northern Ireland 2021 | Northern Ireland 2011 | England and Wales codes | Point to settle |
|---|---|---|---|
| White | White | WBI + WIR + WHO | One group. Only the sum can be compared |
| Irish Traveller | Irish Traveller | WGT | The England and Wales box is wider: "Gypsy or Irish Traveller" |
| Roma | none | WRO | No 2011 category, so no 2011 to 2021 ratio |
| Indian | Indian | IND | Same label |
| Chinese | Chinese | CHI | Same label |
| Pakistani | Pakistani | PAK | Same label |
| Filipino | none | part of OAS | No 2011 category |
| Other Asian | Bangladeshi, Other Asian | BAN + rest of OAS | No Bangladeshi category in 2021 |
| Black African | Black African | BAF | Same label |
| Black Other | Black Caribbean, Black other | BCA + OBL | No Black Caribbean category in 2021 |
| Mixed | Mixed | MWA + MWF + MWC + MOM | One group |
| Arab | none | ARB | No 2011 category |
| Other ethnicities | Other | OOT | Residual, so its content changed between the two lists |

**Ten groups can be formed in both years:** White; Irish Traveller; Indian; Chinese; Pakistani; other Asian (2011 Bangladeshi and Other Asian, 2021 Filipino and Other Asian); Black African; other Black (2011 Black Caribbean and Black other, 2021 Black Other); Mixed; and other (2011 Other, 2021 Roma, Arab and Other ethnicities). The last one is the weakest, because where a Roma or Arab answer was coded in 2011 is not known.

**White.** ONS places both "Gypsy or Irish Traveller" and Roma inside White in England and Wales. NISRA's five group table TS015 says "'Other' includes 'Irish Traveller'". It does not say where Roma goes. ONS's Census 2021 dictionary (<https://www.ons.gov.uk/census/census2021dictionary/variablesbytopic/ethnicgroupnationalidentitylanguageandreligionvariablescensus2021/ethnicgroup>) rates the variable broadly comparable across the UK, and warns that the England and Wales version covers some different groups and so may not compare directly with Scotland or Northern Ireland.

NISRA also has a three way variable, `RACIAL_EQUALITY_TEO`, that divides White by national identity and religion. It is not ethnic group and must not be used as White British.

**UK check.** UK06 gives five groups by age and sex for the UK and each country. Its description does not say which group holds Irish Traveller and Roma for Northern Ireland. Compare its Northern Ireland White count with C21005LGD to find out. Its Scottish figures are interpolated, and NISRA says the UK and Great Britain totals are not accredited official statistics.

## From five year bands to single years

**The ratios need no split.** Over ten years a five year band moves exactly two bands, so 2011 to 2021 ratios can be taken band to band. This holds only if the CT0156NI bands add up to five year bands, which is not confirmed.

**The split is needed** to hold the result to the single year control totals and to match the other nations. It needs, for each district and sex:

1. DT-0035: each group's five year band total.
2. C21002LGD: everyone by single year on census day, 0 to 100 and over. For the 2011 base, the 2011 single year table named above.
3. A starting shape inside each band for each group. Best is the custom Northern Ireland table of ethnic group by single year of age, if the builder returns it. Failing that, a smooth curve through the bands. The all-person shape is mostly White's and should be the last choice for other groups.
4. Fitting so that groups add to (2) in each single year and to (1) in each band. The two will not agree exactly, because each table is perturbed, so scale (1) to (2) first and record the change.
5. MYE01T09 to move census day (21 March 2021) to mid-2021. The repo already holds the same estimates for the 11 districts, by single year of age and sex from mid-2011, in `src/data/live/age-pyramids-uk.json` (from ONS).

The top group differs: DT-0035 and the projections stop at 90 and over, C21002LGD runs to 100 and over. Use 90 and over throughout. Single year figures by group made this way are modelled. They are inputs and should not be published as counts.

## Control totals to 2061

- **2022 to 2047:** PPMY01T06, by district, sex and single year.
- **Newer national total:** PPMY02T01 is 2024-based and runs to 2074. NISRA says the district projections are constrained to the national ones, which for this set should mean the 2022-based ones. So scale the districts, by sex and age, to the 2024-based total if the other nations use it.
- **2048 to 2061:** no district projection exists. For England and Wales the model extends growth ratios in a straight line from their 2043 to 2047 change, which is the site's own assumption (`scripts/model/build_control_totals.mjs`). PPMY01T06 has those years, so the same rule can be used here, and must be stated as an assumption.

## Back-test

Census days were 29 April 2001, 27 March 2011 and 21 March 2021 (NISRA pages), so both gaps are close to ten years.

1. **Main test, 11 districts.** Take 2001 to 2011 ratios for Northern Ireland as a whole from S303 and DC2101NI. Apply them to the 2011 base in CT0156NI. Compare with DT-0035 for 2021, in the ten groups.
2. **Second test, 26 older districts.** S303 to DC2101NI by district, projected to 2021 and compared with the custom `LGD93` table. Its boundaries are approximate, so read it as support for the first.

Hold the projected totals to the actual 2021 population and it is a best case, as for England and Wales. If minority groups fail by district and pass for Northern Ireland, publish one projection for Northern Ireland and none for districts.

## Checks to run when the files arrive

1. Record bytes and sha256 before opening. Keep the publisher's file name.
2. DT-0035: 5,434 rows, 11 district codes N09000001 to N09000011, 13 groups, 19 bands, 2 sexes, no blanks. Then the two total checks above.
3. CT0156NI: list its categories and bands exactly. Sum over age and sex and compare with KS201NILGD.
4. DC2101NI: compare its Northern Ireland row with the sum of the 11 districts in CT0156NI. NISRA does not say how CT0156NI was assigned to districts, so any gap matters.
5. S303: list its categories, and whether it has the same ones as 2011.
6. `SNPP22_SYA_Age_Bands.xlsx`: compare every cell with PPMY01T06.

## Proposed `INPUTS.json` entries (text only, nothing added)

`sha256` and `bytes` come from the file when it is adopted. The entries for DC2101NI and S303 follow the CT0156NI one.

```json
[
  {
    "id": "nisra_census2021_dt0035",
    "path": "data/raw/nisra_census_2021/DT-0035.csv",
    "store": "ukd",
    "storePath": "raw/nisra_census_2021/DT-0035.csv",
    "sha256": null,
    "bytes": null,
    "role": "raw",
    "models": [],
    "publisher": "Northern Ireland Statistics and Research Agency",
    "title": "Census 2021 ready-made table DT-0035: Ethnic Group by Age (19 Categories) by Sex, Local Government District 2014",
    "sourceUrl": "https://build.nisra.gov.uk/en/standard/DT-0035",
    "note": "13 ethnic groups, 5,434 counts. White is one group. Cell key perturbation applies."
  },
  {
    "id": "nisra_snpp_2022_districts",
    "path": "data/raw/nisra_snpp_2022/SNPP22_SYA_Age_Bands.xlsx",
    "store": "ukd",
    "storePath": "raw/nisra_snpp_2022/SNPP22_SYA_Age_Bands.xlsx",
    "sha256": null,
    "bytes": null,
    "role": "raw",
    "models": [],
    "publisher": "Northern Ireland Statistics and Research Agency",
    "title": "2022-based Population Projections for Areas within Northern Ireland: Local Government Districts - Population by age and sex (2022-2047), published 12 February 2026",
    "sourceUrl": "https://www.nisra.gov.uk/system/files/statistics/2026-02/SNPP22_SYA_Age_Bands.xlsx",
    "note": "The same release is portal table PPMY01T06. robots.txt on nisra.gov.uk disallows *.xlsx."
  },
  {
    "id": "nisra_census2011_ct0156ni",
    "path": "data/raw/nisra_census_2011/census-2011-commissioned-table-ct0156ni.ods",
    "store": "ukd",
    "storePath": "raw/nisra_census_2011/census-2011-commissioned-table-ct0156ni.ods",
    "sha256": null,
    "bytes": null,
    "role": "raw",
    "models": [],
    "publisher": "Northern Ireland Statistics and Research Agency",
    "title": "2011 Census commissioned table CT0156NI: Ethnic group by age by sex, Local Government District 2014",
    "sourceUrl": "https://datavis.nisra.gov.uk/census/2011/census-2011-commissioned-table-ct0156ni.ods",
    "note": "2011 base on the 11 current districts. Categories and bands to be recorded on adoption."
  }
]
```
