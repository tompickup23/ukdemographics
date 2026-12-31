/**
 * The Hamilton-Perry projection step, shared by run_hp_single_year.mjs and
 * run_stochastic_hp.mjs.
 *
 * The two scripts used to carry their own copies of the ratio arithmetic, the
 * Brexit damp, the School Census calibration and the control-total cap, and the
 * copies drifted: the stochastic one computed its national ratios differently,
 * clamped the cap factor where the deterministic run skipped it, and had none of
 * the v8.1 options (base, control totals, cap mode, Wales, successors). Its
 * bands therefore described a different model from the projection they were
 * drawn around. Both scripts now call these functions, so the only difference
 * between them is the noise the stochastic run adds, and one simulation with the
 * noise off reproduces the deterministic run exactly
 * (tests/stochastic-zero-noise.test.mjs).
 *
 * The code below is the deterministic run's, moved here unchanged;
 * tests/hp-regression.test.mjs checks that the default run still reproduces the
 * published v8.0 projections value for value.
 *
 * The census years, the step, the projection years and the adjustments that apply
 * come from a nation configuration (nation-config.mjs). Every function takes one
 * and defaults to England and Wales, whose values are the ones this file used to
 * hold, so a caller that names no nation gets the same numbers as before
 * (tests/nation-config.test.ts). In the comments and variable names below, 2021
 * and 2011 mean the nation's base year and prior census year.
 */
import { DEFAULT_NATION, requireAdjustment, runnableNation } from "./nation-config.mjs";
import { byGain, cellGain, halved, isPublished, movesByGain, sharedMixedRates } from "./growth-variants.mjs";

export const SEXES = ["M", "F"];
/** England and Wales's projection years, for callers that run no other nation. */
export const PROJ_YEARS = [...DEFAULT_NATION.projectionYears];

export const CALIBRATION_GROUPS = {
  white_british: ["WBI"],
  white_other: ["WIR", "WGT", "WRO", "WHO"],
  asian: ["IND", "PAK", "BAN", "CHI", "OAS"],
  black: ["BAF", "BCA", "OBL"],
  mixed: ["MWA", "MWF", "MWC", "MOM"],
  other: ["ARB", "OOT"],
};

/** Broad group of each of the 19 groups England and Wales runs on. */
export const BROAD_OF = Object.freeze(Object.fromEntries(Object.entries(CALIBRATION_GROUPS).flatMap(([broad, codes]) => codes.map((c) => [c, broad]))));

/** The ratio guardrails, read from the environment variables v8.0 used. */
export function ratioSettings(env = process.env) {
  return {
    useShrinkage: env.CCR_SHRINKAGE !== "0",
    shrinkK: Number(env.CCR_SHRINK_K ?? 25),
    ceiling: Number(env.CCR_CEILING ?? 1.65),
    floor: Number(env.CCR_FLOOR ?? 0.05),
  };
}

export function isV80RatioSettings(s) {
  return s.useShrinkage && s.shrinkK === 25 && s.ceiling === 1.65 && s.floor === 0.05;
}

/**
 * Cohort change ratios Pop(age+10, 2021) / Pop(age, 2011) and child-woman
 * ratios, with optional empirical-Bayes shrinkage toward the national ratio.
 * See run_hp_single_year.mjs for why the shrinkage and the 1.65 ceiling.
 *
 * The age shift is the nation's projection step (ten years here), and the
 * children are those aged below the step, born since the last one. A nation whose
 * two populations are not one step apart is refused (nation-config.mjs). The
 * national ratio pools areaCodes, so pass one nation's areas at a time.
 */
