import type { APIRoute } from "astro";
import { TENURE_CSV_COLUMNS, tenureCsvRows } from "../../lib/dataset-hubs";
import { csvResponse, toCsv } from "../../lib/place-downloads";

export const prerender = true;

/** Every figure on the tenure-by-ethnic-group hub, with source and date columns on each row. */
export const GET: APIRoute = () => csvResponse(toCsv([...TENURE_CSV_COLUMNS], tenureCsvRows()));
