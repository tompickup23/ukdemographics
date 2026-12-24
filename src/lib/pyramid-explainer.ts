/**
 * How to read a population pyramid (register row R956): the figures the page
 * /population-pyramids/how-to-read/ states, each worked out here from the committed
 * data at build time, never typed.
 *
 * The two example councils are chosen by one rule, stated on the page: among the
 * councils of England and Wales with at least EXAMPLE_POPULATION_FLOOR residents at
 * the latest mid-year, the one with the lowest median age and the one with the
 * highest, from ONS table MYE6 (src/data/live/ons-mye5-density.json, read through
 * council-lists.ts). The floor keeps the two smallest councils, the City of London
 * and the Isles of Scilly, out of the choice. Everything else is read from ONS table
 * MYEB1 (src/data/live/age-pyramids.json, through age-pyramid.ts).
 * tests/pyramid-explainer.test.ts re-derives every figure from the JSON files.
 */
import {
  ENGLAND_AND_WALES,
  OPEN_AGE,
  PYRAMID_BASE_YEAR,
  PYRAMID_EXPLAINER_PATH,
  PYRAMID_LATEST_YEAR,
  pyramidCodes,
  pyramidFor,
  pyramidOnsName,
  pyramidPath,
  summarise,
  yearIndex,
  type Pyramid
} from "./age-pyramid";
import { medianAgeOf, populationOf } from "./council-lists";
import { changePath } from "./population-change";

export const EXPLAINER_PATH = PYRAMID_EXPLAINER_PATH;
export const EXAMPLE_POPULATION_FLOOR = 50_000;

const n = (v: number) => v.toLocaleString("en-GB");
export const formatCount = n;

/** Everyone of one age in one year: males and females together. */
export function persons(p: Pyramid, year: number, age: number): number {
  const i = yearIndex(p, year);
  return p.M[i][age] + p.F[i][age];
}

/** The single year of age, 0 to 89, with the longest bar (males and females together). The 90 and over bar is left out. */
export function longestBarAge(p: Pyramid, year: number): number {
  let best = 0;
  for (let age = 1; age < OPEN_AGE; age++) if (persons(p, year, age) > persons(p, year, best)) best = age;
  return best;
}

/** Everyone aged from..to inclusive in one year. */
export function ageRange(p: Pyramid, year: number, from: number, to: number): number {
  let s = 0;
  for (let age = from; age <= to; age++) s += persons(p, year, age);
  return s;
}

/** The pair of neighbouring ages, from..89, with the largest fall from one age to the next older age. */
export function largestStep(p: Pyramid, year: number, from: number): { younger: number; older: number; drop: number } {
  let best = { younger: from, older: from + 1, drop: -Infinity };
  for (let age = from; age < OPEN_AGE - 1; age++) {
    const drop = persons(p, year, age) - persons(p, year, age + 1);
    if (drop > best.drop) best = { younger: age, older: age + 1, drop };
  }
  return best;
}

/** People aged `age` at 30 June of `year` were born between 1 July of (year - age - 1) and 30 June of (year - age). */
export const bornSpan = (year: number, age: number) => ({ from: year - age - 1, to: year - age });

export interface Example {
  code: string;
  name: string;
  pyramid: Pyramid;
  path: string;
  changePath: string;
  /** ONS's median age, table MYE6, at the latest mid-year. */
  onsMedian: number;
  population: number;
}

function example(code: string): Example {
  const pyramid = pyramidFor(code)!;
  const onsName = pyramidOnsName(code)!;
  return {
    code,
    name: pyramid.name,
    pyramid,
    path: pyramidPath(onsName),
    changePath: changePath(onsName),
    onsMedian: medianAgeOf(code),
    population: populationOf(code)
  };
}

/** The selection rule. Ties are broken by area code, so the choice never depends on file order. */
export function chooseExamples(): { young: Example; old: Example; eligible: number; below: string[] } {
  const eligible = pyramidCodes().filter((code) => populationOf(code) >= EXAMPLE_POPULATION_FLOOR);
  const byMedian = [...eligible].sort((a, b) => medianAgeOf(a) - medianAgeOf(b) || a.localeCompare(b));
  // The councils under the floor, by name A to Z.
  const below = pyramidCodes()
    .filter((code) => populationOf(code) < EXAMPLE_POPULATION_FLOOR)
    .map((code) => ({ name: pyramidFor(code)!.name }))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => c.name);
  return { young: example(byMedian[0]), old: example(byMedian[byMedian.length - 1]), eligible: eligible.length, below };
}

