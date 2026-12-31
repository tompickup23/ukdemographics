/**
 * How Scotland's Mixed and Other groups are treated in a forecast.
 *
 * Not decided. The owner decides it from docs/model/SCOTLAND_FORECAST_PROPOSAL.md
 * (docs/model/UK_RELEASE_CONTRACT.md, section 8, question 3). Until then this is null,
 * run_uk.mjs holds every Scottish step, and publish_uk.mjs refuses a Scottish forecast.
 *
 * When it is decided, the commit that writes the treatment into the runner sets this to
 *   { id, noFigure }
 *   id        the word the proposal gives on its one treatment line, "**Treatment: <id>**"
 *   noFigure  broad groups given no figure in any Scottish council or total:
 *             [] when Mixed and Other are given, ["mixed", "other"] when they are one line
 * The runner writes it into the forecast it made, so that the publish script can hold the
 * run to the proposal.
 */
export const SCOTLAND_TREATMENT = null;

/** The treatment the proposal settles, or null when it has no such line or more than one. */
export function treatmentOf(text) {
  const lines = String(text).match(/^\*\*Treatment: .*$/gm) ?? [];
  return lines.length === 1 ? lines[0].match(/^\*\*Treatment: ([^*]+?)\.?\*\*/)?.[1] ?? null : null;
}
