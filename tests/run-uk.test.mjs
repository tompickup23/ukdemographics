// The UK release's steps as data, the runner's refusals, and what holds the Scottish steps.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { backTestDifferences, outputDifferences, scotlandReady } from "../scripts/model/lib/uk-checks.mjs";
import { SCOTLAND_TREATMENT, treatmentOf } from "../scripts/model/lib/scotland-treatment.mjs";
import { DEFAULT_NATION } from "../scripts/model/lib/nation-config.mjs";
import { LAST_YEAR, projectionYears } from "../scripts/model/lib/projection-years.mjs";
import { UK_OUT, ukPaths, ukSteps, UK_VERSION } from "../scripts/model/lib/uk-steps.mjs";
import { FORECAST_GROUPS } from "../scripts/model/lib/scotland-base.mjs";
import { v81Steps } from "../scripts/model/lib/v81-steps.mjs";
import { badWrites, staleRecords } from "../scripts/model/run_uk.mjs";

const steps = ukSteps(), ids = steps.map((s) => s.id), at = (id) => ids.indexOf(id), step = (id, list = steps) => list.find((s) => s.id === id);

describe("the steps", () => {
  it("are the v8.1 list with the UK steps added, in the contract's order", () => {
    for (const s of v81Steps({ outDir: UK_OUT })) expect(ids, s.id).toContain(s.id);
    const order = ["control-totals", "forward", "second-england-wales", "uk-national-totals", "ni-forecast", "ni-second", "scotland-forecast", "scotland-second", "assemble", "moves"];
    expect(order.map(at)).toEqual([...order.map(at)].sort((a, b) => a - b));
    expect(order.map(at)).not.toContain(-1);
    expect(at("back-test-same")).toBeGreaterThan(at("out-of-sample"));
    expect(ids.at(-1)).toBe("moves");
  });
  it("hold Wales to ONS, and carry the release's version", () => {
    expect(step("control-totals").args.join(" ")).toContain("--wales-control npp-level");
    expect(step("forward").args.join(" ")).toContain(`--model-version ${UK_VERSION}`);
    expect(JSON.stringify(steps)).not.toContain("--model-version 8.1");
  });
  it("make the second figure by the same number of people, and hold each nation to ONS from 2026", () => {
    for (const id of ["second-england-wales", "ni-second", "scotland-second"]) expect(step(id).args.join(" "), id).toContain("--movement gain --births shared");
    for (const id of ["ni-forecast", "ni-second", "scotland-forecast", "scotland-second"]) expect(step(id).args.join(" "), id).toContain("--national-control from-2026");
  });
  it("never make a back-test of Scotland or Northern Ireland", () => {
    for (const s of steps) if (/scotland|northern-ireland/.test((s.args ?? []).join(" "))) expect(s.args.join(" "), s.id).not.toMatch(/back-?test|--score/);
  });
  it("take the last year from one setting", () => {
    for (const id of ["control-totals", "uk-national-totals", "assemble"]) expect(step(id).args.join(" "), id).toContain(`--to ${LAST_YEAR}`);
    expect(DEFAULT_NATION.projectionYears).toEqual(projectionYears());
    expect(projectionYears(2071)).toEqual([2031, 2041, 2051, 2061, 2071]);
    expect(() => projectionYears(2065)).toThrow(/whole number/);
    for (const f of ["lib/uk-steps.mjs", "lib/uk-recheck.mjs", "run_uk.mjs", "build_uk_projections.mjs", "publish_uk.mjs", "report_uk_moves.mjs"]) expect(readFileSync(`scripts/model/${f}`, "utf8"), f).not.toMatch(/2051\D{1,6}2061/);
  });
  it("take three totals one step further in files of their own, and leave every other step as it is without it", () => {
    const on = ukSteps({ scotland: true }), off = ukSteps({ scotland: true, further: null }), added = on.filter((s) => !off.some((o) => o.id === s.id));
    expect(added.map((s) => s.id)).toEqual(["control-totals-2071", "uk-national-totals-2071", "published-2071", "second-2071", "same-to-2061"]);
    for (const o of off) if (o.id !== "assemble") expect(on.find((s) => s.id === o.id), o.id).toEqual(o);
    const before = new Set(off.flatMap((s) => s.writes));
    for (const w of added.flatMap((s) => s.writes)) expect(before.has(w), w).toBe(false);
    expect(added[0].args.join(" ")).toMatch(/--to 2071 --hold-shares-after 2061$/);
    for (const s of added.slice(2, 4)) expect(s.args.join(" ")).toMatch(/--format raw .*--to 2071$/);
    expect(added[3].args.join(" ")).toContain("--movement gain --births shared");
    expect(off.find((s) => s.id === "assemble").args).not.toContain("--totals-to");
  });
  it("write inside the run folder only, and the runner refuses anything else", () => {
    expect(badWrites(steps)).toEqual([]);
    expect(steps.flatMap((s) => s.writes).filter((w) => !w.startsWith(`${UK_OUT}/`))).toEqual([]);
    expect(badWrites([{ id: "x", writes: ["src/data/live/uk-projections.json"] }])).toHaveLength(1);
    expect(badWrites([{ id: "x", writes: ["docs/model/uk-publish-record.json"] }])).toHaveLength(1);
  });
  it("clear records left by a run whose steps were numbered another way", () => {
    const now = steps.map((s, n) => `${String(n + 1).padStart(2, "0")}-${s.id}.run.json`);
    expect(staleRecords([...now, "summary.json", "90-assemble.run.json"], steps)).toEqual(["90-assemble.run.json"]);
  });
  it("give every path a home in the folder asked for", () => expect(ukPaths("elsewhere").release["uk-projections.json"]).toBe("elsewhere/release/uk-projections.json"));
});

