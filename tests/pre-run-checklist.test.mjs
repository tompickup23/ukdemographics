import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { CHECKLIST, CHECKLIST_FILES, checklistGaps, checklistInputs, requireChecklist, requireChecklistInputs } from "../scripts/model/lib/pre-run-checklist.mjs";
import { nationPaths } from "../scripts/model/lib/nation-inputs.mjs";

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
    expect([...read].sort()).toEqual([...CHECKLIST_FILES].sort());
    for (const f of CHECKLIST_FILES) expect(doc).toContain(`| \`${f}\` |`);
  });
  /** While the list is open. Once it is complete this has nothing to say. */
  it.skipIf(!checklistGaps(doc).length)("refuses the command, before any file is read", () => {
    const r = spawnSync(process.execPath, ["scripts/model/run_v81.mjs", "--nation", "scotland", "--back-test", "--inputs", "no-such-folder"], { encoding: "utf8" });
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/Scotland's back-test is locked/);
    expect(r.stdout).toBe("");
  });
  it("keeps its own list free of dashes", () => {
    expect(doc).not.toMatch(/[–—]|\S - /); // a nested list item starts with one
    if (checklistGaps(doc).length) expect(Object.keys(checklistInputs(doc)).length).toBeLessThanOrEqual(CHECKLIST_FILES.length);
  });
});
