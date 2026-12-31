/**
 * Scores a nation's back-test with tests 1 to 4 of docs/model/UK_BACKTEST_CRITERIA.md.
 *
 * The limits are copied from that note, approved by the owner on 31 December
 * 2026 before any nation was scored, and tests/backtest-score.test.mjs fails if the two differ. They are
 * frozen here (rule 7): a later England and Wales run does not move them.
 */
import { applyFloor, belowFloor, ALL_OTHER, FLOOR } from "./figure-floor.mjs";

/** The file the limits were made from. */
export const EVIDENCE = { file: "src/data/live/out-of-sample-validation.json", sha256: "f7d2f2b400c75d0e04d97de29f157c1133b3034656fe925908a0e36c1dac1538", councils: 285 };

/** Test 1 (miss) and test 2 (lean): largest allowed, in points of share, by number of councils. */
export const LIMITS = Object.freeze({
  32: {
    miss: { white: 1.26, white_british: 1.55, white_other: 1.19, asian: 0.78, black: 0.6, mixed: 0.72, other: 0.61 },
    lean: { white: 0.71, white_british: 1.14, white_other: 1.12, asian: 0.55, black: 0.33, mixed: 0.7, other: 0.59 },
  },
  11: {
    miss: { white: 1.66, white_british: 1.93, white_other: 1.45, asian: 1.0, black: 0.87, mixed: 1.0, other: 0.78 },
    lean: { white: 1.14, white_british: 1.56, white_other: 1.39, asian: 0.79, black: 0.61, mixed: 0.99, other: 0.76 },
  },
});

/** Test 4: fewest councils whose census share must be inside the range. */
export const INSIDE = Object.freeze({ 32: 22, 11: 7 });

/**
 * Test 4's half-width is q times (the group's change over the fitting decade plus
 * offset). Six groups are rangesMeta.calibration.rest in ethnic-projections.json
 * (q and backTestOffset). White as a whole is not in that file; it was worked out
 * by the same rule from the same 285 councils (docs/model/UK_BACKTEST_SCORER.md).
 */
export const RANGE = Object.freeze({
  white: { q: 0.2154, offset: 2.15 },
  white_british: { q: 0.2247, offset: 3.53 },
  white_other: { q: 0.7336, offset: 0.9 },
  asian: { q: 0.2514, offset: 1.1 },
  black: { q: 0.55, offset: 0.29 },
  mixed: { q: 0.5155, offset: 0.56 },
  other: { q: 2.6429, offset: 0.1 },
});

export const LABELS = { white: "White", white_british: "White British", white_other: "White Other", asian: "Asian", black: "Black", mixed: "Mixed", other: "Other" };

const mean = (xs) => xs.reduce((t, x) => t + x, 0) / xs.length;
const half = (row, g) => RANGE[g].q * (Math.abs(row.start.share2011[g] - row.start.share2001[g]) + RANGE[g].offset);
const EPS = 1e-9; // so that a figure equal to its limit in print is not failed by the last binary digit

/**
 * Each group's miss in people and as a per cent of the group, beside the miss in
 * points. For reading only: no test, limit or pass mark uses it. `net` lets the
 * councils' misses cancel, as they do in the nation's figure; `gross` adds them up
 * whichever way they go. Null where the rows do not hold persons.
 */
export function missInPeople(rows, g) {
  if (!rows.every((r) => Number.isFinite(r.people?.actual[g]) && Number.isFinite(r.people?.predicted[g]))) return null;
  const sum = (f) => rows.reduce((t, r) => t + f(r.people), 0);
  const actual = sum((p) => p.actual[g]), predicted = sum((p) => p.predicted[g]), net = predicted - actual, gross = sum((p) => Math.abs(p.predicted[g] - p.actual[g]));
  const pct = (v) => (actual > 0 ? (100 * v) / actual : null);
  return { actual, predicted, net, netPct: pct(net), gross, grossPct: pct(gross) };
}

/** The same in words, for one area or several added up. */
export function peopleLine(m, areas) {
  if (!m) return null;
  const n = (v) => Math.round(v).toLocaleString("en-GB"), pct = (v) => (v === null ? "nobody counted" : `${Math.abs(v).toFixed(1)} per cent of the group`);
  const way = Math.round(m.net) === 0 ? "" : m.net > 0 ? " too many" : " too few";
  return `in people           ${n(m.predicted)} projected, ${n(m.actual)} counted: ${n(Math.abs(m.net))}${way}, ${pct(m.netPct)}${areas > 1 ? `; councils' misses added up either way ${n(m.gross)}, ${pct(m.grossPct)}` : ""} (not a test)`;
}

