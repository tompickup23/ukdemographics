import type { APIRoute } from "astro";
import { execFileSync } from "node:child_process";
import { buildAbsoluteUrl, getIndexableSitePaths, publisherChangePaths, UK_PYRAMID_PAGE_PATHS } from "../lib/site";
import { getCollection } from "astro:content";
import rawProjections from "../data/live/ethnic-projections.json";
import { pconDatasetDate } from "../lib/search-listing";
import { getAllPcons } from "../lib/pcon-data";
import { NI_PCON_BUILT, getNiPcons } from "../lib/ni-pcon";
import { PYRAMID_HUB_PATH, PYRAMID_PUBLISHED_ISO, UK_PYRAMID_PUBLISHED_ISO } from "../lib/age-pyramid";
import { CHANGE_HUB_PATH, CHANGE_PUBLISHED_ISO } from "../lib/population-change";
import { ONS_CHANGE_ISO, PUB_CHANGE_ISO, pubChangePathsFor } from "../lib/publisher-change";
import { DATASET_HUB_FILES, DATASET_HUB_PATHS } from "../lib/dataset-hub-paths";
import { COUNCIL_LIST_FILES, COUNCIL_LIST_PATHS } from "../lib/council-list-paths";
import { PUBLISHED_ISO as LIST_PUBLISHED_ISO } from "../lib/council-lists";
import { ukCouncils } from "../lib/uk-councils";
import { LE_RELEASED_ISO } from "../lib/life-expectancy";
import { FLOWS_HUB_PATH } from "../lib/migration-flows";
import { GROUPED_INDEX_PATHS, isGroupedChangePath } from "../lib/grouped-areas";
import ukCouncilPages from "../data/lookups/uk-council-pages.json";
import councilPyramidPages from "../data/lookups/council-pyramid-pages.json";
import { nationProjections } from "../lib/nation-projections";
import { LIVE_FILES } from "../lib/uk-projections";
import { staticPageSources } from "../lib/static-page-sources";

export const prerender = true;

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/**
 * The council codes whose 2051 estimate the UK release changed, from the record its publish
 * script writes. Read with a glob because there is no record until then.
 */
const publishRecords = import.meta.glob<{ moved2051?: string[] }>("../../docs/model/uk-publish-record.json", { eager: true, import: "default" });
const moved2051 = new Set(Object.values(publishRecords).flatMap((r) => r.moved2051 ?? []));

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The date of the last commit that touched any of these files, or null when
 * git history is not available. A shallow clone would report the build commit
 * for every file, which is a build date in disguise, so it is treated as no
 * history. The deploy and site-check workflows check out with full history.
 */
function lastCommitDate(files: string[]): string | null {
  try {
    const shallow = execFileSync("git", ["rev-parse", "--is-shallow-repository"], { encoding: "utf8" }).trim();
    if (shallow !== "false") return null;
    const date = execFileSync("git", ["log", "-1", "--format=%cs", "--", ...files], { encoding: "utf8" }).trim();
    return ISO_DATE.test(date) ? date : null;
  } catch {
    return null;
  }
}

function latest(...dates: Array<string | null | undefined>): string | null {
  const valid = dates.filter((d): d is string => !!d && ISO_DATE.test(d)).sort();
  return valid.at(-1) ?? null;
}

