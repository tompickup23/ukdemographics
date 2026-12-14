import type { APIRoute } from "astro";
import { LISTS } from "../../lib/council-lists";
import { csvResponse, toCsv } from "../../lib/place-downloads";

export const prerender = true;

/** Every figure on the council list page, England and Wales first, with source and date columns on each row. */
export const GET: APIRoute = () => csvResponse(toCsv(LISTS.population.csvColumns, LISTS.population.csvRows()));
