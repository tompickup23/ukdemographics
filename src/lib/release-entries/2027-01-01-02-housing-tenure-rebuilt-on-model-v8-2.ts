import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2027-01-01",
  title: "Housing tenure projection rebuilt on model v8.2, and no 2041 tenure where the 2041 figure is stopped",
  summary: "The tenure projection on place pages and on the housing page was last worked out on 7 September 2026, from an earlier model run. It is now worked out from model v8.2. Enfield showed tenure for 2041 although its projected figure for 2041 is stopped; it now shows none for that year. Barnsley and Sheffield, which had no tenure projection, now have one. The 2041 figures change for 287 of the 315 councils that had one and still do, by up to 7.5 percentage points, and the 2021 figures change for 49 councils, by up to 0.9 points. In the projection data file, the sentence giving a 2051 White British share is taken out for the five councils whose 2051 figure is stopped: Ashfield, Barnet, Enfield, Hackney and Haringey. Their pages never showed it. No projected share by ethnic group changes, and the exposure scores stay as published.",
  sourceUrl: "https://ukdemographics.co.uk/housing/"
};

export default entry;
