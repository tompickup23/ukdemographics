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
 * publish_v81.mjs runs annotate() after it writes the run's file, so a new publish
 * carries the flag. The step adds fields only. It refuses to write unless the file
 * with the annotation taken out serialises to exactly the bytes the publish record
 * gives for the run's file (the sha256 under published), so no figure the run wrote
 * can change here. Re-running it is safe: an annotated file is stripped and
 * annotated again.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const FILE = "src/data/live/ethnic-projections.json";
export const RECORD = "docs/model/v81-publish-record.json";
export const LIMITATION_ID = "other_group_carry_forward";
const STEP = "annotate-withheld-years";

const sha = (text) => createHash("sha256").update(text).digest("hex");

async function rule(root) {
  const { runnerImport } = await import(pathToFileURL(path.join(root, "node_modules/vite/dist/node/index.js")).href);
  const { module } = await runnerImport(path.join(root, "src/lib/projection-plausibility.ts"));
  return module;
}

/** The file as the run wrote it: every field this step adds taken out. */
export function strip(data) {
  const out = { ...data };
  delete out.withholding;
  if (Array.isArray(out.knownLimitations)) out.knownLimitations = out.knownLimitations.filter((l) => l.id !== LIMITATION_ID);
  out.areas = {};
  for (const [code, area] of Object.entries(data.areas)) {
    const a = { ...area };
    delete a.withheldYears;
    delete a.withheldBecause;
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
  const counts = {};
  for (const [code, area] of Object.entries(out.areas)) {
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
    figuresChanged: "none: this step adds fields only (scripts/model/annotate_withheld_years.mjs)",
  };
  return { data: out, counts };
}

/** Annotate the file on disk. Refuses unless the stripped file is byte-identical to the run's published file. */
export async function annotate({ root = process.cwd(), write = false } = {}) {
  const plaus = await rule(root);
  const text = readFileSync(path.join(root, FILE), "utf8");
  const parsed = JSON.parse(text);
  const stripped = JSON.stringify(strip(parsed), null, 2);
  const record = JSON.parse(readFileSync(path.join(root, RECORD), "utf8"));
  const published = record.published.find((p) => p.path === FILE);
  if (!published) throw new Error(`${RECORD} records no published ${FILE}`);
  if (sha(stripped) !== published.sha256) {
    throw new Error(`${FILE} with the annotation taken out (sha256 ${sha(stripped)}) is not the run's file (${published.sha256}); refusing`);
  }
  const { data, counts } = annotateData(parsed, plaus);
  const next = JSON.stringify(data, null, 2);
  if (/[\u2013\u2014]/.test(next)) throw new Error("the annotation holds an en or em dash");
  if (!write) return { changed: next !== text, counts, sha256: sha(next) };
  writeFileSync(path.join(root, FILE), next);
  record.annotations = (record.annotations ?? []).filter((a) => a.step !== STEP);
  record.annotations.push({
    step: STEP,
    script: "scripts/model/annotate_withheld_years.mjs",
    path: FILE,
    from: published.sha256,
    sha256: sha(next),
    adds: "areas.<code>.withheldYears, areas.<code>.withheldBecause, withholding, knownLimitations entry other_group_carry_forward",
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
