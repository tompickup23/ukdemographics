import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-10-12",
  title: "Shift-share national effect recomputed from the Census",
  summary: "Every place page's shift-share breakdown, and the finding on what drives ethnic change, gave the national effect as -6.4 percentage points. That figure was not computed from the 2011 Census: the site's 2011 population totals were all zero, because the script reading Census table KS201EW did not recognise its \"All usual residents\" row, and the calculation fell back to a typed 80% for 2011. With the real totals, the White British share across the 307 authorities that can be compared on the same boundaries fell from 79.7% in 2011 to 73.5% in 2021 (Census 2011 KS201EW, Census 2021 TS021), a national effect of -6.2 points. The age structure and local components move with it on every page, and Barnsley and Sheffield, whose 2011 figures had left out the Other ethnic group, are recomputed in full: Sheffield's total change is -6.3 points, not -9.5. Coventry's leading component changes from the national trend to the local one. The finding carries a dated correction.",
  sourceUrl: "https://ukdemographics.co.uk/findings/shift-share-what-drives-change/"
};

export default entry;
