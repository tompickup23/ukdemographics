# Northern Ireland inputs for the UK population model

Sources found on 30 December 2026; files fetched, opened and checked on 31 December 2026. This note covers the 11 districts of Northern Ireland only. **Confirmed** means read in the publisher's own file, page or metadata.

## Verdict

1. **Both bases are built on the 11 current districts, with no boundary conversion**: census day 2011 (CT0156NI) and census day 2021 (DT-0035), ten years apart.
2. **Every group figure by single year of age is fitted.** NISRA publishes groups in age bands only. The fitted figures are inputs and must not be published as counts.
3. **The tables reconcile.** 2011 is exact in every cell. In 2021 NISRA's own tables differ from one another by up to 7 persons, because each is perturbed on its own.
4. **2001 by age and sex exists on the 26 older districts and not on the 11**, so the back-test has Northern Ireland ratios only. See Back-test for what that allows.
5. **District projections run to mid-2047** (PPMY01T06) and add up exactly to Northern Ireland.
6. **White cannot be split.** Northern Ireland publishes one White group, so it can join a UK total for White and for no White subgroup.
7. **Most minority groups are small.** Seven of the ten groups have fewer than 500 people in more than half of the districts.

## How to build

```
node scripts/fetch/fetch-nisra-census-2021-ethnicity.mjs
node scripts/fetch/fetch-nisra-census-2011-2001-ethnicity.mjs
node scripts/fetch/fetch-nisra-model-tables.mjs
node scripts/model/build_ni_base.mjs
npx vitest run tests/ni-base.test.mjs
```

The build writes the files `docs/model/UK_NATION_INPUT_CONTRACT.md` asks for, in `data/model/nations/northern-ireland/` (gitignored), and a committed record of every source, hash and check, `docs/model/ni-base-record.json`. It writes nothing if any check fails.

**robots.txt, read on 31 December 2026.** `build.nisra.gov.uk` names eight paths under `/en/custom/` (dataset, level, geography, variables, categories, pivotdata, viewdata, rules) and ends `Allow: /`; only `/en/custom/table.csv`, which is not among them, was requested. `data.nisra.gov.uk` allows every path and `ws-data.nisra.gov.uk` has no robots.txt (404). `datavis.nisra.gov.uk/robots.txt` answers with a web page that holds no rule. `nisra.gov.uk` disallows `*.xlsx`, so none was requested.

**Still only in a browser, both from nisra.gov.uk:**

| File | What it would add |
|---|---|
| <https://www.nisra.gov.uk/system/files/statistics/census-2001-ks06.xlsx> | 2001 ethnic group for all ages. NISRA's lookup lists it on both the 11 and the 26 districts. A cross-check only, now that no district is tested |
| <https://www.nisra.gov.uk/system/files/statistics/census-2011-usually-resident-population-by-single-year-of-age-and-sex-table.xlsx> | 2011 single years by sex. It would replace the fitted split between the sexes |

## Sources, one by one

Publisher is the Northern Ireland Statistics and Research Agency (NISRA) unless stated. "Portal" is <https://data.nisra.gov.uk/>, read through its public data service.

