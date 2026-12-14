/**
 * The alternatives to the central projection (src/lib/projection-scenarios.ts) and the step that writes
 * it (scripts/model/lib/projection-scenarios.mjs). The rule: in every council and year the
 * central scenario equals the central projection exactly. Checked on a synthetic fixture
 * here, so it runs in CI; and on a candidate run where one is on disk (MODEL_CANDIDATE, or
 * data/model/v81 by default), which CI does not have.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  SCENARIO_DEFS,
  buildScenarios,
  centralMismatches as builderMismatches,
  extensionAfter,
  sixGroupShares as sixGroupSharesJs,
} from "../scripts/model/lib/projection-scenarios.mjs";
import {
  MOVE_BIN_LABELS,
  alternativesMoves,
  centralMismatches,
  validateScenariosFile,
  type ProjectionsFile,
  type ScenariosFile,
} from "../src/lib/projection-scenarios";

const sixGroupShares = (eth: Record<string, number>, total: number) => sixGroupSharesJs(eth, total) as Record<string, number>;

// ---- a synthetic run: one English and one Welsh council ----
const eth = (wbi: number, pak: number, baf: number) => ({ WBI: wbi, PAK: pak, BAF: baf, WIR: 3 });
const timeline = (shift: number) => ({
  "2021": { total: 1000, eth: eth(800, 100, 97) },
  "2031": { total: 1003 + shift, eth: eth(780 + shift, 120, 100) },
  "2041": { total: 1013 + shift, eth: eth(760 + shift, 140, 110) },
  "2051": { total: 1023 + shift, eth: eth(740 + shift, 160, 120) },
  "2061": { total: 1033 + shift, eth: eth(720 + shift, 180, 130) },
});
const raw = (capMode: string, shift: number, codes = ["E06000001", "W06000015"]) => ({
  capMode,
  areas: Object.fromEntries(codes.map((c) => [c, timeline(shift)])),
});
const detRaw = raw("age-sex", 0);
const sensitivity: { capMode: string; areas: Record<string, ReturnType<typeof timeline>> } = { ...raw("age-sex", 7), areas: { ...raw("age-sex", 7).areas, W06000015: timeline(0) } };
const totalCap = raw("total", -5);
const projectionsFrom = (r: typeof detRaw): ProjectionsFile => ({
  modelVersion: "8.1",
  areas: Object.fromEntries(Object.entries(r.areas).map(([code, t]) => [code, {
    areaName: code,
    current: { groups: sixGroupShares(t["2021"].eth, t["2021"].total) },
    projections: Object.fromEntries(["2031", "2041", "2051", "2061"].map((y) => [y, sixGroupShares(t[y as "2031"].eth, t[y as "2031"].total)])),
  }])),
});
const ctMeta = (england: string, ends: number) => ({
  label: england,
  meta: {
    assumptions: [
      `After mid-${ends} each cell's growth ratio since mid-2025 is extended in a straight line from its mid-${ends - 4} to mid-${ends} change and held at the mid-${ends} value where the line would go negative. This is UKD's assumption; the ${england} ends at mid-${ends}.`,
      "After mid-2047 each cell's growth ratio since mid-2025 is extended in a straight line from its mid-2043 to mid-2047 change and held at the mid-2047 value where the line would go negative. This is UKD's assumption; the Welsh Government projection ends at mid-2047.",
    ],
  },
});
const candidate = projectionsFrom(detRaw);
const build = () => buildScenarios({
  candidate, detRaw, sensitivity, totalCap,
  controlTotals: ctMeta("SNPP", 2047), controlTotals3596: ctMeta("3596", 2050),
}) as unknown as ScenariosFile;

describe("projection scenarios: the build step", () => {
  it("rebuilds the central projection exactly from the forward model's counts", () => {
    const doc = build();
    expect(builderMismatches(doc, candidate)).toEqual([]);
    expect(centralMismatches(doc, candidate)).toEqual([]);
    expect(validateScenariosFile(doc, candidate)).toEqual([]);
  });

  it("keeps the forward model's rounding", () => {
    // 1/3 to two places, Math.round half up, as toSimple() in run_hp_single_year.mjs.
    expect(sixGroupShares({ WBI: 1 }, 3).white_british).toBe(33.33);
    expect(sixGroupShares({ WBI: 1 }, 8).white_british).toBe(12.5);
    expect(sixGroupShares({ WBI: 0 }, 0)).toEqual({ white_british: 0, white_other: 0, asian: 0, black: 0, mixed: 0, other: 0 });
  });

  it("names every alternative by what differs, and runs ONS 3596 for England only", () => {
    const doc = build();
    expect(doc.scenarios.map((s) => s.id)).toEqual(["central", "england-3596", "total-cap"]);
    expect(doc.scenarios[0].differs).toBeNull();
    for (const s of doc.scenarios.slice(1)) expect(s.differs).toMatch(/instead of/);
    expect(Object.keys(doc.areas.E06000001)).toEqual(["central", "england-3596", "total-cap"]);
    expect(Object.keys(doc.areas.W06000015)).toEqual(["central", "total-cap"]);
    for (const d of SCENARIO_DEFS) for (const w of [d.label, d.differs ?? ""]) expect(w).not.toMatch(/[–—]| - /);
  });

  it("reads where each control totals file becomes a straight-line extension", () => {
    expect(extensionAfter(ctMeta("SNPP", 2047), "E")).toBe(2047);
    expect(extensionAfter(ctMeta("3596", 2050), "E")).toBe(2050);
    expect(extensionAfter(ctMeta("3596", 2050), "W")).toBe(2047);
    const doc = build();
    expect(doc.scenarios.find((s) => s.id === "england-3596")!.extensionAfter).toEqual({ E: 2050 });
  });

  it("refuses raw files run with the wrong cap mode", () => {
    expect(() => buildScenarios({ candidate, detRaw, sensitivity, totalCap: raw("age-sex", 0), controlTotals: {}, controlTotals3596: {} })).toThrow(/total-cap/);
  });

  it("refuses a council missing from an alternative run", () => {
    const short = raw("total", 0, ["E06000001"]);
    expect(() => buildScenarios({ candidate, detRaw, sensitivity, totalCap: short, controlTotals: {}, controlTotals3596: {} })).toThrow(/W06000015: not in the total-cap run/);
  });
});

describe("projection scenarios: the consistency rule", () => {
  it("catches one group in one year moved by 0.01", () => {
    const doc = build();
    doc.areas.E06000001.central["2041"].shares.asian += 0.01;
    const bad = centralMismatches(doc, candidate);
    expect(bad).toHaveLength(1);
    expect(bad[0]).toMatch(/^E06000001 2041 asian:/);
    expect(builderMismatches(doc, candidate)).toEqual(bad);
  });

  it("catches a missing year, an extra year, a missing council and an extra council", () => {
    const doc = build();
    delete (doc.areas.E06000001.central as Record<string, unknown>)["2061"];
    (doc.areas.W06000015.central as Record<string, unknown>)["2071"] = doc.areas.W06000015.central["2061"];
    doc.areas.E09000001 = doc.areas.E06000001;
    const cand = structuredClone(candidate);
    cand.areas.E06000002 = cand.areas.E06000001;
    const bad = centralMismatches(doc, cand);
    expect(bad).toEqual(expect.arrayContaining([
      "E06000001 2061: no central scenario",
      "W06000015 2071: central scenario has a year the projection does not",
      "E06000002: no central scenario",
      "E09000001: scenario for a council with no central projection",
    ]));
    expect(builderMismatches(doc, cand).sort()).toEqual(bad.sort());
  });

  it("validation also refuses a scenario outside its countries, an unknown id and a version mismatch", () => {
    const doc = build();
    doc.areas.W06000015["england-3596"] = doc.areas.W06000015.central;
    doc.areas.W06000015.invented = doc.areas.W06000015.central;
    doc.modelVersion = "8.0";
    const errs = validateScenariosFile(doc, candidate);
    expect(errs).toEqual(expect.arrayContaining([
      "W06000015: england-3596 covers E only",
      "W06000015: unknown scenario invented",
      "model version 8.0, projections 8.1",
    ]));
  });
});

describe("projection scenarios: the methodology table", () => {
  it("gives each alternative's move in the White British share, alternative minus central", () => {
    const file = build();
    const rows = alternativesMoves(file, candidate);
    // ONS 3596 is English only: one council. One adjustment per council covers both.
    expect(rows.map((r) => `${r.id} ${r.year} ${r.councils}`)).toEqual([
      "england-3596 2031 1", "england-3596 2041 1", "england-3596 2051 1", "england-3596 2061 1",
      "total-cap 2031 2", "total-cap 2041 2", "total-cap 2051 2", "total-cap 2061 2",
    ]);
    const r = rows.find((x) => x.id === "england-3596" && x.year === 2031)!;
    const want = file.areas.E06000001["england-3596"]["2031"].shares.white_british - file.areas.E06000001.central["2031"].shares.white_british;
    expect(r.median).toBe(Math.round(want * 100) / 100);
    expect(r.lowerQuartile).toBe(r.median);
    expect(r.counts.reduce((t, n) => t + n, 0)).toBe(r.councils);
    expect(r.counts).toHaveLength(MOVE_BIN_LABELS.length);
  });

  it("bins the size of the move whichever way it goes, and drops a council past its published years", () => {
    const file = structuredClone(build());
    const cand = structuredClone(candidate);
    file.areas.E06000001["total-cap"]["2031"].shares.white_british = file.areas.E06000001.central["2031"].shares.white_british - 2.5;
    file.areas.W06000015["total-cap"]["2031"].shares.white_british = file.areas.W06000015.central["2031"].shares.white_british + 0.7;
    const rows = alternativesMoves(file, cand);
    expect(rows.find((x) => x.id === "total-cap" && x.year === 2031)!.counts).toEqual([0, 1, 0, 1]);
    // A group running away by 2051 (projection-plausibility.ts): the council leaves 2051 and 2061.
    cand.areas.E06000001.projections!["2051"] = { ...cand.areas.E06000001.projections!["2051"], other: 40 };
    file.areas.E06000001.central["2051"].shares.other = 40;
    const later = alternativesMoves(file, cand);
    expect(later.find((x) => x.id === "total-cap" && x.year === 2051)!.councils).toBe(1);
    expect(later.some((x) => x.id === "england-3596" && x.year === 2051)).toBe(false);
  });
});

describe("projection scenarios: the candidate", () => {
  // The real candidate, where one is on disk (not in CI).
  const dir = path.resolve(process.env.MODEL_CANDIDATE ?? "data/model/v81");
  const have = existsSync(path.join(dir, "live", "projection-scenarios.json"));
  it.skipIf(!have)("on the candidate run: central equals the central projection in every council and year", () => {
    const file = JSON.parse(readFileSync(path.join(dir, "live", "projection-scenarios.json"), "utf8"));
    const proj = JSON.parse(readFileSync(path.join(dir, "live", "ethnic-projections.json"), "utf8"));
    expect(centralMismatches(file, proj)).toEqual([]);
    expect(validateScenariosFile(file, proj)).toEqual([]);
    const projected = Object.values(proj.areas as Record<string, { projections?: unknown }>).filter((a) => a.projections).length;
    expect(Object.keys(file.areas)).toHaveLength(projected);
  });
});
