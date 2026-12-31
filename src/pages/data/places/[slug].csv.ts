import type { APIRoute, GetStaticPaths } from "astro";
import { csvResponse, placeColumns, placeCodes, placeRows, projectedRows, toCsv } from "../../../lib/place-downloads";
import { slugifyAreaName } from "../../../lib/site";
import { UK_COUNCIL_CODES, isUkCouncil, ukCouncilName } from "../../../lib/age-pyramid";
import { UK_COUNCIL_CSV_COLUMNS, ukCouncilCsvRows } from "../../../lib/uk-councils";
import rawProjections from "../../../data/live/ethnic-projections.json";

export const prerender = true;

const names = (rawProjections as unknown as { areas: Record<string, { areaName: string }> }).areas;

// The 318 councils of England and Wales, then the 32 Scottish and 11 Northern Irish councils,
// whose files hold the population each year, the age bands and the median age from ONS's
// UK edition (src/lib/uk-councils.ts), in the same first nine columns. With the UK release
// on, Scotland's councils also have their projected shares, with no range.
export const getStaticPaths: GetStaticPaths = () => [
  ...placeCodes().map((code) => ({ params: { slug: slugifyAreaName(names[code].areaName) }, props: { code } })),
  ...UK_COUNCIL_CODES.map((code) => ({ params: { slug: slugifyAreaName(ukCouncilName(code)!) }, props: { code } }))
];

export const GET: APIRoute = ({ props }) => {
  const code = (props as { code: string }).code;
  return isUkCouncil(code)
    ? csvResponse(toCsv([...UK_COUNCIL_CSV_COLUMNS], [...ukCouncilCsvRows(code), ...projectedRows(code, ukCouncilName(code)!)]))
    : csvResponse(toCsv(placeColumns(), placeRows(code)));
};
