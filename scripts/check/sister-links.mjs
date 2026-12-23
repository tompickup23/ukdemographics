#!/usr/bin/env node
/**
 * Checks the built site's links to UK Elections and UK Places constituency
 * pages against the sitemap snapshot.
 *
 *   node scripts/check/sister-links.mjs [dist]
 *
 * Ported from UK Elections' scripts/check-sister-links.mjs (origin/main, read
 * 10 December 2026). Fails when a rendered page links an address under a
 * snapshot site's constituency prefix (for example
 * https://ukelections.co.uk/seats/parliament/) that is not in
 * src/data/live/sister-sites-snapshot.json. Links elsewhere on those hosts,
 * such as the footer's home page links, are outside the snapshot's scope and
 * are counted but not checked. Makes no network request.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

function htmlFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...htmlFiles(full));
    else if (name.endsWith(".html")) out.push(full);
  }
  return out;
}

export function checkDist(distDir, snapshotPath = "src/data/live/sister-sites-snapshot.json") {
  const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8"));
  const scopes = Object.values(snapshot.sites).map((s) => ({ prefix: `${s.origin}${s.keep}`, known: new Set(s.urls), host: new URL(s.origin).host }));
  const elections = snapshot.sites.ukelections;
  if (elections?.council_urls) {
    const host = new URL(elections.origin).host;
    scopes.push({ prefix: `${elections.origin}${elections.council_prefix}`, known: new Set(elections.council_urls), host });
  }
  const problems = [];
  const counts = {};
  for (const file of htmlFiles(distDir)) {
    const route = `/${relative(distDir, file).split(sep).join("/")}`.replace(/index\.html$/, "");
    const html = readFileSync(file, "utf8");
    for (const match of html.matchAll(/<a\b[^>]*\bhref="(https?:\/\/[^"]+)"/g)) {
      const url = match[1].replace(/&amp;/g, "&");
      const scope = scopes.find((s) => url.startsWith(s.prefix) || url.replace(/^http:/, "https:").startsWith(s.prefix) || url.startsWith(s.prefix.replace("://", "://www.")));
      if (!scope) continue;
      counts[scope.host] = (counts[scope.host] || 0) + 1;
      if (!scope.known.has(url)) problems.push(`${route}: links ${url}, which is not in the sitemap snapshot`);
    }
  }
  return { problems, counts };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dist = process.argv[2] || "dist";
  const { problems, counts } = checkDist(dist);
  for (const [host, n] of Object.entries(counts)) console.log(`${host}: ${n} rendered constituency links`);
  if (problems.length) {
    console.error(`${problems.length} sister link problems:\n  ${problems.slice(0, 50).join("\n  ")}`);
    process.exit(1);
  }
  console.log("sister links: every rendered constituency link is in the snapshot");
}
