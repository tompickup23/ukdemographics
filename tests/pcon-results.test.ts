import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import rawPcon from "../src/data/live/pcon-dataset.json";
import declarations from "../data/raw/manifests/ge2024_declarations.json";
import { majorityFromShares } from "../scripts/lib/pcon-majority.mjs";
import { INDEPENDENT, resultsFromCandidates } from "../scripts/lib/pcon-results.mjs";
import { parseCsv } from "../scripts/lib/csv-parser.mjs";
import { heldPath, loadManifest } from "../scripts/model/lib/inputs.mjs";

// The 2024 result is built from each candidate's votes (correction of 15 December
// 2026). Before then UK Elections' shares added every independent into one
// "Independent" share, so 13 seats showed the wrong winner, runner up or majority.
type Result = { party: string; share: number; votes: number };
type Ge = { results: Result[]; totalVotes: number; winner: string; runnerUp: string; winnerSharePct: number; majorityPp: number };
const file = rawPcon as unknown as { pcons: Record<string, { slug: string; name: string; ge2024: Ge }>; source: string };

/**
 * The 13 seats, as declared. Votes from the House of Commons Library candidacies.csv
 * (https://electionresults.parliament.uk/general-elections/6/candidacies.csv, sha256
 * ad3b5a0a…88ad, read 15 December 2026); `rows` are the winner's and runner up's data
 * rows in that file, counting the header as row 1. Each is corroborated by the source
 * in data/raw/manifests/ge2024_declarations.json. The last column is what the page
 * showed before the correction.
 */
const DECLARED = [
  { code: "E14001086", slug: "bethnal-green-and-stepney", winner: "Labour", w: 15896, runnerUp: "Independent", r: 14207, valid: 46647, majority: 3.6, rows: [290, 291], was: "Labour / Independent, 1.7" },
  { code: "E14001094", slug: "birmingham-hall-green-and-moseley", winner: "Labour", w: 12798, runnerUp: "Independent", r: 7142, valid: 41606, majority: 13.6, rows: [349, 350], was: "Independent / Labour, 3.0" },
  { code: "E14001098", slug: "birmingham-perry-barr", winner: "Independent", w: 13303, runnerUp: "Labour", r: 12796, valid: 37476, majority: 1.4, rows: [377, 378], was: "Independent / Labour, 2.7" },
  { code: "E14001102", slug: "blackburn", winner: "Independent", w: 10518, runnerUp: "Labour", r: 10386, valid: 38887, majority: 0.3, rows: [403, 404], was: "Independent / Labour, 1.5" },
  { code: "E14001118", slug: "bradford-east", winner: "Labour", w: 14098, runnerUp: "Independent", r: 7909, valid: 37216, majority: 16.6, rows: [517, 518], was: "Labour / Independent, 12.6" },
  { code: "E14001120", slug: "bradford-west", winner: "Labour", w: 11724, runnerUp: "Independent", r: 11017, valid: 37081, majority: 1.9, rows: [536, 537], was: "Independent / Labour, 8.6" },
  { code: "E14001213", slug: "east-ham", winner: "Labour", w: 19570, runnerUp: "Independent", r: 6707, valid: 37892, majority: 33.9, rows: [1340, 1341], was: "Labour / Independent, 31.4" },
  { code: "E14001290", slug: "holborn-and-st-pancras", winner: "Labour", w: 18884, runnerUp: "Independent", r: 7312, valid: 38602, majority: 30.0, rows: [2012, 2013], was: "Labour / Independent, 28.2" },
  { code: "E14001305", slug: "islington-north", winner: "Independent", w: 24120, runnerUp: "Labour", r: 16873, valid: 49006, majority: 14.8, rows: [2126, 2127], was: "Independent / Labour, 14.8" },
  { code: "E14001327", slug: "leicester-south", winner: "Independent", w: 14739, runnerUp: "Labour", r: 13760, valid: 41837, majority: 2.3, rows: [2307, 2308], was: "Independent / Labour, 3.1" },
  { code: "E14001416", slug: "oldham-west-chadderton-and-royton", winner: "Labour", w: 13232, runnerUp: "Independent", r: 8256, valid: 38573, majority: 12.9, rows: [3060, 3061], was: "Labour / Independent, 5.0" },
  { code: "E14001433", slug: "preston", winner: "Labour", w: 14006, runnerUp: "Independent", r: 8715, valid: 39993, majority: 13.2, rows: [3221, 3222], was: "Labour / Independent, 11.0" },
  // The runner up stood for Independent Network, a registered party, and both the
  // Commons file and Slough's declaration give that description.
  { code: "E14001477", slug: "slough", winner: "Labour", w: 14666, runnerUp: "Independent Network", r: 11019, valid: 43278, majority: 8.4, rows: [3541, 3542], was: "Labour / Independent, 4.7" },
] as const;

