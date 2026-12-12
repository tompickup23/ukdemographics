import type { APIRoute, GetStaticPaths } from "astro";
import { changeCounties, type ChangeGroup } from "../../../../lib/change-areas";
import { CHANGE_SUM_CSV_COLUMNS, changeSumCsvRows } from "../../../../lib/population-change";
import { csvResponse, toCsv } from "../../../../lib/place-downloads";

export const prerender = true;

/** One CSV per area: each year's start, births, deaths, net UK moves, international moves in and out and end, summed over its councils from ONS table MYEB3. */
export const getStaticPaths: GetStaticPaths = () => changeCounties().map((group) => ({ params: { slug: group.slug }, props: { group } }));

export const GET: APIRoute = ({ props }) =>
  csvResponse(toCsv([...CHANGE_SUM_CSV_COLUMNS], changeSumCsvRows((props as { group: ChangeGroup }).group.change)));
