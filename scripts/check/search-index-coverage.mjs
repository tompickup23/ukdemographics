/**
 * The built site search index against the built sitemap (audit of 14 December 2026, D2):
 * every URL in dist/sitemap.xml must be reachable from dist/search-index.json, as an
 * entry or as a pyramid or population change page under an area. Prints the URLs it
 * cannot reach, grouped by kind of page, the entry count by type and the index weight,
 * and fails above 150 KB gzipped (the point at which the index should be split).
 *
 *   node scripts/check/search-index-coverage.mjs [--dist dist]
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const i = process.argv.indexOf("--dist");
const DIST = path.resolve(i >= 0 ? process.argv[i + 1] : "dist");
const BUDGET = 150 * 1024;

const sitemap = readFileSync(path.join(DIST, "sitemap.xml"), "utf8");
const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
if (listed.length === 0) throw new Error("sitemap.xml lists no URL");

const raw = readFileSync(path.join(DIST, "search-index.json"));
const index = JSON.parse(raw.toString("utf8"));
if (index.version !== 2) throw new Error("search-index.json is not version 2");

const reached = new Set();
for (const e of index.entries) {
  reached.add(e.path);
  for (const s of e.sub ?? []) {
    if (!index.subs[s]) throw new Error(`${e.path}: unknown sub page ${s}`);
    reached.add(`${e.path}${index.subs[s].suffix}`);
  }
}

const kindOf = (p) =>
  p.startsWith("/constituencies/") && p !== "/constituencies/" ? "constituency"
  : p.startsWith("/findings/") && p !== "/findings/" ? "finding"
  : /\/population-pyramid\/$/.test(p) ? "population pyramid"
  : /\/population-change\/$/.test(p) ? "population change"
  : /^\/places\/(regions|counties)\/[^/]+\/$/.test(p) ? "region or county"
  : /^\/places\/[^/]+\/$/.test(p) ? "council"
  : "other page";

const missing = listed.filter((p) => !reached.has(p));
const extra = [...reached].filter((p) => !listed.includes(p));
const byType = {};
for (const e of index.entries) byType[e.type] = (byType[e.type] ?? 0) + 1;
const subs = index.entries.reduce((t, e) => t + (e.sub?.length ?? 0), 0);
const gz = gzipSync(raw, { level: 9 }).length;

console.log(`search-index.json: ${index.entries.length} entries and ${subs} pages under them, ${reached.size} addresses; sitemap ${listed.length} URLs`);
console.log(`by type: ${Object.entries(byType).map(([k, v]) => `${k} ${v}`).join(", ")}`);
console.log(`weight: ${raw.length} bytes, ${gz} bytes gzipped (budget ${BUDGET})`);

let failed = false;
if (missing.length) {
  failed = true;
  const groups = {};
  for (const p of missing) (groups[kindOf(p)] ??= []).push(p);
  console.error(`${missing.length} sitemap URLs the search cannot reach:`);
  for (const [k, ps] of Object.entries(groups)) console.error(`  ${k} (${ps.length}): ${ps.slice(0, 5).join(" ")}${ps.length > 5 ? " ..." : ""}`);
}
if (extra.length) {
  failed = true;
  console.error(`${extra.length} indexed addresses not in the sitemap: ${extra.slice(0, 10).join(" ")}`);
}
if (gz > BUDGET) {
  failed = true;
  console.error(`search-index.json is ${gz} bytes gzipped, over ${BUDGET}: split it`);
}
if (failed) process.exit(1);
console.log("ok: every sitemap URL is reachable from the site search");
