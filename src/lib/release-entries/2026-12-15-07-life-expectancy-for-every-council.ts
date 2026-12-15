import { LE_PERIOD, LE_SOURCE } from "../life-expectancy";
import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-12-15",
  title: "Life expectancy for every council",
  summary: `Each council profile in England and Wales, and each Scottish and Northern Irish council page, now gives ONS's life expectancy at birth and at 65 for males and females over the three years ${LE_PERIOD}, each with ONS's 95% confidence interval, beside ONS's own figures for the region and country. A new page lists every council in England and Wales A to Z with a chart of how many councils fall in each range and a CSV that names the table row of every figure. The figures are period life expectancies: they rest on the death rates of ${LE_PERIOD} and are not a forecast of how long anyone alive now will live. The source is ONS, ${LE_SOURCE.dataset}, ${LE_SOURCE.edition} edition, table ${LE_SOURCE.sheet}, released ${LE_SOURCE.released}; ONS calls the edition provisional. ONS publishes no figure for Isles of Scilly or City of London, because of what ONS calls insufficient population counts, and none for England and Wales together, so the site shows England and Wales separately and adds nothing up.`,
  sourceUrl: "https://ukdemographics.co.uk/life-expectancy/by-council/"
};

export default entry;
