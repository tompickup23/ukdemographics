/**
 * Regions, Wales and county council areas for the population change pages, each the
 * exact sum of its whole councils (the item left open in
 * docs/product/population-change-spec-2026-11-11.md; spec for this layer:
 * docs/product/arrivals-departures-by-area-spec-2026-12-02.md).
 *
 * Nothing here is a new figure: every series is ONS table MYEB3 added up over the
 * councils of the area. Regions are listed in the order of their ONS codes and
 * counties A to Z; no list is ordered by a value.
 */
import { countyPath, countyRecords, publicCounties } from "./counties";
import { withArticle } from "./place-comparisons";
import { sumChange, type Change } from "./population-change";
import { buildPublicPlaceRegionPath, buildPublicPlaceRegionSlug, getPublicPlaceAreas } from "./site";

/** ONS codes for the nine English regions and for Wales, in code order. */
export const REGION_CODES: Record<string, string> = {
  "North East": "E12000001",
  "North West": "E12000002",
  "Yorkshire and The Humber": "E12000003",
  "East Midlands": "E12000004",
  "West Midlands": "E12000005",
  "East of England": "E12000006",
  London: "E12000007",
  "South East": "E12000008",
  "South West": "E12000009",
  Wales: "W92000004"
};

export interface ChangeGroup {
  kind: "region" | "county";
  code: string;
  /** "North West", "Lancashire". */
  name: string;
  slug: string;
  /** The area's own page on the site. */
  placePath: string;
  /** Its population change page. */
  path: string;
  csvPath: string;
  members: string[];
  change: Change;
}

let cache: { regions: ChangeGroup[]; counties: ChangeGroup[] } | null = null;

function build(): { regions: ChangeGroup[]; counties: ChangeGroup[] } {
  const areas = getPublicPlaceAreas();
  const regions = Object.entries(REGION_CODES).map(([name, code]): ChangeGroup => {
    const members = areas.filter((a) => a.regionName === name).map((a) => a.areaCode);
    const slug = buildPublicPlaceRegionSlug(name);
    const placePath = buildPublicPlaceRegionPath(name);
    return {
      kind: "region", code, name, slug, placePath,
      path: `${placePath}population-change/`,
      csvPath: `/data/population-change/regions/${slug}.csv`,
      members,
      change: { ...sumChange(code, name, members), prose: withArticle(name) }
    };
  });
  const placed = regions.reduce((t, r) => t + r.members.length, 0);
  if (placed !== areas.length) throw new Error(`change-areas: ${areas.length - placed} councils have no region in REGION_CODES`);

  const counties = publicCounties.map((c): ChangeGroup => {
    const members = countyRecords[c.code].districts;
    const placePath = countyPath(c.name);
    const slug = placePath.split("/").filter(Boolean).pop()!;
    return {
      kind: "county", code: c.code, name: c.name, slug, placePath,
      path: `${placePath}population-change/`,
      csvPath: `/data/population-change/counties/${slug}.csv`,
      members,
      change: sumChange(c.code, c.name, members)
    };
  });
  return { regions, counties };
}

/** The nine English regions and Wales, in ONS code order. */
export const changeRegions = (): ChangeGroup[] => (cache ??= build()).regions;
/** County council areas, A to Z. */
export const changeCounties = (): ChangeGroup[] => (cache ??= build()).counties;
export const changeGroups = (): ChangeGroup[] => [...changeRegions(), ...changeCounties()];

/** The region a council is in, for the comparison beside its own figures. */
export function regionOfCouncil(code: string): ChangeGroup | null {
  return changeRegions().find((r) => r.members.includes(code)) ?? null;
}

export const isChangeGroupPath = (path: string) => /^\/places\/(regions|counties)\/[^/]+\/population-change\/$/.test(path);
