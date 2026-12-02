/**
 * /media/pyramids/<area>-population-pyramid-<year>.png: the age pyramid as an image for
 * every council and for England and Wales, linked from the download on each pyramid page
 * and listed in the image sitemap. See src/lib/pyramid-image.ts.
 *
 * Built only in the BUILD_OG=1 pass, like /og/ and /media/places/: the 319 files take about
 * 11 seconds on eight cores, a quarter of an iteration build.
 */
import type { APIRoute, GetStaticPaths } from "astro";
import { prebuildPyramidImages, pyramidImageBytes, pyramidImageCodes, pyramidImageFile } from "../../../lib/pyramid-image";

export const getStaticPaths: GetStaticPaths = () =>
  process.env.BUILD_OG !== "1" ? [] : pyramidImageCodes().map((code) => ({ params: { file: pyramidImageFile(code) }, props: { code } }));

let started = false;

export const GET: APIRoute = async ({ props }) => {
  if (!started) {
    started = true;
    prebuildPyramidImages();
  }
  const body = await pyramidImageBytes((props as { code: string }).code);
  return new Response(new Uint8Array(body), { headers: { "Content-Type": "image/png" } });
};
