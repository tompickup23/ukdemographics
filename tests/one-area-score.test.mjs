import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { LIKE, ONE_AREA_LIMITS, PROPOSAL, proposalApproved, proposalInputs, reportOneArea, requireApproved, scoreOneArea } from "../scripts/model/lib/one-area-score.mjs";
import { LABELS } from "../scripts/model/lib/backtest-score.mjs";
import { peopleFrom } from "../scripts/model/lib/nation-run.mjs";
import { applyFloor, belowFloor, FLOOR } from "../scripts/model/lib/figure-floor.mjs";

const doc = readFileSync(PROPOSAL, "utf8");
const live = (f) => JSON.parse(readFileSync(`src/data/live/${f}`, "utf8"));
const FIVE = Object.keys(ONE_AREA_LIMITS), SIX = ["white_british", "white_other", "asian", "black", "mixed", "other"];
const evidence = live("out-of-sample-validation.json");

describe("the lock", () => {
  const files = proposalInputs(doc);
  const approved = doc.replace(/^\*\*Status: [^*]+\*\*/m, "**Status: approved.**");
  it("opens only on a status line that says approved, and only for the files the note names", () => {
    expect(proposalApproved("")).toBe(false);
    expect(proposalApproved("**Status: proposed, not approved.** ... until this line reads **Status: approved")).toBe(false);
    expect(proposalApproved(approved)).toBe(true);
    expect(Object.keys(files).sort()).toEqual(["backtest/census_2001.json", "backtest/census_2011.json", "backtest/census_2021.json", "backtest/groups.json"]);
    expect(() => requireApproved("", files)).toThrow(/not marked as approved/);
    expect(() => requireApproved(approved, files)).not.toThrow();
    expect(() => requireApproved(approved, { ...files, "backtest/census_2001.json": "0".repeat(64) })).toThrow(/census_2001\.json is not the file/);
  });
});

describe("scoring one area", () => {
  const all = (v) => Object.fromEntries(FIVE.map((g) => [g, typeof v === "function" ? v(g) : v]));
  const row = (error, actual = 5) => ({ error: all(error), actual: all(actual), start: { share2001: all(1), share2011: all(3) } });
  const people = all(5000);
  it("passes at the limit and fails beyond it, either way", () => {
    expect(scoreOneArea(row((g) => ONE_AREA_LIMITS[g]), people).outcome).toBe("pass");
    expect(scoreOneArea(row((g) => -ONE_AREA_LIMITS[g]), people).outcome).toBe("pass");
    const s = scoreOneArea(row((g) => (g === "black" ? -0.63 : 0)), people);
    expect(s).toMatchObject({ outcome: "fail", test1: false, test2: true });
    expect(s.groups.white.test1.pass).toBe(true);
  });
  it("fails a group that does no better than its 2011 share", () => {
    expect(scoreOneArea(row(0.5, 3.5), people)).toMatchObject({ test1: true, test2: false, outcome: "fail" });
  });
  it("refuses other groups, and a group under the floor", () => {
    expect(() => scoreOneArea({ ...row(0), error: { white: 0 } }, people)).toThrow(/the proposal scores/);
    expect(() => scoreOneArea(row(0), { ...people, other: FLOOR - 1 })).toThrow(/other: under the floor/);
  });
  it("prints the miss in people, and the Northern Ireland note states it from unrounded shares", () => {
    // The scored run's own shares, kept in the repo, and the people in the note. Nothing is run again.
    const kept = JSON.parse(readFileSync("docs/model/ni-back-test-2026-12-31.json", "utf8")), r = kept.runs.capped.areas[0];
    const counted = { white: 1840158, asian: 30679, black: 11026, mixed: 14386, other: 6919 };
    const s = scoreOneArea({ ...r, people: peopleFrom(r.predicted, counted) }, counted);
    expect(s.outcome).toBe(kept.scores.capped.outcome);
    for (const g of FIVE) for (const t of ["test1", "test2"]) expect(s.groups[g][t]).toEqual(kept.scores.capped.groups[g][t]);
    // The run file keeps shares to two decimals. The note's people come from the unrounded shares, as
    // rebuilt by the independent check of 31 December 2026, so they are pinned here.
    const note = readFileSync("docs/model/NI_BACKTEST_RESULT.md", "utf8");
    const stated = { white: ["1,851,500", "under 1", "many"], asian: ["31,600", "3", "many"], black: ["5,800", "47", "few"], mixed: ["11,000", "24", "few"], other: ["3,300", "52", "few"] };
    for (const g of FIVE) {
      const [predicted, pct, way] = stated[g];
      expect(note).toContain(`| ${LABELS[g]} | ${predicted} | ${counted[g].toLocaleString("en-GB")} | ${pct} per cent too ${way} |`);
    }
    expect(reportOneArea(s, "Test")).toMatch(/in people {11}5,900 projected, 11,026 counted: 5,126 too few, 46\.5 per cent of the group \(not a test\)/);
  });
  it("says in print that the districts are not tested", () => {
    const text = reportOneArea(scoreOneArea(row(0), people), "Test");
    expect(text).toContain("Districts: not tested");
    for (const g of FIVE) expect(text).toContain(`\n${LABELS[g]}\n`);
    expect(text).not.toMatch(/[–—]| - /);
  });
});

