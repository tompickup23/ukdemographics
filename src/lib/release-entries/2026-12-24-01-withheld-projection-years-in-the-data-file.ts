import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-12-24",
  title: "Withheld projection years marked in the projection data file",
  summary: "The place pages have withheld projected years where the model stops being plausible: a year, and every later year, where any group other than White British reaches 25% at three times or more its 2021 share. Under model v8.1 that withholds 2051 and 2061 for Barnet, Enfield, Hackney and Haringey, and 2061 for ten more councils. The projection data file, which other sites read, now says so for every council: withheldYears lists the years withheld and withheldBecause names the group that tripped the rule, from the same function the pages use. Its list of known limitations now names the cause in most of them: the Other group is driven by the Census category Any other ethnic group, whose growth between 2011 and 2021 the model carries forward every decade with no limit. No projected figure, range or date changes; the figures withheld stay in the file and this site shows none of them. In the same change the finding on areas projected below half White British by 2051 dates its 2021 Census figures to 2021 where it had said today, with no figure changed, and Lincoln's page links to its UK Elections page.",
  sourceUrl: "https://ukdemographics.co.uk/methodology/"
};

export default entry;
