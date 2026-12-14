import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import ledger from "../src/data/lookups/projection-claims.json";
import projections from "../src/data/live/ethnic-projections.json";
import outOfSample from "../src/data/live/out-of-sample-validation.json";
import schoolValidation from "../src/data/live/school-validation.json";
import {
  RULES,
  carriedField,
  countOccurrences,
  derive,
  roundHalfUp,
  searchableText,
  supports,
  type Claim,
  type ModelOutputs,
} from "../src/lib/projection-claims";
import { getAreasBelowWhiteBritishMajority } from "../src/lib/ethnic-projections";
import { getPublicPlaceAreas } from "../src/lib/site";

/**
 * The projection figures ledger (src/data/lookups/projection-claims.json): every figure
 * typed by hand into published copy that comes from the projection model, recomputed
 * from the model's outputs by the rule the ledger names.
 *
 * When the model is rerun this test fails on every sentence whose figure moved, and
 * scripts/check/projection-claims-report.mjs lists them against a candidate run before
 * it is published. Companion to tests/findings-figures.test.ts and
 * tests/findings-audit.test.ts, which read the figure out of each sentence with a
 * pattern; this one declares each figure once, as data, so a candidate can be checked
 * without the site being built.
 *
 * Status current: the quote must be in the file and the rule must give the printed
 * figure within its rounding. Historical (the release diary, superseded runs a sentence
 * reports as such): the quote must be in the file; the figure never moves. Unreproduced
 * (no stored output gives it): the quote must be in the file, and the figure is skipped
 * with a warning.
 */

const model: ModelOutputs = {
  projections: projections as any,
  outOfSample,
  schoolValidation,
};
const claims = (ledger as { claims: Claim[] }).claims;
const texts = new Map<string, string>();
const text = (file: string) => {
  if (!texts.has(file)) texts.set(file, searchableText(file, fs.readFileSync(path.resolve(file), "utf8")));
  return texts.get(file)!;
};

describe("projection figures ledger: shape", () => {
  it("gives every claim a unique id, an existing file and a known status and source", () => {
    const ids = new Set<string>();
    for (const c of claims) {
      expect(ids.has(c.id), c.id).toBe(false);
      ids.add(c.id);
      expect(fs.existsSync(path.resolve(c.file)), c.file).toBe(true);
      expect(["current", "historical", "unreproduced"]).toContain(c.status);
      expect(["ethnic-projections", "out-of-sample-validation", "school-validation"]).toContain(c.source);
    }
  });

  it("gives every current claim a known rule and a tolerance equal to its printed rounding", () => {
    for (const c of claims.filter((x) => x.status === "current")) {
      expect(c.derivation, c.id).not.toBeNull();
      expect(Object.keys(RULES), c.id).toContain(c.derivation!.rule);
      const rounding = Number((0.5 * 10 ** -c.decimals).toFixed(c.decimals + 1));
      expect([0, rounding], c.id).toContain(c.tolerance);
    }
  });

  it("records what an unreproduced figure gives today, and keeps no rule on a historical one", () => {
    for (const c of claims) {
      if (c.status === "unreproduced") expect("got" in c, c.id).toBe(true);
      if (c.status === "historical") expect(c.derivation, c.id).toBeNull();
    }
  });

  it("holds no dash a reader would see in a quote, a printed value or a description", () => {
    for (const c of claims) {
      for (const s of [c.quote, c.printed, c.of, c.note ?? ""]) {
        expect(s, c.id).not.toMatch(/[–—]| - /);
      }
    }
  });
});

describe("projection figures ledger: each quote is still in its file", () => {
  for (const c of claims) {
    it(`${c.id}: ${c.printed}`, () => {
      // A figure the page computes at build time is a {expression} in its template, not typed.
      if (c.readAtBuild) {
        expect(fs.existsSync(path.resolve(c.readAtBuild)), c.readAtBuild).toBe(true);
        expect(c.quote, "a figure read at build time is an expression in the quote").toMatch(/\{[^}]+\}/);
      } else expect(c.quote, "printed value is part of the quote").toContain(c.printed);
      const n = countOccurrences(text(c.file), c.quote);
      expect(n, `${c.file}: "${c.quote}" not found; update the ledger with the prose`).toBe(c.occurrences ?? 1);
    });
  }
});