const pct = (part: number, whole: number) => `${((part / whole) * 100).toFixed(1)}%`;

/** Every figure the page states, in one object, so the page and the test read the same thing. */
export function explainerFigures() {
  const latest = PYRAMID_LATEST_YEAR;
  const base = PYRAMID_BASE_YEAR;
  const span = latest - base;
  const { young, old, eligible, below } = chooseExamples();
  const ew = pyramidFor(ENGLAND_AND_WALES)!;

  const yNow = summarise(young.pyramid, latest);
  const oNow = summarise(old.pyramid, latest);
  const ewNow = summarise(ew, latest);

  // The young council: the longest bar, and the people of that age three, or however many, years earlier at 17.
  const yPeak = longestBarAge(young.pyramid, latest);
  const age17 = 17;
  const yearsBack = yPeak - age17;
  const yCohortThen = yearsBack > 0 && latest - yearsBack >= base ? persons(young.pyramid, latest - yearsBack, age17) : null;
  // The five year band holding the longest bar, and the smallest and largest single year inside it.
  const bandFrom = Math.floor(yPeak / 5) * 5;
  const bandAges = [0, 1, 2, 3, 4].map((k) => bandFrom + k);
  const bandSingles = bandAges.map((a) => persons(young.pyramid, latest, a));

  // The old council: the longest bar in the first year, and the same people in the latest year.
  const oPeakBase = longestBarAge(old.pyramid, base);
  const oPeakLatest = longestBarAge(old.pyramid, latest);
  // A ten year group aged 50 to 59 in the first year, read again at the latest year.
  const groupFrom = 50;
  const groupTo = 59;
  const oGroupThen = ageRange(old.pyramid, base, groupFrom, groupTo);
  const oGroupNow = ageRange(old.pyramid, latest, groupFrom + span, groupTo + span);

  // England and Wales: the largest step between neighbouring ages from 60 upwards.
  const step = largestStep(ew, latest, 60);
  const stepYounger = persons(ew, latest, step.younger);
  const stepOlder = persons(ew, latest, step.older);
  const ewOpenIndex = yearIndex(ew, latest);

  return {
    latest,
    base,
    span,
    floor: EXAMPLE_POPULATION_FLOOR,
    eligible,
    below,
    young,
    old,
    youngSummary: yNow,
    oldSummary: oNow,
    youngPeak: { age: yPeak, people: persons(young.pyramid, latest, yPeak), age17: persons(young.pyramid, latest, age17), age0: persons(young.pyramid, latest, 0) },
    youngCohort: yCohortThen === null ? null : { yearsBack, year: latest - yearsBack, age17: yCohortThen, now: persons(young.pyramid, latest, yPeak) },
    youngBand: { from: bandFrom, to: bandFrom + 4, total: bandSingles.reduce((a, b) => a + b, 0), smallest: Math.min(...bandSingles), largest: Math.max(...bandSingles) },
    youngShares: { under18: pct(yNow.bands["0-17"], yNow.population), over65: pct(yNow.bands["65+"], yNow.population) },
    oldShares: { under18: pct(oNow.bands["0-17"], oNow.population), over65: pct(oNow.bands["65+"], oNow.population) },
    oldPeak: {
      baseAge: oPeakBase,
      baseCount: persons(old.pyramid, base, oPeakBase),
      latestAge: oPeakLatest,
      latestCount: persons(old.pyramid, latest, oPeakLatest),
      sameCohort: oPeakLatest === oPeakBase + span
    },
    oldGroup: { from: groupFrom, to: groupTo, then: oGroupThen, nowFrom: groupFrom + span, nowTo: groupTo + span, now: oGroupNow, born: { from: base - groupTo - 1, to: base - groupFrom } },
    ewSummary: ewNow,
    ewStep: { younger: step.younger, older: step.older, youngerCount: stepYounger, olderCount: stepOlder, youngerBorn: bornSpan(latest, step.younger), olderBorn: bornSpan(latest, step.older) },
    ewOpen: { males: ew.M[ewOpenIndex][OPEN_AGE], females: ew.F[ewOpenIndex][OPEN_AGE] }
  };
}

export type ExplainerFigures = ReturnType<typeof explainerFigures>;
