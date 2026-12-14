/**
 * The published sources of the v8.1 control totals and bases, as the v8.1 methodology
 * page prints them. Each `id` is the id the control totals file gives the source
 * (`meta.sources[].id` in data/model/control_totals_v81.json, written by
 * scripts/model/build_control_totals.mjs); `file` is the file that build reads.
 *
 * Titles are the publisher's page titles, read from the raw HTML of each URL on
 * 14 December 2026, not the spreadsheet cover titles the control totals file holds
 * (for example "Mid-Year Population Estimates, England and Wales, June 2025" is the
 * cover of mye25tablesew.xlsx; the dataset page calls the dataset "Estimates of the
 * population for England and Wales"). tests/model-evidence.test.ts holds the ids to the
 * control totals file's own when the candidate is present.
 */
export interface ModelSource {
  id: string;
  publisher: string;
  title: string;
  edition: string;
  table: string;
  released: string;
  /** The file name on the publisher's page. */
  file: string;
  /** The name the held copy has, where it differs (data/model/INPUTS.json). */
  heldAs?: string;
  url: string;
  /** What the run takes from it. */
  use: string;
  /** What was read on the publisher's page, and when. */
  checked: string;
}

export const CONTROL_TOTAL_SOURCES: ModelSource[] = [
  {
    id: "ons_mye_2025",
    publisher: "ONS",
    title: "Estimates of the population for England and Wales",
    edition: "Mid-2025: 2023 local authority boundaries",
    table: "MYE2, males and females, mid-2025",
    released: "29 July 2026",
    file: "mye25tablesew.xlsx",
    url: "https://www.ons.gov.uk/peoplepopulationandcommunity/populationandmigration/populationestimates/datasets/estimatesofthepopulationforenglandandwales",
    use: "the mid-2025 population of every council in England and Wales by sex and single year of age",
    checked: "Title, edition, release date and file name read on the dataset page, 14 December 2026",
  },
  {
    id: "ons_mye_timeseries",
    publisher: "ONS",
    title: "Estimates of the population for England and Wales",
    edition: "Mid-2011 to mid-2025 detailed time series",
    table: "MYEB1, mid-2022 to mid-2024 as revised",
    released: "29 July 2026",
    file: "myebtablesenglandwales20112025.xlsx",
    url: "https://www.ons.gov.uk/peoplepopulationandcommunity/populationandmigration/populationestimates/datasets/estimatesofthepopulationforenglandandwales",
    use: "the population of every council for mid-2022 to mid-2024, as revised",
    checked: "Title, edition, release date and file name read on the dataset page, 14 December 2026",
  },
  {
    id: "snpp_2022_migcat",
    publisher: "ONS",
    title: "Population projections for local authorities by single year of age and sex, England",
    edition: "2022-based: Migration category variant",
    table: "males and females by single year of age, mid-2022 to mid-2047",
    released: "24 June 2025",
    file: "2022snpppopulationsyoamigcat.zip",
    heldAs: "snpp_z1.zip",
    url: "https://www.ons.gov.uk/peoplepopulationandcommunity/populationandmigration/populationprojections/datasets/localauthoritiesinenglandz1",
    use: "each English council's growth by sex and single year of age from mid-2025 to mid-2047",
    checked: "Title, edition, release date and file name read on the dataset page, 14 December 2026",
  },
  {
    id: "ons_npp_2024_england",
    publisher: "ONS",
    title: "Zipped population projections data files, England",
    edition: "2024 based",
    table: "principal projection, sheet Population, males and females by single year of age, ages 90 and over summed",
    released: "28 April 2026",
    file: "en1.zip",
    url: "https://www.ons.gov.uk/peoplepopulationandcommunity/populationandmigration/populationprojections/datasets/z3zippedpopulationprojectionsdatafilesengland",
    use: "England's population by sex and single year of age each year, which the English councils are scaled to sum to",
    checked: "Title, edition, release date and file name read on the dataset page, 14 December 2026. The page does not list the files inside the zip; en_ppp_machine_readable.xlsx is read from the held copy",
  },
  {
    id: "wg_lapp_2022",
    publisher: "Welsh Government",
    title: "2022-based population projections by local authority, age, sex, year and variant",
    edition: "principal projection",
    table: "males and females by single year of age",
    released: "20 November 2025",
    file: "wg_lapp_2022based_036507d7_raw_extended.csv",
    url: "https://stats.gov.wales/en-GB/036507d7-6671-4885-b2b4-af7f01e9ed5b",
    use: "each Welsh council's growth by sex and single year of age from mid-2025 to mid-2047",
    checked: "Title and first publication date read on the StatsWales page, 14 December 2026. The low and high variants were revised on 24 June 2026; the principal projection used here was not",
  },
];

/** Census tables the bases and the back-test read, with the titles Nomis prints. */
export const CENSUS_SOURCES: ModelSource[] = [
  {
    id: "census2021_rm032",
    publisher: "ONS",
    title: "RM032: Ethnic group by sex by age",
    edition: "Census 2021",
    table: "RM032",
    released: "",
    file: "",
    url: "https://www.nomisweb.co.uk/sources/census_2021_rm",
    use: "ethnic group totals by age band and sex for the 16 councils whose base is estimated",
    checked: "Title read on the Nomis list of Census 2021 tables, 14 December 2026",
  },
  {
    id: "census2021_ts009",
    publisher: "ONS",
    title: "TS009: Sex by single year of age",
    edition: "Census 2021",
    table: "TS009",
    released: "",
    file: "",
    url: "https://www.nomisweb.co.uk/sources/census_2021_ts",
    use: "single year of age by sex for the same 16 councils",
    checked: "Title read on the Nomis list of Census 2021 tables, 14 December 2026",
  },
  {
    id: "census2011_dc2101ew",
    publisher: "ONS",
    title: "DC2101EW: Ethnic group by sex by age",
    edition: "Census 2011",
    table: "DC2101EW",
    released: "",
    file: "",
    url: "https://www.nomisweb.co.uk/census/2011/dc2101ew",
    use: "the 2011 base of every council, and the 2011 side of the back-test",
    checked: "Title read on the Nomis table page, 14 December 2026",
  },
  {
    id: "census2001_st101",
    publisher: "ONS",
    title: "ST101: Sex and age by ethnic group",
    edition: "Census 2001",
    table: "ST101",
    released: "",
    file: "",
    url: "https://www.nomisweb.co.uk/census/2001/st101",
    use: "the 2001 side of the back-test",
    checked: "Title read on the Nomis table page, 14 December 2026",
  },
];
