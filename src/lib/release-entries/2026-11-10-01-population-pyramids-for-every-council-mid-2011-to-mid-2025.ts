import { PYRAMID_PUBLISHED_DAY } from "../age-pyramid";
import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-11-10",
  title: "Population pyramids for every council, mid-2011 to mid-2025",
  summary: `Each council now has a population pyramid (for example /places/burnley/population-pyramid/): population by single year of age and sex for every year from mid-2011 to mid-2025, from ONS table MYEB1, published ${PYRAMID_PUBLISHED_DAY}. The picture is drawn for the latest year with mid-2011 as an outline and reads without script. With script there is a year slider, playback, a share of population view and a comparison outline. A hub at /population-pyramids/ has the England and Wales pyramid and a council finder, and each council has a CSV. These are observed estimates: there is no projection and no breakdown by ethnic group.`,
  sourceUrl: "https://ukdemographics.co.uk/population-pyramids/"
};

export default entry;
