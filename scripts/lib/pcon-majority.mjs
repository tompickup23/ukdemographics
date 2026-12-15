// Majority rounding for scripts/build/build-pcon-dataset.mjs, kept apart so
// tests can import it without the build reading files.

/**
 * The majority in percentage points, from the unrounded shares, rounded once
 * to the one decimal place every page and CSV shows. Until 10 December 2026 it
 * was stored to two places and the pages rounded it again, so a difference of
 * 1.952 became 1.95 and then 1.9 (Ynys Môn: 10,590 less 9,953 of 32,628 valid
 * votes is 1.952 points, which is 2.0). 32 seats showed a majority 0.1 off.
 *
 * Since 15 December 2026 the shares are each candidate's votes over the valid
 * vote (scripts/lib/pcon-results.mjs), so every seat is rounded this way. The
 * 13 seats held back on 10 December, whose combined independent share gave the
 * wrong winner, runner up or margin, are pinned in tests/pcon-results.test.ts.
 */
export function majorityFromShares(winnerShare, runnerShare) {
  return Number(((winnerShare - runnerShare) * 100).toFixed(1));
}