describe("the floor", () => {
  it("gives a figure at 1,000 and not at 999, and loses nobody", () => {
    const people = { white: 90000, asian: 1000, black: 999, other: 12 };
    expect(belowFloor(people)).toEqual(["black", "other"]);
    const shares = applyFloor({ white: 90, asian: 6, black: 3, other: 1 }, people);
    expect(shares).toEqual({ white: 90, asian: 6, all_other: 4 });
    expect(applyFloor({ white: 100 }, { white: 5000 })).toEqual({ white: 100 });
  });
  it("needs a count for every group", () => {
    expect(() => applyFloor({ white: 90, asian: 10 }, { white: 5000 })).toThrow(/no census count for asian/);
    expect(() => belowFloor({ white: undefined })).toThrow(/needs a count/);
  });
});

/** Every England and Wales number in the note, worked out again. Frozen at v8.1, like the criteria. */
describe.skipIf(evidence.edition !== "v8.1")("the proposed limits", () => {
  const site = live("ethnic-projections.json").areas, merged = live("census-2011-successors.json").areas;
  const white = (o) => ({ ...o, white: o.white_british + o.white_other });
  const rest = evidence.areas.filter((r) => r.type !== "London borough").map((r) => {
    const b = merged[r.code] ?? site[r.code].baseline;
    return { type: r.type, name: r.name ?? site[r.code].areaName, people: b.total_population, error: white(r.error), actual: white(r.actual), was: white(Object.fromEntries(SIX.map((g) => [g, (100 * b.groups_absolute[g]) / b.total_population]))) };
  });
  const like = rest.filter((r) => r.people >= LIKE.people && r.was.white >= LIKE.whiteShare);
  const miss = (r, g) => Math.abs(r.error[g]), noChange = (r, g) => Math.abs(r.was[g] - r.actual[g]);
  const limits = (set, p) => Object.fromEntries(FIVE.map((g) => [g, set.map((r) => miss(r, g)).sort((a, b) => a - b)[Math.ceil((p * set.length) / 100) - 1]]));
  const cells = (l) => FIVE.map((g) => l[g].toFixed(2)).join(" | ");

  it("come from the 100 councils by the rule stated", () => {
    expect(doc).toContain(createHash("sha256").update(readFileSync("src/data/live/out-of-sample-validation.json")).digest("hex"));
    expect(like).toHaveLength(LIKE.councils);
    expect(like.filter((r) => r.type === "Welsh authority")).toHaveLength(12);
    expect(limits(like, 99)).toEqual({ ...ONE_AREA_LIMITS });
    for (const g of FIVE) expect(doc).toContain(`| ${LABELS[g]} | ${ONE_AREA_LIMITS[g].toFixed(2)} |`);
    const largest = [...rest].sort((a, b) => b.people - a.people)[0];
    expect(largest.name).toBe("Birmingham");
    expect(doc).toContain(`${largest.name}, had ${largest.people.toLocaleString("en-GB")} people`);
  });

  it("are set beside the other choices", () => {
    const over = (p, w) => rest.filter((r) => r.people >= p && r.was.white >= w);
    for (const [start, set, p] of [["| **100,000 or more people, White 95% or more (proposed)**", like, 99], ["| The same, at 95 in 100", like, 95], ["| 100,000 or more people, White 97% or more", over(100_000, 97), 99], ["| 200,000 or more people, any make-up", over(200_000, 0), 99], ["| All", rest, 99]]) {
      expect(doc).toContain(`${start} | ${set.length} | ${cells(limits(set, p))} |`);
    }
  });

  it("pass the councils they came from at the rates stated", () => {
    const pct = (f) => `${Math.round((100 * like.filter(f).length) / like.length)}%`;
    const one = (r) => FIVE.every((g) => miss(r, g) <= ONE_AREA_LIMITS[g]), two = (r) => FIVE.every((g) => miss(r, g) < noChange(r, g));
    expect(doc).toContain(`| The 100 councils, published back-test | ${pct(one)} | ${pct(two)} | ${pct((r) => one(r) && two(r))} |`);
  });
});

