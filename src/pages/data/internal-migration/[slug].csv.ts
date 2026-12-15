import type { APIRoute, GetStaticPaths } from "astro";
import { MOVES_CSV_COLUMNS, movesCodes, movesCsvRows } from "../../../lib/internal-migration";
import { changeOnsName } from "../../../lib/population-change";
import { csvResponse, toCsv } from "../../../lib/place-downloads";
import { slugifyAreaName } from "../../../lib/site";

export const prerender = true;

/**
 * One CSV per council: moves within the UK by English region, Wales, Scotland and
 * Northern Ireland for every year from mid-2012, with ONS's own total, then the moves to
 * and from every other council in the latest year (ONS internal migration tables T1 and T2).
 */
export const getStaticPaths: GetStaticPaths = () =>
  movesCodes().map((code) => ({ params: { slug: slugifyAreaName(changeOnsName(code)!) }, props: { code } }));

export const GET: APIRoute = ({ props }) =>
  csvResponse(toCsv([...MOVES_CSV_COLUMNS], movesCsvRows((props as { code: string }).code)));
