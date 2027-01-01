import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { SITE_URL } from "../lib/site";
import rawProjections from "../data/live/ethnic-projections.json";
import { UK_ONLY_COUNCIL_COUNT, formatObservedCouncilCount, formatPconCount, formatPlaceCount } from "../lib/coverage";
import { CITATIONS } from "../lib/citations";
import { PYRAMID_BASE_YEAR, PYRAMID_LATEST_YEAR } from "../lib/age-pyramid";
import { CHANGE_BASE_YEAR, CHANGE_LATEST_YEAR } from "../lib/population-change";
import { nationProjections } from "../lib/nation-projections";
import { projectedCouncilCounts, projectedYears } from "../lib/uk-projections";
import { BIRTHS_HUB_PATH, TENURE_HUB_PATH } from "../lib/dataset-hub-paths";
import { LISTS, LIST_KEYS } from "../lib/council-lists";

export const prerender = true;

/**
 * A plain-text map of the site for language-model crawlers (llmstxt.org format).
 * Whether any answer engine reads it is unproven; it costs one small file.
 */
// The model version and run date, as the projection file states them.
const projectionFile = rawProjections as unknown as { modelVersion?: string; lastUpdated?: string; areas: Record<string, { projections?: Record<string, unknown> }> };
const lastYear = Math.max(...Object.values(projectionFile.areas).flatMap((a) => Object.keys(a.projections ?? {}).map(Number)));
const modelLine = projectionFile.modelVersion
  ? `Projections come from the site's Hamilton-Perry model, version ${projectionFile.modelVersion}${projectionFile.lastUpdated ? ` (run ${projectionFile.lastUpdated})` : ""}, projecting to ${lastYear}; the methodology page states its method, inputs and limits.`
  : `Projections come from the site's Hamilton-Perry model, projecting to ${lastYear}; the methodology page states its method, inputs and limits.`;

// With the UK release on, Scotland's councils and Northern Ireland as one area have projections too.
const nations = nationProjections();
const coverageLine = nations.length ? "Scotland's councils also have a projection by ethnic group; Northern Ireland has one as a single area and none for its districts." : "neither has projections.";
const nationLines = nations.length
  ? `\n- Population projections: ${nations.map((n) => `[${n.name}](${SITE_URL}${n.path})`).join(", ")}: ONS's projected total to mid-${projectedYears().at(-1)}, and this site's two figures for each ethnic group, with no range. Scotland's ${projectedCouncilCounts().scotland} councils have the same two figures on their own pages`
  : "";

