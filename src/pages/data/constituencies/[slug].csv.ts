import type { APIRoute, GetStaticPaths } from "astro";
import { getAllPcons, type PconEntry } from "../../../lib/pcon-data";
import { PCON_CSV_COLUMNS, pconCsvRows } from "../../../lib/pcon-downloads";
import { getNiPcons, niPconCsvRows, type NiPconEntry } from "../../../lib/ni-pcon";
import { csvResponse, toCsv } from "../../../lib/place-downloads";

export const prerender = true;

/**
 * One CSV per constituency page: the figures that page shows, each with its source and
 * date (search plan action 8). Great Britain's seats from pcon-downloads.ts, Northern
 * Ireland's from ni-pcon.ts (23 December 2026), in the same columns.
 */
export const getStaticPaths: GetStaticPaths = () => [
  ...getAllPcons().map((pcon) => ({ params: { slug: pcon.slug }, props: { pcon } })),
  ...getNiPcons().map((ni) => ({ params: { slug: ni.slug }, props: { ni } })),
];

export const GET: APIRoute = ({ props }) => {
  const { pcon, ni } = props as { pcon?: PconEntry; ni?: NiPconEntry };
  return csvResponse(toCsv([...PCON_CSV_COLUMNS], ni ? niPconCsvRows(ni) : pconCsvRows(pcon!)));
};
