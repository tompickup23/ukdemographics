import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-08-13",
  title: "Model v8.0, recalibrated on an out-of-sample test",
  summary: "Cohort change ratios are now shrunk toward the national ratio by cell size and capped at 1.65 growth per decade. Both settings were selected on a new validation that fits ratios on Census 2001 to 2011 and forecasts 2021, scored against the actual Census 2021, so the fitting window never touches the target. On that test the model scores MAE 1.56pp on the White British share with a bias of +0.05pp, against 2.82pp and -2.13pp for the settings it replaces. The previous backcast score of 1.71pp has been withdrawn: it fitted on the same two Censuses it was tested against and was measuring the model's own guardrails, not its accuracy. It also had the direction wrong. The old settings were projecting change too fast, not too slow. Two code fixes land with it: births were being sized off the previous projection step's women for male cohorts, and the stochastic run carried its own separate copy of the ratio construction, which is why confidence bands failed to contain their own point estimate in 71% of area-years. Runaway long-horizon projections fall from 177 area-years to 19.",
  sourceUrl: "https://ukdemographics.co.uk/methodology/"
};

export default entry;
