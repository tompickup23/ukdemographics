import type { APIRoute, GetStaticPaths } from "astro";
import { getAllPcons, type PconEntry } from "../../../lib/pcon-data";
import { PCON_CSV_COLUMNS, pconCsvRows } from "../../../lib/pcon-downloads";
import { csvResponse, toCsv } from "../../../lib/place-downloads";

export const prerender = true;

/** One CSV per constituency page: the figures that page shows, each with its source and date (search plan action 8). */
export const getStaticPaths: GetStaticPaths = () =>
  getAllPcons().map((pcon) => ({ params: { slug: pcon.slug }, props: { pcon } }));

export const GET: APIRoute = ({ props }) =>
  csvResponse(toCsv([...PCON_CSV_COLUMNS], pconCsvRows((props as { pcon: PconEntry }).pcon)));
