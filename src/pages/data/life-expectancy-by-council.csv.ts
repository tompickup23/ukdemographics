import type { APIRoute } from "astro";
import { LISTS } from "../../lib/council-lists";
import { csvResponse, toCsv } from "../../lib/place-downloads";

export const prerender = true;

/** Every figure on the life expectancy list page: England, Wales and the English regions first, then every council A to Z, with source, locator and date on each row. */
export const GET: APIRoute = () => csvResponse(toCsv(LISTS.lifeExpectancy.csvColumns, LISTS.lifeExpectancy.csvRows()));
