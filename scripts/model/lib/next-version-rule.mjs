/**
 * What Scotland's comparison means for the next model version, as fixed in
 * docs/model/SCOTLAND_PRE_RUN_CHECKLIST.md before the run. GM is recommended if, on
 * the 32 councils, capped, against the corrected 2021 mix:
 *
 *   1. its average miss over the six broad groups is lower than the published rule's;
 *   2. it is worse in at most one group, "worse" being the word as
 *      docs/model/GROWTH_STUDY_PLAN.md defines it (a paired bootstrap interval wholly
 *      above nought, and a rise of at least 5 per cent);
 *   3. its total of Mixed children aged 0 to 9 is closer to the 2021 figure.
 *
 * Otherwise the published rule stays. The plain mix is worked out and printed beside it
 * and decides nothing (answered by Tom, 31 December 2026, before any Scottish result). A level result is not "lower" or "closer". It reads the rows of
 * the capped runs, and recommends only: it changes no result and adopts nothing.
 */
import { mae, pairedBootstrapMaeDiff } from "./error-bands.mjs";
import { GROUPS, verdict } from "../score_growth_study.mjs";

const EPS = 1e-9;
const byCode = (rows) => [...rows].sort((a, b) => (a.code < b.code ? -1 : 1));

function oneVersion(publishedRows, gmRows) {
  const was = byCode(publishedRows), now = byCode(gmRows);
  if (!was.length || was.map((r) => r.code).join() !== now.map((r) => r.code).join()) throw new Error("the two runs are not of the same councils");
  if (![...was, ...now].every((r) => r.mixedChildren && GROUPS.every((g) => Number.isFinite(r.error[g])))) throw new Error("the rule needs all six broad groups and the Mixed children in every council");
  const groups = Object.fromEntries(GROUPS.map((g) => {
    const e0 = was.map((r) => r.error[g]), e1 = now.map((r) => r.error[g]), change = pairedBootstrapMaeDiff(e0, e1, 2000, 1);
    return [g, { published: mae(e0), gm: mae(e1), change, verdict: verdict(change, mae(e0)) }];
  }));
  const six = (k) => GROUPS.reduce((t, g) => t + groups[g][k], 0) / GROUPS.length;
  const sum = (rows, k) => rows.reduce((t, r) => t + r.mixedChildren[k], 0);
  const sixGroups = { published: six("published"), gm: six("gm") };
  const mixedChildren = { counted: sum(was, "counted2021"), published: sum(was, "projected2021"), gm: sum(now, "projected2021") };
  const off = (k) => Math.abs(mixedChildren[k] - mixedChildren.counted);
  const worse = GROUPS.filter((g) => groups[g].verdict === "worse");
  return { groups, sixGroups, worse, mixedChildren, conditions: { 1: sixGroups.gm < sixGroups.published - EPS, 2: worse.length <= 1, 3: off("gm") < off("published") - EPS } };
}

/** @param {Record<string, object[]>} published, gm  capped back-test rows by version of the 2021 mix */
export function nextVersion(published, gm, judgedOn = "corrected") {
  const names = Object.keys(published);
  if (!names.length || names.join() !== Object.keys(gm).join()) throw new Error("the two runs are not scored against the same versions");
  const versions = Object.fromEntries(names.map((v) => [v, oneVersion(published[v], gm[v])]));
  if (!versions[judgedOn]) throw new Error(`no ${judgedOn} version to judge on`);
  return { judgedOn, versions, recommendGM: Object.values(versions[judgedOn].conditions).every(Boolean) };
}

export function reportNextVersion(r) {
  const n = (v) => Math.round(v).toLocaleString("en-GB"), yes = (b) => (b ? "holds" : "does not hold");
  const lines = ["The rule for the next model version (fixed before the run; not a test of Scotland)"];
  for (const [v, x] of Object.entries(r.versions)) lines.push(
    `  against the ${v} 2021 mix${v === r.judgedOn ? "" : " (reported, not judged)"}`,
    `  1 average miss over six groups: GM ${x.sixGroups.gm.toFixed(3)}, published ${x.sixGroups.published.toFixed(3)}: ${yes(x.conditions[1])}`,
    `  2 worse in at most one group: worse in ${x.worse.length ? x.worse.join(", ") : "none"}: ${yes(x.conditions[2])}`,
    ...Object.entries(x.groups).map(([g, y]) => `      ${g}: ${y.published.toFixed(3)} to ${y.gm.toFixed(3)}, change ${y.change.diff.toFixed(3)} (${y.change.lo.toFixed(3)} to ${y.change.hi.toFixed(3)}), ${y.verdict}`),
    `  3 Mixed children aged 0 to 9: ${n(x.mixedChildren.counted)} in the 2021 mix, GM ${n(x.mixedChildren.gm)}, published ${n(x.mixedChildren.published)}: ${yes(x.conditions[3])}`,
  );
  return [...lines, r.recommendGM ? "GM is recommended as the next model version for the whole UK. The decision is the owner's." : "The published rule stays."].join("\n");
}
