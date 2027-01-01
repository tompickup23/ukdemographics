/**
 * What a page says where a council's published figure is stopped: the words, never the rule.
 * What is stopped, and by which test, comes from projection-horizon.ts; the sentences are
 * those of docs/model/UK_HORIZON_DESIGN.md, section 1. No page prints a multiple.
 */
import { figureFor, stoppedBecause } from "./projection-horizon";
import { listOf, stopSentence } from "./two-figures";
import type { ProjectionFiles, ProjectionYear, Role } from "./uk-projection-types";
import { LIVE_FILES, figureHeading } from "./uk-projections";

export { listOf };

/** The rule of a figure inside a sentence: "if each group keeps growing at the same rate". */
export const ruleWords = (role: Role, files: ProjectionFiles = LIVE_FILES): string => figureHeading(role, files).replace(/^./, (c) => c.toLowerCase());

/** Why an area's figure stops, as one sentence. Null where it does not stop. */
export function stoppedReason(code: string, role: Role = "published", files: ProjectionFiles = LIVE_FILES): string | null {
  const why = stoppedBecause(code, role, files);
  return why ? stopSentence(role, why, files) : null;
}

export interface StoppedCouncil { code: string; name: string; reason: string }

/** The England and Wales councils among `codes` whose published figure is held but stopped in a year, A to Z. */
export function stoppedCouncils(year: ProjectionYear, codes: Iterable<string> = Object.keys(LIVE_FILES.published.areas), files: ProjectionFiles = LIVE_FILES): StoppedCouncil[] {
  return [...codes]
    .filter((code) => files.published.areas[code]?.projections[year] && figureFor(code, "published", year, files) === null)
    .map((code) => ({ code, name: files.published.areas[code].areaName, reason: stoppedReason(code, "published", files) ?? "" }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** "Enfield has no figure for 2041. At the same rate, ..." for each stopped council, A to Z. */
export const stoppedNotes = (year: ProjectionYear, codes?: Iterable<string>, files: ProjectionFiles = LIVE_FILES): string[] =>
  stoppedCouncils(year, codes, files).map((c) => `${c.name} has no figure for ${year}. ${c.reason}`);