| Table | Exact title | Edition and date | Geography | Format | Status |
|---|---|---|---|---|---|
| DT-0035 | Ethnic Group by Age (19 Categories) by Sex | Census 2021 ready-made table | 11 districts (`LGD14`) | XLSX, CSV, CSVW, JSON from the Flexible Table Builder | **Confirmed**, held |
| C21002LGD | Single year of age and sex | Census 2021, portal, updated 24 May 2024 | 11 districts | Portal | **Confirmed**: 0 to 99 and 100 and over, female and male |
| C21005LGD | Ethnic group | Census 2021, portal, updated 8 October 2024 | 11 districts | Portal | **Confirmed**: the same 13 categories as DT-0035, all ages |
| PPMY01T06 | Mid-2022 based Population Projections | Published 12 February 2026, portal update 11 March 2026 | 11 districts and Northern Ireland | Portal | **Confirmed**: every year 2022 to 2047, single years 0 to 89 and 90 and over, females, males and all persons |
| `SNPP22_SYA_Age_Bands.xlsx` | Local Government Districts - Population by age and sex (2022-2047) | 2022-based Population Projections for Areas within Northern Ireland, 12 February 2026 | 11 districts | XLSX, 7 MB | Not held: same release as PPMY01T06 |
| PPMY02T01 | Mid-2024 based Population Projection totals | Published 28 April 2026, portal update 19 May 2026 | Northern Ireland | Portal | **Confirmed**: every year 2024 to 2074, single years 0 to 89 and 90 and over, by sex |
| MYE01T09 | Mid-year population estimates | Portal update 18 November 2026 | 11 districts and Northern Ireland | Portal | **Confirmed**: every year 2001 to 2025, single years 0 to 89 and 90 (top group), by sex |
| CT0156NI | Ethnic group by age by sex | 2011 Census commissioned table | 11 districts (LGD2014) | ODS, 78 KB | **Confirmed**, held: 12 categories, 16 bands |
| DC2101NI | Ethnic group by age by sex (administrative geographies) | 2011 Census Detailed Characteristics. NISRA dates the ethnicity release 28 June 2013 | 26 older districts (LGD1992), health trusts, education boards, NUTS 3, Northern Ireland | ZIP, 614 KB | **Confirmed**, held: same categories and bands as CT0156NI |
| KS201NILGD | Ethnic group | 2011 Census Key Statistics, portal update 7 May 2026 | 11 districts and Northern Ireland | Portal | **Confirmed**: 12 categories, all ages |
| S303 | Sex and Age by Ethnic Group (administrative geographies) | 2001 Census Standard Tables. NISRA dates the report 20 March 2003 | 26 older districts (LGD1992), Assembly Areas of 1998, NUTS 3, boards, Northern Ireland | ZIP, 130 KB | **Confirmed**, held: 12 categories, 14 bands |
| QS103NILGD | Age | 2011 Census Quick Statistics, portal update 7 May 2026 | 11 districts and Northern Ireland | Portal | **Confirmed**, held: single years 0 to 99 and 100 and over, both sexes together |
| C21002NI, C21005NI | As C21002LGD and C21005LGD | Census 2021, portal | Northern Ireland | Portal | **Confirmed**, held: used as checks |
| UK06 | Ethnic group - United Kingdom | Census-based statistics UK, 2021, portal update 4 November 2025 | UK, Great Britain, England and Wales, and each country | Portal | **Confirmed**: 5 groups by 20 age bands by sex |

Addresses. Lookups: <https://datavis.nisra.gov.uk/census/census-2011-table-lookup.html> and <https://datavis.nisra.gov.uk/census/census-2001-table-lookup.html>. Portal tables: `https://ws-data.nisra.gov.uk/public/api.restful/PxStat.Data.Cube_API.ReadDataset/<table>/JSON-stat/2.0/en`. Category lists for Census 2021: <https://build.nisra.gov.uk/en/metadata/variable?d=PEOPLE&v=ETHNIC_GROUP_INTERMEDIATE>, and the same address with `AGE_BAND_5YR`, `AGE_SYOA`, `LGD14`, `LGD93` or `UR_SEX`.

**No single year table by ethnic group was found** in NISRA's Census 2021 table lookup, nor one for all ages in the 2011 lookup.

**2001 on the 11 districts.** The 2001 lookup lists no ethnic group by age by sex table on the 11 districts. Two Northern Ireland only versions, EXT20040524 (five year age groups) and EXT20061114, are sent on request by NISRA and not published for download.

## What the files hold

**DT-0035 (2021).** 5,434 counts, none blank or suppressed: 11 districts, 13 categories, 19 bands (0-4 to 85-89, then 90+), 2 sexes. No total rows. 1,112 cells are nought. Categories in order: White; Irish Traveller; Roma; Indian; Chinese; Filipino; Pakistani; Arab; Other Asian; Black African; Black Other; Mixed; Other ethnicities.

**CT0156NI and DC2101NI (2011).** The same layout. Categories: White; Irish Traveller; Chinese; Indian; Pakistani; Bangladeshi; Other Asian; Black: Caribbean, African, Other; Mixed; Other. Bands: 0-4, 5-7, 8-9, 10-11, 12-15, 16-17, 18-19, 20-24, 25-29, 30-34, 35-39, 40-44, 45-54, 55-64, 65-74, 75 and over. **They do not add up to five year bands** (12-15 crosses 15, and from 45 they are ten years wide), so 2011 to 2021 ratios cannot be taken band to band without a split.

