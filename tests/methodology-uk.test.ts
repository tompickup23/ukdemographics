import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  POOLED, TYPED, furtherStep, limitRows, limitStarts, niEvidence, scotlandEvidence, yearText,
} from "../src/components/methodology/uk-evidence";
import { SCOTTISH_MIXED_OTHER_WARNING, SCOTTISH_PAST_MISSES } from "../src/lib/nation-projections";
import type { ProjectionFiles } from "../src/lib/uk-projection-types";
import { makeFixture } from "./fixtures/uk-projections/make.mjs";

// The UK release text on /methodology/ (src/components/methodology/UkRelease.astro): scores
// from the two scored records, typed figures from the notes that hold them, and the switch.

const read = (f: string) => readFileSync(f, "utf8");
const sha = (f: string) => createHash("sha256").update(readFileSync(f)).digest("hex");
const SCOT = "docs/model/scotland-back-test-2026-12-31.json", NI = "docs/model/ni-back-test-2026-12-31.json";
/** The cells of a markdown table row that starts with the label, after the heading given. */
const row = (note: string, after: string, label: string) => {
  const from = note.indexOf(after);
  expect(from, after).toBeGreaterThan(-1);
  const line = note.slice(from).split("\n").find((l) => l.startsWith(`| ${label} |`));
  expect(line, label).toBeTruthy();
  return line!.split("|").slice(2, -1).map((c) => c.trim());
};

describe("the scored records", () => {
  it("are the ones the release contract names", () => {
    const contract = read("docs/model/UK_RELEASE_CONTRACT.md");
    expect(contract).toContain(sha(SCOT));
    expect(contract).toContain(sha(NI));
  });

  it("give Scotland's result, group by group", () => {
    const s = scotlandEvidence();
    expect(s.rows.map((r) => [r.label, r.miss, r.lean, r.noChange, r.inside, r.tests.map((t) => (t ? "P" : "F")).join("")])).toEqual([
      ["White British", "1.07", "+0.84", "3.11", 24, "PPPP"],
      ["White Other", "0.56", "-0.17", "1.11", 31, "PPPP"],
      ["Asian", "0.28", "+0.07", "0.73", 29, "PPPP"],
      ["Black", "0.12", "+0.02", "0.30", 32, "PPPP"],
      ["Mixed", "0.39", "-0.39", "0.57", 17, "PPPF"],
      ["Other", "0.37", "-0.37", "0.41", 24, "PPPP"],
    ]);
    expect([s.by.mixed.net, s.by.mixed.netPct, s.by.other.net, s.by.other.netPct]).toEqual(["26,627", "46.3", "27,539", "59.1"]);
    expect(s.plainShort).toBe("Mixed (14) and Other (21)");
    expect([s.along, s.gapYears, s.mixed2011, s.mixed2022]).toEqual(["93.4", "10.98", "19,815", "60,899"]);
    expect(s.underFloor.map((r) => r.councils)).toEqual([3, 8, 22, 15, 22]);
  });

  it("give Northern Ireland's result, group by group", () => {
    const n = niEvidence();
    expect(n.rows.map((r) => [r.label, r.projected, r.census, r.miss, r.limit, r.noChange, r.half, r.inside])).toEqual([
      ["White", "97.28", "96.69", "+0.59", "1.35", "1.59", "0.67", true],
      ["Asian", "1.66", "1.61", "+0.05", "0.88", "0.55", "0.44", true],
      ["Black", "0.31", "0.58", "-0.27", "0.62", "0.38", "0.23", false],
      ["Mixed", "0.58", "0.76", "-0.18", "1.04", "0.43", "0.36", true],
      ["Other", "0.17", "0.36", "-0.19", "0.82", "0.23", "0.41", true],
    ]);
  });

  it("stop the build if a record no longer bears out the words", () => {
    const scot = JSON.parse(read(SCOT));
    scot.scores.capped.groups.black.versions.corrected.test4.pass = false;
    expect(() => scotlandEvidence(scot)).toThrow(/disagrees with itself on Black/);
    const ni = JSON.parse(read(NI));
    ni.scores.capped.groups.mixed.insideRange = false;
    expect(() => niEvidence(ni)).toThrow(/no longer Black alone/);
  });
});

