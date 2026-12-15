import type { APIRoute } from "astro";
import { pyramidCompareAreas } from "../../../lib/age-pyramid";

export const prerender = true;

/** Every area with a pyramid, A to Z by name: the list the "Compare with area" picker reads. */
export const GET: APIRoute = () =>
  new Response(JSON.stringify(pyramidCompareAreas().map(({ slug, name, path }) => ({ slug, name, path }))), {
    headers: { "Content-Type": "application/json; charset=utf-8" }
  });
