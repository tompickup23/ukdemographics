/**
 * How to read a population pyramid (R956). Every figure the page states is worked out
 * again here from the JSON files themselves, by code that does not share the module's
 * helpers, and the selection rule is pinned. If the data change, these tests say which
 * sentence moved; the rule and the page stay the same.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { EXAMPLE_POPULATION_FLOOR, EXPLAINER_PATH, explainerFigures } from "../src/lib/pyramid-explainer";

type Rows = number[][];
const pyr = JSON.parse(fs.readFileSync("src/data/live/age-pyramids.json", "utf8")) as {
  years: number[];
  englandAndWales: { M: Rows; F: Rows };
  areas: Record<string, { name: string; M: Rows; F: Rows }>;
};
const dens = JSON.parse(fs.readFileSync("src/data/live/ons-mye5-density.json", "utf8")) as { areas: Record<string, { medianAge: number }> };
const est = JSON.parse(fs.readFileSync("src/data/live/population-estimates.json", "utf8")) as { latestYear: number; areas: Record<string, { population: number }> };

const Y = pyr.years;
const last = Y.length - 1;
const at = (a: { M: Rows; F: Rows }, yi: number, age: number) => a.M[yi][age] + a.F[yi][age];
const total = (a: { M: Rows; F: Rows }, yi: number) => a.M[yi].reduce((s, v) => s + v, 0) + a.F[yi].reduce((s, v) => s + v, 0);
const sumAges = (a: { M: Rows; F: Rows }, yi: number, from: number, to: number) => {
  let s = 0;
  for (let k = from; k <= to; k++) s += at(a, yi, k);
  return s;
};
const pct = (part: number, whole: number) => `${((part / whole) * 100).toFixed(1)}%`;
const f = explainerFigures();

describe("how to read a population pyramid: selection rule", () => {
  const eligible = Object.keys(pyr.areas).filter((c) => est.areas[c].population >= EXAMPLE_POPULATION_FLOOR);

  it("uses the latest year of both files and a floor of 50,000", () => {
    expect(est.latestYear).toBe(Y[last]);
    expect(EXAMPLE_POPULATION_FLOOR).toBe(50_000);
    expect(f.eligible).toBe(eligible.length);
    expect(EXPLAINER_PATH).toBe("/population-pyramids/how-to-read/");
  });

  it("picks the lowest and highest ONS median age among eligible councils, with no tie", () => {
    const medians = eligible.map((c) => dens.areas[c].medianAge);
    const lo = Math.min(...medians);
    const hi = Math.max(...medians);
    expect(eligible.filter((c) => dens.areas[c].medianAge === lo)).toEqual([f.young.code]);
    expect(eligible.filter((c) => dens.areas[c].medianAge === hi)).toEqual([f.old.code]);
    expect(f.young.onsMedian).toBe(lo);
    expect(f.old.onsMedian).toBe(hi);
    expect(f.young.name).toBe(pyr.areas[f.young.code].name);
    expect(f.old.name).toBe(pyr.areas[f.old.code].name);
  });

  it("keeps the City of London and the Isles of Scilly out of the choice", () => {
    const small = Object.entries(pyr.areas).filter(([, a]) => /City of London|Isles of Scilly/.test(a.name)).map(([c]) => c);
    expect(small).toHaveLength(2);
    for (const c of small) expect(eligible).not.toContain(c);
    const below = Object.keys(pyr.areas).filter((c) => !eligible.includes(c)).map((c) => pyr.areas[c].name).sort((a, b) => a.localeCompare(b));
    expect(f.below).toEqual(below);
  });

  it("pins the councils the rule picks from the mid-2025 data", () => {
    // A data refresh that changes the pick fails here, so the page's wording is read again.
    expect([f.young.name, f.old.name]).toEqual(["Manchester", "North Norfolk"]);
  });
});

describe("how to read a population pyramid: every figure", () => {
  const young = pyr.areas[f.young.code];
  const old = pyr.areas[f.old.code];
  const ew = pyr.englandAndWales;
  const longest = (a: { M: Rows; F: Rows }, yi: number) => {
    const ages = Array.from({ length: 90 }, (_, k) => k);
    const best = Math.max(...ages.map((k) => at(a, yi, k)));
    const hits = ages.filter((k) => at(a, yi, k) === best);
    expect(hits).toHaveLength(1);
    return hits[0];
  };

  it("states the young council's longest bar, age 17 and age 0", () => {
    const peak = longest(young, last);
    expect(f.youngPeak).toEqual({ age: peak, people: at(young, last, peak), age17: at(young, last, 17), age0: at(young, last, 0) });
  });

  it("follows the young council's age 17 group to the longest bar", () => {
    const back = f.youngPeak.age - 17;
    expect(back).toBeGreaterThan(0);
    expect(f.youngCohort).toEqual({ yearsBack: back, year: Y[last - back], age17: at(young, last - back, 17), now: at(young, last, f.youngPeak.age) });
    // The page says the group grew, which only moves in can explain.
    expect(f.youngCohort!.now).toBeGreaterThan(f.youngCohort!.age17);
  });

  it("states the five year band that holds the longest bar", () => {
    const from = f.youngPeak.age - (f.youngPeak.age % 5);
    const singles = [0, 1, 2, 3, 4].map((k) => at(young, last, from + k));
    expect(f.youngBand).toEqual({ from, to: from + 4, total: singles.reduce((s, v) => s + v, 0), smallest: Math.min(...singles), largest: Math.max(...singles) });
  });

  it("states the shares under 18 and 65 and over for both councils", () => {
    for (const [a, shares, s] of [[young, f.youngShares, f.youngSummary], [old, f.oldShares, f.oldSummary]] as const) {
      const all = total(a, last);
      expect(s.population).toBe(all);
      expect(shares.under18).toBe(pct(sumAges(a, last, 0, 17), all));
      expect(shares.over65).toBe(pct(sumAges(a, last, 65, 90), all));
    }
    // The page says the old council had more people aged 65 and over than children.
    expect(sumAges(old, last, 65, 90)).toBeGreaterThan(sumAges(old, last, 0, 17));
  });

  it("follows the old council's longest bar from the first year to the latest", () => {
    const span = Y[last] - Y[0];
    const baseAge = longest(old, 0);
    const latestAge = longest(old, last);
    expect(f.oldPeak).toEqual({ baseAge, baseCount: at(old, 0, baseAge), latestAge, latestCount: at(old, last, latestAge), sameCohort: latestAge === baseAge + span });
    expect(f.oldPeak.sameCohort).toBe(true);
  });

  it("follows the old council's group aged 50 to 59 in the first year", () => {
    const span = Y[last] - Y[0];
    expect(f.oldGroup.then).toBe(sumAges(old, 0, 50, 59));
    expect(f.oldGroup.now).toBe(sumAges(old, last, 50 + span, 59 + span));
    expect([f.oldGroup.nowFrom, f.oldGroup.nowTo]).toEqual([50 + span, 59 + span]);
    expect(f.oldGroup.now).toBeGreaterThan(f.oldGroup.then);
  });

  it("states England and Wales's sharpest fall between neighbouring ages from 60 to 89, and the birth spans", () => {
    let best = -Infinity;
    let younger = -1;
    for (let k = 60; k <= 88; k++) {
      const drop = at(ew, last, k) - at(ew, last, k + 1);
      if (drop > best) { best = drop; younger = k; }
    }
    expect(f.ewStep.younger).toBe(younger);
    expect(f.ewStep.older).toBe(younger + 1);
    expect(f.ewStep.youngerCount).toBe(at(ew, last, younger));
    expect(f.ewStep.olderCount).toBe(at(ew, last, younger + 1));
    // Aged a at 30 June of year y: born from July of y - a - 1 to June of y - a.
    expect(f.ewStep.youngerBorn).toEqual({ from: Y[last] - younger - 1, to: Y[last] - younger });
    expect(f.ewStep.olderBorn).toEqual({ from: Y[last] - younger - 2, to: Y[last] - younger - 1 });
  });

  it("states the 90 and over bar for England and Wales, longer for women", () => {
    expect(f.ewOpen).toEqual({ males: ew.M[last][90], females: ew.F[last][90] });
    expect(f.ewOpen.females).toBeGreaterThan(f.ewOpen.males);
  });

  it("states both councils' populations and the median ages worked out from single years", () => {
    const median = (a: { M: Rows; F: Rows }) => {
      const p = a.M[last].map((v, k) => v + a.F[last][k]);
      const half = p.reduce((s, v) => s + v, 0) / 2;
      let run = 0;
      for (let k = 0; k < p.length; k++) {
        if (run + p[k] >= half) return k + (half - run) / p[k];
        run += p[k];
      }
      return NaN;
    };
    expect(f.youngSummary.medianAge.toFixed(1)).toBe(median(young).toFixed(1));
    expect(f.oldSummary.medianAge.toFixed(1)).toBe(median(old).toFixed(1));
    expect(f.youngSummary.population).toBe(total(young, last));
    expect(f.oldSummary.population).toBe(total(old, last));
  });
});

describe("how to read a population pyramid: the page", () => {
  const src = fs.readFileSync("src/pages/population-pyramids/how-to-read.astro", "utf8");
  const body = src.split("---").slice(2).join("---").replace(/<style>[\s\S]*<\/style>/, "");

  it("types no figure: every number in the copy comes from an expression", () => {
    const text = body.replace(/\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, " ").replace(/<[^>]+>/g, " ");
    // Ages and thresholds named in the rules (17, 18, 60, 65, 30 June, and the bands 0 to 4 and 5 to 9) are words of the rule, not data.
    const numbers = [...text.replace(/Licence v3\.0/g, "").matchAll(/\d+(?:,\d{3})*(?:\.\d+)?/g)].map((m) => m[0]);
    expect(numbers.filter((x) => !["17", "18", "60", "65", "0", "4", "5", "9", "30"].includes(x))).toEqual([]);
  });

  it("names no exam board", () => {
    expect(src).not.toMatch(/\b(AQA|OCR|Edexcel|Pearson|WJEC|Eduqas|CCEA)\b/);
  });
});
