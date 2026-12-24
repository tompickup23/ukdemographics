import type { APIRoute } from "astro";
import { NINO_CSV_COLUMNS, ninoCsvRows } from "../../lib/nino-hub";
import { csvResponse, toCsv } from "../../lib/place-downloads";

export const prerender = true;

/** Registrations by period for the UK, every council and DWP's Abroad and Unknown rows, each one Stat-Xplore cell, with source and date columns on each row. */
export const GET: APIRoute = () => csvResponse(toCsv([...NINO_CSV_COLUMNS], ninoCsvRows()));
