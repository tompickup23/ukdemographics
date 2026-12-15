import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-09-07",
  title: "Four findings reconciled to v8.0 data",
  summary: "The findings on Birmingham, the Arab population, Roma and Gypsy or Irish Traveller, and the NEWETHPOP validation were still carrying figures from the model run that the 13 August 2026 recalibration replaced. Every number in them has been re-derived from the data the place pages and the homepage render. Birmingham's projection table now reads 32.8% White British in 2031, 22.9% in 2041 and 9.1% in 2061, the last of those 4.4 points above the figure it replaces, and its 2021 Christian share is 36.2% rather than the raw Census Muslim share it had been crossed with. Six of the eight Arab 2051 shares were re-derived, Ealing to 11.2% and Kingston upon Thames to 4.2%, and the national count is now the Census figure at source: 320,203 people in England, 0.57% of the population, from table TS021. The Roma and Gypsy or Irish Traveller national counts could not be derived from the projection file at all, because 49 of the 318 areas carry no 20-group detail, so they are now Census 2021 TS021 for England and Wales, 100,981 Roma and 67,768 Gypsy or Irish Traveller, 168,749 between them. Swale, at 0.61%, leads the Gypsy or Irish Traveller list it had been missing from. One bucket of the NEWETHPOP accuracy distribution was corrected. The 86-areas finding keeps its count and its table; its national-picture paragraph is regenerated on the site's own weighting at 74.4% in 2021 across all 318 areas and 56.3% by 2051 across the 312 where 2051 is publishable.",
  sourceUrl: "https://ukdemographics.co.uk/findings/"
};

export default entry;
