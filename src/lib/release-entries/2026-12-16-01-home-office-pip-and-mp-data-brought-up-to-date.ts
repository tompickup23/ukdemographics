import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-12-16",
  title: "Home Office, PIP and MP data brought up to date",
  summary: "The visa routes on each place page now read the Home Office's Immigration system statistics for the year ending September 2026, published 26 November 2026, in place of the year ending June 2026. The Home Office files behind it for citizenship, education visas, work visas by occupation, the EU Settlement Scheme, asylum claims and returns were rebuilt from the same edition; its citizenship datasets now start in 2010, where the June edition started in 2004 and 2005. Constituency and place pages now show Personal Independence Payment claimants for October 2026, from DWP Stat-Xplore (Personal Independence Payment statistics to October 2026, published 15 December 2026), in place of January 2026. The MP list was read from the UK Parliament Members API on 16 December 2026 with three changes of party, each confirmed in a news report: Camborne and Redruth (Labour), Coventry South (Independent) and Upper Bann (Independent). A fourth change the API reports, for Tewkesbury, has no second source yet and is held at the published value. The release calendar gives the next dates the publishers state: 25 February 2027 (provisional) for the Home Office and 16 March 2027 for PIP.",
  sourceUrl: "https://ukdemographics.co.uk/data/release-calendar.csv"
};

export default entry;
