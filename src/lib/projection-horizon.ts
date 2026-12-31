/**
 * What each projected year may show, for every area and total: the one place that decides
 * (docs/model/UK_RELEASE_CONTRACT.md, section 3).
 *
 * It answers from the files' own withheldYears and works no rule out: the flag is written by
 * the release run from scripts/model/lib/horizon-design.mjs. A stopped year gives null. A
 * surface with room for one figure shows the published one or nothing: nothing here falls
 * through from the published figure to the second. Only totals fill in, and they say so.
 *
 * While the switch is off, the 318 councils of England and Wales answer by the rule the
 * pages have always used, there is no second figure, and no other area has any.
 */
import { plausibleThroughBy } from "./projection-plausibility.ts";
import type { Forecast, ProjectionFiles, ProjectionYear, Role, Shares, StopReason, GroupKey, TotalYear } from "./uk-projection-types.ts";
import { LIVE_FILES, projectedYears, totalRecord, ukAreaRecord, ukReleaseOn } from "./uk-projections.ts";

export type { ProjectionFiles } from "./uk-projection-types.ts";
export type Shown = "both" | "published only" | "second only" | "withheld";

type Stopped = { firstYear: number; groups: GroupKey[]; reasons?: StopReason[] };

/** A forecast and the last year it may be shown (null when there is none); null for a code with no forecast. */
function forecastOf(code: string, role: Role, files: ProjectionFiles): { projections: Partial<Record<ProjectionYear, Shares>>; through: number | null; because: Stopped | null } | null {
  const on = ukReleaseOn(files);
  if (role === "published" && Object.hasOwn(files.published.areas, code)) {
    const area = files.published.areas[code];
    return { projections: area.projections, through: plausibleThroughBy(area, on), because: area.withheldBecause ?? null };
  }
  const record: Forecast | null = !on ? null
    : role === "published" ? ukAreaRecord(code, files)?.published ?? null
    : Object.hasOwn(files.second.areas, code) ? files.second.areas[code] : null;
  return record && { projections: record.projections, through: plausibleThroughBy(record, true), because: record.withheldBecause ?? null };
}

/** One area's shares in one year, or null where the year is stopped or the area has no such figure. */
export function figureFor(code: string, role: Role, year: ProjectionYear, files: ProjectionFiles = LIVE_FILES): Shares | null {
  const f = forecastOf(code, role, files);
  return f && f.through !== null && Number(year) <= f.through ? f.projections[year] ?? null : null;
}

/** What an area shows in each year the files project. A code with no projection, such as a Northern Irish district, is "withheld" throughout. */
export function yearsShown(code: string, files: ProjectionFiles = LIVE_FILES): Record<ProjectionYear, Shown> {
  return Object.fromEntries(projectedYears(files).map((year) => {
    const published = figureFor(code, "published", year, files) !== null, second = figureFor(code, "second", year, files) !== null;
    return [year, published ? (second ? "both" : "published only") : second ? "second only" : "withheld"];
  })) as Record<ProjectionYear, Shown>;
}

/** Why a figure stops: the first year, the groups that went over in it and, from release 8.2, each reason. Null when it does not stop. */
export function stoppedBecause(code: string, role: Role, files: ProjectionFiles = LIVE_FILES): Stopped | null {
  return forecastOf(code, role, files)?.because ?? null;
}

/**
 * One total in one year, or null where there is none. The published total takes an area's
 * second figure where its published one is stopped, and names it in filledFromSecond. It may
 * carry its area's name only where `complete` is true (totalName in uk-projections.ts).
 */
export function totalFor(code: string, role: Role, year: ProjectionYear, files: ProjectionFiles = LIVE_FILES): TotalYear | null {
  return totalRecord(code, files)?.[role]?.years[year] ?? null;
}
