#!/usr/bin/env node
/**
 * Writes into src/data/live/ethnic-projections.json, for every council, the projected
 * years the site withholds and why, by the rule in src/lib/projection-plausibility.ts
 * (withheldYearsFor()), and names the carry-forward of the Other group among the
 * file's knownLimitations. Sister sites that sync the file read the flag there.
 *
 *   node scripts/model/annotate_withheld_years.mjs           # check only: exit 1 if the file is not annotated as the rule says
 *   node scripts/model/annotate_withheld_years.mjs --write   # annotate, then record the step in docs/model/v81-publish-record.json
 *
 * It also recomputes annualChangePp, the one figure it replaces, by the rule in
 * annual_change.mjs: the run carries that field over from an old transform and it no
 * longer matched the file's own 2011 and 2021 shares. The run's values are kept in
 * docs/model/annual-change-replaced.json.
 *
 * And it corrects one count in the methodology text of the v8.1 run published in December
 * 2026. The ONS ethnic group variable has 20 categories, and that run's text called them
 * 20 ethnic groups, but the twentieth is "Does not apply" and holds nobody. The Census and
 * the model have 19. lib/hp-methodology.mjs counts them itself since 31 December 2026, so a
 * later run writes 19 and there is nothing to correct; strip() is told which it was.
 *
 * publish_v81.mjs runs annotate() after it writes the run's file, so a new publish
 * carries both. It refuses to write unless the file with the added fields taken out and
 * the run's annualChangePp put back serialises to exactly the bytes the publish record
 * gives for the run's file (the sha256 under published), so no other figure the run
 * wrote can change here. Re-running it is safe: an annotated file is stripped and
 * annotated again.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ANNUAL_CHANGE_NOTE, REPLACED, annualChangeFor } from "./annual_change.mjs";

export const FILE = "src/data/live/ethnic-projections.json";
export const RECORD = "docs/model/v81-publish-record.json";
export const LIMITATION_ID = "other_group_carry_forward";
const STEP = "annotate-withheld-years";
const GROUPS_IN_RUN_TEXT = "20 ethnic groups";
const GROUPS_HELD = "19 ethnic groups";

const sha = (text) => createHash("sha256").update(text).digest("hex");

async function rule(root) {
  const { runnerImport } = await import(pathToFileURL(path.join(root, "node_modules/vite/dist/node/index.js")).href);
  const { module } = await runnerImport(path.join(root, "src/lib/projection-plausibility.ts"));
  return module;
}

/**
 * The file with every field this step adds taken out, and the run's own methodology text put
 * back. Given the run's annualChangePp values (docs/model/annual-change-replaced.json), it is
 * the file as the run wrote it. runSaid20 is false for a run whose own text says 19.
 */
export function strip(data, replaced = null, { runSaid20 = true } = {}) {
  const out = { ...data };
  delete out.withholding;
  delete out.annualChange;
  if (runSaid20) out.methodology = String(out.methodology).replaceAll(GROUPS_HELD, GROUPS_IN_RUN_TEXT);
  if (Array.isArray(out.knownLimitations)) out.knownLimitations = out.knownLimitations.filter((l) => l.id !== LIMITATION_ID);
  out.areas = {};
  for (const [code, area] of Object.entries(data.areas)) {
    const a = { ...area };
    delete a.withheldYears;
    delete a.withheldBecause;
    if (replaced?.[code]) a.annualChangePp = replaced[code];
    out.areas[code] = a;
  }
  return out;
}

const LIMITATION = {
  id: LIMITATION_ID,
  severity: "serious",
  description:
    "The six-group Other share is driven by the detailed group Any other ethnic group (OOT), a write-in category that grew fast between the 2011 and 2021 Censuses. Hamilton-Perry carries that growth forward every decade with no envelope, so in some London boroughs the Other share reaches levels that are arithmetic, not demography: Enfield goes from 12.14% in 2021 to 48.77% in 2061. The figures are left as the model wrote them. The site withholds a year, and every later year, for a council where any group other than White British reaches 25% at three times or more its 2021 share. The Other group trips the rule in most councils that withhold a year; in a few another group does. Each area's withheldYears lists the years withheld and withheldBecause names the group that tripped the rule.",
  status:
    "Not corrected: a cap or damping would replace the model's figure with an invented one. Honour withheldYears when publishing: show no figure for those years and say they are withheld.",
  reference: "src/lib/projection-plausibility.ts (withheldYearsFor); docs/projection-withheld-years.md",
};

