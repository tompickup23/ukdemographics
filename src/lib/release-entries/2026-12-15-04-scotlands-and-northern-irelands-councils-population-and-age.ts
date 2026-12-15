import { UK_PYRAMID_PUBLISHED_DAY } from "../age-pyramid";
import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-12-15",
  title: "Scotland's and Northern Ireland's councils: population and age",
  summary: `Each of the 32 council areas of Scotland and the 11 local government districts of Northern Ireland now has a short page of its own and a population pyramid. The page gives ONS's mid-2025 estimate, the population every year from mid-2011 as a chart and a table, the age bands and the median age, with a CSV that names the source table and row of every figure. The pyramid has the same controls as every other: a year slider, comparison with another area and a cohort to follow. The figures are ONS's, from its UK detailed time series (tables MYEB1 and MYEB3, published ${UK_PYRAMID_PUBLISHED_DAY}), produced by National Records of Scotland and the Northern Ireland Statistics and Research Agency; each country's councils add up to ONS's own figure for the country in every year. These councils have no ethnic group, Census or projection figures on this site, and no population change page, and they are not in the council lists, the maps or the comparisons, which cover England and Wales only.`,
  sourceUrl: "https://ukdemographics.co.uk/places/"
};

export default entry;
