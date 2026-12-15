import type { APIRoute, GetStaticPaths } from "astro";
import { PYRAMID_CSV_COLUMNS, UK_COUNCIL_CODES, UK_PYRAMID_CODES, ukCouncilName, pyramidCodes, pyramidCsvRows, pyramidFor, pyramidOnsName, ukPyramidName } from "../../../lib/age-pyramid";
import { csvResponse, toCsv } from "../../../lib/place-downloads";
import { slugifyAreaName } from "../../../lib/site";

export const prerender = true;

/**
 * One CSV per council: year, sex, single year of age and population, as ONS table MYEB1
 * publishes them. Also one each for the United Kingdom, Great Britain, Northern Ireland
 * and Scotland, from table MYEB4 of ONS's UK edition, and for each Scottish and Northern
 * Irish council, from table MYEB1 of the same edition (the source_id column says which).
 */
export const getStaticPaths: GetStaticPaths = () => [
  ...pyramidCodes().map((code) => ({ params: { slug: slugifyAreaName(pyramidOnsName(code)!) }, props: { code } })),
  ...UK_PYRAMID_CODES.map((code) => ({ params: { slug: slugifyAreaName(ukPyramidName(code)!) }, props: { code } })),
  ...UK_COUNCIL_CODES.map((code) => ({ params: { slug: slugifyAreaName(ukCouncilName(code)!) }, props: { code } }))
];

export const GET: APIRoute = ({ props }) =>
  csvResponse(toCsv([...PYRAMID_CSV_COLUMNS], pyramidCsvRows(pyramidFor((props as { code: string }).code)!)));
