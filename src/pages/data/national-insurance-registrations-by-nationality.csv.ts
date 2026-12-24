import type { APIRoute } from "astro";
import { NINO_NATIONALITY_CSV_COLUMNS, nationalityCsvRows } from "../../lib/nino-hub";
import { csvResponse, toCsv } from "../../lib/place-downloads";

export const prerender = true;

/** UK registrations by nationality for every period, each one Stat-Xplore cell, with source and date columns on each row. */
export const GET: APIRoute = () => csvResponse(toCsv([...NINO_NATIONALITY_CSV_COLUMNS], nationalityCsvRows()));
