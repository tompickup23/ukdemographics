import type { APIRoute } from "astro";
import { CSV_COLUMNS, csvRows } from "../../lib/state-pension-abroad";
import { csvResponse, toCsv } from "../../lib/place-downloads";

export const prerender = true;

/** Every figure on /migration/state-pension-paid-abroad/, each with its DWP sheet and cell, source and date. */
export const GET: APIRoute = () => csvResponse(toCsv([...CSV_COLUMNS], csvRows()));