describe("Scotland", () => {
  const scottish = ["scotland-base", "scotland-projections", "scotland-forecast", "scotland-second"];
  it("is held until the treatment is settled, and assembled only when it is not held", () => {
    expect(steps.filter((s) => s.heldUntil).map((s) => s.id)).toEqual(scottish);
    expect(step("assemble").args).not.toContain("--with-scotland");
    const open = ukSteps({ scotland: true });
    expect(open.filter((s) => s.heldUntil)).toEqual([]);
    expect(step("assemble", open).args).toContain("--with-scotland");
  });
  it("needs an approved proposal and the same treatment in the runner", () => {
    const text = "**Status: approved.**\n\n**Treatment: hold**\n", t = { id: "hold", noFigure: [] };
    expect(scotlandReady({ proposal: text, treatment: t })).toBe(true);
    expect(scotlandReady({ proposal: text, treatment: null })).toBe(false);
    expect(scotlandReady({ proposal: text, treatment: { ...t, id: "fold" } })).toBe(false);
    expect(scotlandReady({ proposal: "**Status: proposed.**\n\n**Treatment: hold**\n", treatment: t })).toBe(false);
    expect(scotlandReady({ proposal: "", treatment: t })).toBe(false);
  });
  it("is open with the owner's approved proposal, and holds Mixed and Other apart from Arab", () => {
    expect(scotlandReady()).toBe(true);
    expect(SCOTLAND_TREATMENT.id).toBe(treatmentOf(readFileSync("docs/model/SCOTLAND_FORECAST_PROPOSAL.md", "utf8")));
    expect(SCOTLAND_TREATMENT.noFigure).toEqual([]);
    const held = FORECAST_GROUPS.filter((g) => ["mixed", "other"].includes(g.broad) && g.label !== "Arab").map((g) => g.code);
    expect(held).toHaveLength(2);
    expect([...SCOTLAND_TREATMENT.hold].sort()).toEqual(held.sort());
  });
  it("reads a treatment only from a single line", () => {
    expect(treatmentOf("**Treatment: hold**")).toBe("hold");
    expect(treatmentOf("**Treatment: hold**\n**Treatment: fold**")).toBeNull();
    expect(treatmentOf("no line")).toBeNull();
  });
});

describe("the checks between steps", () => {
  it("find an output that is not the committed one", () => {
    const a = { outputs: { base: { sha256: "1" } } };
    expect(outputDifferences(a, a)).toEqual([]);
    expect(outputDifferences(a, { outputs: { base: { sha256: "2" } } })).toHaveLength(1);
    expect(outputDifferences(a, { outputs: {} })).toHaveLength(1);
  });
  it("stop on a back-test that is not there to compare", () => {
    const published = JSON.parse(readFileSync("src/data/live/out-of-sample-validation.json", "utf8"));
    expect(() => backTestDifferences(published, {})).toThrow();
  });
});
