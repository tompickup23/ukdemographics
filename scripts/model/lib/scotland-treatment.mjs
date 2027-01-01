/**
 * How Scotland's Mixed and Other groups are treated in a forecast.
 *
 * The owner approved option D of docs/model/SCOTLAND_FORECAST_PROPOSAL.md on 1 January 2027
 * (docs/model/UK_RELEASE_CONTRACT.md, section 13.2). In Scotland only, the cohorts of Mixed,
 * and of Other apart from Arab, are carried forward with the ratio of everyone of the same
 * council, sex and age, under both growth rules. Births still move them. Arab and every
 * other group stay on their rule.
 *
 *   id        the word the proposal gives on its one treatment line, "**Treatment: <id>**"
 *   noFigure  broad groups given no figure in any Scottish council or total: none
 *   hold      the run's own groups that are held to everyone's ratio (FORECAST_GROUPS in
 *             scotland-base.mjs): MIX is Mixed, OTH is Other without Arab, which is ARB
 *
 * run_nation.mjs passes hold to forecast() and writes all of this into the forecast it made, so
 * that publish_uk.mjs can hold the run to the proposal. run_uk.mjs holds every Scottish step
 * while this is null or its id is not the proposal's.
 */
export const SCOTLAND_TREATMENT = Object.freeze({ id: "hold-mixed-other", noFigure: Object.freeze([]), hold: Object.freeze(["MIX", "OTH"]) });

/** The treatment the proposal settles, or null when it has no such line or more than one. */
export function treatmentOf(text) {
  const lines = String(text).match(/^\*\*Treatment: .*$/gm) ?? [];
  return lines.length === 1 ? lines[0].match(/^\*\*Treatment: ([^*]+?)\.?\*\*/)?.[1] ?? null : null;
}
