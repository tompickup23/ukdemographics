/**
 * The fiscal ledger engine: pure arithmetic on published inputs. No number lives here; every
 * value arrives as a typed, sourced record (types.ts). No DOM, no Node imports.
 */

import type { AgeSeries, GroupLine } from "./types";

/** Round to a printed step (for example 1e8 for £0.1 billion), halves away from zero. */
export function roundToStep(value: number, step: number): number {
  if (!(step > 0)) throw new Error("step must be positive");
  const scaled = Math.abs(value) / step;
  // Guard against binary noise just under a half (for example 0.49999999999).
  const rounded = Math.floor(scaled + 0.5 + 1e-9);
  return Math.sign(value) * rounded * step;
}

/** People multiplied by the per person value, for one line. */
export function lineTotal(line: GroupLine): number {
  return line.people.value * line.perPerson.value;
}

/** Sum of the unrounded line totals. */
export function scenarioTotal(lines: GroupLine[]): number {
  return lines.reduce((sum, line) => sum + lineTotal(line), 0);
}

/**
 * Turn a cumulative series into its yearly values: the value at an age minus the value at the
 * age before. Where the age before has no value (a migrant series starting at arrival), the
 * yearly value is the cumulative value itself.
 */
export function yearlyFromCumulative(series: AgeSeries): AgeSeries {
  const values = series.values.map((v, i) => {
    if (v === null) return null;
    const before = i > 0 ? series.values[i - 1] : null;
    return before === null ? v : v - before;
  });
  return { ...series, label: `${series.label}, yearly`, values };
}

/** Sum of yearly values from the first age with a value up to and including toAge. */
export function cumulativeTo(yearly: AgeSeries, toAge: number): number {
  let sum = 0;
  let seen = false;
  for (let i = 0; i < yearly.ages.length && yearly.ages[i] <= toAge; i += 1) {
    const v = yearly.values[i];
    if (v === null) continue;
    sum += v;
    seen = true;
  }
  if (!seen) throw new Error(`${yearly.label} has no value at or before age ${toAge}`);
  return sum;
}

/** First age with a value. */
export function firstAge(series: AgeSeries): number {
  const i = series.values.findIndex((v) => v !== null);
  if (i < 0) throw new Error(`${series.label} has no values`);
  return series.ages[i];
}

/**
 * Present value at the first age with a value of the yearly values up to toAge, at a real
 * discount rate: the value at age a is divided by (1 + rate) to the power (a minus first age).
 */
export function presentValueTo(yearly: AgeSeries, rate: number, toAge: number): number {
  const start = firstAge(yearly);
  let pv = 0;
  for (let i = 0; i < yearly.ages.length && yearly.ages[i] <= toAge; i += 1) {
    const v = yearly.values[i];
    if (v === null) continue;
    pv += v / (1 + rate) ** (yearly.ages[i] - start);
  }
  return pv;
}

/**
 * Spread a profile published by age band (for example 0-9) over single years, each year
 * taking its band's value. Bands are labelled "lo-hi" with whole-year ends.
 */
export function bandsToSingleYears(bands: string[], values: number[], label: string, unit: string, source: AgeSeries["source"]): AgeSeries {
  const ages: number[] = [];
  const out: number[] = [];
  bands.forEach((band, b) => {
    const m = /^(\d+)-(\d+)$/.exec(band);
    if (!m) throw new Error(`Band label not of the form lo-hi: ${band}`);
    for (let a = Number(m[1]); a <= Number(m[2]); a += 1) {
      ages.push(a);
      out.push(values[b]);
    }
  });
  return { label, ages, values: out, unit, source };
}

/**
 * The weight on stayers at which an average sits between a stayer value and a leaver value:
 * average = w * stayers + (1 - w) * leavers. Arithmetic only; it says nothing about how the
 * publisher weighted its own cohort.
 */
export function stayerWeight(average: number, stayers: number, leavers: number): number {
  if (stayers === leavers) throw new Error("stayer and leaver values are equal");
  return (average - leavers) / (stayers - leavers);
}