export function computeRatios(base2021, pop2011, areaCodes, groups, s, nation = DEFAULT_NATION) {
  const { step, openAge } = runnableNation(nation);
  const lastFromAge = openAge - step;
  const nationalCCRs = new Map(); // "eth|sex|fromAge" -> pop-weighted national ratio
  const pooledDefaults = Object.fromEntries(groups.map((g) => [g, 0])); // pooled cells too thin to give a ratio, set to 1.0
  if (s.useShrinkage) {
    const num = new Map(), den = new Map();
    for (const code of areaCodes) {
      for (const eth of groups) {
        for (const sex of SEXES) {
          for (let fromAge = 0; fromAge <= lastFromAge; fromAge++) {
            const key = `${eth}|${sex}|${fromAge}`;
            num.set(key, (num.get(key) || 0) + (base2021.areas[code][eth]?.[sex]?.[fromAge + step] || 0));
            den.set(key, (den.get(key) || 0) + (pop2011.get(`${code}|${eth}|${sex}|${fromAge}`) || 0));
          }
        }
      }
    }
    for (const [key, n] of num) {
      const d = den.get(key) || 0;
      if (!(d > 5)) pooledDefaults[key.slice(0, key.indexOf("|"))] += 1;
      nationalCCRs.set(key, d > 5 ? Math.max(s.floor, Math.min(s.ceiling, n / d)) : 1.0);
    }
  }

  const ccrs = new Map();
  const cwrs = new Map();
  for (const code of areaCodes) {
    for (const eth of groups) {
      // CWR: children / women of childbearing age
      let children = 0, women = 0;
      for (let age = 0; age < step; age++) {
        children += (base2021.areas[code][eth]?.M?.[age] || 0) + (base2021.areas[code][eth]?.F?.[age] || 0);
      }
      for (let age = 15; age <= 44; age++) {
        women += base2021.areas[code][eth]?.F?.[age] || 0;
      }
      cwrs.set(`${code}|${eth}`, women > 5 ? children / women / step : 0.03);

      for (const sex of SEXES) {
        for (let fromAge = 0; fromAge <= lastFromAge; fromAge++) {
          const toAge = fromAge + step;
          const pop11 = pop2011.get(`${code}|${eth}|${sex}|${fromAge}`) || 0;
          const pop21 = base2021.areas[code][eth]?.[sex]?.[toAge] || 0;

          let ccr;
          if (s.useShrinkage) {
            const nat = nationalCCRs.get(`${eth}|${sex}|${fromAge}`) ?? 1.0;
            const local = pop11 > 0 ? pop21 / pop11 : nat;
            ccr = (pop11 * local + s.shrinkK * nat) / (pop11 + s.shrinkK);
            ccr = Math.max(s.floor, Math.min(s.ceiling, ccr));
          } else if (pop11 > 5) {
            ccr = pop21 / pop11;
            ccr = Math.max(s.floor, Math.min(s.ceiling, ccr));
          } else {
            ccr = 1.0;
          }
          ccrs.set(`${code}|${eth}|${sex}|${fromAge}`, ccr);
        }
      }
    }
  }
  return { ccrs, cwrs, nationalCCRs, pooledDefaults };
}

/**
 * Brexit adjustment: White Other (WHO) ages 10 to 34, growth damped by 15%.
 * Refused for a nation whose configuration says it does not apply. growth is a
 * prepareGrowth() result, or null for the published model: a cell on gains has
 * the same share taken off its gain.
 */
export function applyBrexitDamp(ccrs, areaCodes, nation = DEFAULT_NATION, growth = null) {
  requireAdjustment(nation, "brexitDamp");
  let adjusted = 0;
  for (const code of areaCodes) {
    for (const sex of SEXES) {
      for (let fromAge = 10; fromAge <= 34; fromAge++) {
        const key = `${code}|WHO|${sex}|${fromAge}`;
        const ccr = ccrs.get(key);
        if (ccr && ccr > 1.0) {
          ccrs.set(key, 1.0 + (ccr - 1.0) * 0.85);
          adjusted++;
        }
        const gain = growth?.gains?.get(key);
        if (gain > 0) growth.gains.set(key, gain * 0.85);
      }
    }
  }
  return adjusted;
}

/**
 * DfE School Census calibration: where the school share of a broad group differs
 * from the Census 2021 child share by 1.5pp or more, move the ratios of ages 0 to
 * 5 by 20% of the gap. Returns the number of areas calibrated. Refused for a
 * nation whose configuration says it does not apply.
 */
