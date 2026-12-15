import { MYE_LATEST_YEAR } from "../population-headline";
import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-12-15",
  title: `The homepage area card leads with the mid-${MYE_LATEST_YEAR} estimate`,
  summary: `The card the homepage shows when you pick a council gave its Census 2021 count under the plain label "Population". It now gives ONS's mid-${MYE_LATEST_YEAR} estimate, the figure the place page and site search lead with, labelled with its year, and names its sources under the figures: ONS table MYE4 for the population, Census 2021 table TS021 and the model for the White British share. Shares are given to one decimal place, as on the place page, and the 2051 share reads "withheld" for the four councils whose pages withhold it, where the card had shown the figure. The homepage's labels now say White British, not WBI.`,
  sourceUrl: "https://ukdemographics.co.uk/"
};

export default entry;
