#!/usr/bin/env node
/**
 * Takes a dated, hashed snapshot of the UK Elections and UK Places sitemaps,
 * written to src/data/live/sister-sites-snapshot.json.
 *
 *   node scripts/fetch/fetch-sister-snapshots.mjs [--raw-dir=<dir>]
 *
 * Ported from UK Elections' scripts/fetch-sister-snapshots.mjs (origin/main,
 * read 10 December 2026), so that a later job can swap both for the shared
 * estate kit generator. Two changes from that script: only the two sites this
 * site links to from its constituency pages are read, and only sitemap files,
 * never a registry or index JSON.
 *
 * What is requested, and nothing else:
 *   - each site's /robots.txt, once, to check the sitemap may be fetched;
 *   - each site's sitemap file, once, and any child sitemap on the same host
 *     that a sitemap index names, once each.
 * No page of either site is fetched, and no other host. Each file is recorded
 * with its URL, access time, HTTP status, byte length and the sha256 of the
 * bytes served, so a reader can tell which copy a link was checked against.
 * The snapshot keeps only the constituency addresses from each sitemap (the
 * prefixes in SOURCES) and, for UK Elections, the council page addresses, with
 * the count of every address the file listed.
 *
 * Importing this file (the tests read SOURCES and robotsAllows) fetches
 * nothing: main() runs only when the file is invoked directly.
 *
 * After this, run scripts/build/build-sister-links.mjs to write the links.
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** A generic client name. No person, address or contact detail. */
export const USER_AGENT = "sister-site-sitemap-snapshot";

export const SNAPSHOT_PATH = "src/data/live/sister-sites-snapshot.json";

/**
 * The files read per site. `sitemaps` are followed one level through any
 * sitemap index; `keep` is the path prefix of the constituency pages.
 */
export const SOURCES = {
  ukelections: {
    name: "UK Elections",
    origin: "https://ukelections.co.uk",
    sitemaps: ["/sitemap.xml"],
    keep: "/seats/parliament/",
    /** Council pages sit one segment below this prefix (/seats/burnley/). */
    councils: "/seats/",
  },
  ukplaces: {
    name: "UK Places",
    origin: "https://ukplaces.co.uk",
    sitemaps: ["/sitemap.xml"],
    keep: "/constituencies/",
  },
};

/** Whether `url` is a council page: one segment under `prefix`, ending in a slash, and not the parliament index. */
export function isCouncilAddress(url, prefix) {
  return url.startsWith(prefix) && /^(?!parliament\/)[a-z0-9-]+\/$/.test(url.slice(prefix.length));
}

/**
 * Whether robots.txt lets `agent` fetch `path`. The groups for the agent's
 * own name are used if any name it, else the `*` groups; within them the
 * longest matching rule wins and Allow wins a tie (RFC 9309, section 2.2.2).
 * `*` and `$` in a rule are honoured. No rule matching means allowed.
 */
export function robotsAllows(robotsTxt, path, agent = USER_AGENT) {
  const groups = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of String(robotsTxt).split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const field = m[1].toLowerCase();
    const value = m[2].trim();
    if (field === "user-agent") {
      if (!lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (current && (field === "allow" || field === "disallow")) current.rules.push({ allow: field === "allow", value });
    }
  }
  const name = agent.toLowerCase();
  const own = groups.filter((g) => g.agents.some((a) => a !== "*" && name.includes(a)));
  const chosen = own.length ? own : groups.filter((g) => g.agents.includes("*"));
  let best = null;
  for (const rule of chosen.flatMap((g) => g.rules)) {
    if (rule.value === "") continue; // "Disallow:" with no path allows everything
    const pattern = new RegExp(
      `^${rule.value.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}`,
    );
    if (!pattern.test(path)) continue;
    if (!best || rule.value.length > best.value.length || (rule.value.length === best.value.length && rule.allow)) best = rule;
  }
  return best ? best.allow : true;
}

/** <loc> values in a sitemap or sitemap index, entities decoded. */
export function sitemapLocs(xml) {
  return [...String(xml).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) =>
    m[1].replace(/&amp;/g, "&").replace(/&apos;/g, "'").replace(/&quot;/g, '"'),
  );
}

async function main() {
  const rawDirArg = process.argv.find((a) => a.startsWith("--raw-dir="));
  const rawDir = rawDirArg ? rawDirArg.slice("--raw-dir=".length) : null;
  const files = [];

  async function get(url) {
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT }, redirect: "follow" });
    const bytes = Buffer.from(await response.arrayBuffer());
    files.push({
      url,
      final_url: response.url,
      accessed_at: new Date().toISOString(),
      status: response.status,
      content_type: response.headers.get("content-type"),
      bytes: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    });
    if (rawDir) {
      mkdirSync(rawDir, { recursive: true });
      writeFileSync(join(rawDir, url.replace(/^https:\/\//, "").replace(/[^a-z0-9.]+/gi, "_")), bytes);
    }
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    if (new URL(response.url).host !== new URL(url).host) throw new Error(`${url} redirected off its host to ${response.url}`);
    return bytes.toString("utf8");
  }

  const sites = {};
  for (const [key, source] of Object.entries(SOURCES)) {
    const robots = await get(`${source.origin}/robots.txt`);
    const queue = source.sitemaps.map((p) => `${source.origin}${p}`);
    const seen = new Set();
    const kept = new Set();
    const councilPages = new Set();
    let listed = 0;
    while (queue.length) {
      const url = queue.shift();
      if (seen.has(url)) continue;
      seen.add(url);
      const path = new URL(url).pathname;
      if (!robotsAllows(robots, path)) throw new Error(`${source.origin}/robots.txt does not allow ${path}; nothing fetched from it`);
      const body = await get(url);
      const locs = sitemapLocs(body);
      if (/<sitemapindex\b/.test(body)) {
        // Only child sitemaps on the same host are followed, one level down.
        for (const loc of locs) if (loc.startsWith(`${source.origin}/`)) queue.push(loc);
      } else {
        listed += locs.length;
        for (const loc of locs) {
          if (loc.startsWith(`${source.origin}${source.keep}`)) kept.add(loc);
          if (source.councils && isCouncilAddress(loc, `${source.origin}${source.councils}`)) councilPages.add(loc);
        }
      }
    }
    if (kept.size < 100) throw new Error(`${key}: only ${kept.size} addresses under ${source.keep}`);
    sites[key] = { name: source.name, origin: source.origin, keep: source.keep, listed_url_count: listed, url_count: kept.size, urls: [...kept].sort() };
    if (source.councils) {
      if (councilPages.size < 100) throw new Error(`${key}: only ${councilPages.size} council addresses under ${source.councils}`);
      Object.assign(sites[key], { council_prefix: source.councils, council_urls: [...councilPages].sort() });
    }
  }

  const snapshot = {
    note: "UK Elections and UK Places sitemaps as served on the access date, constituency addresses and UK Elections council pages only. A link to either site is published only when its address is in this file. Written by scripts/fetch/fetch-sister-snapshots.mjs; read by scripts/build/build-sister-links.mjs.",
    accessed_on: files.map((f) => f.accessed_at.slice(0, 10)).sort()[0],
    user_agent: USER_AGENT,
    files,
    sites,
  };
  writeFileSync(SNAPSHOT_PATH, `${JSON.stringify(snapshot, null, 1)}\n`);
  for (const f of files) console.log(`${f.sha256.slice(0, 12)}  ${String(f.bytes).padStart(9)}  ${f.status}  ${f.url}`);
  for (const [key, site] of Object.entries(sites)) console.log(`${key}: ${site.url_count} of ${site.listed_url_count} sitemap addresses kept`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