/** Tests 1 to 4 for one group against one version of the actual shares. */
export function scoreGroup(rows, g, limits, needed) {
  const miss = mean(rows.map((r) => Math.abs(r.error[g])));
  const lean = mean(rows.map((r) => r.error[g]));
  const noChange = mean(rows.map((r) => Math.abs(r.start.share2011[g] - r.actual[g])));
  const known = rows.every((r) => Number.isFinite(r.start.share2001?.[g]));
  const inside = known ? rows.filter((r) => Math.abs(r.error[g]) <= half(r, g) + EPS).map((r) => r.code) : null;
  return {
    miss, lean, noChange, inside, people: missInPeople(rows, g),
    test1: { value: miss, limit: limits.miss[g], pass: miss <= limits.miss[g] + EPS },
    test2: { value: Math.abs(lean), limit: limits.lean[g], pass: Math.abs(lean) <= limits.lean[g] + EPS },
    test3: { value: miss, limit: noChange, pass: miss < noChange - EPS },
    test4: known ? { value: inside.length, limit: needed, pass: inside.length >= needed } : { value: null, limit: needed, pass: null },
  };
}

/**
 * How the councils that would have a figure did (1,000 people or more at the latest
 * census), and the "all other groups" line of the rest. The tests above it are not
 * changed by this: the approved limits were made from every council, small groups
 * included, so every council is scored against them (rule 4). An average over
 * fewer and larger groups has no limit of its own, so it is printed, not judged.
 */
function withFigures(rows, list, persons) {
  const none = Object.fromEntries(rows.map((r) => [r.code, belowFloor(persons[r.code])]));
  const sum = (set, g) => ({ councils: set.length, ...(set.length ? { miss: mean(set.map((r) => Math.abs(r.error[g]))), lean: mean(set.map((r) => r.error[g])), noChange: mean(set.map((r) => Math.abs(r.start.share2011[g] - r.actual[g]))) } : {}) });
  const groups = Object.fromEntries(list.map((g) => [g, { ...sum(rows.filter((r) => !none[r.code].includes(g)), g), noFigure: rows.filter((r) => none[r.code].includes(g)).map((r) => r.code) }]));
  const line = rows.filter((r) => none[r.code].length).map((r) => applyFloor(r.error, persons[r.code])[ALL_OTHER]);
  return { groups, allOther: { councils: line.length, ...(line.length ? { miss: mean(line.map(Math.abs)), lean: mean(line) } : {}) } };
}

/**
 * @param {object} p
 * @param {Record<string, Record<string, number>>} [p.persons]  persons by council and
 *   group at the latest census, for the floor
 * @param {Record<string, object[]>} p.versions  back-test rows by version of the
 *   actual shares. Scotland has two, corrected and plain.
 * @param {string} [p.scoredOn]  the one version that decides. The others are worked out
 *   and printed beside it and change nothing. Needed where there is more than one.
 * @param {string[]} p.codes    every council of the nation (rule 4)
 * @param {Record<string, number>} p.pooledDefaults  cells set to 1.0, by broad group
 * @param {Record<string, number>} [p.pooledCells]  all pooled cells, by broad group
 * @param {boolean} p.pastTables  2001 and 2011 by age and sex on today's councils (rule 5)
 * @param {object} [p.limits], [p.needed]  only for checking this code on other sets of councils
 */
export function scoreBackTest({ versions, codes, pooledDefaults, pooledCells, pastTables, persons, scoredOn, limits = LIMITS[codes.length], needed = INSIDE[codes.length] }) {
  if (!limits || !needed) throw new Error(`the criteria give limits for 32 and 11 councils, not ${codes.length}`);
  const names = Object.keys(versions), scored = scoredOn ?? (names.length === 1 ? names[0] : null);
  if (!names.includes(scored)) throw new Error(`which version is scored has to be said: ${names.join(" or ")}`);
  const gaps = [...new Set(names.flatMap((v) => codes.filter((c) => !versions[v].some((r) => r.code === c))))];
  for (const v of names) {
    if (new Set(versions[v].map((r) => r.code)).size !== versions[v].length) throw new Error(`${v}: a council is there twice`);
    if (versions[v].some((r) => !codes.includes(r.code))) throw new Error(`${v}: a council of another nation is there`);
  }
  const groups = {};
  const list = Object.keys(versions[names[0]][0].predicted);
  for (const g of list) {
    if (!RANGE[g]) throw new Error(`the criteria have no limit for "${g}"`);
    const by = Object.fromEntries(names.map((v) => [v, scoreGroup(versions[v], g, limits, needed)]));
    const { test1, test2, test3, test4 } = by[scored];
    groups[g] = {
      versions: by,
      tests: { test1: test1.pass, test2: test2.pass, test3: test3.pass, test4: test4.pass },
      inside: test4.value, needed, pooledDefaults: pooledDefaults[g] ?? 0, pooledCells: pooledCells?.[g] ?? null,
    };
  }
  const figures = persons ? Object.fromEntries(names.map((v) => [v, withFigures(versions[v], list, persons)])) : null;
  const every = (t) => list.every((g) => groups[g].tests[t] === true);
  const core = every("test1") && every("test2") && every("test3");
  const ranges = list.some((g) => groups[g].tests.test4 === null) ? null : every("test4");
  const outcome = !pastTables || gaps.length ? "not tested" : !core ? "fail" : ranges === null ? "not tested" : ranges ? "pass" : "pass 1 to 3, fail 4";
  const why = [
    ...(pastTables ? [] : ["Rule 5 is not met: ethnic group by age and sex for 2001 is not held for today's councils, so the ratios are the nation's and not each council's own."]),
    ...(gaps.length ? [`Rule 4 is not met: no result for ${gaps.join(", ")}.`] : []),
    ...(ranges === null ? ["Test 4 cannot be applied: 2001 shares are not held for each council."] : []),
  ];
  return { councils: codes.length, scoredOn: scored, groups, outcome, why, gaps, figures, tests1to3: core, test4: ranges };
}

