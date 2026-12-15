import type { APIRoute } from "astro";
import { getEthnicProjection } from "../lib/ethnic-projections";
import { buildPlacePath, getPublicPlaceAreas } from "../lib/site";
import { placeEstimate } from "../lib/population-headline";
import { pyramidFor, pyramidPath } from "../lib/age-pyramid";
import { changeFor, changePath } from "../lib/population-change";
import { plainPlaceName } from "../lib/place-names";
import { publishableValue } from "../lib/projection-plausibility";

export const prerender = true;

/**
 * The council list behind the homepage's area finders and the /your-area/ preview card.
 * Until December 2026 these read /search-index.json; the search index no longer carries
 * these fields (src/lib/site-search.ts), so they have this file.
 *
 * The /your-area/ card reads only the observed fields: `plainName`, the ONS mid-year
 * estimate (`mye`, from population-estimates.json through population-headline.ts, the
 * same figures the place page leads with) and the three page paths, each present only
 * where the page is built. It shows no projected figure. The homepage's "future" card
 * reads `mye` too, and `wbiNow` (White British, the WBI group alone, Census 2021 TS021)
 * and `wbi2051` (the model's central 2051 share, null where the place page withholds
 * it). No page reads `population` (the Census 2021 count) or `wbiPct2021` now.
 */
export const GET: APIRoute = () => {
  const areas = getPublicPlaceAreas().map((area) => {
    const ep = getEthnicProjection(area.areaCode);
    const wbiNow = (ep?.current?.census_groups ?? ep?.current?.groups)?.white_british ?? area.wbiPct2021 ?? null;
    // Null where the place page withholds 2051 (Barnet, Enfield, Hackney, Haringey on v8.1).
    const wbi2051 = publishableValue(ep as Parameters<typeof publishableValue>[0], 2051, ep?.projections?.["2051"]?.white_british);
    const e = placeEstimate(area.areaCode);
    return {
      areaCode: area.areaCode,
      areaName: area.areaName,
      plainName: plainPlaceName(area.areaCode, area.areaName),
      regionName: area.regionName,
      population: area.population,
      wbiPct2021: area.wbiPct2021,
      wbiNow,
      wbi2051,
      mye: e
        ? {
            year: e.year,
            population: e.population,
            baseYear: e.baseYear,
            basePopulation: e.basePopulation,
            change: e.change,
            changePct: Number(e.changePct.toFixed(1)),
            medianAge: e.medianAge,
          }
        : null,
      placePath: buildPlacePath(area),
      pyramidPath: pyramidFor(area.areaCode) ? pyramidPath(area.areaName) : null,
      changePath: changeFor(area.areaCode) ? changePath(area.areaName) : null,
    };
  });
  return new Response(JSON.stringify(areas), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=3600"
    }
  });
};
