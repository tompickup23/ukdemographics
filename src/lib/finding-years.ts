/**
 * The labels beside projected years on the findings pages (docs/model/UK_RELEASE_CONTRACT.md,
 * section 2.6): every page that shows a projected share for 2041 or later says what the year
 * rests on. Findings are typed by hand and their headlines appear on each other's pages, so
 * the note is made from the words a page shows. Null while the release is off, and where the
 * words give no such figure.
 */
import { ruleWords } from "./stopped-years";
import { listOf } from "./two-figures";
import type { ProjectionFiles } from "./uk-projection-types";
import { LIVE_FILES, projectedYears, ukReleaseOn, yearLabel } from "./uk-projections";

/** `headlines` are short lines where a year alone is enough; `body` is a finding's Markdown, where the year must stand beside a percentage. */
export function findingYearNote(headlines: readonly string[], body = "", files: ProjectionFiles = LIVE_FILES): string | null {
  if (!ukReleaseOn(files)) return null;
  const beside = body.split(/\n\s*\n|\n(?=\|)|(?<=[.!?])\s+/).filter((s) => /\d\s?(?:%|per cent)/.test(s));
  const text = [...headlines, ...beside].join("\n");
  const years = projectedYears(files).filter((y) => files.uk.yearBasis[y] !== "tested" && new RegExp(`\\b${y}\\b`).test(text));
  if (!years.length) return null;
  const carried = years.filter((y) => files.uk.yearBasis[y] === "carried-on"), later = years.filter((y) => files.uk.yearBasis[y] === "illustration");
  return [
    ...(carried.length ? [`In this site's projection ${listOf(carried)} is labelled ${yearLabel(carried[0], files).toLowerCase()}: the tested step taken twice.`] : []),
    ...(later.length ? [`${carried.length ? "" : "In this site's projection "}${listOf(later)} ${later.length > 1 ? "are" : "is"} labelled ${yearLabel(later[0], files).toLowerCase()}: the same decade's pattern taken three times or more.`] : []),
    `No test reaches ${years.length > 1 ? "these years" : "this year"}. A share given from this site's own projection is the published figure, which is what happens ${ruleWords("published", files)}.`,
  ].join(" ");
}
