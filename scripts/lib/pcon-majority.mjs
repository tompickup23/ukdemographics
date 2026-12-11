// Majority rounding for scripts/build/build-pcon-dataset.mjs, kept apart so
// tests can import it without the build reading files.

/**
 * The majority in percentage points, from the unrounded shares, rounded once
 * to the one decimal place every page and CSV shows. Until 10 December 2026 it
 * was stored to two places and the pages rounded it again, so a difference of
 * 1.952 became 1.95 and then 1.9 (Ynys Môn: 10,590 less 9,953 of 32,628 valid
 * votes is 1.952 points, which is 2.0). 32 seats showed a majority 0.1 off.
 */
export function majorityFromShares(winnerShare, runnerShare) {
  return Number(((winnerShare - runnerShare) * 100).toFixed(1));
}

/**
 * Seats whose held shares disagree with the declared votes, so neither
 * rounding gives the declared majority. UK Elections' la-ge2024-shares.json
 * adds every independent candidate into one "Independent" share; where
 * independents came first or second here, the winner, runner up or margin is
 * not the declared one (House of Commons Library candidacies.csv and
 * Democracy Club results, read 10 December 2026). These keep the value they
 * were published with until the shares are rebuilt from candidate votes, so
 * this rounding fix changes none of them.
 */
export const HELD_MAJORITY = {
  E14001086: "bethnal-green-and-stepney",
  E14001094: "birmingham-hall-green-and-moseley",
  E14001098: "birmingham-perry-barr",
  E14001102: "blackburn",
  E14001118: "bradford-east",
  E14001120: "bradford-west",
  E14001213: "east-ham",
  E14001290: "holborn-and-st-pancras",
  E14001305: "islington-north",
  E14001327: "leicester-south",
  E14001416: "oldham-west-chadderton-and-royton",
  E14001433: "preston",
  E14001477: "slough",
};
