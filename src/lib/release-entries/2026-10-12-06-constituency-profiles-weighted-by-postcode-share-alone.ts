import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-10-12",
  title: "Constituency profiles weighted by postcode share alone",
  summary: "Constituency pages build their White British and foreign-born shares from the local authorities each constituency overlaps. Each authority was weighted by the share of the constituency's postcodes in it multiplied by the whole authority's population, which pulled every split constituency towards its larger authority: Rossendale and Darwen showed 71.5% White British in 2021, weighted towards all of Blackburn with Darwen, and now shows 78.0%. The weight is now the postcode share alone. The 229 constituencies that span more than one authority are recomputed, and 175 of them move by 0.05 points or more on the 2021 share; the 345 inside one authority do not change. These remain authority-level figures apportioned by postcode share, not constituency counts.",
  sourceUrl: "https://ukdemographics.co.uk/constituencies/"
};

export default entry;
