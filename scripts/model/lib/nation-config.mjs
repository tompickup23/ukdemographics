/**
 * What differs between the nations the Hamilton-Perry engine can be run for: the
 * two census years, the projection step and years, and which adjustments apply.
 *
 * England and Wales is the default everywhere. It holds the values that were
 * written into hp-core.mjs before this file existed, so a run that names no
 * nation is the v8.1 run, value for value (tests/nation-config.test.ts).
 *
 * THE INTERVAL AND THE STEP
 * A cohort change ratio is Pop(age + n, base census) / Pop(age, prior census),
 * where n is the number of years between the two censuses. It describes n years
 * of change, so it can only be applied to a projection step of n years. England
 * and Wales and Northern Ireland took a census in 2011 and 2021: n is 10 and the
 * step is 10. Scotland took its census in 2011 and 2022: n is 11 and the step is
 * 10, so its ratios cannot be used as they are. This file does not convert them.
 * runnableNation() refuses until withConvertedBase() has been given the years of
 * a base that some method has converted, and the method's name.
 *
 * No nation here is published because it is listed here. Scotland and Northern Ireland
 * each had one scored back-test on 31 December 2026: Northern Ireland passed, and Scotland
 * passed the tests of its figures and failed the test of its ranges, so it has none
 * (docs/model/NI_BACKTEST_RESULT.md, docs/model/SCOTLAND_BACKTEST_RESULT.md). The ratio
 * settings in hp-core.mjs (the shrinkage and the 1.65 ceiling) were chosen on England and Wales.
 */
import { projectionYears } from "./projection-years.mjs";

/** What a nation is projected as: each of its councils, or the nation as one area. */
const UNITS = Object.freeze(["councils", "nation"]);

const ADJUSTMENTS = Object.freeze(["brexitDamp", "schoolCalibration"]);

function defineNation(spec) {
  if (!UNITS.includes(spec.unit)) throw new Error(`${spec.name}: unit is ${UNITS.join(" or ")}, not "${spec.unit}"`);
  return Object.freeze({
    ...spec,
    codePrefixes: Object.freeze([...spec.codePrefixes]),
    projectionYears: Object.freeze([...spec.projectionYears]),
    openAgeSurvival: Object.freeze({ ...spec.openAgeSurvival }),
    adjustments: Object.freeze(
      Object.fromEntries(ADJUSTMENTS.map((k) => [k, Object.freeze({ ...spec.adjustments[k] })])),
    ),
    conversion: spec.conversion ? Object.freeze({ ...spec.conversion }) : null,
  });
}

/**
 * The parts every nation shares. The open age group is 90 and over. Its
 * survivors are the engine's own ten-year assumption (0.3), so it is stated with
 * the number of years it covers and refused for any other step.
 */
const SHARED = {
  unit: "councils",
  step: 10,
  projectionYears: projectionYears(),
  openAge: 90,
  openAgeSurvival: { years: 10, ratio: 0.3 },
  /**
   * v8.1 rounds every group, sex and age cell to whole persons at every step, and
   * England and Wales keeps that so its output does not move. Nobody else does it:
   * twenty people spread over 182 cells are 0.11 each and would all round to
   * nothing at the first step. The back-test has never rounded.
   */
  roundCells: false,
  /**
   * A group with more than five women and no children has a child-woman ratio of 0.
   * v8.1's forecast reads that 0 as missing and uses 0.03, so children appear where
   * none were counted. England and Wales keeps that, so its output does not move.
   * Elsewhere 0 stays 0, as it always has in the back-test.
   */
  zeroBirthRatioIsMissing: false,
};

const NOT_ENGLAND_SCHOOLS =
  "the calibration reads the Department for Education School Census, which covers schools in England only";
const DAMP_NOT_TESTED =
  "the damp on White Other growth is a judgement made for England and Wales; nothing has tested it here";

export const ENGLAND_AND_WALES = defineNation({
  ...SHARED,
  id: "england-wales",
  name: "England and Wales",
  roundCells: true,
  zeroBirthRatioIsMissing: true,
  codePrefixes: ["E", "W"],
  priorCensusYear: 2011,
  baseYear: 2021,
  adjustments: {
    brexitDamp: { applies: true, reason: "White Other ratios above 1 at ages 10 to 34 keep 85 per cent of their growth" },
    schoolCalibration: { applies: true, reason: "moves the ratios of ages 0 to 5 by 20 per cent of the School Census gap, for councils in England" },
  },
});

export const SCOTLAND = defineNation({
  ...SHARED,
  id: "scotland",
  name: "Scotland",
  codePrefixes: ["S"],
  priorCensusYear: 2011,
  baseYear: 2022,
  adjustments: {
    brexitDamp: { applies: false, reason: DAMP_NOT_TESTED },
    schoolCalibration: { applies: false, reason: NOT_ENGLAND_SCHOOLS },
  },
});

export const NORTHERN_IRELAND = defineNation({
  ...SHARED,
  id: "northern-ireland",
  name: "Northern Ireland",
  /**
   * One area, with no district projections. The 2001 table by ethnic group, age and
   * sex is on 26 older districts, so the districts cannot meet rule 5 of the back-test
   * criteria. The one area has a proposal of its own (docs/model/NI_NATIONAL_PROPOSAL.md).
   */
  unit: "nation",
  codePrefixes: ["N"],
  priorCensusYear: 2011,
  baseYear: 2021,
  adjustments: {
    brexitDamp: { applies: false, reason: DAMP_NOT_TESTED },
    schoolCalibration: { applies: false, reason: NOT_ENGLAND_SCHOOLS },
  },
});