export const GET: APIRoute = async () => {
  const findings = (await getCollection("findings"))
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((f) => `- [${f.data.headline}](${SITE_URL}/findings/${f.id.replace(/\.md$/, "")}/)`);
  const citations = CITATIONS.map(
    (c) => `- [${c.title}](${c.url}), ${c.author} for ${c.preparedFor}, ${c.dateLabel}: page ${c.page}, ${c.location}, cites ${SITE_URL}${c.ukdPath}`
  );
  const body = `# UK Demographics

> Population data for local authorities in England and Wales and for UK parliamentary constituencies: ONS mid-year estimates, Census 2011 and 2021 counts, and the site's own ethnic composition projections, each figure with its published source. The councils of Scotland and Northern Ireland have ONS's population estimates and age, and each nation's own census count by ethnic group in its own categories (National Records of Scotland, Census 2022; NISRA, Census 2021)${nations.length ? ". " : "; "}${coverageLine}

Observed figures (ONS, DfE, DWP, Home Office, DHSC) and projections are labelled separately on every page. ${modelLine}

## Main sections

- [Places](${SITE_URL}/places/): ${formatPlaceCount()} in England and Wales, one full profile each, and ${UK_ONLY_COUNCIL_COUNT} councils in Scotland and Northern Ireland, one short page each with the population every year from mid-${PYRAMID_BASE_YEAR}, age bands and the median age, and the census count by ethnic group (Census 2022 in Scotland, from National Records of Scotland; Census 2021 in Northern Ireland, from NISRA)
- [Counties](${SITE_URL}/places/counties/): county pages built from published county Census rows
- [Constituencies](${SITE_URL}/constituencies/): ${formatPconCount()}, each with the 2024 result, the sitting MP and the councils it covers; population and age from ONS for seats in England and Wales and from NISRA for Northern Ireland's, and PIP claimants for Great Britain's
- [Maps](${SITE_URL}/maps/): population change and Census composition maps
- [Population pyramids](${SITE_URL}/population-pyramids/): population by single year of age and sex for each of the ${formatObservedCouncilCount()} in the UK and for the UK and its countries, every year from mid-${PYRAMID_BASE_YEAR} to mid-${PYRAMID_LATEST_YEAR}
- [How to read a population pyramid](${SITE_URL}/population-pyramids/how-to-read/): a guide for school use, with two councils as worked examples, what a pyramid cannot tell you and questions to try
- [Population change](${SITE_URL}/population-change/): births, deaths, moves within the UK and international migration for each council in England and Wales, every year from mid-${CHANGE_BASE_YEAR} to mid-${CHANGE_LATEST_YEAR}, adding up to the ONS estimate
- Population change for groups of whole councils, each the sum of its councils, one page per set of councils: [combined authorities](${SITE_URL}/places/combined-authorities/), [ceremonial counties](${SITE_URL}/places/ceremonial-counties/), [metropolitan counties](${SITE_URL}/places/metropolitan-counties/) and [police force areas](${SITE_URL}/places/police-force-areas/) (population only)
- [International migration by region](${SITE_URL}/migration/by-region/): moves in from outside the UK and moves out of the UK for each region of England, Wales, county council area and council, every year from mid-${CHANGE_BASE_YEAR} to mid-${CHANGE_LATEST_YEAR}, as counts and for every 1,000 residents
- [National](${SITE_URL}/national/): the latest ONS population estimate for the UK, NINo registrations from overseas for the UK and births by mother's country of birth for England and Wales${nationLines}
- [Arrivals and departures](${SITE_URL}/migration/arrivals-and-departures/): who came to live in the UK and who left, by age, sex and broad nationality group, with stay rates and PAYE by visa route and Universal Credit by immigration status
- [Money sent abroad](${SITE_URL}/migration/money-sent-abroad/): transfers paid abroad and received by UK households (ONS), remittances received in Pakistan from the UK (State Bank of Pakistan) and in EU countries (Eurostat), and State Pension paid abroad (DWP), each in its own currency
- [State Pension paid abroad](${SITE_URL}/migration/state-pension-paid-abroad/): DWP State Pension paid to people whose address was outside Great Britain or not known, each year from 1995/96, frozen and non frozen pensions, and every country of residence for the latest year in DWP's own order; money, not a count of people
- [National Insurance number registrations to adult overseas nationals](${SITE_URL}/migration/national-insurance-registrations/): DWP Stat-Xplore registrations for the UK every year from 2002 and the two years ending March, the UK by nationality, and every council in the UK, each figure one Stat-Xplore count; a registration is not a count of arrivals, residents or people in work
- [What immigration costs or contributes: UK estimates](${SITE_URL}/migration/fiscal-estimates/): every UK estimate of the net fiscal effect of immigrants for a single year or span, each beside the same study's UK-born figure, with OBR scenarios, HMRC tax by nationality and asylum spending kept separate
- [Findings](${SITE_URL}/findings/): short articles with their figures and sources

## Data and method

- [Download the data](${SITE_URL}/data/): CSV of ONS mid-year estimates and Census ethnic group counts by place, with a sources file; for Scotland's and Northern Ireland's councils, the estimates, age bands and each nation's own census ethnic group count
- Every council in England and Wales on one page, each with a CSV: [births by mother's country of birth](${SITE_URL}${BIRTHS_HUB_PATH}) (ONS) and [tenure by ethnic group](${SITE_URL}${TENURE_HUB_PATH}) (Census 2021)
- Every council in England and Wales on one measure, A to Z with its region and an order control, a chart of how many councils fall in each range and a CSV, from the ONS mid-year estimates: ${LIST_KEYS.filter((k) => LISTS[k].family === "mye").map((k) => `[${LISTS[k].heading.charAt(0).toLowerCase()}${LISTS[k].heading.slice(1)}](${SITE_URL}${LISTS[k].path})`).join(", ")}
- [${LISTS.lifeExpectancy.heading}](${SITE_URL}${LISTS.lifeExpectancy.path}): life expectancy at birth and at 65 for males and females in every council in England and Wales, A to Z with ONS's 95% intervals and a CSV, ${LISTS.lifeExpectancy.fromWords} (${LISTS.lifeExpectancy.source})
- [Methodology](${SITE_URL}/methodology/): projection model, inputs and limitations
- [Sources](${SITE_URL}/sources/): primary datasets
- [Releases](${SITE_URL}/releases/): change log of data releases
- [Releases feed](${SITE_URL}/feed.xml): the same change log as RSS, one item per release
- [Glossary](${SITE_URL}/glossary/)

## Cited in

Documents by other bodies that cite the site as a source, listed on the [about page](${SITE_URL}/about/#cited-in).

${citations.join("\n")}

## Findings

${findings.join("\n")}

## Optional

- [Terms and licensing](${SITE_URL}/terms/): source data is Crown copyright under the Open Government Licence v3.0
- [Sitemap](${SITE_URL}/sitemap.xml)
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