const ALLOWS = {
  pass: { 32: "Council and national figures, with ranges for 2031 and 2041 and no stated level.", 11: "Council and national figures, with ranges for 2031 and 2041 and no stated level." },
  "pass 1 to 3, fail 4": { 32: "Ranges may be rebuilt on the nation's own 32 councils.", 11: "No council figures: 11 councils are too few to build a range on." },
  fail: { 32: "No council figures.", 11: "No council figures." },
  "not tested": { 32: "Nothing: the nation is not tested, so it is not published.", 11: "Nothing: the nation is not tested, so it is not published." },
};

/**
 * The result as text: every group, every test, the pooled defaults and what it allows.
 * With { unscored: "why" } the same scores are printed for a run that is not being
 * tested: against the same limits, with no pass or fail and nothing allowed. A version
 * of the actual shares that does not decide is printed in the same way.
 */
export function reportScore(score, title, { unscored = null } = {}) {
  const n2 = (v) => v.toFixed(2), mark = (t, judged = !unscored) => (t.pass === null ? "not known" : judged ? (t.pass ? "pass" : "FAIL") : t.pass ? "within" : "not within");
  const lines = [title, `${score.councils} councils. Limits from docs/model/UK_BACKTEST_CRITERIA.md.`];
  for (const [g, r] of Object.entries(score.groups)) {
    lines.push("", LABELS[g]);
    for (const [v, s] of Object.entries(r.versions)) {
      const judged = !unscored && v === score.scoredOn, several = Object.keys(r.versions).length > 1;
      if (several) lines.push(`  against the ${v} 2021 mix${v === score.scoredOn ? "" : " (not scored)"}`);
      lines.push(
        `  1 size of the miss  ${n2(s.test1.value)}, limit ${n2(s.test1.limit)}: ${mark(s.test1, judged)}`,
        `  2 lean              ${n2(s.lean)}, limit ${n2(s.test2.limit)} either way: ${mark(s.test2, judged)}`,
        `  3 against no change ${n2(s.miss)}, no change ${n2(s.noChange)}: ${mark(s.test3, judged)}`,
        ...(several ? [`  4 inside the range  ${s.inside === null ? "not known" : `${s.inside.length} of ${score.councils}`}, needs ${r.needed}: ${mark(s.test4, judged)}`] : []),
        ...(s.people ? [`  ${peopleLine(s.people, score.councils)}`] : []),
      );
    }
    for (const [v, f] of Object.entries(score.figures ?? {})) {
      const s = f.groups[g], against = Object.keys(score.figures).length > 1 ? ` (${v})` : "";
      lines.push(`  councils with a figure${against}: ${s.councils} of ${score.councils}${s.councils ? `, miss ${n2(s.miss)}, lean ${n2(s.lean)}, no change ${n2(s.noChange)}` : ""} (not a test)`);
    }
    if (Object.keys(r.versions).length === 1) lines.push(`  4 inside the range  ${r.inside === null ? "not known" : `${r.inside} of ${score.councils}`}, needs ${r.needed}: ${mark({ pass: r.tests.test4 })}`);
    lines.push(`  pooled cells set to 1.0: ${r.pooledDefaults}${r.pooledCells ? ` of ${r.pooledCells}` : ""}`);
  }
  for (const [v, f] of Object.entries(score.figures ?? {})) {
    lines.push("", `All other groups (under ${FLOOR.toLocaleString("en-GB")} people at the latest census)${Object.keys(score.figures).length > 1 ? `, ${v}` : ""}: in ${f.allOther.councils} of ${score.councils} councils${f.allOther.councils ? `, miss ${n2(f.allOther.miss)}, lean ${n2(f.allOther.lean)}` : ""} (not a test)`);
  }
  if (unscored) return [...lines, "", unscored].join("\n");
  if (Object.keys(Object.values(score.groups)[0].versions).length > 1) lines.push("", `Scored on the ${score.scoredOn} 2021 mix only. The other is printed beside it and does not change the result.`);
  lines.push("", `Result: ${score.outcome}`, ...score.why);
  if (ALLOWS[score.outcome][score.councils]) lines.push(`What it allows: ${ALLOWS[score.outcome][score.councils]}`);
  return lines.join("\n");
}
