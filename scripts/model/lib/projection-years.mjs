/**
 * The projected years, in one place. LAST_YEAR is the setting: the nation configurations,
 * the engine, the UK steps, assembly and the publish checks all take their years from here,
 * and uk-steps.mjs passes it to the scripts that take --to.
 *
 * Moving it is not enough to publish a later year. The limits a forecast is held to are
 * approved to LIMITS_THROUGH (horizon-design.mjs), and a later year is refused until there
 * are limits for it.
 */
export const BASE_YEAR = 2021;
export const STEP = 10;
export const LAST_YEAR = 2061;

/** 2031, 2041 and so on, to the last year. */
export function projectionYears(to = LAST_YEAR) {
  if (!Number.isInteger(to) || to <= BASE_YEAR || (to - BASE_YEAR) % STEP !== 0) throw new Error(`the last projected year must be a whole number of ${STEP}-year steps after ${BASE_YEAR}, not ${to}`);
  return Array.from({ length: (to - BASE_YEAR) / STEP }, (_, i) => BASE_YEAR + STEP * (i + 1));
}

/** What each year rests on (docs/model/UK_RELEASE_CONTRACT.md, section 1.2): one step was tested, the next carries it on. */
export const yearBasis = (years) => Object.fromEntries(years.map((y) => [y, Number(y) === BASE_YEAR + STEP ? "tested" : Number(y) === BASE_YEAR + 2 * STEP ? "carried-on" : "illustration"]));

/** The projected years a record of shares or people holds, in order. The base year is left out. */
export const yearsIn = (byYear) => Object.keys(byYear).map(Number).filter((y) => y > BASE_YEAR).sort((a, b) => a - b);
