import { CHANGE_PUBLISHED_DAY } from "../population-change";
import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-11-18",
  title: "Why the population changed: births, deaths and migration for every council",
  summary: `Each council now has a population change page (for example /places/burnley/population-change/). It shows births, deaths, moves within the UK, international migration and the other changes ONS records, and the parts add up exactly to the change in the ONS estimate, for the latest year and for every year since mid-2011. The figures are from ONS table MYEB3, published ${CHANGE_PUBLISHED_DAY}. A hub at /population-change/ lists every council A to Z, and each council has a CSV of the same figures. These are observed estimates: there is no projection and no breakdown by ethnic group.`,
  sourceUrl: "https://ukdemographics.co.uk/population-change/"
};

export default entry;
