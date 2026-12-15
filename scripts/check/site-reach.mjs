#!/usr/bin/env node
/**
 * How readers reach each page by following links (crawl of 15 December 2026). Reads
 * dist/sitemap.xml and every built page, collects the <a href> links between pages, and
 * fails if:
 *
 *   (a) a sitemap page has no link to it from another page;
 *   (b) a sitemap page is more than MAX_DEPTH clicks from the homepage;
 *   (c) a page directly under a section index that is itself in the sitemap (for example
 *       /housing/tenure-by-ethnic-group/ under /housing/, /migration/by-region/ under
 *       /migration/, /places/police-force-areas/ under /places/) is not linked from that
 *       index.
 *
 * Links in the header menu and footer count, as they do for a reader. A link to a
 * redirect stub counts as a link to the page it sends readers to. Links written by
 * script after the page loads do not count, since they are not in the built HTML.
 * Makes no network request.
 *
 *   node scripts/check/site-reach.mjs [--dist dist] [--path /some/page/ ...]
 *
 * Each --path prints that page's clicks from the homepage and its count of inbound links.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const i = process.argv.indexOf("--dist");
const DIST = path.resolve(i >= 0 ? process.argv[i + 1] : "dist");
export const MAX_DEPTH = 2;
const SITE_HOST = "ukdemographics.co.uk";

const sitemap = readFileSync(path.join(DIST, "sitemap.xml"), "utf8");
const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
if (listed.length === 0) throw new Error("sitemap.xml lists no URL");
const inSitemap = new Set(listed);

function pageFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...pageFiles(full));
    else if (name === "index.html") out.push(full);
  }
  return out;
}

const urlOf = (file) => {
  const rel = path.relative(DIST, path.dirname(file)).split(path.sep).join("/");
  return rel ? `/${rel}/` : "/";
};

/** A link's target as a page address, or null when it is a file, another site or a fragment. */
function target(href, from) {
  let u;
  try {
    u = new URL(href.replace(/&amp;/g, "&"), `https://${SITE_HOST}${from}`);
  } catch {
    return null;
  }
  if (u.hostname !== SITE_HOST && u.hostname !== `www.${SITE_HOST}`) return null;
  let p = decodeURI(u.pathname);
  if (p.endsWith("/index.html")) p = p.slice(0, -"index.html".length);
  if (/\.[a-z0-9]+$/i.test(p)) return null;
  if (!p.endsWith("/")) p += "/";
  return p;
}

const REDIRECT = /<meta\b[^>]*\bhttp-equiv="refresh"[^>]*\bcontent="[^"]*url=([^"]+)"/i;
const ANCHOR = /<a\b[^>]*?\bhref="([^"]*)"/gi;

const redirects = new Map();
const links = new Map();
for (const file of pageFiles(DIST)) {
  const from = urlOf(file);
  const html = readFileSync(file, "utf8");
  const stub = html.match(REDIRECT);
  if (stub && !inSitemap.has(from)) {
    const to = target(stub[1].trim(), from);
    if (to) redirects.set(from, to);
    continue;
  }
  const out = new Set();
  for (const m of html.matchAll(ANCHOR)) {
    const to = target(m[1], from);
    if (to && to !== from) out.add(to);
  }
  links.set(from, out);
}
const resolve = (p) => {
  for (let n = 0; n < 5 && redirects.has(p); n++) p = redirects.get(p);
  return p;
};
for (const [from, out] of links) links.set(from, new Set([...out].map(resolve).filter((p) => p !== from)));

const missingPages = listed.filter((p) => !links.has(p));

// (a) inbound links from another page
const inbound = new Map(listed.map((p) => [p, 0]));
for (const out of links.values()) for (const to of out) if (inbound.has(to)) inbound.set(to, inbound.get(to) + 1);
const orphans = listed.filter((p) => p !== "/" && inbound.get(p) === 0);

// (b) clicks from the homepage, breadth first
const depth = new Map([["/", 0]]);
let frontier = ["/"];
while (frontier.length) {
  const next = [];
  for (const from of frontier) {
    for (const to of links.get(from) ?? []) {
      if (depth.has(to)) continue;
      depth.set(to, depth.get(from) + 1);
      next.push(to);
    }
  }
  frontier = next;
}
const tooDeep = listed.filter((p) => !depth.has(p) || depth.get(p) > MAX_DEPTH);

// (c) direct children of a section index linked from that index
const parentOf = (p) => p.replace(/[^/]+\/$/, "");
const unlinkedChildren = listed.filter((p) => {
  if (p === "/") return false;
  const parent = parentOf(p);
  if (parent === "/" || !inSitemap.has(parent)) return false;
  return !(links.get(parent) ?? new Set()).has(p);
});

const histogram = {};
for (const p of listed) {
  const d = depth.has(p) ? depth.get(p) : "unreached";
  histogram[d] = (histogram[d] ?? 0) + 1;
}
console.log(`sitemap ${listed.length} URLs; ${links.size} built pages read, ${redirects.size} redirect stubs followed`);
console.log(`clicks from the homepage: ${Object.entries(histogram).map(([d, n]) => `${d}: ${n}`).join(", ")}`);

for (let k = 0; k < process.argv.length; k++) {
  if (process.argv[k] !== "--path") continue;
  const p = process.argv[k + 1];
  console.log(`${p}: ${depth.get(p) ?? "unreached"} clicks from the homepage, linked from ${inbound.get(p) ?? 0} pages`);
}

const show = (ps, f = (p) => p) => ps.slice(0, 25).map((p) => `  ${f(p)}`).join("\n") + (ps.length > 25 ? `\n  ... and ${ps.length - 25} more` : "");
let failed = false;
if (missingPages.length) {
  failed = true;
  console.error(`${missingPages.length} sitemap URLs with no built page:\n${show(missingPages)}`);
}
if (orphans.length) {
  failed = true;
  console.error(`(a) ${orphans.length} sitemap pages with no link from another page:\n${show(orphans)}`);
}
if (tooDeep.length) {
  failed = true;
  console.error(`(b) ${tooDeep.length} sitemap pages more than ${MAX_DEPTH} clicks from the homepage:\n${show(tooDeep, (p) => `${p} (${depth.get(p) ?? "unreached"})`)}`);
}
if (unlinkedChildren.length) {
  failed = true;
  console.error(`(c) ${unlinkedChildren.length} pages not linked from their section index:\n${show(unlinkedChildren, (p) => `${p} (index ${parentOf(p)})`)}`);
}
if (failed) process.exit(1);
console.log(`ok: every sitemap page is linked from another page, within ${MAX_DEPTH} clicks of the homepage and linked from its section index`);
