/**
 * What each file in src/data/live covers: the level its records are keyed at, the
 * smallest of England, England and Wales, Great Britain and the United Kingdom that holds
 * every council it carries, and whether it carries all of them.
 *
 * The declarations are src/data/lookups/dataset-coverage.json. tests/dataset-coverage.test.ts
 * reads every data file again and fails when a declaration no longer matches, so a file
 * cannot quietly gain or lose a country.
 *
 * The point of the declaration: a figure for a larger area may be built from a dataset
 * only when the dataset covers every council in that area. A United Kingdom total from an
 * England and Wales file is refused here, before any arithmetic.
 */
import raw from "../../data/lookups/dataset-coverage.json";
import { getGroup, isWithin, membersOf } from "./registry";

export type DatasetLevel = "council" | "upper-tier" | "constituency" | "none";

export interface DatasetCoverage {
  level: DatasetLevel;
  /** A union or country code in the area registry; null when the file is not keyed by area. */
  extent: string | null;
  /** Council and upper-tier files: whether every council of the extent has a record. */
  councils?: "all" | "partial";
  count?: number;
  /** Records held on council codes that are no longer current. */
  earlierCodes?: number;
  /**
   * A partial file that holds every council of these areas and no other council, such as
   * a file of the Scottish and Northern Irish councils only. canReport then refuses any
   * area that is not wholly inside one of them.
   */
  completeWithin?: string[];
  note?: string;
}

const datasets = (raw as unknown as { datasets: Record<string, DatasetCoverage> }).datasets;

export const declaredDatasets = (): string[] => Object.keys(datasets);

export function coverageOf(dataset: string): DatasetCoverage {
  const found = datasets[dataset];
  if (!found) throw new Error(`dataset coverage: ${dataset} is not declared in dataset-coverage.json`);
  return found;
}

export type Reportable = { ok: true } | { ok: false; reason: string };

/**
 * Whether a council-level dataset may be added up over an area. It may when the dataset
 * is keyed by council and its extent holds every council of the area. A partial dataset
 * passes this test; ./aggregate.ts then refuses if any one member has no value.
 */
export function canReport(dataset: string, areaCode: string): Reportable {
  const cover = coverageOf(dataset);
  if (cover.level !== "council") {
    return { ok: false, reason: `${dataset} is keyed by ${cover.level === "none" ? "no area" : cover.level}, not by council` };
  }
  if (!cover.extent) return { ok: false, reason: `${dataset} declares no extent` };
  membersOf(areaCode); // throws on an unknown area
  if (!isWithin(areaCode, cover.extent)) {
    const extentName = getGroup(cover.extent)?.name ?? cover.extent;
    const areaName = getGroup(areaCode)?.name ?? areaCode;
    return { ok: false, reason: `${dataset} covers ${extentName} only, and ${areaName} reaches beyond it` };
  }
  if (cover.completeWithin && !cover.completeWithin.some((within) => isWithin(areaCode, within))) {
    const areaName = getGroup(areaCode)?.name ?? areaCode;
    const names = cover.completeWithin.map((c) => getGroup(c)?.name ?? c).join(" and ");
    return { ok: false, reason: `${dataset} holds the councils of ${names} only, and ${areaName} is not wholly inside one of them` };
  }
  return { ok: true };
}

/**
 * The words for a comparison across a dataset's councils: "English councils" for an
 * England file, never "nationally". Used where a page says how a council sits among others.
 */
export function comparisonPhrase(dataset: string): string {
  const cover = coverageOf(dataset);
  switch (cover.extent) {
    case "E92000001":
      return cover.level === "upper-tier" ? "upper-tier councils in England" : "councils in England";
    case "K04000001":
      return "councils in England and Wales";
    case "K03000001":
      return "councils in Great Britain";
    case "K02000001":
      return "councils in the United Kingdom";
    default:
      throw new Error(`dataset coverage: ${dataset} has no extent to compare across`);
  }
}
