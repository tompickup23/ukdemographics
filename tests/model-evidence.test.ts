import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  EVIDENCE_GROUPS,
  errorRows,
  fix2,
  methodologyParts,
  readEvidence,
  schoolCheck,
  signed2,
  v81Evidence,
  validatePublishedBacktest,
  versionLabel,
  type OutOfSample,
} from "../src/lib/model-evidence";
import { CENSUS_SOURCES, CONTROL_TOTAL_SOURCES } from "../src/lib/model-v81-sources";
import { V80_METHODOLOGY } from "../scripts/model/lib/hp-methodology.mjs";

const FIXTURE = resolve("tests/fixtures/model-v81");
const fixtureProjections = JSON.parse(readFileSync(`${FIXTURE}/live/ethnic-projections.json`, "utf8"));

const fixtureJson = (f: string) => JSON.parse(readFileSync(`${FIXTURE}/${f}`, "utf8"));
const liveRangesMeta = (v81Evidence().projections as { rangesMeta?: unknown }).rangesMeta;
/** The fixture folder as evidence files, with the ranges metadata the fixture keeps apart. */
const fixtureFiles = (rangesMeta: unknown = liveRangesMeta) => ({
  projections: { ...fixtureProjections, rangesMeta },
  backtest: fixtureJson("out-of-sample-validation.json"),
  school: fixtureJson("live/school-validation.json"),
  scenarios: fixtureJson("live/projection-scenarios.json"),
});

describe("formatting", () => {
  it("prints two places and a sign as the page always has", () => {
    expect(fix2(1.561)).toBe("1.56");
    expect(fix2(0.865)).toBe("0.86");
    expect(signed2(0.047)).toBe("+0.05");
    expect(signed2(-0.873)).toBe("-0.87");
    expect(signed2(0)).toBe("+0.00");
  });

  it("reads the version number off the model version", () => {
    expect(versionLabel("8.0-out-of-sample-calibrated")).toBe("v8.0");
    expect(versionLabel("8.1")).toBe("v8.1");
    expect(() => versionLabel("candidate")).toThrow();
  });
});

describe("the published v8.1 files", () => {
  const ev = v81Evidence();

  // What the build publishes today. If the data files change, the page changes with them.
  it("reads model v8.1 for every council in England and Wales", () => {
    expect(ev.version).toBe("v8.1");
    expect(ev.counts).toEqual({ all: 318, england: 296, wales: 22 });
    expect(ev.backtest.areasScored).toBe(318);
    expect(ev.backtest.london.n + ev.backtest.outsideLondon.n).toBe(318);
  });

  it("gives the back-test table the page prints", () => {
    const wb = errorRows(ev.backtest.summary)[0];
    expect([wb.label, wb.mae, wb.bias]).toEqual(["White British", "1.41", "+0.24"]);
    expect(fix2(ev.backtest.london.white_british.mae)).toBe("3.99");
    expect(fix2(ev.backtest.outsideLondon.white_british.mae)).toBe("1.11");
  });

  it("gives the School Census check from the 2025/26 edition", () => {
    expect(ev.school.edition).toBe("2025/26");
  });

  it("carries the withdrawn band's check and the uncapped comparison with NEWETHPOP", () => {
    expect(ev.backtest.bandCheck?.capMode).toBe("total");
    expect(ev.backtest.newethpopComparison?.capMode).toBe("none");
    expect(ev.backtest.newethpopComparison?.areas).toBe(316);
    expect(ev.backtest.newethpopComparison?.councils).toBe(318);
    expect(ev.backtest.newethpopComparison?.measures.same).toBe(false);
  });
});

describe("pure readers", () => {
  it("refuses a summary missing a group", () => {
    const s = { ...v81Evidence().backtest.summary } as Record<string, unknown>;
    delete s.mixed;
    expect(() => errorRows(s as OutOfSample["summary"])).toThrow(/mixed/);
  });

  it("finds the worst school group and refuses a file without statistics", () => {
    const byGroup = Object.fromEntries(EVIDENCE_GROUPS.map((g) => [g, { mae: g === "black" ? 9 : 1 }]));
    expect(schoolCheck({ source: "DfE School Census 2025/26 (x.csv)", validationStats: { areaCount: 3, ageSpecificMAE: 2, byGroupAgeSpecific: byGroup } })).toMatchObject({ edition: "2025/26", worstGroup: "black" });
    expect(() => schoolCheck({})).toThrow();
  });
});