describe("the 13 seats whose combined independent share gave a wrong result", () => {
  it.each(DECLARED)("$slug: winner, runner up and majority as declared", (d) => {
    const p = file.pcons[d.code];
    expect(p.slug).toBe(d.slug);
    const ge = p.ge2024;
    expect(ge.totalVotes).toBe(d.valid);
    expect([ge.winner, ge.results[0].votes]).toEqual([d.winner, d.w]);
    expect([ge.runnerUp, ge.results[1].votes]).toEqual([d.runnerUp, d.r]);
    expect(ge.majorityPp).toBe(d.majority);
    expect(majorityFromShares(d.w / d.valid, d.r / d.valid)).toBe(d.majority);
    expect(ge.winnerSharePct).toBe(Number(((d.w / d.valid) * 100).toFixed(2)));
  });

  it("names a corroborating source for each, read on the same day", () => {
    expect(declarations.seats.map((s) => s.code).sort()).toEqual(DECLARED.map((d) => d.code).sort());
    for (const s of declarations.seats) {
      expect(s.url).toMatch(/^https:\/\//);
      expect(s.seat).toBe(file.pcons[s.code].name);
    }
  });

  it("puts Labour back as the winner in Birmingham Hall Green and Moseley and Bradford West", () => {
    expect(file.pcons.E14001094.ge2024.winner).toBe("Labour");
    expect(file.pcons.E14001120.ge2024.winner).toBe("Labour");
  });
});

describe("every seat's result", () => {
  it("is one entry per candidate, largest first, adding up to the valid vote", () => {
    for (const p of Object.values(file.pcons)) {
      const { results, totalVotes, winner, runnerUp } = p.ge2024;
      expect(results.reduce((s, r) => s + r.votes, 0), p.slug).toBe(totalVotes);
      for (let i = 0; i < results.length; i++) {
        expect(Object.keys(results[i]).sort(), p.slug).toEqual(["party", "share", "votes"]);
        expect(results[i].share, p.slug).toBe(results[i].votes / totalVotes);
        if (i > 0) expect(results[i].votes, p.slug).toBeLessThanOrEqual(results[i - 1].votes);
      }
      expect([winner, runnerUp], p.slug).toEqual([results[0].party, results[1].party]);
    }
  });

  it("labels independents Independent and nothing else", () => {
    // No numbering, ordinal or name is added to tell two independents apart: each
    // row carries its own share instead.
    for (const p of Object.values(file.pcons)) {
      for (const r of p.ge2024.results) expect(r.party, p.slug).not.toMatch(/^Independent\s*(\(|\d|#)/);
    }
    const multi = Object.values(file.pcons).filter((p) => p.ge2024.results.filter((r) => r.party === INDEPENDENT).length > 1);
    expect(multi.length).toBeGreaterThan(90);
  });

  it("names the Commons Library as the source of the votes", () => {
    expect(file.source).toMatch(/House of Commons Library/);
  });
});

describe("resultsFromCandidates", () => {
  const row = (party: string, votes: number, independent = false, position = 0) => ({
    "Constituency geographic code": "E14000000",
    "Election valid vote count": "100",
    "Candidate vote count": String(votes),
    "Candidate result position": String(position),
    "Main party name": party,
    "Candidate is standing as independent": String(independent),
    "Candidate family name": "X",
  });

  it("keeps each independent apart and takes party labels from the matching share", () => {
    const rows = [row("Labour", 40, false, 2), row("", 35, true, 1), row("", 20, true, 3), row("Conservative", 5, false, 4)];
    const out = resultsFromCandidates(rows, { Labour: 0.4, Independent: 0.55, Conservative: 0.05 });
    expect(out).toEqual([
      { party: "Labour", share: 0.4, votes: 40 },
      { party: "Independent", share: 0.35, votes: 35 },
      { party: "Independent", share: 0.2, votes: 20 },
      { party: "Conservative", share: 0.05, votes: 5 },
    ]);
  });

  it("gives a party candidate held under Independent its own party name", () => {
    const rows = [row("Labour", 60), row("Ashfield Independents", 30), row("", 10, true)];
    const out = resultsFromCandidates(rows, { Labour: 0.6, Independent: 0.4 });
    expect(out.map((r) => r.party)).toEqual(["Labour", "Ashfield Independents", "Independent"]);
  });

  it("stops on any disagreement with the held shares or the valid vote", () => {
    expect(() => resultsFromCandidates([row("Labour", 60), row("", 40, true)], { Labour: 0.6, Independent: 0.3 })).toThrow(/Independent/);
    expect(() => resultsFromCandidates([row("Labour", 100)], { Labour: 1, Green: 0 })).toThrow(/no matching candidate/);
    expect(() => resultsFromCandidates([row("Labour", 90)], { Labour: 0.9 })).toThrow(/valid vote count/);
  });
});

// Re-read from the held Commons file where this machine has it (not in CI).
const inputs = loadManifest();
const commons = inputs.inputs.find((i: { id: string }) => i.id === "commons_ge2024_candidacies");
const held = commons ? heldPath(inputs, commons) : null;
describe.skipIf(!held || !existsSync(held))("against the held Commons file", () => {
  it("matches its hash, the pinned rows and every seat's votes", () => {
    const bytes = readFileSync(held!);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(commons!.sha256);
    const rows = parseCsv(bytes.toString("utf8").replace(/^﻿/, "")) as Record<string, string>[];
    for (const d of DECLARED) {
      const [w, r] = d.rows.map((n) => rows[n - 2]);
      expect([w["Constituency geographic code"], Number(w["Candidate vote count"]), w["Candidate result position"]]).toEqual([d.code, d.w, "1"]);
      expect([r["Constituency geographic code"], Number(r["Candidate vote count"]), r["Candidate result position"]]).toEqual([d.code, d.r, "2"]);
      expect(Number(w["Majority"])).toBe(d.w - d.r);
    }
    for (const [code, p] of Object.entries(file.pcons)) {
      const votes = rows.filter((x) => x["Constituency geographic code"] === code).map((x) => Number(x["Candidate vote count"])).sort((a, b) => b - a);
      expect(p.ge2024.results.map((x) => x.votes), p.slug).toEqual(votes);
    }
  });
});
