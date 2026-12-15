#!/usr/bin/env node
/**
 * Counts the pages of a built site, so no page count has to be typed into CLAUDE.md:
 *
 *   npm run count:pages            (after npm run build)
 *   node scripts/check/count-pages.mjs [dist]
 *
 * Prints the URLs in the sitemap (dist/sitemap.xml, the image sitemap is not counted), the
 * index.html files under dist, and how many of those are redirect stubs, which stay out of
 * the sitemap (a meta refresh and no main content, as scripts/check/site-shell.mjs reads
 * them). Fails if dist or its sitemap is missing. Makes no network request.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isRedirectStub } from "./site-shell.mjs";

function indexFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...indexFiles(full));
    else if (name === "index.html") out.push(full);
  }
  return out;
}

export function countPages(distDir) {
  const sitemap = join(distDir, "sitemap.xml");
  if (!existsSync(sitemap)) throw new Error(`${sitemap} not found: run npm run build first`);
  const sitemapUrls = (readFileSync(sitemap, "utf8").match(/<loc>/g) ?? []).length;
  const files = indexFiles(distDir);
  const redirects = files.filter((f) => isRedirectStub(readFileSync(f, "utf8"))).length;
  return { sitemapUrls, indexFiles: files.length, redirects };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = process.argv[2] ?? "dist";
  const c = countPages(dist);
  console.log(`sitemap URLs: ${c.sitemapUrls.toLocaleString("en-GB")}`);
  console.log(`index.html files: ${c.indexFiles.toLocaleString("en-GB")}`);
  console.log(`redirect stubs (index.html files left out of the sitemap): ${c.redirects.toLocaleString("en-GB")}`);
}
