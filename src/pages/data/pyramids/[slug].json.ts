import type { APIRoute, GetStaticPaths } from "astro";
import { ENGLAND_AND_WALES, UK_COUNCIL_CODES, UK_PYRAMID_CODES, pyramidCodes, pyramidJson, pyramidSlug } from "../../../lib/age-pyramid";

export const prerender = true;

/**
 * One compact file per area with a pyramid: every year, sex and single year of age, as
 * ONS publishes them (table MYEB1, or MYEB4 for the UK layer; the source field says
 * which). A pyramid page fetches one only when a reader asks to compare with that area,
 * so no page carries another area's figures.
 */
export const getStaticPaths: GetStaticPaths = () =>
  [ENGLAND_AND_WALES, ...UK_PYRAMID_CODES, ...pyramidCodes(), ...UK_COUNCIL_CODES].map((code) => ({ params: { slug: pyramidSlug(code) }, props: { code } }));

export const GET: APIRoute = ({ props }) =>
  new Response(JSON.stringify(pyramidJson((props as { code: string }).code)), { headers: { "Content-Type": "application/json; charset=utf-8" } });
