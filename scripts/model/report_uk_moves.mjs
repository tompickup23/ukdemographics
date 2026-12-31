#!/usr/bin/env node
/**
 * Every figure of a UK run that is not the one on the live site, by council and field.
 *
 *   node scripts/model/report_uk_moves.mjs [--dir data/model/uk]
 *
 * Writes <dir>/moves-from-live.json (every figure, from and to) and moves-from-live.md
 * (the reading copy). A candidate, not for publication. It judges one thing: whether the
 * fields that must be the same for England are (docs/model/UK_RELEASE_CONTRACT.md, 2.2).
 */
import { yearsIn } from "./lib/projection-years.mjs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { UK_OUT, ukPaths } from "./lib/uk-steps.mjs";

/** For all 296 English councils these are equal, value for value, to the live file. */
export const SAME_IN_ENGLAND = Object.freeze(["areaName", "baseline", "current", "annualChangePp", "projections", "projections_detail", "ranges", "headlineStat", "thresholds"]);
/** The other files a v8.1 publish wrote. The UK contract names no step that publishes them. */
export const OTHER_OUTPUTS = Object.freeze(["school-validation.json", "language-projections.json", "nationality-ethnicity-map.json", "model-validation.json", "projection-scenarios.json"]);
/** The years a projection file holds. */
const yearsOf = (file) => yearsIn(Object.values(file.areas)[0].projections).map(String);

/** Every value that differs between two records, as { at, from, to }. A missing one is null. */
export function differences(a, b, at = "") {
  if (a === b) return [];
  const both = a && b && typeof a === "object" && typeof b === "object";
  if (!both) return [{ at, from: a ?? null, to: b ?? null }];
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) => differences(a[k], b[k], at ? `${at}.${k}` : k));
}

/** The comparison of two ethnic-projections.json files. */
export function moves(live, made) {
  const years = yearsOf(made), councils = {}, fields = {};
  for (const code of new Set([...Object.keys(live.areas), ...Object.keys(made.areas)])) {
    const a = live.areas[code] ?? {}, b = made.areas[code] ?? {}, found = {};
    for (const f of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const d = differences(a[f], b[f]);
      if (d.length) { found[f] = d; const n = (fields[f] ??= { England: 0, Wales: 0, values: 0 }); n[code.startsWith("W") ? "Wales" : "England"]++; n.values += d.length; }
    }
    if (Object.keys(found).length) councils[code] = { areaName: b.areaName ?? a.areaName, fields: found };
  }
  const english = Object.entries(councils).filter(([c]) => c.startsWith("E")).flatMap(([code, c]) => SAME_IN_ENGLAND.filter((f) => c.fields[f]).map((f) => `${c.areaName} (${code}): ${f}`));
  const is = (a, y) => (a.withheldYears ?? []).includes(Number(y));
  const stops = Object.keys(made.areas).filter((c) => live.areas[c]).flatMap((c) => years.filter((y) => is(live.areas[c], y) !== is(made.areas[c], y)).map((y) => ({ code: c, areaName: made.areas[c].areaName, year: Number(y), now: is(made.areas[c], y) ? "stopped" : "shown again" })));
  const at2051 = Object.keys(made.areas).filter((c) => live.areas[c] && (is(live.areas[c], 2051) !== is(made.areas[c], 2051) || differences(live.areas[c].projections["2051"], made.areas[c].projections["2051"]).length)).sort();
  return { years, englishCouncils: Object.keys(made.areas).filter((c) => c.startsWith("E")).length, englishDifferences: english, fields, councils, stops, moved2051: at2051 };
}

function report(m, second, other) {
  const lines = ["# What moves from the live site", "", "A candidate run, not for publication. Every value, from and to, is in moves-from-live.json.", "",
    `England: ${m.englishCouncils} councils. ${m.englishDifferences.length ? `**${m.englishDifferences.length} differences in fields that must be the same:** ${m.englishDifferences.join("; ")}` : `Equal in every one of ${SAME_IN_ENGLAND.join(", ")}.`}`, "",
    "| Field | English councils | Welsh councils | Values |", "|---|---|---|---|", ...Object.entries(m.fields).sort().map(([f, n]) => `| ${f} | ${n.England} | ${n.Wales} | ${n.values} |`), "",
    "## Years stopped or shown again, published figure", "", ...m.stops.map((s) => `* ${s.areaName} ${s.year}: ${s.now}`), "",
    `Second figure: stopped in ${Object.values(second.areas).filter((a) => a.withheldYears.length).map((a) => a.areaName).join(", ") || "no area"}.`, "",
    "## Welsh shares: largest move of any group, in points", "", `| Council | ${m.years.join(" | ")} |`, `|---|${m.years.map(() => "---|").join("")}`];
  for (const [code, c] of Object.entries(m.councils).filter(([c]) => c.startsWith("W")).sort(([, a], [, b]) => (a.areaName < b.areaName ? -1 : 1))) {
    const cell = (y) => { const d = (c.fields.projections ?? []).filter((x) => x.at.startsWith(y)).sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from))[0]; return d ? `${d.at.slice(5)} ${d.from} to ${d.to}` : "none"; };
    lines.push(`| ${c.areaName} (${code}) | ${m.years.map(cell).join(" | ")} |`);
  }
  lines.push("", "## Other files this run made that differ from the live ones", "", "A v8.1 publish wrote these. publish_uk.mjs writes projection-scenarios.json and none of the others.", "", ...other.map((o) => `* ${o.file}: ${o.same ? "the same" : `${o.values} values differ (${o.sections.join(", ")})`}`), "");
  return lines.join("\n");
}

function main(argv) {
  const i = argv.indexOf("--dir"), dir = i >= 0 ? argv[i + 1] : UK_OUT, p = ukPaths(dir), read = (f) => JSON.parse(readFileSync(f, "utf8"));
  const m = moves(read("src/data/live/ethnic-projections.json"), read(p.release["ethnic-projections.json"]));
  const other = OTHER_OUTPUTS.filter((f) => existsSync(path.join(dir, "live", f))).map((file) => {
    const d = differences(read(path.join("src/data/live", file)), read(path.join(dir, "live", file)));
    return { file, same: d.length === 0, values: d.length, sections: [...new Set(d.map((x) => x.at.split(".")[0]))] };
  });
  writeFileSync(p.movesData, JSON.stringify({ note: "A candidate, not for publication.", ...m, other }) + "\n");
  const text = report(m, read(p.release["projections-second.json"]), other);
  writeFileSync(p.moves, text);
  console.log(text);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main(process.argv.slice(2));
