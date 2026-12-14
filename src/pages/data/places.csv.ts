import type { APIRoute } from "astro";
import { csvResponse, placeColumns, placeCodes, placeRows, toCsv } from "../../lib/place-downloads";

export const prerender = true;

export const GET: APIRoute = () => csvResponse(toCsv(placeColumns(), placeCodes().sort().flatMap(placeRows)));