export function applySchoolCalibration(ccrs, schoolData, base2021, s, nation = DEFAULT_NATION, growth = null) {
  requireAdjustment(nation, "schoolCalibration");
  let calibratedAreas = 0;
  for (const sv of schoolData?.areas ?? []) {
    const code = sv.areaCode;
    if (!base2021.areas[code]) continue;

    for (const [group, ethCodes] of Object.entries(CALIBRATION_GROUPS)) {
      const comparison = sv.comparison?.[group];
      if (!comparison?.censusChildPct || !comparison?.schoolPct) continue;
      const gapPp = comparison.gapPp; // schoolPct - censusChildPct
      if (Math.abs(gapPp) < 1.5) continue;
      const dampFactor = 0.2;
      const adjustment = 1 + (gapPp / 100) * dampFactor;
      for (const eth of ethCodes) {
        for (const sex of SEXES) {
          for (let fromAge = 0; fromAge <= 5; fromAge++) {
            const key = `${code}|${eth}|${sex}|${fromAge}`;
            const ccr = ccrs.get(key);
            if (ccr) {
              ccrs.set(key, Math.max(s.floor, Math.min(s.ceiling, ccr * adjustment)));
              if (growth?.gains?.has(key)) growth.factors.set(key, adjustment);
            }
          }
        }
      }
    }
    calibratedAreas++;
  }
  return calibratedAreas;
}

/**
 * What a growth variant (growth-variants.mjs) adds to the ratios, or null for the
 * published model. Call it with the ratios computeRatios() returned, before the
 * Brexit damp and the School Census step, and pass the result to both and to
 * projectArea() as ctx.growth.
 *
 * @param {object} p
 * @param {{movement: string, births: string}} p.variant
 * @param {Record<string, string>} [p.broadOf]  broad group of each group
 */
export function prepareGrowth({ variant, base2021, pop2011, areaCodes, groups, ccrs, broadOf = BROAD_OF, nation = DEFAULT_NATION }) {
  if (isPublished(variant)) return null;
  const { step, openAge } = runnableNation(nation);
  for (const g of groups) if (!broadOf[g]) throw new Error(`growth variant: no broad group for ${g}`);
  const people = (code, eth, sex, age) => base2021.areas[code][eth]?.[sex]?.[age] || 0;
  let gains = null;
  if (variant.movement.startsWith("gain")) {
    gains = new Map();
    for (const code of areaCodes) for (const eth of groups) {
      if (!movesByGain(variant.movement, broadOf[eth])) continue;
      for (const sex of SEXES) for (let fromAge = 0; fromAge <= openAge - step; fromAge++) {
        const key = `${code}|${eth}|${sex}|${fromAge}`;
        const gain = cellGain(ccrs.get(key), pop2011.get(key) || 0, people(code, eth, sex, fromAge + step));
        if (gain !== null) gains.set(key, gain);
      }
    }
  }
  let mixedBirths = null;
  if (variant.births === "shared") {
    const sum = (code, eth, sexes, lo, hi) => { let t = 0; for (const s of sexes) for (let a = lo; a <= hi; a++) t += people(code, eth, s, a); return t; };
    mixedBirths = sharedMixedRates(areaCodes, groups.map((g) => ({ code: g, broad: broadOf[g] })), (c, g) => sum(c, g, SEXES, 0, step - 1), (c, g) => sum(c, g, ["F"], 15, 44));
  }
  return { variant, gains, factors: new Map(), halve: variant.movement === "half", mixedBirths };
}

export function newCapStats() {
  return { capped: 0, skippedOutOfRange: 0, noTarget: 0, emptyCells: 0 };
}

