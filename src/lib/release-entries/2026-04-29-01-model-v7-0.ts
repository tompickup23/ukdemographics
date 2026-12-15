import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-04-29",
  title: "Model v7.0",
  summary: "Census 2011 DC2101EW (18 groups, observed) replaces the previous proportional-splitting Census 2011 base, so per-area Hamilton-Perry CCRs now derive from direct Census observations at both ends of the calibration window. DfE School Census 2024/25 independent calibration applied to ages 0-5 (20% damped). Per-area MAE published on the methodology page. Backcast MAE reported at the time as 1.71pp against NEWETHPOP 2.58pp. That comparison was withdrawn on 13 August 2026: the backcast fitted on the same endpoints it was tested against, so it measured the guardrails rather than accuracy. See the v8.0 entry above.",
  sourceUrl: "https://ukdemographics.co.uk"
};

export default entry;
