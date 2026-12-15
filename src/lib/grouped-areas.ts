/**
 * Grouped areas: combined authorities (with combined county authorities), ceremonial
 * counties, metropolitan counties and police force areas, each the exact sum of its whole
 * councils, for the population change pages at
 * /places/combined-authorities/<slug>/population-change/,
 * /places/ceremonial-counties/<slug>/population-change/,
 * /places/metropolitan-counties/<slug>/population-change/ and
 * /places/police-force-areas/<slug>/population-change/.
 *
 * Nothing here is a new figure. Which councils make up each area comes from the area
 * registry (src/lib/areas/registry.ts): combined authorities from ONS's Local Authority
 * District to Combined Authority (December 2026) lookup, ceremonial counties from the
 * Lieutenancies Act 1997 table held by hand, metropolitan counties from ONS's Local
 * Authority District to County (December 2026) lookup and police force areas from ONS's
 * Local Authority District to Community Safety Partnership to PFA (December 2026) lookup. canReport() checks that population-change.json
 * covers every member before anything is added, and sumChange() refuses a council it
 * does not hold.
 *
 * One page per set of councils. Where two kinds of area have the same councils, the page
 * is published once and names both:
 *   - a ceremonial county with the same councils as its county council area has no page
 *     of its own; the index sends readers to the county council area's page;
 *   - a ceremonial county with the same councils as a combined authority is shown on the
 *     combined authority's page, which has an ONS code and an ONS lookup behind it;
 *   - a combined authority with the same councils as a metropolitan county names the
 *     metropolitan county, which has no page of its own; a metropolitan county with no
 *     such combined authority has its own page;
 *   - a police force area with the same councils as a page already built (a county council
 *     area, a region or Wales, a combined authority, a ceremonial county, a metropolitan
 *     county or a single council) is shown on that page, which names it; only the rest
 *     have pages of their own. A police force area page is about population only.
 *
 * Combined authorities and metropolitan counties are listed in ONS code order, ceremonial
 * counties and police force areas A to Z. No list is ordered by a value.
 */
import ccaRaw from "../data/lookups/combined-county-authorities.json";
import { canReport } from "./areas/dataset-coverage";
import { getCouncil, getGroup, groupsOfType, registrySources, siteMembersOf, type AreaGroup } from "./areas/registry";
import { changeCounties, changeRegions } from "./change-areas";
import { changeOnsName, changePath, sumChange, type Change } from "./population-change";
import { slugifyAreaName } from "./site";
import { AREA_TITLE_MAX, areaHeadline, areaTitle, type AreaHeadline } from "./area-headline";

const DATASET = "population-change";

export type GroupedKind = "combined-authority" | "ceremonial-county" | "metropolitan-county" | "police-force-area";

export const COMBINED_INDEX_PATH = "/places/combined-authorities/";
export const CEREMONIAL_INDEX_PATH = "/places/ceremonial-counties/";
export const METRO_INDEX_PATH = "/places/metropolitan-counties/";
export const POLICE_INDEX_PATH = "/places/police-force-areas/";

const DIRS: Record<GroupedKind, { index: string; dir: string }> = {
  "combined-authority": { index: COMBINED_INDEX_PATH, dir: "combined-authorities" },
  "ceremonial-county": { index: CEREMONIAL_INDEX_PATH, dir: "ceremonial-counties" },
  "metropolitan-county": { index: METRO_INDEX_PATH, dir: "metropolitan-counties" },
  "police-force-area": { index: POLICE_INDEX_PATH, dir: "police-force-areas" }
};

const cca = (ccaRaw as unknown as { authorities: Record<string, { name: string; legislation: string; url: string }> }).authorities;

/** The ONS lookup behind combined authority membership, as the registry records it. */
export const COMBINED_SOURCE = (() => {
  const s = registrySources.find((x) => x.role === "lad-to-combined-authority") as
    | { publisher: string; title: string; edition: string; file: string; sha256: string; count: number }
    | undefined;
  if (!s) throw new Error("grouped-areas: the registry records no combined authority lookup");
  return s;
})();

