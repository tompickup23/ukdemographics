import { PYRAMID_PUBLISHED_DAY, UK_PYRAMID_PUBLISHED_DAY } from "../age-pyramid";
import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-12-15",
  title: "Population pyramids: compare with another area and follow a cohort",
  summary: `Every population pyramid now has two new controls. "Compare with area" draws any other area with a pyramid, a council, England and Wales, the United Kingdom, Great Britain, Scotland or Northern Ireland, as a dashed outline for the year on the slider, each age as a share of that area's own residents, with a table of both; the choice is kept in the page address so it can be shared. It replaces the England and Wales outline checkbox. "Follow a cohort" marks the people born in a span of years and keeps them marked as the years step on, with their number in the year shown and in the first year. The marked people are those of the right ages living in the area each year, mostly but not all the same people, because people move in and out and some die; the 90 and over group cannot be followed. Source: ONS, Population estimates and components of population change, detailed time series 2011 to 2025, table MYEB1 (published ${PYRAMID_PUBLISHED_DAY}), and the UK edition, table MYEB4 (published ${UK_PYRAMID_PUBLISHED_DAY}).`,
  sourceUrl: "https://ukdemographics.co.uk/population-pyramids/"
};

export default entry;
