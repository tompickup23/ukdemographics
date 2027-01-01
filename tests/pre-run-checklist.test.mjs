import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { CHECKLIST, CHECKLIST_FILES, checklistGaps, checklistInputs, requireChecklist, requireChecklistInputs } from "../scripts/model/lib/pre-run-checklist.mjs";
import { ESTIMATES, nationPaths, sha256 } from "../scripts/model/lib/nation-inputs.mjs";
import { LABELS } from "../scripts/model/lib/backtest-score.mjs";
import { SCOTLAND_FORECAST_PROPOSAL, forecastApproved } from "../scripts/model/run_nation.mjs";
import { BACKTEST_GROUPS, FORECAST_GROUPS, groupsFile } from "../scripts/model/lib/scotland-base.mjs";

const doc = readFileSync(CHECKLIST, "utf8");
const sha = (i) => String(i).repeat(64);
const full = `**Status: complete.** Signed.\n\n- [x] one\n- [X] two\n\n| File | From | sha256 |\n|---|---|---|\n${CHECKLIST_FILES.map((f, i) => `| \`${f}\` | a table | \`${sha(i)}\` |`).join("\n")}\n`;
const files = Object.fromEntries(CHECKLIST_FILES.map((f, i) => [f, sha(i)]));

describe("the lock on Scotland's scored run", () => {
  it("opens only on a complete list", () => {
    expect(checklistGaps(full)).toEqual([]);
    expect(() => requireChecklist(full)).not.toThrow();
    for (const [bad, why] of [
      ["", /status line/],
      [full.replace("complete.", "not complete."), /status line/],
      [full.replace("**Status: complete.**", "**Status: open.** Becomes **Status: complete.** later"), /status line/],
      [`${full}\n**Status: open.**\n`, /status line/],
      [full.replace("- [X] two", "- [ ] two"), /1 item\(s\) not ticked/],
      [full.replace("- [X] two", "  - [ ] two"), /1 item\(s\) not ticked/],
      [full.replace("- [x] one\n- [X] two\n", ""), /0 ticked/],
      [`${full}| \`backtest/groups.json\` | again | \`${sha(9)}\` |\n`, /groups\.json listed twice/],
      [full.replace(`\`${sha(2)}\``, "not fixed yet"), /no sha256 for backtest\/census_2011\.json/],
    ]) expect(() => requireChecklist(bad)).toThrow(why);
  });
  it("then takes only the files the list names", () => {
    expect(() => requireChecklistInputs(full, files)).not.toThrow();
    expect(() => requireChecklistInputs(full, { ...files, "backtest/census_2022.json": sha(9) })).toThrow(/census_2022\.json is not the file/);
    expect(() => requireChecklistInputs(full, {})).toThrow(/missing/);
  });
  it("names every file the back-test reads", () => {
    const read = Object.values(nationPaths("scotland", "x").backtest).map((f) => f.replace("x/scotland/", ""));
    expect([...read, ESTIMATES].sort()).toEqual([...CHECKLIST_FILES].sort());
    for (const f of CHECKLIST_FILES) expect(doc).toContain(`| \`${f}\` |`);
  });
  /** While the list is open. Once it is complete this has nothing to say. */
  it.skipIf(!checklistGaps(doc).length)("refuses the command, before any file is read", () => {
    const r = spawnSync(process.execPath, ["scripts/model/run_v81.mjs", "--nation", "scotland", "--back-test", "--inputs", "no-such-folder"], { encoding: "utf8" });
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/Scotland's back-test is locked/);
    expect(r.stdout).toBe("");
  });
  /** Skipped before anything is started once the result is written up: from then on the command would make the forecast. */
  it.skipIf(existsSync("docs/model/SCOTLAND_BACKTEST_RESULT.md"))("refuses a forecast of Scotland before the result is written up, and reads nothing", () => {
    for (const more of [[], ["--national-control", "after-2047"], ["--inputs", "no-such-folder"]]) {
      const r = spawnSync(process.execPath, ["scripts/model/run_v81.mjs", "--nation", "scotland", ...more], { encoding: "utf8" });
      expect([r.status, r.stdout]).toEqual([2, ""]);
      expect(r.stderr).toMatch(/No forecast of Scotland is made before its back-test result/);
    }
  });
  /**
   * Once the result is written up, the lock is the note on Mixed and Other. Always with a folder that
   * is not there, so that a broken lock reads no real input and makes no forecast.
   */
  it.skipIf(!existsSync("docs/model/SCOTLAND_BACKTEST_RESULT.md") || forecastApproved(existsSync(SCOTLAND_FORECAST_PROPOSAL) ? readFileSync(SCOTLAND_FORECAST_PROPOSAL, "utf8") : ""))("refuses a forecast of Scotland until the note on Mixed and Other is approved, and reads nothing", () => {
    for (const more of [[], ["--national-control", "after-2047"]]) {
      const r = spawnSync(process.execPath, ["scripts/model/run_v81.mjs", "--nation", "scotland", "--inputs", "no-such-folder", ...more], { encoding: "utf8" });
      expect([r.status, r.stdout]).toEqual([2, ""]);
      expect(r.stderr).toMatch(/No forecast of Scotland is made until .*SCOTLAND_FORECAST_PROPOSAL\.md is there and marked as approved/);
    }
  });
  it("refuses a bare forecast of Scotland now that the note is approved: it is a step of the UK run", () => {
    for (const more of [[], ["--movement", "gain", "--births", "shared"]]) {
      const r = spawnSync(process.execPath, ["scripts/model/run_v81.mjs", "--nation", "scotland", "--inputs", "no-such-folder", ...more], { encoding: "utf8" });
      expect([r.status, r.stdout]).toEqual([2, ""]);
      expect(r.stderr).toMatch(/only as a step of the UK run/);
    }
  });
  it("keeps its own list free of dashes", () => {
    expect(doc).not.toMatch(/[–—]|\S - /); // a nested list item starts with one
    if (checklistGaps(doc).length) expect(Object.keys(checklistInputs(doc)).length).toBeLessThanOrEqual(CHECKLIST_FILES.length);
  });
});