/**
 * Project one area from the nation's base year through its projection years
 * (2021 to 2061 in ten-year steps for England and Wales).
 *
 * ctx: { base2021, groups, ages, ccrs, cwrs, control, capMode, capStats, ageSex, nation }
 *   nation    the configuration computeRatios() was given; England and Wales if absent
 *   control   a loadControlTotals() result, or null for no cap
 *   ageSex    true to keep each year's persons by sex and single year of age
 *   growth    a prepareGrowth() result, or absent for the published model
 *   children  true to keep each projected year's children (ages below the step) by group
 * perturb (optional, the stochastic run's noise):
 *   ccr(ccr, code, eth, sex, fromAge, year) and cwr(cwr, code, eth, year), each
 *   returning the ratio to use. Without it the ratios are used as computed.
 *
 * Returns { 2021: {total, eth}, 2031: {total, eth[, ageSex]}, ... }, keyed by
 * the nation's base year and projection years.
 */
export function projectArea(code, ctx, perturb) {
  const { base2021, groups, ages, ccrs, cwrs, control, capMode, capStats, growth } = ctx;
  if (growth && perturb) throw new Error("a growth variant cannot be run with noise on the ratios");
  const { baseYear, projectionYears, step, openAge, openAgeSurvival, roundCells, zeroBirthRatioIsMissing } = runnableNation(ctx.nation ?? DEFAULT_NATION);
  const whole = roundCells ? Math.round : (v) => v;
  // Ages the base does not hold would be read as empty and the people in them lost.
  if (ages.length !== openAge + 1 || Number(ages[openAge]) !== openAge) {
    throw new Error(`${code}: the base must hold single years of age 0 to ${openAge}, ${openAge} meaning ${openAge} and over`);
  }
  const timeline = {};

  // 2021 baseline
  let total2021 = 0;
  const eth2021 = {};
  for (const eth of groups) {
    eth2021[eth] = 0;
    for (const sex of SEXES) {
      eth2021[eth] += base2021.areas[code][eth]?.[sex]?.total || 0;
    }
    total2021 += eth2021[eth];
  }
  timeline[baseYear] = { total: total2021, eth: eth2021 };

  // Current population matrix
  let currentPop = {};
  for (const eth of groups) {
    currentPop[eth] = {};
    for (const sex of SEXES) {
      currentPop[eth][sex] = {};
      for (const age of ages) {
        currentPop[eth][sex][age] = base2021.areas[code][eth]?.[sex]?.[age] || 0;
      }
    }
  }

  for (const year of projectionYears) {
    const newPop = {};
    const decade = projectionYears.indexOf(year) + 1;

    // Pass 1: advance every surviving cohort for BOTH sexes.
    // Births must not be computed inside this loop: the female 15-44 population
    // that drives them does not exist until the "F" iteration has run, so a
    // births block here sizes male births off the PREVIOUS step's women.
    for (const eth of groups) {
      newPop[eth] = {};
      for (const sex of SEXES) {
        newPop[eth][sex] = {};
        for (let toAge = step; toAge <= openAge; toAge++) {
          const fromAge = toAge - step;
          let ccr = ccrs.get(`${code}|${eth}|${sex}|${fromAge}`) || 1.0;
          if (perturb) ccr = perturb.ccr(ccr, code, eth, sex, fromAge, year);
          if (growth) {
            const key = `${code}|${eth}|${sex}|${fromAge}`;
            const gain = growth.gains?.get(key);
            if (gain !== undefined) {
              newPop[eth][sex][toAge] = whole(byGain(currentPop[eth][sex][fromAge] || 0, gain, growth.factors.get(key)));
              continue;
            }
            if (growth.halve) ccr = halved(ccr, decade);
          }
          newPop[eth][sex][toAge] = whole((currentPop[eth][sex][fromAge] || 0) * ccr);
        }
        // 90+ survivors
        newPop[eth][sex][openAge] = (newPop[eth][sex][openAge] || 0) +
          whole((currentPop[eth][sex][openAge] || 0) * openAgeSurvival.ratio);
      }
    }

    // Pass 2: births (ages below the step, 0-9), driven by the projected women of this step.
    for (const eth of groups) {
      let cwr = cwrs.get(`${code}|${eth}`) ?? 0.03;
      if (cwr === 0 && zeroBirthRatioIsMissing) cwr = 0.03;
      if (perturb) cwr = perturb.cwr(cwr, code, eth, year);
      let women = 0;
      for (let age = 15; age <= 44; age++) {
        women += newPop[eth].F[age] || 0;
      }
      const birthsPerYear = women * cwr;
      for (const sex of SEXES) {
        const sexRatio = sex === "M" ? 0.512 : 0.488;
        for (let age = 0; age < step; age++) {
          newPop[eth][sex][age] = whole(birthsPerYear * sexRatio);
        }
      }
    }

    // Shared births (growth variants only): Mixed children from the women of every
    // group but White, in place of the ones made above from Mixed women alone.
    if (growth?.mixedBirths) {
      const { mixed, mothers, rate } = growth.mixedBirths;
      let women = 0;
      for (const eth of mothers) for (let age = 15; age <= 44; age++) women += newPop[eth].F[age] || 0;
      for (const eth of mixed) for (const sex of SEXES) for (let age = 0; age < step; age++) {
        newPop[eth][sex][age] = whole(women * rate(code, eth) / step * (sex === "M" ? 0.512 : 0.488));
      }
    }

    // Control-total constraint.
    // "total" (v8.0): one factor per area and year, so every ethnic share and
    // the age structure the ratios produced are kept and only the level moves.
    // "age-sex": one factor per area, sex, single year of age and year (Hauer
    // 2019's within-cell ratio), so ethnic shares inside each age and sex cell
    // are kept and the age structure follows the control totals.
    if (control && capMode === "total") {
      const snppTarget = control.total(code, year);
      if (snppTarget && snppTarget > 0) {
        let modelTotal = 0;
        for (const eth of groups) for (const sex of SEXES) for (const age of ages) {
          modelTotal += newPop[eth][sex][age] || 0;
        }
        if (modelTotal > 0) {
          const scale = snppTarget / modelTotal;
          if (scale > 0.3 && scale < 3.0) {
            for (const eth of groups) for (const sex of SEXES) for (const age of ages) {
              newPop[eth][sex][age] = whole((newPop[eth][sex][age] || 0) * scale);
            }
            capStats.capped++;
          } else {
            capStats.skippedOutOfRange++;
          }
        }
      } else {
        capStats.noTarget++;
      }
    } else if (control && capMode === "age-sex") {
      if (control.total(code, year) === undefined) {
        capStats.noTarget++;
      } else {
        for (const sex of SEXES) for (const age of ages) {
          const target = control.cell(code, sex, age, year);
          if (target === undefined) throw new Error(`control totals lack ${code} ${sex} ${age} ${year}`);
          let modelCell = 0;
          for (const eth of groups) modelCell += newPop[eth][sex][age] || 0;
          if (modelCell > 0) {
            const scale = target / modelCell;
            for (const eth of groups) newPop[eth][sex][age] = whole((newPop[eth][sex][age] || 0) * scale);
          } else if (target > 0) {
            // No modelled person in this cell to carry the control total's
            // ethnic mix; left empty and counted rather than invented.
            capStats.emptyCells++;
          }
        }
        capStats.capped++;
      }
    }

    // Summarise
    let total = 0;
    const eth = {};
    for (const e of groups) {
      eth[e] = 0;
      for (const s of SEXES) for (const a of ages) eth[e] += newPop[e][s][a] || 0;
      total += eth[e];
    }
    timeline[year] = { total, eth };
    if (ctx.ageSex) {
      const ageSex = {};
      for (const s of SEXES) ageSex[s] = ages.map((a) => groups.reduce((sum, e) => sum + (newPop[e][s][a] || 0), 0));
      timeline[year].ageSex = ageSex;
    }
    if (ctx.children) timeline[year].children = Object.fromEntries(groups.map((e) => [e, SEXES.reduce((t, s) => { for (let a = 0; a < step; a++) t += newPop[e][s][a] || 0; return t; }, 0)]));
    currentPop = newPop;
  }
  return timeline;
}
