import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2027-01-02",
  title: "Economic profile on place pages corrected, with employment and qualifications taken off",
  summary: "The Economic profile section on 316 place pages was wrong from the day it was added, 14 April 2026. Its five figures were averages across ethnic groups, and they left out Asian and Black residents. Home ownership was too low on all 316 pages, by up to 35.8 percentage points, in Harrow. Social rent was too low on 312 of them and right on four. The two qualification figures were too low as well. The employment rate also counted unemployed people as in employment, so it was too low on some pages and too high on others. The section now gives the share of all households that own their home, rent from a social landlord or rent privately, from ONS, Census 2021, RM134 Tenure by ethnic group, Household Reference Persons. Home ownership in Harrow was shown as 24.1% and is 59.9%. In Burnley it was shown as 50.5% and is 60.0%. In Lambeth it was shown as 22.7% and is 34.8%. Barnsley and Sheffield, which had no such section, now have one. The employment and qualification figures are taken off, because this site holds no Census table that gives them for everyone in every council. In the projection data file, the tenure rates for White British also counted Asian and Black households. Tenure and health by ethnic group are worked out again from the Census there, and employment and qualifications by group are taken out. No projected share by ethnic group changes.",
  sourceUrl: "https://ukdemographics.co.uk/places/"
};

export default entry;