describe("projection figures ledger: each current figure recomputed from the model outputs", () => {
  for (const c of claims) {
    if (c.status === "historical") continue;
    if (c.status === "unreproduced") {
      it.skip(`${c.id}: ${c.printed} (unreproduced)`, () => {});
      continue;
    }
    it(`${c.id}: ${c.printed}, ${c.of}`, () => {
      const got = derive(model, c.derivation!);
      expect(got, `${c.id}: the rule gave no figure`).not.toBeNull();
      expect(
        supports(c, got),
        `${c.file}: "${c.quote}" prints ${c.printed}; the data gives ${roundHalfUp(got!, c.decimals)} (${got})`,
      ).toBe(true);
    });
  }

  const unreproduced = claims.filter((c) => c.status === "unreproduced");
  if (unreproduced.length > 0) {
    console.warn(
      `projection-claims: ${unreproduced.length} figures have no stored output to recompute them from and are skipped:\n` +
        unreproduced.map((c) => `  ${c.id} ${c.printed} (${c.file})`).join("\n"),
    );
  }
});

/**
 * A candidate run can drop a field the live file always has: the forward model leaves a
 * group out of a 20-group detail record when its projected count is zero, which gave
 * NaN for arab-population-projections-05 against the v8.1 candidate. No claim may
 * evaluate to NaN or Infinity: it gives a finite figure, none ("check by hand"), or an
 * error the report prints.
 */
function finiteOrNone(m: ModelOutputs): string[] {
  const bad: string[] = [];
  for (const c of claims) {
    if (!c.derivation || c.status === "historical") continue;
    let v: number | null;
    try {
      v = derive(m, c.derivation);
    } catch {
      continue; // reported as an error by the candidate report, never as a figure
    }
    if (v != null && !Number.isFinite(v)) bad.push(`${c.id}: ${v}`);
  }
  return bad;
}

describe("projection figures ledger: no claim evaluates to NaN against a candidate", () => {
  it("treats a group missing from a detail record as a share of 0", () => {
    const sparse = structuredClone(projections) as any;
    let i = 0;
    for (const a of Object.values(sparse.areas) as any[]) {
      if (!a.projections_detail) continue;
      // Drop a different group from each area, in every year, as the model does when a count is zero.
      const keys = Object.keys(a.projections_detail["2051"] ?? {});
      if (!keys.length) continue;
      const g = keys[i++ % keys.length];
      for (const y of Object.keys(a.projections_detail)) delete a.projections_detail[y][g];
      if (a.current?.groups_detail) delete a.current.groups_detail[g];
    }
    expect(i).toBeGreaterThan(0);
    expect(finiteOrNone({ ...model, projections: sparse })).toEqual([]);
    const arab = claims.find((c) => c.id === "arab-population-projections-05")!;
    expect(Number.isFinite(derive({ ...model, projections: sparse }, arab.derivation!))).toBe(true);
  });

  it("refuses NaN from a rule rather than returning it", () => {
    const broken = structuredClone(projections) as any;
    for (const a of Object.values(broken.areas) as any[]) if (a.current) a.current.total_population = Number.NaN;
    for (const c of claims) {
      if (!c.derivation || c.status === "historical") continue;
      let v: number | null = null;
      try {
        v = derive({ ...model, projections: broken }, c.derivation);
      } catch {
        continue;
      }
      expect(v == null || Number.isFinite(v), c.id).toBe(true);
    }
  });

  const held = process.env.PROJECTION_CANDIDATE ?? "data/model/v81/live/ethnic-projections.json";
  it.skipIf(!fs.existsSync(held))(`on the held candidate (${held}), when it is on disk`, () => {
    const cand = JSON.parse(fs.readFileSync(held, "utf8"));
    expect(finiteOrNone({ ...model, projections: cand })).toEqual([]);
  });
});

describe("projection figures ledger: rules agree with the site's own", () => {
  it("counts below half with the function the homepage and national page use", () => {
    for (const year of [2041, 2051, 2061]) {
      expect(derive(model, { rule: "countAreasBelow", year })).toBe(getAreasBelowWhiteBritishMajority(year).count);
      expect(derive(model, { rule: "countPublishable", year })).toBe(getAreasBelowWhiteBritishMajority(year).covered);
    }
  });

  it("weights over every area in the file, which is the set of public place pages", () => {
    expect(Object.keys((projections as any).areas).sort()).toEqual(getPublicPlaceAreas().map((a) => a.areaCode).sort());
  });
});

