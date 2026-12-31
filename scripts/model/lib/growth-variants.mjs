/**
 * Other rules for growth, for the study in docs/model/GROWTH_STUDY_PLAN.md.
 * Research only: the default is the published model and nothing here runs unless
 * a flag asks for it.
 *
 *   --movement ratio                   cohorts move by ratios (published)
 *              gain                    a cell whose ratio is above 1 gains the same number of people each decade
 *              gain-not-white-other    the same, but White Other keeps its ratios
 *              half                    growth in every ratio is halved, and halved again each later decade
 *   --births   own                     children from each group's own women (published)
 *              shared                  Mixed children from Asian, Black, Mixed and Other women in the council
 *
 * hp-core.mjs (the forward model and the nation runner) and
 * validate_out_of_sample.mjs (the back-test) both take their rules from here;
 * tests/growth-variants.test.mjs holds the two to the same answer.
 */
export const MOVEMENTS = Object.freeze(["ratio", "gain", "gain-not-white-other", "half"]);
export const BIRTHS = Object.freeze(["own", "shared"]);
export const PUBLISHED = Object.freeze({ movement: "ratio", births: "own" });

/** The six variants of the plan. RO is the published model. */
export const VARIANTS = Object.freeze({
  RO: Object.freeze({ movement: "ratio", births: "own" }),
  GO: Object.freeze({ movement: "gain", births: "own" }),
  RM: Object.freeze({ movement: "ratio", births: "shared" }),
  GM: Object.freeze({ movement: "gain", births: "shared" }),
  XM: Object.freeze({ movement: "gain-not-white-other", births: "shared" }),
  HM: Object.freeze({ movement: "half", births: "shared" }),
});

/** Women added to each council's own at the nation's rate, for the shared births rate. */
export const BIRTHS_POOL = 100;
export const HALF = 0.5;

/** A variant from raw flag values; anything not given is as published. */
export function growthVariant({ movement, births } = {}) {
  const v = { movement: movement ?? PUBLISHED.movement, births: births ?? PUBLISHED.births };
  if (!MOVEMENTS.includes(v.movement)) throw new Error(`--movement: expected ${MOVEMENTS.join(", ")}, got "${v.movement}"`);
  if (!BIRTHS.includes(v.births)) throw new Error(`--births: expected ${BIRTHS.join(" or ")}, got "${v.births}"`);
  return v;
}

export const isPublished = (v) => v.movement === PUBLISHED.movement && v.births === PUBLISHED.births;
export const variantName = (v) => Object.keys(VARIANTS).find((k) => VARIANTS[k].movement === v.movement && VARIANTS[k].births === v.births) ?? `${v.movement}+${v.births}`;

/** Whether a group (by its broad group) moves by gains under this rule. */
export const movesByGain = (movement, broad) => movement === "gain" || (movement === "gain-not-white-other" && broad !== "white_other");

/**
 * People a cell gains each decade, or null where it keeps its ratio. The ratio is
 * the published one (shrunk, floored and capped), so a thin cell is judged by the
 * nation; the gain is the count as it stands.
 */
export const cellGain = (ratio, earlier, later) => (ratio > 1 ? later - earlier : null);

/** The cohort ten years on in a cell that gains. */
export const byGain = (people, gain, factor = 1) => Math.max(0, people + gain) * factor;

/** A ratio in projected decade n (1 is the first) with its growth halved n times. */
export const halved = (ratio, n) => (ratio > 1 ? 1 + (ratio - 1) * HALF ** n : ratio);

/** Broad groups whose women the shared rate counts. White women are left out. */
export const countsForMixed = (broad) => !broad.startsWith("white");

/**
 * Mixed children aged 0 to 9 for every woman aged 15 to 44 in the Asian, Black,
 * Mixed and Other groups, for each detailed Mixed group in each area, pooled with
 * the nation's rate.
 *
 * @param {string[]} codes
 * @param {{code: string, broad: string}[]} groupList
 * @param {(code: string, group: string) => number} childrenOf  aged 0 to 9
 * @param {(code: string, group: string) => number} womenOf     aged 15 to 44
 * @returns {{ rate: (code: string, group: string) => number, national: Record<string, number>, mixed: string[], mothers: string[] }}
 */
export function sharedMixedRates(codes, groupList, childrenOf, womenOf) {
  const mixed = groupList.filter((g) => g.broad === "mixed").map((g) => g.code);
  const mothers = groupList.filter((g) => countsForMixed(g.broad)).map((g) => g.code);
  if (!mixed.length) throw new Error("shared births need at least one Mixed group");
  const women = new Map(codes.map((c) => [c, mothers.reduce((t, g) => t + womenOf(c, g), 0)]));
  const allWomen = [...women.values()].reduce((a, b) => a + b, 0);
  if (!(allWomen > 0)) throw new Error("shared births: no women to take a rate from");
  const national = Object.fromEntries(mixed.map((g) => [g, codes.reduce((t, c) => t + childrenOf(c, g), 0) / allWomen]));
  const rates = new Map();
  for (const c of codes) for (const g of mixed) rates.set(`${c}|${g}`, (childrenOf(c, g) + BIRTHS_POOL * national[g]) / (women.get(c) + BIRTHS_POOL));
  return { rate: (c, g) => rates.get(`${c}|${g}`), national, mixed, mothers };
}
