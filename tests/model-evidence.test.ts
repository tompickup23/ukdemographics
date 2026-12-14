import { afterEach, describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  EVIDENCE_GROUPS,
  errorRows,
  fix2,
  guardrails,
  liveEvidence,
  methodologyParts,
  modelV81Enabled,
  resetV81Evidence,
  schoolCheck,
  signed2,
  simulationSettings,
  v81Evidence,
  validatePublishedBacktest,
  versionLabel,
  type OutOfSample,
} from "../src/lib/model-evidence";
import { CENSUS_SOURCES, CONTROL_TOTAL_SOURCES } from "../src/lib/model-v81-sources";
import { V80_METHODOLOGY, V80_STOCHASTIC_SENTENCE } from "../scripts/model/lib/hp-methodology.mjs";

const FIXTURE = resolve("tests/fixtures/model-v81");
const fixtureProjections = JSON.parse(readFileSync(`${FIXTURE}/live/ethnic-projections.json`, "utf8"));

const ENV = ["MODEL_V81", "MODEL_V81_CANDIDATE", "PROJECTION_RANGES_DATA"] as const;
const saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
afterEach(() => {
  for (const k of ENV) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  resetV81Evidence();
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

describe("the v8.0 page's figures, read from the live files", () => {
  const ev = liveEvidence();

  // The figures the page typed before it read them. If the data file changes, the
  // page changes with it; this pins what the default build publishes today.
  it("gives the out-of-sample table the page printed", () => {
    expect(ev.rows.map((r) => [r.label, r.mae, r.bias, r.rmse])).toEqual([
      ["White British", "1.56", "+0.05", "2.35"],
      ["White Other", "1.04", "-0.87", "1.35"],
      ["Asian", "0.80", "+0.45", "1.31"],
      ["Black", "0.66", "+0.20", "1.32"],
      ["Mixed", "0.69", "+0.68", "1.04"],
      ["Other", "0.59", "-0.51", "0.86"],
    ]);
  });

  it("gives the guardrail sentences their settings and headline", () => {
    expect(ev.guardrails).toEqual({ ceiling: "1.65", shrinkK: "25", wbiMae: "1.56", wbiBias: "+0.05", areas: 285 });
  });

  it("gives the School Census check", () => {
    expect(ev.school.edition).toBe("2024/25");
    expect(ev.school.areas).toBe(126);
    expect(fix2(ev.school.mae)).toBe("2.36");
    expect(fix2(ev.school.byGroup.white_british.mae)).toBe("6.20");
    expect(ev.school.worstGroup).toBe("white_british");
  });

  it("gives the model version and the simulation settings", () => {
    expect(ev.version).toBe("v8.0");
    expect(ev.simulation).toEqual({ simulations: 1000, sigma: "0.02" });
  });
});

describe("pure readers", () => {
  it("refuses a summary missing a group", () => {
    const s = { ...liveEvidence().oos.summary } as Record<string, unknown>;
    delete s.mixed;
    expect(() => errorRows(s as OutOfSample["summary"])).toThrow(/mixed/);
  });

  it("refuses settings without the ceiling", () => {
    const oos = { ...liveEvidence().oos, settings: { SHRINK_K: 25 } } as unknown as OutOfSample;
    expect(() => guardrails(oos)).toThrow();
  });

  it("finds the worst school group and refuses a file without statistics", () => {
    const byGroup = Object.fromEntries(EVIDENCE_GROUPS.map((g) => [g, { mae: g === "black" ? 9 : 1 }]));
    expect(schoolCheck({ source: "DfE School Census 2025/26 (x.csv)", validationStats: { areaCount: 3, ageSpecificMAE: 2, byGroupAgeSpecific: byGroup } })).toMatchObject({ edition: "2025/26", worstGroup: "black" });
    expect(() => schoolCheck({})).toThrow();
  });

  it("finds no simulation settings in a string without them", () => {
    expect(simulationSettings(V80_METHODOLOGY)).toBeNull();
    expect(simulationSettings(V80_METHODOLOGY + V80_STOCHASTIC_SENTENCE)).toEqual({ simulations: 1000, sigma: "0.02" });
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

describe("the v8.1 edition behind MODEL_V81", () => {
  it("is off by default", () => {
    delete process.env.MODEL_V81;
    expect(modelV81Enabled()).toBe(false);
    expect(v81Evidence()).toBeNull();
  });

  it("reads a candidate folder", () => {
    process.env.MODEL_V81 = "1";
    process.env.MODEL_V81_CANDIDATE = FIXTURE;
    process.env.PROJECTION_RANGES_DATA = "tests/fixtures/projection-ranges.json";
    const ev = v81Evidence()!;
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
    process.env.MODEL_V81 = "1";
    process.env.MODEL_V81_CANDIDATE = FIXTURE;
    delete process.env.PROJECTION_RANGES_DATA;
    expect(() => v81Evidence()).toThrow(/rangesMeta is missing/);
  });

  it("stops the build on the v8.0 live files", () => {
    process.env.MODEL_V81 = "1";
    delete process.env.MODEL_V81_CANDIDATE;
    expect(() => v81Evidence()).toThrow(/not 8\.1/);
  });

  it("refuses the v8.0 back-test as a v8.1 file", () => {
    const errs = validatePublishedBacktest(liveEvidence().oos);
    expect(errs.join("\n")).toMatch(/london is missing/);
  });
});
