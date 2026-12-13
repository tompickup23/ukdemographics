/**
 * The area registry: every UK council and every larger area the site can report as a
 * list of whole councils (countries, regions, county council areas, metropolitan counties,
 * combined authorities, police force areas, ceremonial counties, and the unions England
 * and Wales, Great Britain and the United Kingdom).
 *
 * It depends on no dataset. src/data/lookups/area-registry.json is built by
 * scripts/build/build-area-registry.mjs from ONS lookups held with their checksums; see
 * that script for what is held by hand. Whether a dataset can be reported for an area is
 * a separate question, answered by ./dataset-coverage.ts, and how a figure is carried from
 * councils to a larger area is answered by ./aggregate.ts.
 *
 * Codes: the registry keys councils by the code ONS currently issues. Two councils
 * (Barnsley, Sheffield) are keyed in this site's data files by an earlier code; siteCode()
 * gives the code to look a council up by in those files.
 *
 * It is the only source of council geography in page code: src/lib/site.ts (each council's
 * region and country), src/lib/change-areas.ts (which councils make up each region, Wales
 * and county council area), and, through countyCouncilOf() below, src/lib/counties.ts,
 * src/lib/area-hierarchy.ts (the upper-tier fallback for adult social care and SEND),
 * src/lib/coverage.ts and the county maps in src/lib/map/geo.ts. It is also the base for
 * grouped areas beyond those already published, and for councils in Scotland and
 * Northern Ireland.
 */
import raw from "../../data/lookups/area-registry.json";

export type GroupType =
  | "country"
  | "region"
  | "county"
  | "metropolitan-county"
  | "london-area"
  | "combined-authority"
  | "police-force-area"
  | "ceremonial-county"
  | "union";

export interface Council {
  /** The code ONS currently issues, as in the May 2026 boundary file. */
  code: string;
  name: string;
  /** The first three characters of the code: E06, E07, E08, E09, W06, S12 or N09. */
  kind: string;
  /** The earlier code this site's data files use, where it differs. */
  siteCode?: string;
  country: string;
  region?: string;
  /** County council area (E10), metropolitan county (E11) or Inner or Outer London (E13). */
  county?: string;
  combinedAuthority?: string;
  policeForceArea?: string;
}

export interface AreaGroup {
  code: string;
  name: string;
  type: GroupType;
  /** Current ONS council codes, sorted. */
  members: string[];
  /** Ceremonial counties: the words of the Lieutenancies Act 1997 entry. */
  basis?: string;
  /** Ceremonial counties: the county council area inside it. */
  countyCouncilArea?: string;
  /** Unions: the countries joined. */
  countries?: string[];
}

interface Registry {
  councils: Record<string, Council>;
  groups: Record<string, AreaGroup>;
  counts: { councils: number; groups: Record<string, number> };
  sources: Array<Record<string, unknown>>;
}

const registry = raw as unknown as Registry;

export const ENGLAND = "E92000001";
export const WALES = "W92000004";
export const SCOTLAND = "S92000003";
export const NORTHERN_IRELAND = "N92000002";
export const ENGLAND_AND_WALES = "K04000001";
export const GREAT_BRITAIN = "K03000001";
export const UNITED_KINGDOM = "K02000001";

const bySiteCode = new Map<string, Council>();
for (const council of Object.values(registry.councils)) {
  if (council.siteCode) bySiteCode.set(council.siteCode, council);
}

/** Every UK council, in code order. */
export const allCouncils = (): Council[] => Object.values(registry.councils);

/** A council by its current ONS code or by the code this site's files use. */
export function getCouncil(code: string): Council | null {
  return registry.councils[code] ?? bySiteCode.get(code) ?? null;
}

export function getGroup(code: string): AreaGroup | null {
  return registry.groups[code] ?? null;
}

/** Every larger area of one kind, in code order. Never ordered by a value. */
export function groupsOfType(type: GroupType): AreaGroup[] {
  return Object.values(registry.groups).filter((g) => g.type === type);
}

/** The code to look a council up by in this site's data files. */
export function siteCode(code: string): string {
  const council = getCouncil(code);
  if (!council) throw new Error(`area registry: ${code} is not a council`);
  return council.siteCode ?? council.code;
}

/**
 * The councils that make up an area, as current ONS codes. A council is its own only
 * member. Throws for a code the registry does not hold, so a typo cannot read as empty.
 */
export function membersOf(code: string): string[] {
  const group = getGroup(code);
  if (group) return group.members;
  const council = getCouncil(code);
  if (council) return [council.code];
  throw new Error(`area registry: ${code} is neither a council nor a larger area`);
}

/** The same members, as the codes this site's data files use. */
export const siteMembersOf = (code: string): string[] => membersOf(code).map(siteCode);

/** True when every council of `inner` is also in `outer`. */
export function isWithin(inner: string, outer: string): boolean {
  const outerSet = new Set(membersOf(outer));
  return membersOf(inner).every((c) => outerSet.has(c));
}

/** Every larger area that holds this council, in code order. */
export function groupsContaining(councilCode: string): AreaGroup[] {
  const council = getCouncil(councilCode);
  if (!council) throw new Error(`area registry: ${councilCode} is not a council`);
  return Object.values(registry.groups).filter((g) => g.members.includes(council.code));
}

/** The countries an area's councils sit in, in code order. */
export function countriesOf(code: string): string[] {
  const found = new Set(membersOf(code).map((c) => registry.councils[c].country));
  return [...found].sort();
}

/** The county council areas (E10), in code order. */
export const countyCouncilAreas = (): AreaGroup[] => groupsOfType("county");

/**
 * The county council area (E10) a council sits in: for a non-metropolitan district (E07)
 * its county council, and null for every other council. Metropolitan counties and Inner
 * and Outer London share the Council field but are not county council areas, so they give
 * null here. Throws for a code the registry does not hold.
 */
export function countyCouncilOf(code: string): { countyCode: string; countyName: string } | null {
  const council = getCouncil(code);
  if (!council) throw new Error(`area registry: ${code} is not a council`);
  const county = council.county ? getGroup(council.county) : null;
  return county?.type === "county" ? { countyCode: county.code, countyName: county.name } : null;
}

export const registryCounts = registry.counts;
export const registrySources = registry.sources;
