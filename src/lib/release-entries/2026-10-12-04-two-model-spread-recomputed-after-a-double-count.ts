import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-10-12",
  title: "Two-model spread recomputed after a double count",
  summary: "The cohort-component model behind the two-model comparison on place pages read its population envelope, the ONS 2022-based subnational population projections, twice over: it added each area's \"All ages\" row to the rows for each single year of age, so every target was double the published figure (Burnley in 2031: 199,651 against the file's 99,825). It has been re-run on its own, with the fix and on the same inputs as model v8.0, and only its own fields change: the cohort-component 2051 White British share and its scenario range in 315 of the 318 areas, and the spread computed from them. The Hamilton-Perry projections, which are the headline figures, do not change. Across the 269 areas the current Hamilton-Perry model projects, the median 2051 spread is 6.7 percentage points, not approximately 8; the largest is 25.2, not 32.3; and 8 areas have a spread above 20 points, not 17. The spread changed in 266 of those 269 areas, by a median of 2.1 points and at most 7.1. The comparison is no longer shown for the other 49 areas, which carry projections from an earlier model run: in 28 of them the Hamilton-Perry figure was the cohort-component model's own earlier output, so the comparison set the model against itself. The methodology page now reads these figures from the data.",
  sourceUrl: "https://ukdemographics.co.uk/methodology/#two-models"
};

export default entry;