type LookupSource = { publisher: string; title: string; edition: string; file: string; sha256: string; count: number };
function lookupSource(role: string): LookupSource {
  const s = registrySources.find((x) => x.role === role) as LookupSource | undefined;
  if (!s) throw new Error(`grouped-areas: the registry records no ${role} lookup`);
  return s;
}
/** The ONS lookup behind metropolitan county membership. */
export const METRO_SOURCE = lookupSource("lad-to-county");
/** The ONS lookup behind police force area membership. */
export const POLICE_SOURCE = lookupSource("lad-to-police-force-area");

/** The hand-held source of ceremonial county membership, as the registry records it. */
export const CEREMONIAL_SOURCE = (() => {
  const s = registrySources.find((x) => x.role === "ceremonial counties") as
    | { publisher: string; title: string; file: string; note: string }
    | undefined;
  if (!s) throw new Error("grouped-areas: the registry records no ceremonial county source");
  return s;
})();

export interface MemberLink {
  /** Code as this site's data files key it. */
  code: string;
  name: string;
  href: string;
}

export interface OtherArea {
  code: string;
  /** "the metropolitan county of Greater Manchester". */
  words: string;
  /** Its page on this site, where it has one. */
  path: string | null;
}

export interface GroupedArea {
  kind: GroupedKind;
  /** The registry code: ONS's E47 code, or the site's own CER- code for a ceremonial county. */
  code: string;
  /** The place name as ONS or the Act gives it: "Lancashire". */
  name: string;
  /**
   * "Lancashire combined county authority area", "ceremonial county of Lancashire",
   * "metropolitan county of Merseyside", "Durham police force area".
   */
  label: string;
  /**
   * "combined county authority", "combined authority", "ceremonial county", "metropolitan
   * county", "police force area", or "force area" after a name that ends in Police.
   */
  kindWords: string;
  slug: string;
  path: string;
  csvPath: string;
  /** Members as this site's data files key them, in code order. */
  members: string[];
  /** Members A to Z with their population change pages. */
  memberLinks: MemberLink[];
  change: Change;
  /** Other areas with exactly the same councils. */
  sameAs: OtherArea[];
  /** Combined county authorities: the regulation that set it up. */
  legislation?: { title: string; url: string };
  /** Ceremonial counties: the Act's table entry, as held. */
  basis?: string;
  /** Ceremonial counties: the county council area inside it and the councils outside that. */
  countyCouncil?: { code: string; name: string; path: string | null; count: number; extra: MemberLink[] };
  /** Metropolitan counties: ONS's own row in table MYE4, which the sum equals every year. */
  onsRow?: boolean;
}

/** A metropolitan county or police force area and the one page that shows its councils. */
export interface SetEntry {
  kind: "metropolitan-county" | "police-force-area";
  code: string;
  /** The name as the page shows it: "City of London" for ONS's "London, City of". */
  name: string;
  /** "the metropolitan county of Merseyside", "the Durham police force area". */
  words: string;
  memberCount: number;
  shownOn: { path: string; how: "own" | "council" | "region" | "county-council-area" | "combined-authority" | "ceremonial-county" | "metropolitan-county"; words: string };
}