**S303 (2001).** Categories: White; Irish Traveller; Mixed; Indian; Pakistani; Bangladeshi; Other Asian; Black Caribbean; Black African; Other Black; Chinese; Other ethnic group. Bands: 0-4, 5-9, 10-14, 15, 16-17, 18-19, 20-24, 25-34, 35-44, 45-59, 60-64, 65-74, 75-84, 85 and over. A dash is read as nought.

**Checks, all repeated by the build**

| Check | Cells | Result |
|---|---|---|
| DT-0035 against C21002LGD, by district, sex and band | 418 | largest gap 7 persons |
| DT-0035 against C21005LGD, by district and group | 143 | 38 equal, largest gap 6 |
| C21005LGD districts against C21005NI, by group | 13 | 7 equal, largest gap 3 |
| C21002LGD districts against C21002NI, by sex and band | 38 | largest gap 5 |
| CT0156NI against QS103NILGD, by district and band | 176 | all equal |
| CT0156NI against KS201NILGD, by district and group | 132 | all equal |
| CT0156NI districts against DC2101NI, by group, sex and band | 384 | all equal |
| S303 parts against its own totals, Northern Ireland sheet | every row and column | all equal |
| PPMY01T06 districts against Northern Ireland, by sex, age and year | 4,732 | all equal |

For 2021 the build refuses a gap above 10 persons. That limit was set after seeing that the largest was 7.

## Disclosure control

**2021.** NISRA's help page for its table builder (<https://www.nisra.gov.uk/ftb-help>) lists record swapping, cell key perturbation, and checks against sparse tables. Perturbation is why 2021 tables do not add up to one another.

**2011.** The metadata sheet in CT0156NI names record swapping as the main method applied. The tables add up exactly.

**2001.** The metadata in S303 says small counts in all tables issued for Northern Ireland are adjusted and that records were swapped. The smallest count printed on the Northern Ireland sheet is 3.

**What it means for the model.** Most minority cells by district, sex and band are small, so a ratio of two of them is mostly noise. Take minority ratios for Northern Ireland as a whole, or shrink them hard towards it.

| Group in 2021 (DT-0035) | Districts under 500 people | Districts under 1,000 |
|---|---|---|
| White | 0 | 0 |
| Irish Traveller | 9 | 11 |
| Indian | 6 | 8 |
| Chinese | 6 | 10 |
| Pakistani | 11 | 11 |
| Other Asian, Bangladeshi and Filipino | 5 | 8 |
| Black African | 8 | 9 |
| Other Black and Black Caribbean | 8 | 10 |
| Mixed | 1 | 5 |
| Other, Arab and Roma | 7 | 10 |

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

**Where UK06 puts them.** UK06 gives five groups for each country; its Scottish figures are interpolated. For Northern Ireland its White count is 1,837,584 and C21005LGD's White is 1,837,575, so Irish Traveller and Roma are outside White. Its Other count is 7,705, against 7,706 for Irish Traveller, Roma and Other ethnicities together. Its Asian count is 32,477, against 32,484 for the five Asian categories with Arab, and 30,667 without. So Arab appears to be counted as Asian there. This is worked out from the counts; no NISRA statement of it was found. The model counts Arab in Other for England and Wales. **So UK06 cannot check the model's UK groups until these three are moved.**

The model follows `scripts/model/lib/group-schemes.mjs`: Irish Traveller counts towards White for the UK, Arab towards Other. Roma counts towards White where it is separate, but in the ten groups it sits in Other, because 2001 and 2011 had no Roma category. That puts 1,529 people (C21005NI) in Other who would be in White in England and Wales.

NISRA also has a three way variable, `RACIAL_EQUALITY_TEO`, that divides White by national identity and religion. It is not ethnic group and must not be used as White British.

## From bands to single years

Method: iterative proportional fitting, `ipfCell()` in `scripts/model/lib/rm032-fallback.mjs`, already used for councils ONS suppresses. It meets each group's bands and everyone's single years together. Code: `scripts/model/lib/ni-base.mjs`.

