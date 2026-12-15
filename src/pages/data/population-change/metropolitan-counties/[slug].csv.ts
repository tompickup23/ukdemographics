import type { APIRoute, GetStaticPaths } from "astro";
import { metropolitanCounties, type GroupedArea } from "../../../../lib/grouped-areas";
import { CHANGE_SUM_CSV_COLUMNS, changeSumCsvRows } from "../../../../lib/population-change";
import { csvResponse, toCsv } from "../../../../lib/place-downloads";

export const prerender = true;

/** One CSV per area: each year's start, births, deaths, net UK moves, international moves in and out and end, summed over its councils from ONS table MYEB3. */
export const getStaticPaths: GetStaticPaths = () => metropolitanCounties().map((area) => ({ params: { slug: area.slug }, props: { area } }));

export const GET: APIRoute = ({ props }) =>
  csvResponse(toCsv([...CHANGE_SUM_CSV_COLUMNS], changeSumCsvRows((props as { area: GroupedArea }).area.change)));