describe("methodology parts", () => {
  it("cuts a composed v8.1 string into its parts and loses nothing", () => {
    const text: string = fixtureProjections.methodology;
    const parts = methodologyParts(text);
    for (const key of ["base2021", "estimated", "base2011", "successors", "dimensions", "control", "byYear", "extension", "sources", "cap", "ratios", "brexit", "school"])
      expect(parts[key], key).toBeTruthy();
    expect(parts.intro).toMatch(/^Hamilton-Perry single-year-of-age model, version 8\.1/);
    expect(parts.sources).toMatch(/^Sources: /);
    expect(parts.cap).toMatch(/^Cap mode age-sex: /);
    const joined = [parts.intro, ...Object.entries(parts).filter(([k]) => k !== "intro").map(([, v]) => v)].join(" ");
    expect(joined.replace(/\s+/g, " ")).toBe(text.replace(/\s+/g, " ").trim());
  });

  it("keeps the v8.0 string whole where it has no v8.1 openings", () => {
    const parts = methodologyParts(V80_METHODOLOGY);
    expect(parts.estimated).toBeUndefined();
    expect(parts.control).toBeUndefined();
    expect(parts.base2021).toMatch(/^Census 2021 base from ONS custom dataset/);
  });
});

describe("the v8.1 sources list", () => {
  const sources = methodologyParts(fixtureProjections.methodology).sources ?? "";

  it("names every file the composed sources sentence names, and no other", () => {
    for (const s of CONTROL_TOTAL_SOURCES) expect(sources, s.id).toContain(s.heldAs ?? s.file);
    expect(sources.split("; ").length).toBe(CONTROL_TOTAL_SOURCES.length);
  });

  it("carries a publisher page, a release date and the check made for each control total source", () => {
    for (const s of [...CONTROL_TOTAL_SOURCES, ...CENSUS_SOURCES]) {
      expect(s.url, s.id).toMatch(/^https:\/\/(www\.ons\.gov\.uk|stats\.gov\.wales|www\.nomisweb\.co\.uk)\//);
      expect(s.checked, s.id).toMatch(/14 December 2026/);
      expect(`${s.title} ${s.use} ${s.checked}`, s.id).not.toMatch(/[–—]| - /);
    }
    for (const s of CONTROL_TOTAL_SOURCES) expect(s.released, s.id).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
  });

  // The control totals file is git-ignored; when a candidate run is present its ids are checked.
  const control = resolve("data/model/v81/inputs/control_totals_v81.json");
  it.skipIf(!existsSync(control))("matches the ids of the control totals file the candidate built", () => {
    const meta = JSON.parse(readFileSync(control, "utf8")).meta;
    expect(meta.sources.map((s: { id: string }) => s.id).sort()).toEqual(CONTROL_TOTAL_SOURCES.map((s) => s.id).sort());
  });
});

describe("the evidence reader", () => {
  it("reads a folder of v8.1 files", () => {
    const ev = readEvidence(fixtureFiles());
    expect(ev.version).toBe("v8.1");
    expect(ev.counts).toEqual({ all: 8, england: 6, wales: 2 });
    expect(ev.backtest.london.n + ev.backtest.outsideLondon.n).toBe(8);
    expect(ev.rangesMeta.strata.london.level).toBeNull();
    expect(ev.parts.estimated).toMatch(/^The bases of 16 authorities are estimates/);
    // The alternatives table: two alternatives, ONS 3596 in the English council only.
    expect(ev.alternatives.scenarios.map((x) => x.id)).toEqual(["england-3596", "total-cap"]);
    expect(ev.alternatives.moves.map((m) => `${m.id} ${m.year} ${m.councils}`)).toEqual([
      "england-3596 2031 1", "england-3596 2041 1", "total-cap 2031 2", "total-cap 2041 2",
    ]);
    expect(ev.alternatives.moves.find((m) => m.id === "total-cap" && m.year === 2041)!.median).toBe(-0.8);
  });

  it("stops the build without ranges metadata", () => {
    expect(() => readEvidence(fixtureFiles(null))).toThrow(/rangesMeta is missing/);
  });

  it("stops the build on a file from model v8.0", () => {
    const files = fixtureFiles();
    expect(() => readEvidence({ ...files, projections: { ...(files.projections as object), modelVersion: "8.0-out-of-sample-calibrated" } })).toThrow(/not 8\.1/);
  });

  it("refuses a back-test without the v8.1 breakdowns", () => {
    const { london: _l, outsideLondon: _o, ...v80 } = v81Evidence().backtest;
    expect(validatePublishedBacktest(v80).join("\n")).toMatch(/london is missing/);
  });
});