/** Annotate a parsed projection file in place of a copy; returns the new object and a count by year. */
export function annotateData(data, plaus) {
  const out = strip(data);
  out.methodology = out.methodology.replaceAll(GROUPS_IN_RUN_TEXT, GROUPS_HELD);
  const counts = {};
  for (const [code, area] of Object.entries(out.areas)) {
    area.annualChangePp = annualChangeFor(area);
    const w = plaus.withheldYearsFor(area);
    area.withheldYears = w.years;
    if (w.years.length) {
      area.withheldBecause = { firstYear: w.firstYear, groups: w.groups };
      for (const y of w.years) counts[y] = (counts[y] ?? 0) + 1;
    }
  }
  out.knownLimitations = [...(out.knownLimitations ?? []), LIMITATION];
  out.withholding = {
    rule: `A projected year is withheld for a council where any of the groups ${plaus.WITHHOLDING_CHECKED_GROUPS.join(", ")} reaches ${plaus.RUNAWAY_CEILING_PCT}% or more and is at least ${plaus.RUNAWAY_MULTIPLE} times its 2021 share (any share from a zero base). Once a year is withheld every later year is too. White British is not tested.`,
    ceilingPct: plaus.RUNAWAY_CEILING_PCT,
    multiple: plaus.RUNAWAY_MULTIPLE,
    checkedGroups: [...plaus.WITHHOLDING_CHECKED_GROUPS],
    function: "src/lib/projection-plausibility.ts withheldYearsFor()",
    fields: "areas.<code>.withheldYears (every council, empty where nothing is withheld) and areas.<code>.withheldBecause (firstYear, groups) where something is",
    councilsWithheldByYear: Object.fromEntries(Object.entries(counts).sort()),
    figuresChanged: "none: the withholding flag adds fields only (scripts/model/annotate_withheld_years.mjs)",
  };
  out.annualChange = ANNUAL_CHANGE_NOTE;
  return { data: out, counts };
}

/** Annotate the file on disk. Refuses unless the stripped file is byte-identical to the run's published file. */
export async function annotate({ root = process.cwd(), write = false } = {}) {
  const plaus = await rule(root);
  const text = readFileSync(path.join(root, FILE), "utf8");
  const parsed = JSON.parse(text);
  // A file fresh from a run holds the run's own annualChangePp; one already corrected says so.
  const replaced = parsed.annualChange
    ? JSON.parse(readFileSync(path.join(root, REPLACED), "utf8")).areas
    : Object.fromEntries(Object.entries(parsed.areas).map(([code, area]) => [code, area.annualChangePp]));
  // Which count the run's own text gave is settled by its recorded sha256, not assumed.
  const asRun = (runSaid20) => JSON.stringify(strip(parsed, replaced, { runSaid20 }), null, 2);
  const record = JSON.parse(readFileSync(path.join(root, RECORD), "utf8"));
  const published = record.published.find((p) => p.path === FILE);
  if (!published) throw new Error(`${RECORD} records no published ${FILE}`);
  const runSaid20 = sha(asRun(true)) === published.sha256;
  if (!runSaid20 && sha(asRun(false)) !== published.sha256) {
    throw new Error(`${FILE} with the annotation taken out (sha256 ${sha(asRun(true))}) is not the run's file (${published.sha256}); refusing`);
  }
  const { data, counts } = annotateData(parsed, plaus);
  const next = JSON.stringify(data, null, 2);
  if (/[\u2013\u2014]/.test(next)) throw new Error("the annotation holds an en or em dash");
  if (!write) return { changed: next !== text, counts, sha256: sha(next) };
  writeFileSync(path.join(root, FILE), next);
  writeFileSync(
    path.join(root, REPLACED),
    JSON.stringify({ about: "annualChangePp as the model v8.1 run wrote it, before scripts/model/annual_change.mjs recomputed it. Not for publication.", run: published.sha256, areas: replaced }, null, 1) + "\n",
    "utf8",
  );
  record.annotations = (record.annotations ?? []).filter((a) => a.step !== STEP);
  record.annotations.push({
    step: STEP,
    script: "scripts/model/annotate_withheld_years.mjs",
    path: FILE,
    from: published.sha256,
    sha256: sha(next),
    adds: "areas.<code>.withheldYears, areas.<code>.withheldBecause, withholding, knownLimitations entry other_group_carry_forward",
    replaces: `areas.<code>.annualChangePp, recomputed from the file's own Census counts; the run's values are in ${REPLACED}.${runSaid20 ? ` In methodology, "${GROUPS_IN_RUN_TEXT}" to "${GROUPS_HELD}"` : ""}`,
    councilsWithheldByYear: data.withholding.councilsWithheldByYear,
  });
  writeFileSync(path.join(root, RECORD), JSON.stringify(record, null, 2) + "\n", "utf8");
  return { changed: next !== text, counts, sha256: sha(next) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const write = process.argv.includes("--write");
  try {
    const r = await annotate({ write });
    const summary = Object.entries(r.counts).map(([y, n]) => `${n} at ${y}`).join(", ");
    if (write) console.error(`Annotated ${FILE}: councils withheld ${summary}; recorded in ${RECORD}.`);
    else if (r.changed) {
      console.error(`${FILE} is not annotated as the rule says (would withhold ${summary}). Run with --write.`);
      process.exit(1);
    } else console.error(`${FILE} is annotated as the rule says: ${summary}.`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
