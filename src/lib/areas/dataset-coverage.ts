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
import { ukReleaseOn } from "../uk-projections";
import { getCouncil, getGroup, isWithin, membersOf } from "./registry";

/**
 * council-and-nation: the two files of the UK release, which hold councils beside a nation
 * that is one area, and shares, which are never added up. Such a file answers for a council
 * it holds, a nation it holds whole and a total it carries, and for nothing else.
 */
export type DatasetLevel = "council" | "upper-tier" | "constituency" | "council-and-nation" | "none";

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
  /** council-and-nation files: nations held as one area, whose districts have no record. */
  oneArea?: string[];
  /** council-and-nation files: larger areas the file carries a total for. */
  totals?: string[];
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
 *
 * For a council-and-nation file it says whether the file has a record or a total for the
 * area. Nothing may be added up from one, and it answers for no area until the UK release is on.
 */
export function canReport(dataset: string, areaCode: string): Reportable {
  const cover = coverageOf(dataset);
  if (cover.level === "council-and-nation") return canRead(dataset, cover, areaCode);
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

function canRead(dataset: string, cover: DatasetCoverage, areaCode: string, on = ukReleaseOn()): Reportable {
  const council = getCouncil(areaCode);
  if (!council) membersOf(areaCode); // throws on an unknown area
  const name = council?.name ?? getGroup(areaCode)?.name ?? areaCode;
  if (!on) return { ok: false, reason: `${dataset} is awaiting its release and holds no figure` };
  if (cover.oneArea?.includes(areaCode) || cover.totals?.includes(areaCode)) return { ok: true };
  const nation = cover.oneArea?.find((n) => isWithin(areaCode, n));
  if (nation) return { ok: false, reason: `${dataset} holds ${getGroup(nation)?.name ?? nation} as one area, with no figure for ${name}` };
  if (council && cover.completeWithin?.some((within) => isWithin(areaCode, within))) return { ok: true };
  return { ok: false, reason: council ? `${dataset} holds no figure for ${name}` : `${dataset} holds shares, which are never added up, and carries no total for ${name}` };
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