describe("what the list fixes", () => {
  it("names the merged groups as the code has them, and the files the build recorded", () => {
    for (const [groups, years] of [[BACKTEST_GROUPS, [2001, 2011, 2022]], [FORECAST_GROUPS, [2011, 2022]]]) {
      expect(doc).toContain(groupsFile(groups, years).groups.map((g) => `| ${g.label} | ${LABELS[g.broad]} | ${years.map((y) => g.from[y].join("; ")).join(" | ")} |`).join("\n"));
    }
    expect([BACKTEST_GROUPS.length, FORECAST_GROUPS.length]).toEqual([12, 14]);
    const record = JSON.parse(readFileSync("docs/model/scotland-base-record.json", "utf8")), named = checklistInputs(doc);
    expect(Object.keys(named).sort()).toEqual([...CHECKLIST_FILES].sort());
    for (const f of CHECKLIST_FILES.filter((x) => record.outputs[x])) expect(named[f]).toBe(record.outputs[f].sha256);
    expect(named[ESTIMATES]).toBe(sha256(ESTIMATES));
    expect([2001, 2011, 2022].map((y) => record.fitChecks[y].groupsAgainstEveryone.largestGap)).toEqual([0, 0, 19]);
  });

  it("has the words for each result, with slots and no figures", () => {
    const words = readFileSync("docs/model/SCOTLAND_RESULT_TEMPLATE.md", "utf8");
    expect(words).not.toMatch(/[–—]|\S - /);
    const part = (h) => words.split(`\n## ${h}\n`)[1].split("\n## ")[0];
    for (const h of ["If it passes", "If it passes tests 1 to 3 and fails test 4", "If it fails"]) {
      expect(part(h)).toMatch(/\*\*No level is given for/);
      expect(part(h)).toMatch(/one scored run Scotland gets/);
    }
    for (const say of [/Net miss, people/, /an estimate, not a count/, /cannot tell growth from a change in how people answered/, /change of category and not of people/, /A smaller pool\.\*\*.*224.*251/, /corrected mix only/, /small boundary changes in 2018 and 2019/, /comparisons and not tests/]) expect(part("Said whatever the result")).toMatch(say);
    // Digits left once years, dates, ages, test numbers, table names and "80 per cent" are taken out would be figures.
    // The size of the pool, and what it costs, is known before the run and is the one line with figures.
    const left = words.replace(/^\* \*\*A smaller pool\.\*\*.*$/m, "").replace(/\{\{[^}]*\}\}/g, "").replace(/"80 per cent"|31 December|\b20[0-4]\d\b|tests? \d( to \d)?|aged 0 to 9|\bsha256\b|\b(S235|DC2101SC|DC1117SC|UV201a|UV102a)\b/gi, "");
    expect(left.match(/\d+/g)).toBeNull();
  });
});