export interface CeremonialEntry {
  code: string;
  name: string;
  basis: string;
  memberCount: number;
  /** The page that shows it: its own, a combined authority's, or its county council area's. */
  shownOn: { path: string; how: "own" | "combined-authority" | "county-council-area"; words: string };
  countyCouncilCount: number;
  /** The county council area's population change page. */
  countyCouncilPath: string | null;
  extra: MemberLink[];
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

function memberLink(code: string): MemberLink {
  const ons = changeOnsName(code);
  if (!ons) throw new Error(`grouped-areas: ${code} has no population change page`);
  return { code, name: getCouncil(code)!.name, href: changePath(ons) };
}

const byName = (a: MemberLink, b: MemberLink) => a.name.localeCompare(b.name);

function membersFor(group: AreaGroup): string[] {
  const ok = canReport(DATASET, group.code);
  if (!ok.ok) throw new Error(`grouped-areas: ${ok.reason}`);
  return siteMembersOf(group.code);
}

/** ONS writes "London, City of"; pages say "City of London". */
export const displayName = (group: AreaGroup): string => group.name.replace(/^(.+), (City of)$/, "$2 $1");

function kindWordsOf(group: AreaGroup): string {
  if (group.type === "ceremonial-county") return "ceremonial county";
  if (group.type === "metropolitan-county") return "metropolitan county";
  if (group.type === "police-force-area") return / Police$/.test(group.name) ? "force area" : "police force area";
  return cca[group.code] ? "combined county authority" : "combined authority";
}

function labelOf(group: AreaGroup): string {
  if (group.type === "ceremonial-county") return `ceremonial county of ${group.name}`;
  if (group.type === "metropolitan-county") return `metropolitan county of ${group.name}`;
  return `${displayName(group)} ${kindWordsOf(group)}${group.type === "combined-authority" ? " area" : ""}`;
}

/** "the metropolitan county of Greater Manchester" and the like, for areas with the same councils. */
function sameAsOf(group: AreaGroup, extraTypes: AreaGroup["type"][]): OtherArea[] {
  const out: OtherArea[] = [];
  const counties = changeCounties();
  for (const type of extraTypes) {
    for (const other of groupsOfType(type)) {
      if (other.code === group.code || !sameSet(other.members, group.members)) continue;
      if (type === "metropolitan-county") out.push({ code: other.code, words: `the metropolitan county of ${other.name}`, path: null });
      else if (type === "ceremonial-county") out.push({ code: other.code, words: `the ceremonial county of ${other.name}`, path: null });
      else if (type === "county") out.push({ code: other.code, words: `the ${other.name} county council area`, path: counties.find((c) => c.code === other.code)?.path ?? null });
      else if (type === "combined-authority") out.push({ code: other.code, words: `the ${other.name} ${kindWordsOf(other)} area`, path: null });
      else if (type === "police-force-area") out.push({ code: other.code, words: `the ${labelOf(other)}`, path: null });
    }
  }
  return out;
}

function countyCouncilOf(group: AreaGroup): GroupedArea["countyCouncil"] {
  const cc = group.countyCouncilArea ? getGroup(group.countyCouncilArea) : null;
  if (!cc) throw new Error(`grouped-areas: ${group.name} names no county council area`);
  const inside = new Set(cc.members);
  if (!cc.members.every((m) => group.members.includes(m))) throw new Error(`grouped-areas: ${cc.name} county council area reaches outside the ceremonial county`);
  const extra = group.members.filter((m) => !inside.has(m)).map((m) => memberLink(getCouncil(m)!.siteCode ?? m)).sort(byName);
  const path = changeCounties().find((c) => c.code === cc.code)?.path ?? null;
  return { code: cc.code, name: cc.name, path, count: cc.members.length, extra };
}

const SAME_AS_TYPES: Record<GroupedKind, AreaGroup["type"][]> = {
  "combined-authority": ["metropolitan-county", "county", "ceremonial-county", "police-force-area"],
  "ceremonial-county": ["metropolitan-county", "combined-authority", "police-force-area"],
  "metropolitan-county": ["combined-authority", "ceremonial-county", "police-force-area"],
  "police-force-area": ["county", "metropolitan-county", "combined-authority", "ceremonial-county"]
};

function build(group: AreaGroup, kind: GroupedKind): GroupedArea {
  const members = membersFor(group);
  const kindWords = kindWordsOf(group);
  const name = displayName(group);
  const slug = slugifyAreaName(name);
  const { index: base, dir } = DIRS[kind];
  const label = labelOf(group);
  const area: GroupedArea = {
    kind,
    code: group.code,
    name,
    label,
    kindWords,
    slug,
    path: `${base}${slug}/population-change/`,
    csvPath: `/data/population-change/${dir}/${slug}.csv`,
    members,
    memberLinks: members.map(memberLink).sort(byName),
    change: { ...sumChange(group.code, group.name, members), prose: `the ${label}` },
    sameAs: sameAsOf(group, SAME_AS_TYPES[kind])
  };
  if (cca[group.code]) area.legislation = { title: cca[group.code].legislation, url: cca[group.code].url };
  if (kind === "ceremonial-county") {
    area.basis = group.basis;
    area.countyCouncil = countyCouncilOf(group);
  }
  return area;
}

interface Built {
  combined: GroupedArea[];
  ceremonial: GroupedArea[];
  entries: CeremonialEntry[];
  metro: GroupedArea[];
  police: GroupedArea[];
  setEntries: SetEntry[];
}
let cache: Built | null = null;

function buildAll(): Built {
  for (const code of Object.keys(cca)) {
    if (getGroup(code)?.type !== "combined-authority") throw new Error(`grouped-areas: ${code} in combined-county-authorities.json is not a combined authority in the registry`);
  }
  const combined = groupsOfType("combined-authority")
    .map((g) => build(g, "combined-authority"))
    .sort((a, b) => a.code.localeCompare(b.code));
  const counties = changeCounties();
  const ceremonial: GroupedArea[] = [];
  const entries: CeremonialEntry[] = [];
  const ceremonialGroups = groupsOfType("ceremonial-county").sort((a, b) => a.name.localeCompare(b.name));
  for (const g of ceremonialGroups) {
    const cc = getGroup(g.countyCouncilArea ?? "");
    if (!cc) throw new Error(`grouped-areas: ${g.name} names no county council area`);
    const ccPage = counties.find((c) => c.code === cc.code);
    const sameCa = combined.find((ca) => sameSet(getGroup(ca.code)!.members, g.members));
    const extra = countyCouncilOf(g)!.extra;
    let shownOn: CeremonialEntry["shownOn"];
    if (sameSet(cc.members, g.members)) {
      if (!ccPage) throw new Error(`grouped-areas: ${cc.name} county council area has no population change page`);
      shownOn = { path: ccPage.path, how: "county-council-area", words: `the ${cc.name} county council area` };
    } else if (sameCa) {
      shownOn = { path: sameCa.path, how: "combined-authority", words: `the ${sameCa.label}` };
    } else {
      const page = build(g, "ceremonial-county");
      ceremonial.push(page);
      shownOn = { path: page.path, how: "own", words: page.label };
    }
    entries.push({ code: g.code, name: g.name, basis: g.basis ?? "", memberCount: g.members.length, shownOn, countyCouncilCount: cc.members.length, countyCouncilPath: ccPage?.path ?? null, extra });
  }

  // Metropolitan counties, then police force areas: each is shown on the first page
  // already built with exactly its councils, and has a page of its own only where none is.
  const hosts: Array<{ members: string[]; path: string; how: SetEntry["shownOn"]["how"]; words: string }> = [
    ...changeRegions().map((r) => ({ members: r.members, path: r.path, how: "region" as const, words: r.code.startsWith("W") ? "Wales" : `the ${r.name} region` })),
    ...counties.map((c) => ({ members: c.members, path: c.path, how: "county-council-area" as const, words: `the ${c.name} county council area` })),
    ...combined.map((a) => ({ members: a.members, path: a.path, how: "combined-authority" as const, words: `the ${a.label}` })),
    ...ceremonial.map((a) => ({ members: a.members, path: a.path, how: "ceremonial-county" as const, words: `the ${a.label}` }))
  ];
  const setEntries: SetEntry[] = [];
  const place = (g: AreaGroup, kind: SetEntry["kind"], own: GroupedArea[]) => {
    const words = `the ${labelOf(g)}`;
    const members = membersFor(g);
    const host = hosts.find((h) => sameSet(h.members, members));
    let shownOn: SetEntry["shownOn"];
    if (host) shownOn = { path: host.path, how: host.how, words: host.words };
    else if (members.length === 1) {
      const link = memberLink(members[0]);
      shownOn = { path: link.href, how: "council", words: link.name };
    } else {
      const page = build(g, kind);
      if (kind === "metropolitan-county") page.onsRow = true;
      own.push(page);
      hosts.push({ members: page.members, path: page.path, how: kind === "metropolitan-county" ? "metropolitan-county" : "own", words: `the ${page.label}` });
      shownOn = { path: page.path, how: "own", words: `the ${page.label}` };
    }
    setEntries.push({ kind, code: g.code, name: displayName(g), words, memberCount: members.length, shownOn });
  };
  const metro: GroupedArea[] = [];
  for (const g of groupsOfType("metropolitan-county").sort((a, b) => a.code.localeCompare(b.code))) place(g, "metropolitan-county", metro);
  const police: GroupedArea[] = [];
  const forces = groupsOfType("police-force-area")
    .filter((g) => canReport(DATASET, g.code).ok)
    .sort((a, b) => displayName(a).localeCompare(displayName(b)));
  for (const g of forces) place(g, "police-force-area", police);
  return { combined, ceremonial, entries, metro, police, setEntries };
}

/** Every combined authority in ONS's lookup, in ONS code order. */
export const combinedAuthorities = (): GroupedArea[] => (cache ??= buildAll()).combined;
/** Ceremonial counties with councils no other page covers, A to Z. */
export const ceremonialCounties = (): GroupedArea[] => (cache ??= buildAll()).ceremonial;
/** Every ceremonial county the registry holds, A to Z, with the page that shows it. */
export const ceremonialEntries = (): CeremonialEntry[] => (cache ??= buildAll()).entries;
/** Metropolitan counties with councils no other page covers, in ONS code order. */
export const metropolitanCounties = (): GroupedArea[] => (cache ??= buildAll()).metro;
/** Police force areas with councils no other page covers, A to Z. */
export const policeForceAreas = (): GroupedArea[] => (cache ??= buildAll()).police;
/** Every metropolitan county, in ONS code order, then every police force area in England and Wales, A to Z, with the page that shows it. */
export const setEntries = (): SetEntry[] => (cache ??= buildAll()).setEntries;
export const metroEntries = (): SetEntry[] => setEntries().filter((e) => e.kind === "metropolitan-county");
export const policeEntries = (): SetEntry[] => setEntries().filter((e) => e.kind === "police-force-area");
export const groupedAreas = (): GroupedArea[] => [...combinedAuthorities(), ...ceremonialCounties(), ...metropolitanCounties(), ...policeForceAreas()];

/**
 * Areas with no page of their own that a page shows because they have exactly its
 * councils, in the order of the indexes: ceremonial counties, metropolitan counties,
 * police force areas. For a county council area or region page, whose own component
 * does not read sameAs.
 */
export function alsoShownOn(path: string): string[] {
  const built = (cache ??= buildAll());
  return [
    ...built.entries.filter((e) => e.shownOn.how !== "own" && e.shownOn.path === path).map((e) => `the ceremonial county of ${e.name}`),
    ...built.setEntries.filter((e) => e.shownOn.how !== "own" && e.shownOn.path === path).map((e) => e.words)
  ];
}

/**
 * The mid-year figure a grouped page leads with: the sum of ONS's estimates for its whole
 * councils (population-estimates.json holds no ONS row for these areas), labelled as a sum.
 */
export function groupedHeadline(area: Pick<GroupedArea, "code" | "name" | "members">): AreaHeadline {
  return areaHeadline(area.code, area.members, area.name);
}

/**
 * The <title>: the plain name and the mid-year figure, then the kind where it fits in 85
 * characters with the site suffix, the figure alone otherwise.
 */
export function groupedTitle(area: Pick<GroupedArea, "code" | "name" | "kindWords" | "members">, h: AreaHeadline = groupedHeadline(area)): string {
  return areaTitle(area.name, h, [area.kindWords], `${area.name} population change: ${h.population.toLocaleString("en-GB")} at mid-${h.year}`);
}
export const GROUPED_TITLE_MAX = AREA_TITLE_MAX;

export const isGroupedChangePath = (path: string) => /^\/places\/(combined-authorities|ceremonial-counties|metropolitan-counties|police-force-areas)\/[^/]+\/population-change\/$/.test(path);
export const GROUPED_INDEX_PATHS = [COMBINED_INDEX_PATH, CEREMONIAL_INDEX_PATH, METRO_INDEX_PATH, POLICE_INDEX_PATH] as const;
