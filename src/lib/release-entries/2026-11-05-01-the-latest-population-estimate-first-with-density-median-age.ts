import { MYE5_PUBLISHED } from "../area-density";
import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-11-05",
  title: "The latest population estimate first, with density, median age and neighbouring councils",
  summary: `The homepage and every place page now lead with the latest ONS population estimate. The homepage opens on population from mid-2011 to mid-2025 for England and Wales, as the sum of the councils the site covers. On a place page the answer box gives the mid-2025 estimate and the change since mid-2011 before the Census 2021 count, then density (ONS table MYE5) and median age (ONS table MYE6), each with its table and publication date (${MYE5_PUBLISHED}). Place pages also link to the councils that border them, related findings are matched by place, and there is a new page at /about/.`,
  sourceUrl: "https://ukdemographics.co.uk/about/"
};

export default entry;