describe("projection figures ledger: a moved figure is caught", () => {
  it("fails the Birmingham 2051 claims, and only claims that read it, when the projection moves", () => {
    const moved = structuredClone(projections) as any;
    moved.areas.E08000025.projections["2051"].white_british = 12.3;
    const m: ModelOutputs = { ...model, projections: moved };
    const failing = claims
      .filter((c) => c.status === "current" && !supports(c, derive(m, c.derivation!)))
      .map((c) => c.quote);
    expect(failing).toContain("Hamilton-Perry projects 14.9% by 2051");
    expect(failing).toContain("| 2051 | 14.9% |");
    expect(failing).toContain('stat_value: "43% → 15%"');
    // "under 15%" still holds at 12.3%.
    expect(failing).not.toContain('headline: "Birmingham: 43% White British today, projected under 15% by 2051"');
    // Birmingham also sits in the weighted current-run share and in the band-miss count.
    expect([...new Set(failing)].sort()).toEqual(
      [
        "Hamilton-Perry projects 14.9% by 2051",
        "| 2051 | 14.9% |",
        'stat_value: "43% → 15%"',
        "The Hamilton-Perry model projects 14.9% White British by 2051",
        "across the 263 areas the current model produces 2051 is 54.3%",
        "the published 2051 share of 56.3% falls to 54.3% across the 263 areas the current model actually produces",
        "The projection falls outside its own band in 8% of area-years, down from 71%",
        "45 of the 68 are under a quarter of a percentage point",
        "68 area-years have a band that fails to contain its own estimate",
        "those bands are withheld too, and the figure is the 8% described above",
      ].sort(),
    );
  });
});

describe("projection figures ledger: a field the candidate did not write is not compared", () => {
  // A model run that stops before enrichment and the stochastic run keeps the live file's
  // religion, cohort-component endpoint and bands. The v8.1 candidate of 14 December 2026
  // did: Burnley's 95% band and cohort-component figure read as unchanged, and the
  // band-miss count moved only because new projections met old bands.
  const rerun = () => {
    const cand = structuredClone(projections) as any;
    for (const a of Object.values(cand.areas) as any[]) {
      for (const y of Object.keys(a.projections ?? {})) {
        if (a.projections[y]?.white_british != null) a.projections[y].white_british += 0.5;
      }
      if (a.modelSpread2051?.hamiltonPerry != null) a.modelSpread2051.hamiltonPerry += 0.5;
    }
    return { ...model, projections: cand } as ModelOutputs;
  };
  const byId = (id: string) => claims.find((c) => c.id === id)!;

  it("names the field for claims that read religion, the bands or the cohort-component endpoint", () => {
    const cand = rerun();
    expect(carriedField(model, cand, byId("blackburn-minority-wb-2027-28").derivation!)).toBe("confidenceBand2051.ci95.0");
    expect(carriedField(model, cand, byId("blackburn-minority-wb-2027-30").derivation!)).toBe("modelSpread2051.cohortComponent");
    expect(carriedField(model, cand, byId("birmingham-demographic-transformation-12").derivation!)).toBe("religion.2051.Muslim");
    expect(carriedField(model, cand, byId("birmingham-demographic-transformation-13").derivation!)).toBe("religion");
    expect(carriedField(model, cand, byId("methodology-68").derivation!)).toBe("stochastic");
  });

  it("passes claims on fields the run rewrote, and Census fields", () => {
    const cand = rerun();
    for (const id of ["blackburn-minority-wb-2027-27", "birmingham-demographic-transformation-03", "86-areas-minority-wbi-2051-01", "arab-population-projections-05"]) {
      expect(carriedField(model, cand, byId(id).derivation!), id).toBeNull();
    }
    expect(carriedField(model, cand, { rule: "areaValue", area: "E08000025", path: ["current", "census_groups|groups", "white_british"] })).toBeNull();
  });

  it("passes a field once any area's value differs", () => {
    const cand = rerun();
    (cand.projections.areas as any).E07000117.confidenceBand2051.ci95[0] = 40;
    expect(carriedField(model, cand, byId("blackburn-minority-wb-2027-28").derivation!)).toBeNull();
  });
});
