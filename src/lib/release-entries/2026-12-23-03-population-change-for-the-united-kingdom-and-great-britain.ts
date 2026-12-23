import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-12-23",
  title: "Population change for the United Kingdom and Great Britain",
  summary: "The United Kingdom and Great Britain now have population change pages, at /places/united-kingdom/population-change/ and /places/great-britain/population-change/, with births, deaths, moves within the UK, moves to and from outside the UK and other changes for every year from mid-2011 to mid-2025. The figures are ONS's own, from table MYEB5 of Population estimates, detailed time series 2011 to 2025, United Kingdom (release MYE25UK, published 1 October 2026), the only source for these two areas. ONS gives moves within the UK for them only as a net figure. Scotland's migration figures in that table are whole hundreds, so in the years to mid-2012, mid-2017 and mid-2020 the parts miss the change in population by 100. The site used to leave these accounts out for that reason. It now publishes an account whose gap is no more than the publisher's rounding, shows the gap as its own line, worked out by the site and marked as such, so that every table adds up, and still leaves out anything larger. Before publishing, the site checked that every published figure in the two rows equals the sum of ONS's rows for the countries in the same table (254 figures), that all 56 start and end populations equal the figures on the two population pyramid pages, and that Scotland's own row misses its change by the same amounts in the same years. Each page has a CSV with the sheet and cell of every figure. Scotland and its council areas wait for National Records of Scotland's own tables.",
  sourceUrl: "https://www.ons.gov.uk/peoplepopulationandcommunity/populationandmigration/populationestimates/datasets/populationestimatesforukenglandandwalesscotlandandnorthernireland"
};

export default entry;
