import type { APIRoute } from "astro";
import { BIRTHS_CSV_COLUMNS, birthsCsvRows } from "../../lib/dataset-hubs";
import { csvResponse, toCsv } from "../../lib/place-downloads";

export const prerender = true;

/** Every figure on the births-by-mothers-country-of-birth hub, with source and date columns on each row. */
export const GET: APIRoute = () => csvResponse(toCsv([...BIRTHS_CSV_COLUMNS], birthsCsvRows()));