* **2021.** DT-0035's bands are first scaled to C21002LGD in each district, sex and band (7 persons at most), then fitted to its single years. So the groups add up to the published totals, and a group's own band differs slightly from DT-0035.
* **2011.** CT0156NI's bands are kept exactly. QS103NILGD has both sexes together, so it is first split between the sexes, using CT0156NI's totals and the shape of NISRA's mid-2011 estimates (MYE01T09). The 2011 single years are therefore fitted twice.
* **2001, Northern Ireland only.** S303's bands are kept exactly, with the shape of the mid-2001 estimate inside each.
* **Shape inside a band.** White starts from everyone's single years in the district. Each other group starts from a straight line through its own bands for Northern Ireland. From age 75 all start from everyone's. **This choice has not been tested against real single year counts**, since none were found for Northern Ireland by group.

90 means 90 and over throughout. Figures stay on census day.

## Control totals

`council_projections.json` holds PPMY01T06 as published, mid-2022 to mid-2047. No NISRA district projection after that was found. The runner extends and scales it, as the contract sets out.

NISRA's district set is 2022-based and ONS's national projection is 2024-based, so they differ. Compared, not forced to agree:

| Mid-year | NISRA 2022-based, Northern Ireland | ONS 2024-based, Northern Ireland | ONS minus NISRA | Per cent |
|---|---|---|---|---|
| 2024 | 1,927,057 | 1,927,855 | 798 | 0.04 |
| 2025 | 1,933,375 | 1,931,301 | -2,074 | -0.11 |
| 2031 | 1,949,857 | 1,940,634 | -9,223 | -0.47 |
| 2041 | 1,942,528 | 1,927,624 | -14,904 | -0.77 |
| 2047 | 1,931,941 | 1,914,584 | -17,357 | -0.90 |

Sources: NISRA, Mid-2022 based Population Projections, table PPMY01T06, 12 February 2026; ONS, National population projections: 2024-based, principal projection, 28 April 2026. NISRA's mid-2025 estimate is 1,928,446 (MYE01T09), 4,929 below its own 2022-based projection.

## Northern Ireland as one area

Decided on 31 December 2026 by the manager session on the owner's delegation: rule 5 stays as written, so there is **no projection for any district**. The district files are held as inputs and are not used for a published projection. Northern Ireland is to be projected as one area, under `NI_NATIONAL_PROPOSAL.md` (on `claude/uk-model`; a proposal until marked approved).

`national/` holds one area for each census, in the shape of the contract's census files:

| File | Made from | Persons | Against NISRA's own Northern Ireland row |
|---|---|---|---|
| `census_2001.json` | S303, Northern Ireland sheet | 1,685,260 | equal |
| `census_2011.json` | the 11 district bases added up | 1,810,863 | equal, with no scaling |
| `census_2021.json` | the 11 district bases added up, then scaled to C21002NI by sex and band and fitted to its single years | 1,903,175 | equal after scaling of 5 persons at most in a band |

The 2021 districts add up to 1,903,166, which is 9 fewer than C21002NI, because NISRA perturbs the two tables separately. Scaling moves no group's share by as much as 0.00001 of a percentage point.

The runner adds up the district files itself and its `--check` accepts only 2001 as one area, so it does not read `national/` yet. The files that `NI_NATIONAL_PROPOSAL.md` names by sha256 are unchanged.

## Back-test

Census days were 29 April 2001, 27 March 2011 and 21 March 2021, so both gaps are close to ten years.

**What a district back-test can use.** Ratios for 2001 to 2011 for Northern Ireland as a whole, applied to each district's own 2011 base, and compared with the district's 2021 census in the ten groups.

**What it cannot use.** A district's own 2001 to 2011 change by age and sex. NISRA publishes 2001 on the 26 older districts only, and no conversion to the 11 is made here because the older districts do not nest in them. So:

* it tests national ratios on districts, which is not the model the forecast would use if that takes each district's own ratios;
* it does not meet rule 5 of `UK_BACKTEST_CRITERIA.md` as written, which asks for 2001 and 2011 by ethnic group, age and sex for today's councils;
* test 4 on districts would also need each district's 2001 totals by group (KS06, above). It no longer applies.

A test wholly on the 26 older districts would need 2021 on those districts, which NISRA offers only through its table builder and only as an approximation. It is not built.

## Not confirmed

* How written answers were coded into the categories in each census.
* How NISRA assigned people to the 11 districts in CT0156NI. Its totals equal KS201NILGD and QS103NILGD exactly.
* Whether the older districts' sheets in S303 and DC2101NI add up to Northern Ireland. They are held and not used.
* The variant name of PPMY01T06. NISRA publishes one set and the table names no variant.