/** Northern Ireland's own census counts, where the files are held. Counts only: no model is run. */
const NI21 = "data/raw/nisra_census_2021/C21005NI.json", NI11 = "data/raw/nisra_census_2011/KS201NILGD.json";
describe.skipIf(!existsSync(NI21) || !existsSync(NI11))("the Northern Ireland counts in the note", () => {
  const read = (f, dim) => { const d = JSON.parse(readFileSync(f, "utf8")); const { index, label } = d.dimension[dim].category; const order = Array.isArray(index) ? index : Object.keys(index).sort((x, y) => index[x] - index[y]); return Object.fromEntries(order.map((k, i) => [label[k], d.value[i]])); };
  it("are NISRA's", () => {
    const b = read(NI21, "ETHNIC_GROUP_INTERMEDIATE"), a = read(NI11, "ETHNIC_GROUP_AGG13"); // Northern Ireland is the first area in KS201NILGD
    const add = (o, ls) => ls.reduce((t, l) => t + o[l], 0);
    const now = { white: add(b, ["White", "Irish Traveller"]), asian: add(b, ["Indian", "Chinese", "Filipino", "Pakistani", "Other Asian"]), black: add(b, ["Black African", "Black Other"]), mixed: b.Mixed, other: add(b, ["Roma", "Arab", "Other ethnicities"]) };
    const was = { white: add(a, ["White", "Irish Traveller"]), asian: add(a, ["Indian", "Chinese", "Pakistani", "Bangladeshi", "Other Asian"]), black: add(a, ["Black Caribbean", "Black African", "Black other"]), mixed: a.Mixed, other: a.Other };
    const total = Object.values(now).reduce((t, v) => t + v, 0);
    expect(Object.values(was).reduce((t, v) => t + v, 0)).toBe(a.All);
    for (const [g, label] of [["white", "White, with Irish Traveller"], ["asian", "Asian"], ["black", "Black"], ["mixed", "Mixed"], ["other", "Other, with Roma and Arab"]]) expect(doc).toContain(`| ${label} | ${now[g].toLocaleString("en-GB")} |`);
    expect(doc).toContain(`Pakistani, with ${b.Pakistani.toLocaleString("en-GB")}`);
    expect(belowFloor(now)).toEqual([]);
    expect(doc).toContain(`${a.All.toLocaleString("en-GB")} people and a White share, with Irish Traveller, of ${((100 * was.white) / a.All).toFixed(2)} per cent`);
    const gap = (g) => Math.abs((100 * now[g]) / total - (100 * was[g]) / a.All).toFixed(2);
    expect(doc).toContain(`White ${gap("white")} points, Asian ${gap("asian")}, Black ${gap("black")}, Mixed ${gap("mixed")} and Other ${gap("other")}`);
    expect(FIVE.filter((g) => Number(gap(g)) > ONE_AREA_LIMITS[g])).toEqual(["white"]);
  });
});