export const GET: APIRoute = async () => {
  const paths = getIndexableSitePaths();

  // A lastmod is only useful when it states a real revision date, and the
  // deploy job submits every URL whose lastmod is today to IndexNow, so a date
  // stamped on every build would re-submit a thousand pages on each deploy.
  //
  // Findings carry their revision date in frontmatter. The generated pages are
  // dated by the later of two real revisions: the data release behind them (the
  // projection file's lastUpdated, or the constituency dataset's generatedAt)
  // and the last commit to the template and copy code that renders them. The
  // build date stands in only through that commit date, which is the date the
  // built content last changed.
  const lastmod = new Map<string, string>();
  const projectionsUpdated = (rawProjections as { lastUpdated?: string }).lastUpdated ?? null;
  const placeDate = latest(projectionsUpdated, lastCommitDate([
    "src/pages/places/[slug].astro",
    "src/lib/search-listing.ts",
    "src/components/LifeExpectancy.astro",
    "src/lib/life-expectancy.ts",
    "src/data/live/life-expectancy.json",
  ]));
  const regionDate = latest(projectionsUpdated, lastCommitDate([
    "src/pages/places/regions/[region].astro",
    "src/lib/search-listing.ts",
  ]));
  const countyDate = lastCommitDate(["src/pages/places/counties", "src/lib/council-lists.ts", "src/components/GroupMaps.astro", "src/data/live/county-census.json", "src/data/live/population-estimates.json"]);
  const pconDate = latest(pconDatasetDate(), lastCommitDate([
    "src/pages/constituencies/[slug].astro",
    "src/lib/search-listing.ts",
  ]));
  // Northern Ireland's 18 seats have their own rule (23 December 2026), so adding them
  // did not re-date the 632: NISRA's release or the dataset's build, or the last commit
  // to the code and data that draw them, whichever is later.
  const niPconDate = latest(NI_PCON_BUILT, lastCommitDate([
    "src/pages/constituencies/[seat].astro",
    "src/components/NiConstituencyPage.astro",
    "src/lib/ni-pcon.ts",
    "src/data/live/ni-pcon-dataset.json",
  ]));
  // The UK release changes the estimate for 2051 on a few of the 632 pages. Those take its
  // date, and the rest keep the rule above.
  const movedPconDate = latest(pconDate, moved2051.size ? LIVE_FILES.uk.lastUpdated : null);
  const movedPconPaths = new Set(getAllPcons().filter((p) => p.constituentLas.some((l) => moved2051.has(l.ladCode))).map((p) => `/constituencies/${p.slug}/`));
  // The projection pages of the UK, Great Britain, Scotland and Northern Ireland: the model
  // run they draw, or the last commit to their own code. None while the release is off.
  const nationProjectionPaths = new Set(nationProjections().map((n) => n.path));
  const nationProjectionDate = nationProjectionPaths.size === 0 ? null : latest(LIVE_FILES.uk.lastUpdated, lastCommitDate([
    "src/components/NationProjectionPage.astro",
    "src/components/TwoFigureChart.astro",
    "src/components/TwoFigures.astro",
    "src/lib/nation-projections.ts",
    "src/lib/two-figures.ts",
    "src/data/live/uk-projections.json",
    "src/data/live/projections-second.json",
  ]));
  const niPconPaths = new Set(getNiPcons().map((p) => `/constituencies/${p.slug}/`));
  // Age pyramids are dated by the ONS edition they draw, or by the last change to
  // what they show if that is later. The council pages share their code with the hub
  // and the UK layer pages, so a commit to that code need not change them: their date
  // is the one recorded with a fingerprint of their built output, which
  // scripts/check/council-pyramid-revision.mjs holds to the build. The hub is dated
  // by the last commit to its own page and the code and data it draws.
  const councilPyramidDate = latest(PYRAMID_PUBLISHED_ISO, councilPyramidPages.revised);
  const pyramidHubDate = latest(PYRAMID_PUBLISHED_ISO, UK_PYRAMID_PUBLISHED_ISO, lastCommitDate([
    "src/pages/population-pyramids/index.astro",
    "src/components/AgePyramid.astro",
    "src/lib/age-pyramid.ts",
    "src/data/live/age-pyramids.json",
    "src/data/live/age-pyramids-uk.json",
  ]));
  const ukPyramidDate = latest(UK_PYRAMID_PUBLISHED_ISO, lastCommitDate([
    "src/components/UkPyramidPage.astro",
    "src/components/AgePyramid.astro",
    "src/lib/age-pyramid.ts",
    "src/data/live/age-pyramids-uk.json",
  ]));
  // The Scottish and Northern Irish council pages (src/lib/uk-councils.ts): the UK edition
  // they draw, or the last commit to their code and data. This dates only the list of them
  // on /places/; the pages themselves are dated by the record below.
  const ukCouncilDate = latest(UK_PYRAMID_PUBLISHED_ISO, lastCommitDate([
    "src/components/UkCouncilPage.astro",
    "src/components/UkPyramidPage.astro",
    "src/components/AgePyramid.astro",
    "src/pages/places/[council].astro",
    "src/lib/uk-councils.ts",
    "src/lib/age-pyramid.ts",
    "src/lib/population-question.ts",
    "src/data/live/age-pyramids-uk.json",
    "src/components/LifeExpectancy.astro",
    "src/lib/life-expectancy.ts",
    "src/data/live/life-expectancy.json",
    "src/lib/council-ethnic-group.ts",
    "src/lib/ni-ethnic-group.ts",
    "src/data/live/ni-census-ethnic-group.json",
    "src/lib/scotland-ethnic-group.ts",
    "src/components/ScottishProjection.astro",
    "src/data/live/scotland-census-ethnic-group.json",
  ]));
  // The 32 Scottish pages, the 11 Northern Irish pages and the 43 pyramids share their code,
  // so a commit to it says nothing about which of them changed. Each set takes the date
  // recorded with a fingerprint of its built output, which
  // scripts/check/council-pyramid-revision.mjs holds to the build.
  const ukCouncilRecord = new Map(ukCouncils().flatMap((c) => [
    [c.path, latest(UK_PYRAMID_PUBLISHED_ISO, ukCouncilPages[c.country === "Scotland" ? "scotland" : "northernIreland"].revised)],
    [c.pyramidPath, latest(UK_PYRAMID_PUBLISHED_ISO, ukCouncilPages.pyramids.revised)],
  ] as Array<[string, string | null]>));
  // Population change from each country's own publisher (src/lib/publisher-change.ts): the
  // publisher's correction date, or the last commit to their own code and data. Kept apart
  // from changeDate so these pages do not re-date the 318 England and Wales change pages.
  // The United Kingdom and Great Britain (ONS, table MYEB5) are dated by their own rule, so
  // adding them does not move the Northern Ireland pages' date.
  const onsChangeSet = new Set(pubChangePathsFor("ons"));
  const onsChangeDate = latest(ONS_CHANGE_ISO, lastCommitDate([
    "src/components/PublisherChangePage.astro",
    "src/lib/publisher-change.ts",
    "src/data/live/population-change-publishers.json",
    "src/pages/places/united-kingdom/population-change.astro",
    "src/pages/places/great-britain/population-change.astro",
  ]));
  const publisherChangeSet = new Set(publisherChangePaths().filter((path) => !onsChangeSet.has(path)));
  const publisherChangeDate = latest(PUB_CHANGE_ISO, lastCommitDate([
    "src/components/PublisherChangePage.astro",
    "src/lib/publisher-change.ts",
    "src/data/live/population-change-publishers.json",
    "src/pages/places/[council]/population-change.astro",
    "src/pages/places/northern-ireland/population-change.astro",
  ]));
  // Population change pages are dated by what each one draws, so adding a kind of page
  // (or a link on the hub) does not re-date pages whose output is unchanged. The council
  // pages draw their region through change-areas.ts; the hub lists every kind.
  const changeDate = latest(CHANGE_PUBLISHED_ISO, lastCommitDate([
    "src/pages/places/[slug]/population-change.astro",
    "src/components/PopulationChange.astro",
    "src/components/PopulationChangeNotes.astro",
    "src/lib/population-change.ts",
    "src/data/live/population-change.json",
    "src/components/MigrationFlows.astro",
    "src/lib/migration-flows.ts",
    "src/lib/change-areas.ts",
  ]));
  // Only the council pages draw moves within the UK by origin and destination.
  const councilChangeDate = latest(changeDate, lastCommitDate([
    "src/components/InternalMoves.astro",
    "src/lib/internal-migration.ts",
    "src/data/live/internal-migration.json",
  ]));
  const changeGroupDate = latest(changeDate, lastCommitDate(["src/components/PopulationChangeGroup.astro", "src/lib/change-group-title.ts"]));
  const flowsHubDate = latest(changeDate, lastCommitDate(["src/pages/migration/by-region.astro"]));
  const groupedDate = latest(changeDate, lastCommitDate([
    "src/components/GroupedAreaChange.astro",
    "src/lib/grouped-areas.ts",
    "src/data/lookups/combined-county-authorities.json",
    "src/data/lookups/area-registry.json",
    "src/pages/places/combined-authorities",
    "src/pages/places/ceremonial-counties",
    "src/pages/places/metropolitan-counties",
    "src/pages/places/police-force-areas",
  ]));
  // The council lists (one measure each) are dated by the ONS edition they read, or by the
  // last commit to their own code and data if that is later.
  const councilListDate = latest(LIST_PUBLISHED_ISO, LE_RELEASED_ISO, lastCommitDate(COUNCIL_LIST_FILES));
  const changeHubDate = latest(changeGroupDate, groupedDate, flowsHubDate, lastCommitDate(["src/pages/population-change/index.astro"]));
  // Hubs take the date of the newest page they list: the region pages list
  // place profiles and county pages, the counties index lists county pages,
  // /places/ lists place profiles and /constituencies/ lists constituencies.
  // /findings/ is set from the findings below.
  const hubDate: Record<string, string | null> = {
    "/places/": latest(placeDate, ukCouncilDate),
    "/places/counties/": countyDate,
    "/constituencies/": latest(pconDate, niPconDate),
  };
  // Hub and static pages: the last commit to the page's own file, the data files it
  // reads and the modules that hold its words (src/lib/static-page-sources.ts).
  const staticDate = (path: string) => {
    const files = staticPageSources(path);
    return files ? lastCommitDate(files) : null;
  };
  for (const path of paths) {
    const date = path in hubDate ? hubDate[path]
      : (UK_PYRAMID_PAGE_PATHS as readonly string[]).includes(path) ? ukPyramidDate
      : nationProjectionPaths.has(path) ? nationProjectionDate
      : ukCouncilRecord.has(path) ? ukCouncilRecord.get(path)!
      : onsChangeSet.has(path) ? onsChangeDate
      : publisherChangeSet.has(path) ? publisherChangeDate
      : path === FLOWS_HUB_PATH ? flowsHubDate
      : /^\/places\/(regions|counties)\/[^/]+\/population-change\/$/.test(path) ? changeGroupDate
      : (GROUPED_INDEX_PATHS as readonly string[]).includes(path) || isGroupedChangePath(path) ? groupedDate
      : path.startsWith("/places/counties/") ? countyDate
      : path.startsWith("/places/regions/") ? latest(regionDate, placeDate, countyDate)
      : path === PYRAMID_HUB_PATH ? pyramidHubDate
      : /^\/places\/[^/]+\/population-pyramid\/$/.test(path) ? councilPyramidDate
      : path === CHANGE_HUB_PATH ? changeHubDate
      : /^\/places\/[^/]+\/population-change\/$/.test(path) ? councilChangeDate
      : (DATASET_HUB_PATHS as readonly string[]).includes(path) ? lastCommitDate(DATASET_HUB_FILES)
      : (COUNCIL_LIST_PATHS as readonly string[]).includes(path) ? councilListDate
      : /^\/places\/[^/]+\/$/.test(path) ? placeDate
      : niPconPaths.has(path) ? niPconDate
      : movedPconPaths.has(path) ? movedPconDate
      : /^\/constituencies\/[^/]+\/$/.test(path) ? pconDate
      : staticDate(path);
    if (date) lastmod.set(path, date);
  }
  // /findings/ takes the date of the newest finding. The homepage shows the latest
  // findings, so it takes that date or its own static date, whichever is later.
  // Neither takes the date of any other page, whose change leaves their HTML as it was.
  const findings = await getCollection("findings");
  for (const finding of findings) {
    const path = `/findings/${finding.id.replace(/\.md$/, "")}/`;
    paths.push(path);
    lastmod.set(path, finding.data.updated ?? finding.data.date);
  }
  if (!paths.includes("/findings/")) paths.push("/findings/");

  const newestFinding = latest(...findings.map((finding) => finding.data.updated ?? finding.data.date));
  if (newestFinding) lastmod.set("/findings/", newestFinding);
  const homeDate = latest(staticDate("/"), newestFinding);
  if (homeDate) lastmod.set("/", homeDate);

  const urlEntries = paths
    .map((path) => {
      const changed = lastmod.get(path);
      return (
        `  <url>\n    <loc>${escapeXml(buildAbsoluteUrl(path))}</loc>` +
        (changed ? `\n    <lastmod>${escapeXml(changed)}</lastmod>` : "") +
        `\n  </url>`
      );
    })
    .join("\n");

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlEntries}\n</urlset>\n`,
    {
      headers: {
        "Content-Type": "application/xml; charset=utf-8"
      }
    }
  );
};
