import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2027-01-01",
  title: "Housing tenure corrected from Census 2021 RM134",
  summary: "The housing tenure figures on place pages and on the housing page, last worked out on 7 September 2026, were wrong. They used tenure rates for four of the six ethnic groups, with nothing added for the Asian and Black groups, so the shares for owning, social rent and private rent did not add up to 100%. The 2021 figures are now the Census's own: each council's households in each tenure as a share of all its households, from ONS, Census 2021, RM134 Tenure by ethnic group, Household Reference Persons. In Burnley the share of households that own their home in 2021 was shown as 50.5% and is 60.0%, which is 23,928 of 39,867 households. The 2021 ownership share goes up in all 316 councils that had one, by up to 35.8 percentage points, in Harrow. The 2041 figures are a projection: each ethnic group's 2021 tenure is held fixed and its households are scaled by the change in its projected share of the population, now from model v8.2. That is an assumption, not a forecast of housing. The projected 2041 ownership share goes up in all 315 councils that had one and still do, by up to 37.2 percentage points, in Redbridge. Enfield has no 2041 tenure, because its projected figure for 2041 is stopped. Barnsley and Sheffield, which had no tenure figures, now have them for both years. In the projection data file, the sentence giving a 2051 White British share is taken out for the five councils whose 2051 figure is stopped: Ashfield, Barnet, Enfield, Hackney and Haringey. Their pages never showed it. No projected share by ethnic group changes, and the exposure scores stay as published.",
  sourceUrl: "https://ukdemographics.co.uk/housing/"
};

export default entry;
