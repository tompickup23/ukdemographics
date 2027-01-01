import type { APIRoute, GetStaticPaths } from "astro";
import { NATION_CSV_COLUMNS, nationCsvRows, nationProjections } from "../../../lib/nation-projections";
import { csvResponse, toCsv } from "../../../lib/place-downloads";

export const prerender = true;

// One file each for the United Kingdom, Great Britain, Northern Ireland and Scotland, holding
// what their projection pages show. No file is built until the UK release is on.
export const getStaticPaths: GetStaticPaths = () => nationProjections().map((n) => ({ params: { slug: n.slug }, props: { code: n.code } }));

export const GET: APIRoute = ({ props }) => csvResponse(toCsv([...NATION_CSV_COLUMNS], nationCsvRows((props as { code: string }).code)));
