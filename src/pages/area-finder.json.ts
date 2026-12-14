import type { APIRoute } from "astro";
import { getEthnicProjection } from "../lib/ethnic-projections";
import { getPublicPlaceAreas } from "../lib/site";

export const prerender = true;

/**
 * The council list behind the homepage's area finders and the /your-area/ preview card.
 * Until December 2026 these read /search-index.json; the search index no longer carries
 * these fields (src/lib/site-search.ts), so they have this file, with the same fields
 * and values they read before.
 */
export const GET: APIRoute = () => {
  const areas = getPublicPlaceAreas().map((area) => {
    const ep = getEthnicProjection(area.areaCode);
    const wbiNow = (ep?.current?.census_groups ?? ep?.current?.groups)?.white_british ?? area.wbiPct2021 ?? null;
    const wbi2051 = ep?.projections?.["2051"]?.white_british ?? null;
    return {
      areaCode: area.areaCode,
      areaName: area.areaName,
      regionName: area.regionName,
      population: area.population,
      wbiPct2021: area.wbiPct2021,
      wbiNow,
      wbi2051
    };
  });
  return new Response(JSON.stringify(areas), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=3600"
    }
  });
};