export const NATIONS = Object.freeze({
  [ENGLAND_AND_WALES.id]: ENGLAND_AND_WALES,
  [SCOTLAND.id]: SCOTLAND,
  [NORTHERN_IRELAND.id]: NORTHERN_IRELAND,
});

export const DEFAULT_NATION = ENGLAND_AND_WALES;

/** The configuration for an id, England and Wales when none is given. */
export function nationConfig(id) {
  if (id === undefined || id === null) return DEFAULT_NATION;
  if (!Object.hasOwn(NATIONS, id)) {
    throw new Error(`unknown nation "${id}": expected one of ${Object.keys(NATIONS).join(", ")}`);
  }
  return NATIONS[id];
}

/** Years between the two populations the ratios are taken from. */
export const censusInterval = (nation) => nation.baseYear - nation.priorCensusYear;

const isYear = (y) => Number.isInteger(y) && y > 1800 && y < 2200;

/**
 * The same nation once its base has been converted so that the two populations
 * are one projection step apart.
 *
 * The caller converts the data; this only records the years the converted data
 * stand for, and how it was done, so that the engine can be run and the run can
 * say what it rests on. Give baseYear, priorYear or both: Scotland's 2022 census
 * carried back to 2021, say, with 2011 left alone, is { baseYear: 2021, method }.
 *
 * @param {object} nation
 * @param {object} converted
 * @param {number} [converted.baseYear]   the year the converted base stands for
 * @param {number} [converted.priorYear]  the year the converted prior population stands for
 * @param {string} converted.method       what was done, in words, kept on the configuration
 */
export function withConvertedBase(nation, { baseYear, priorYear, method } = {}) {
  if (nation.conversion) throw new Error(`${nation.name}: the base has already been converted (${nation.conversion.method})`);
  if (typeof method !== "string" || !method.trim()) throw new Error(`${nation.name}: a converted base must say how it was converted (method)`);
  if (baseYear === undefined && priorYear === undefined) throw new Error(`${nation.name}: a converted base must give the year it stands for (baseYear, priorYear or both)`);
  for (const y of [baseYear, priorYear]) if (y !== undefined && !isYear(y)) throw new Error(`${nation.name}: "${y}" is not a year`);
  const converted = defineNation({
    ...nation,
    baseYear: baseYear ?? nation.baseYear,
    priorCensusYear: priorYear ?? nation.priorCensusYear,
    conversion: { method: method.trim(), fromBaseYear: nation.baseYear, fromPriorCensusYear: nation.priorCensusYear },
  });
  return runnableNation(converted);
}

/**
 * The nation one census earlier: ratios fitted on 2001 to 2011 and one step to
 * 2021, which is the back-test England and Wales was scored on.
 */
export function backTestNation(nation) {
  return runnableNation(defineNation({ ...nation, priorCensusYear: 2001, baseYear: 2011, projectionYears: [2021] }));
}

const checked = new WeakSet();

/**
 * The configuration, if the engine can run it; otherwise an error saying why not.
 * hp-core.mjs calls this before it computes a ratio or projects an area.
 */
export function runnableNation(nation) {
  if (checked.has(nation)) return nation;
  const { name, baseYear, priorCensusYear, step, projectionYears, openAge, openAgeSurvival } = nation;
  for (const y of [baseYear, priorCensusYear, ...projectionYears]) {
    if (!isYear(y)) throw new Error(`${name}: "${y}" is not a year`);
  }
  if (!Number.isInteger(step) || step < 1 || step >= openAge) throw new Error(`${name}: the projection step must be a whole number of years below the open age group, not ${step}`);

  const interval = censusInterval(nation);
  if (interval !== step) {
    throw new Error(
      `${name}: the populations for ${priorCensusYear} and ${baseYear} are ${interval} years apart and the projection step is ${step} years. ` +
        `A ${interval} year cohort change ratio cannot be applied to a ${step} year step, and no converted base was supplied. ` +
        "Convert the base to one step apart and pass its years to withConvertedBase().",
    );
  }
  projectionYears.forEach((year, i) => {
    const expected = baseYear + step * (i + 1);
    if (year !== expected) throw new Error(`${name}: projection year ${year} is not ${step} years after ${expected - step}`);
  });
  if (projectionYears.length === 0) throw new Error(`${name}: no projection years`);
  if (openAgeSurvival.years !== step) {
    throw new Error(`${name}: the survival of people aged ${openAge} and over (${openAgeSurvival.ratio}) covers ${openAgeSurvival.years} years and the projection step is ${step} years`);
  }
  if (Object.isFrozen(nation)) checked.add(nation);
  return nation;
}

/** True when an adjustment (brexitDamp or schoolCalibration) applies to the nation. */
export function adjustmentApplies(nation, adjustment) {
  if (!ADJUSTMENTS.includes(adjustment)) throw new Error(`unknown adjustment "${adjustment}": expected one of ${ADJUSTMENTS.join(", ")}`);
  return nation.adjustments[adjustment].applies === true;
}

/** Stops an adjustment being applied to a nation it was not made for. */
export function requireAdjustment(nation, adjustment) {
  if (!adjustmentApplies(nation, adjustment)) {
    throw new Error(`${nation.name}: ${adjustment} does not apply, because ${nation.adjustments[adjustment].reason}`);
  }
}
