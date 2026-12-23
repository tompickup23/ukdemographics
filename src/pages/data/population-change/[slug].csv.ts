import type { APIRoute, GetStaticPaths } from "astro";
import { CHANGE_CSV_COLUMNS, changeCodes, changeCsvRows, changeFor, changeOnsName } from "../../../lib/population-change";
import { csvResponse, toCsv } from "../../../lib/place-downloads";
import { slugifyAreaName } from "../../../lib/site";
import { PUB_CSV_COLUMNS, pubChangeCodes, pubChangeFor, pubCsvRows } from "../../../lib/publisher-change";

export const prerender = true;

/**
 * One CSV per council: each year's start, births, deaths, moves in and out and end, as ONS
 * table MYEB3 publishes them. Then Northern Ireland and its districts, one row per figure
 * as NISRA publishes it, with its sheet and row (src/lib/publisher-change.ts).
 */
export const getStaticPaths: GetStaticPaths = () => [
  ...changeCodes().map((code) => ({ params: { slug: slugifyAreaName(changeOnsName(code)!) }, props: { code, publisher: false } })),
  ...pubChangeCodes().map((code) => ({ params: { slug: pubChangeFor(code).slug }, props: { code, publisher: true } }))
];

export const GET: APIRoute = ({ props }) => {
  const { code, publisher } = props as { code: string; publisher: boolean };
  return publisher
    ? csvResponse(toCsv([...PUB_CSV_COLUMNS], pubCsvRows(pubChangeFor(code))))
    : csvResponse(toCsv([...CHANGE_CSV_COLUMNS], changeCsvRows(changeFor(code)!)));
};
