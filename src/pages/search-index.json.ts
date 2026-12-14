import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { buildSearchIndex } from "../lib/site-search";

export const prerender = true;

// The site search index (src/lib/site-search.ts builds it, src/lib/search-match.ts reads it).
export const GET: APIRoute = async () => {
  const findings = (await getCollection("findings")).map((f) => ({
    path: `/findings/${f.id.replace(/\.md$/, "")}/`,
    title: f.data.headline,
    category: f.data.category,
  }));
  return new Response(JSON.stringify(buildSearchIndex(findings)), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=3600"
    }
  });
};