describe("figures typed from a note", () => {
  const design = read("docs/model/UK_HORIZON_DESIGN.md");

  it("match the horizon design: the gap table, and the limits with their stars", () => {
    for (const r of TYPED.between) {
      const cells = row(design, "**Would it have held the truth?**", r.label);
      expect([Number.parseInt(cells[0], 10), Number(cells[3]), Number(cells[4])], r.label).toEqual([r.between, r.above, r.below]);
      expect(r.between + r.above + r.below, r.label).toBe(318);
    }
    for (const r of limitRows) expect(r.cells, r.label).toEqual(row(design, "## 3. The backstop", r.label));
    expect(limitStarts).toHaveLength(6);
    expect(Object.keys(POOLED)).toHaveLength(5);
  });

  it("match the note on Welsh totals", () => {
    const note = read("docs/model/UK_NATIONAL_TOTALS.md");
    expect(note).toContain(`multiply women aged 72 by ${TYPED.walesFactors.women72} and women aged 83 by ${TYPED.walesFactors.women83}`);
  });

  it("match the live back-test on councils with few people in a group", () => {
    const bt = JSON.parse(read("src/data/live/out-of-sample-validation.json")), areas = JSON.parse(read("src/data/live/ethnic-projections.json")).areas;
    for (const [g, n] of Object.entries(TYPED.smallCouncils))
      expect(bt.areas.filter((a: any) => a.type !== "London borough" && (a.actual[g] * areas[a.code].current.total_population) / 100 < 500).length, g).toBe(n);
  });
});

describe("the projected years", () => {
  it("come from the horizon design, and a further decade fits with no edit", () => {
    const now = yearText([2021, 2031, 2041, 2051, 2061]), more = yearText([2021, 2031, 2041, 2051, 2061, 2071]);
    expect(now.labels.map((l) => [l.years, l.label])).toEqual([["2031", "Tested step"], ["2041", "Carried on"], ["2051 and 2061", "Illustration"]]);
    expect(now.spans).toBe("2021 to 2041, 2031 to 2051 and 2041 to 2061");
    expect([more.last, more.labels[2].years, more.spans]).toEqual([2071, "2051, 2061 and 2071", "2021 to 2041, 2031 to 2051, 2041 to 2061 and 2051 to 2071"]);
    expect(more.labels.map((l) => l.rests)).toEqual(now.labels.map((l) => l.rests));
  });

  it("are not typed into the UK text as an end year", () => {
    expect(read("src/components/methodology/UkRelease.astro")).not.toMatch(/20[56]1/);
  });
});

describe("Mixed and Other in Scotland", () => {
  const proposal = read("docs/model/SCOTLAND_FORECAST_PROPOSAL.md"), page = read("src/components/methodology/UkRelease.astro");

  it("has the warning and the past misses word for word as approved, and the page shows both", () => {
    for (const s of [SCOTTISH_MIXED_OTHER_WARNING, SCOTTISH_PAST_MISSES]) expect(proposal.replace(/\s+/g, " ").replaceAll("> ", ""), s).toContain(s);
    expect(page).toContain("{SCOTTISH_MIXED_OTHER_WARNING}");
    expect(page).toContain("{SCOTTISH_PAST_MISSES}");
    expect(page).not.toMatch(/data-gap|<mark>/i);
  });

  it("gives Scotland's part of the UK's two groups as the proposal works it out", () => {
    expect(proposal).toContain(`Scotland holds ${TYPED.scottishPart.mixed} per cent of the UK's Mixed people and ${TYPED.scottishPart.other} per cent of Other`);
  });

  it("the past misses agree with the scored record", () => {
    const miss = Object.fromEntries(scotlandEvidence().rows.map((r) => [r.label, r.miss]));
    expect(SCOTTISH_PAST_MISSES).toContain(`White British share of a council by ${miss["White British"]} percentage points on average, White Other by ${miss["White Other"]}, Asian by ${miss.Asian} and Black by ${miss.Black}.`);
  });
});

describe("the further step", () => {
  const further = makeFixture("further") as unknown as ProjectionFiles;
  it("is read from the file, and absent where the file has none", () => {
    expect(furtherStep(makeFixture("complete") as unknown as ProjectionFiles)).toBeNull();
    const t = further.uk.totals.K04000001.published!.years["2071"]!;
    expect(furtherStep(further)).toMatchObject({
      year: "2071", label: "Illustration, fifty years on", names: "England and Wales, England, and Wales", councils: t.areasInTotal, stopped: t.filledFromSecond.length, neitherCount: 1,
      neither: further.published.areas[t.neitherFigure![0]].areaName,
    });
  });
});

describe("the words", () => {
  const text = ["UkRelease.astro", "uk-evidence.ts"].map((f) => read(`src/components/methodology/${f}`)).join("\n");

  it("carry the approved sentences and no dash", () => {
    expect(text).toContain("No test reaches this year. These are two ways of carrying the last decade forward. They are not a highest and a lowest, and the outcome can fall outside both.");
    expect(text).toContain("tested on one area over one decade");
    expect(text).toContain("A model with nothing fitted passes the same two tests.");
    expect(text).not.toMatch(/[–—]|&[mn]dash;| - /);
  });

  it("do not carry the sentence on migration that overstates the evidence", () => {
    expect(text).not.toMatch(/births and migration|do not explain|does not explain|likeliest/i);
  });
});
