/**
 * The one step past the last projected year, for three totals and nothing else
 * (docs/model/UK_HORIZON_AMENDMENT_2071.md; docs/model/UK_RELEASE_CONTRACT.md, section 13.5).
 *
 * It is made apart from the run. Every file the step needs is a second file beside the run's
 * own, which still ends at LAST_YEAR, and a step of the run holds the two equal to that year,
 * value for value. So the step cannot move a figure the run already had, and with it switched
 * off (ukSteps({ further: null })) the run is the same run without it.
 */
import { LAST_YEAR, STEP } from "./projection-years.mjs";

export const FURTHER = Object.freeze({
  year: 2071,
  /** After this year each council keeps the share it had of its nation, by sex and age. */
  after: 2061,
  basis: "fifty-years",
  /** England and Wales, England, Wales. */
  codes: Object.freeze(["K04000001", "E92000001", "W92000004"]),
  /** The frozen limits are approved this far for these three totals only. LIMITS_THROUGH still ends every forecast that is shown for an area. */
  limitsThrough: 2071,
});
if (FURTHER.after !== LAST_YEAR || FURTHER.year !== LAST_YEAR + STEP) throw new Error(`the further year is approved as ${FURTHER.year}, one step after ${FURTHER.after}, and the last projected year is ${LAST_YEAR}`);

/** uk-projections.json as it would be without the step: the same keys in the same order. */
export function withoutFurther(uk, further = FURTHER) {
  const out = structuredClone(uk);
  delete out.furtherTotals;
  for (const code of further.codes) for (const part of ["population", "published", "second"]) {
    const years = out.totals[code]?.[part]?.years;
    for (const y of Object.keys(years ?? {})) if (Number(y) > further.after) delete years[y];
  }
  return out;
}

const upTo = (byYear, last) => Object.fromEntries(Object.entries(byYear).filter(([y]) => Number(y) <= last));
const bySex = (a, last) => ({ M: upTo(a.M, last), F: upTo(a.F, last) });
const SHAPES = {
  controls: (d, last) => Object.fromEntries(Object.entries(d.areas).map(([c, a]) => [c, bySex(a, last)])),
  forecast: (d, last) => Object.fromEntries(Object.entries(d.areas).map(([c, a]) => [c, upTo(a, last)])),
  national: (d, last) => Object.fromEntries(Object.entries(d.nations).map(([n, a]) => [n, bySex(a, last)])),
};

/** Where a file that runs to the further year is not the run's own file to the last projected year. */
export function furtherDifferences(kind, own, longer, further = FURTHER) {
  const a = SHAPES[kind](own, Infinity), b = SHAPES[kind](longer, further.after), out = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) out.push(`${kind} ${k}: not the same to ${further.after}`);
  return out;
}
