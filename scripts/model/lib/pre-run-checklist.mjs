/**
 * The lock on Scotland's scored run: docs/model/SCOTLAND_PRE_RUN_CHECKLIST.md.
 * It opens only when the note's status line says complete, no item is left
 * unticked, and every input file is named with its sha256.
 */
export const CHECKLIST = "docs/model/SCOTLAND_PRE_RUN_CHECKLIST.md";
export const CHECKLIST_FILES = Object.freeze(["backtest/groups.json", "backtest/census_2001.json", "backtest/census_2011.json", "backtest/census_2022.json", "backtest/estimates_2001.json", "src/data/live/age-pyramids-uk.json"]);

const rows = (text) => [...text.matchAll(/^\| `((?:backtest|src\/data\/live)\/[\w.-]+)` \|.*\| `([0-9a-f]{64})` \|$/gm)];

/** The input files the note names with a sha256. A row still waiting for one is not returned. */
export const checklistInputs = (text) => Object.fromEntries(rows(text).map((m) => [m[1], m[2]]));

/** Why the checklist does not open the lock. Empty when it does. */
export function checklistGaps(text) {
  const status = text.match(/^\*\*Status: .*$/gm) ?? [], gaps = [];
  if (status.length !== 1 || !/^\*\*Status: complete\.\*\*/.test(status[0])) gaps.push("its status line does not say complete");
  const open = (text.match(/^\s*[-*] \[ \]/gm) ?? []).length, done = (text.match(/^\s*[-*] \[x\]/gim) ?? []).length;
  if (open || !done) gaps.push(`${open} item(s) not ticked, ${done} ticked`);
  const named = checklistInputs(text), missing = CHECKLIST_FILES.filter((f) => !named[f]);
  if (missing.length) gaps.push(`no sha256 for ${missing.join(", ")}`);
  const names = rows(text).map((m) => m[1]), twice = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
  if (twice.length) gaps.push(`${twice.join(", ")} listed twice`);
  return gaps;
}

export function requireChecklist(text) {
  const gaps = checklistGaps(text);
  if (gaps.length) throw new Error(`Scotland's back-test is locked. ${CHECKLIST} is not complete: ${gaps.join("; ")}.`);
}

/** The files read have to be the ones the note names. */
export function requireChecklistInputs(text, files) {
  for (const [name, want] of Object.entries(checklistInputs(text))) {
    if (files[name] !== want) throw new Error(`${name} is not the file ${CHECKLIST} names (sha256 ${files[name] ?? "missing"}, expected ${want})`);
  }
}
