/**
 * The test for a nation projected as one area: docs/model/NI_NATIONAL_PROPOSAL.md.
 *
 * The limits are that note's, taken from the England and Wales back-test before
 * any Northern Ireland run, and tests/one-area-score.test.mjs works them out again.
 * The scored run is locked until the note says it is approved, and it only takes the
 * input files whose sha256 the note lists.
 */
import { LABELS, missInPeople, peopleLine, RANGE } from "./backtest-score.mjs";
import { belowFloor } from "./figure-floor.mjs";

export const PROPOSAL = "docs/model/NI_NATIONAL_PROPOSAL.md";

/** Which England and Wales councils the limits come from: outside London, by their 2011 census. */
export const LIKE = Object.freeze({ people: 100_000, whiteShare: 95, councils: 100 });

/** Test 1: the largest miss allowed, in points of share, whichever way it goes. */
export const ONE_AREA_LIMITS = Object.freeze({ white: 1.35, asian: 0.88, black: 0.62, mixed: 1.04, other: 0.82 });

const EPS = 1e-9;

/** Approved only where the note says so in its status line. Anything else keeps the run locked. */
export const proposalApproved = (text) => /^\*\*Status: approved\b/m.test(text) && !/^\*\*Status: proposed/m.test(text);

/** The input files the note names, as { "backtest/census_2001.json": sha256 }. */
export function proposalInputs(text) {
  const out = Object.fromEntries([...text.matchAll(/^\| `(backtest\/[\w.]+)` \|.*\| `([0-9a-f]{64})` \|$/gm)].map((m) => [m[1], m[2]]));
  if (!Object.keys(out).length) throw new Error(`${PROPOSAL} names no input file`);
  return out;
}

/** Stops a scored run that is not approved, or whose inputs are not the ones the note lists. */
export function requireApproved(text, files) {
  if (!proposalApproved(text)) throw new Error(`${PROPOSAL} is not marked as approved. The one-area test has to be approved before Northern Ireland is scored.`);
  for (const [name, want] of Object.entries(proposalInputs(text))) {
    if (files[name] !== want) throw new Error(`${name} is not the file ${PROPOSAL} names (sha256 ${files[name] ?? "missing"}, expected ${want})`);
  }
}

/**
 * @param {object} row      the area's row from backTest()
 * @param {object} persons  its persons by group at the latest census
 */
export function scoreOneArea(row, persons) {
  const list = Object.keys(ONE_AREA_LIMITS), given = Object.keys(row.error);
  if (given.length !== list.length || list.some((g) => !given.includes(g))) throw new Error(`the proposal scores ${list.join(", ")}, not ${given.join(", ")}`);
  const small = belowFloor(persons);
  if (small.length) throw new Error(`${small.join(", ")}: under the floor for the whole area, which the proposal does not provide for`);
  const groups = {};
  for (const g of list) {
    const miss = Math.abs(row.error[g]), noChange = Math.abs(row.start.share2011[g] - row.actual[g]);
    const half = RANGE[g].q * (Math.abs(row.start.share2011[g] - row.start.share2001[g]) + RANGE[g].offset);
    groups[g] = {
      error: row.error[g], noChange, half,
      test1: { value: miss, limit: ONE_AREA_LIMITS[g], pass: miss <= ONE_AREA_LIMITS[g] + EPS },
      test2: { value: miss, limit: noChange, pass: miss < noChange - EPS },
      people: missInPeople([row], g), // reported, not a test
      insideRange: miss <= half + EPS, // reported, not a test
    };
  }
  const all = (t) => list.every((g) => groups[g][t].pass);
  return { areas: 1, groups, test1: all("test1"), test2: all("test2"), outcome: all("test1") && all("test2") ? "pass" : "fail" };
}

export function reportOneArea(score, title) {
  const n2 = (v) => v.toFixed(2), mark = (t) => (t.pass ? "pass" : "FAIL");
  const lines = [title, `One area. Limits from ${PROPOSAL}.`];
  for (const [g, r] of Object.entries(score.groups)) {
    lines.push("", LABELS[g],
      `  1 size of the miss  ${n2(r.error)}, limit ${n2(r.test1.limit)} either way: ${mark(r.test1)}`,
      `  2 against no change ${n2(r.test1.value)}, no change ${n2(r.noChange)}: ${mark(r.test2)}`,
      `  range (not a test)  half-width ${n2(r.half)}: ${r.insideRange ? "inside" : "outside"}`,
      ...(r.people ? [`  ${peopleLine(r.people, 1)}`] : []));
  }
  lines.push("", `Result: ${score.outcome}`,
    score.outcome === "pass"
      ? "What it allows: one figure for each group for the nation, and its part in a UK total. No district figures."
      : "What it allows: nothing. No figures for the nation, and no UK figure by ethnic group that rests on it.",
    "Districts: not tested. Rule 5 is not met: ethnic group by age and sex for 2001 is not held for today's districts.");
  return lines.join("\n");
}
