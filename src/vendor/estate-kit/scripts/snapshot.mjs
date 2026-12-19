#!/usr/bin/env node
// What a crawler sees on every page of a built site, written to one JSON file, and the
// difference between two such files. Run it on a site's dist before and after a kit bump.
//
//   estate-kit-snapshot <dist> --origin https://example.co.uk [--out snapshot.json]
//   estate-kit-snapshot --diff <before.json> <after.json> [--out diff.md] [--fail-on title,canonical,...]
//
// Per page: title, meta description, canonical, robots, the h1s, the heading outline,
// JSON-LD types (and any block that does not parse), hreflang, the Open Graph image,
// internal and external links (and where on the page they sit: header, nav, main, footer),
// visible words, HTML bytes raw and gzip, the stylesheets, scripts and fonts it loads with
// their bytes, and every chart (an svg with role="img") with whether the HTML holds a text
// equivalent (a table in the same figure, or an aria-describedby target with text).
// Across the site: links in per page, depth from the home page, orphans (sitemap pages no
// other page links to), redirect stubs, and a hash of robots.txt, sitemap.xml, llms.txt
// and the feed, so a diff names them when they change.
//
// No dependency: a small HTML tokenizer, enough for the static output of Astro and similar.
// Every byte count is the file as built and node's zlib gzip at level 9; that is not what a
// host serves (GitHub Pages and Cloudflare choose their own compression).
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const RAW = new Set(["script", "style", "textarea", "title"]);
const NO_TEXT = new Set(["script", "style", "noscript", "template", "head"]);
const BLOCK = /^(p|div|li|ul|ol|h[1-6]|section|article|header|footer|nav|main|aside|table|tr|td|th|caption|figure|figcaption|dt|dd|dl|br|summary|details|blockquote|pre|form|label|option|button)$/;

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", middot: "·", pound: "£", copy: "©" };
export function decode(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[body.toLowerCase()] ?? whole;
  });
}

function parseAttrs(source) {
  const attrs = {};
  const re = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = re.exec(source))) attrs[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? "");
  return attrs;
}

/** A tree of { tag, attrs, children, parent } with text nodes as strings. Forgiving: an unmatched close tag closes up to its opener, or is ignored. */
export function parseHtml(html) {
  const root = { tag: "#root", attrs: {}, children: [], parent: null };
  let node = root;
  let i = 0;
  const tagRe = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  let m;
  while ((m = tagRe.exec(html))) {
    if (m.index > i) node.children.push(html.slice(i, m.index));
    i = tagRe.lastIndex;
    if (m[1]) {
      const name = m[1].toLowerCase();
      let up = node;
      while (up && up.tag !== name) up = up.parent;
      if (up && up.parent) node = up.parent;
      continue;
    }
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    const rawAttrs = m[3] ?? "";
    const el = { tag, attrs: parseAttrs(rawAttrs.replace(/\/\s*$/, "")), children: [], parent: node };
    node.children.push(el);
    if (VOID.has(tag) || /\/\s*$/.test(rawAttrs)) continue;
    if (RAW.has(tag)) {
      const close = html.toLowerCase().indexOf(`</${tag}`, i);
      const end = close === -1 ? html.length : close;
      el.children.push(html.slice(i, end));
      const gt = close === -1 ? html.length : html.indexOf(">", close) + 1;
      i = gt;
      tagRe.lastIndex = gt;
      continue;
    }
    node = el;
  }
  if (i < html.length) node.children.push(html.slice(i));
  return root;
}

function* walk(node) {
  for (const child of node.children) {
    if (typeof child === "string") continue;
    yield child;
    yield* walk(child);
  }
}
const find = (node, test) => { for (const el of walk(node)) if (test(el)) return el; return null; };
const findAll = (node, test) => [...walk(node)].filter(test);
const has = (node, test) => find(node, test) !== null;

/** Text of a node, blocks separated by spaces. Skips script, style, noscript and template, and (with skipSvg) svg. */
export function textOf(node, { skipSvg = false, skipHidden = true } = {}) {
  const out = [];
  const visit = (n) => {
    for (const c of n.children) {
      if (typeof c === "string") { out.push(n.tag === "#root" || !NO_TEXT.has(n.tag) ? c : ""); continue; }
      if (NO_TEXT.has(c.tag)) continue;
      if (skipSvg && c.tag === "svg") continue;
      if (skipHidden && "hidden" in c.attrs) continue;
      if (BLOCK.test(c.tag)) out.push(" ");
      visit(c);
      if (BLOCK.test(c.tag)) out.push(" ");
    }
  };
  visit(node);
  return decode(out.join("")).replace(/\s+/g, " ").trim();
}
const words = (text) => (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’.,%£-]*/gu) ?? []).length;

const gz = (buf) => gzipSync(buf, { level: 9 }).length;
const sha = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 16);

function htmlFiles(dir) {
  const out = [];
  const visit = (d) => {
    for (const name of readdirSync(d)) {
      const full = join(d, name);
      const st = statSync(full);
      if (st.isDirectory()) visit(full);
      else if (name.endsWith(".html")) out.push(full);
    }
  };
  visit(dir);
  return out.sort();
}

/** The address a file is served at: dist/a/b/index.html is /a/b/, dist/404.html is /404.html. */
export function urlOf(dist, file) {
  const rel = relative(dist, file).split(sep).join("/");
  if (rel === "index.html") return "/";
  if (rel.endsWith("/index.html")) return `/${rel.slice(0, -"index.html".length)}`;
  return `/${rel}`;
}

/** An internal href as the page address it names, or null for anything that is not a page. */
export function pageOf(href, base, origin) {
  if (!href || /^(mailto:|tel:|javascript:|data:|#)/i.test(href)) return null;
  let u;
  try { u = new URL(href, origin + base); } catch { return null; }
  if (u.origin !== origin) return null;
  let p = decodeURI(u.pathname);
  if (/\.[a-z0-9]{2,5}$/i.test(p) && !p.endsWith(".html")) return null;
  if (p.endsWith("/index.html")) p = p.slice(0, -"index.html".length);
  return p;
}

const REGIONS = ["header", "nav", "main", "footer"];
function regionOf(el) {
  let n = el.parent;
  let found = "other";
  while (n) {
    if (n.tag === "footer") return "footer";
    if (n.tag === "main") return "main";
    if (n.tag === "header" && found === "other") found = "header";
    if (n.tag === "nav" && found === "other") found = "nav";
    n = n.parent;
  }
  return found;
}

function jsonLdTypes(value, out) {
  if (Array.isArray(value)) { value.forEach((v) => jsonLdTypes(v, out)); return; }
  if (!value || typeof value !== "object") return;
  const t = value["@type"];
  if (t) (Array.isArray(t) ? t : [t]).forEach((x) => out.add(String(x)));
  if (value["@graph"]) jsonLdTypes(value["@graph"], out);
}

function assetBytes(dist, path, cache) {
  if (cache.has(path)) return cache.get(path);
  const file = join(dist, path.replace(/^\//, ""));
  let rec = null;
  if (existsSync(file) && statSync(file).isFile()) {
    const buf = readFileSync(file);
    rec = { raw: buf.length, gzip: gz(buf) };
  }
  cache.set(path, rec);
  return rec;
}

/** One page's record, and its internal link targets (kept out of the record). */
export function snapshotPage(html, url, { origin, dist = null, assetCache = new Map() } = {}) {
  const doc = parseHtml(html);
  const head = find(doc, (e) => e.tag === "head") ?? doc;
  const body = find(doc, (e) => e.tag === "body") ?? doc;
  const meta = (pred) => find(head, (e) => e.tag === "meta" && pred(e.attrs))?.attrs.content ?? null;
  const linkRel = (rel) => findAll(head, (e) => e.tag === "link" && (e.attrs.rel ?? "").toLowerCase().split(/\s+/).includes(rel));
  const titleEl = find(head, (e) => e.tag === "title");
  const refresh = meta((a) => (a["http-equiv"] ?? "").toLowerCase() === "refresh");

  const headings = findAll(body, (e) => /^h[1-6]$/.test(e.tag)).map((e) => `${e.tag[1]} ${textOf(e).slice(0, 90)}`);
  const ld = new Set();
  const ldErrors = [];
  for (const s of findAll(doc, (e) => e.tag === "script" && (e.attrs.type ?? "").toLowerCase() === "application/ld+json")) {
    try { jsonLdTypes(JSON.parse(s.children.join("")), ld); } catch (err) { ldErrors.push(String(err.message).slice(0, 80)); }
  }

  const internal = [];
  const linksBy = Object.fromEntries([...REGIONS, "other"].map((r) => [r, 0]));
  let externalCount = 0;
  const externalHosts = new Set();
  for (const a of findAll(body, (e) => e.tag === "a" && e.attrs.href !== undefined)) {
    const href = a.attrs.href.trim();
    let u = null;
    try { u = new URL(href, origin + url); } catch { /* not a URL */ }
    if (!u || !/^https?:$/.test(u.protocol)) continue;
    if (u.origin !== origin) { externalCount += 1; externalHosts.add(u.hostname); linksBy[regionOf(a)] += 1; continue; }
    const target = pageOf(href, url, origin);
    if (target === null) continue;
    if (target === url && (u.hash || href.startsWith("#"))) continue;
    internal.push({ target, region: regionOf(a), anchor: textOf(a).slice(0, 60) || a.attrs["aria-label"] || "" });
    linksBy[regionOf(a)] += 1;
  }

  const charts = [];
  for (const svg of findAll(body, (e) => e.tag === "svg" && (e.attrs.role ?? "") === "img" && e.attrs["aria-hidden"] !== "true")) {
    const titleEl = find(svg, (e) => e.tag === "title");
    const labelIds = (svg.attrs["aria-labelledby"] ?? "").split(/\s+/).filter(Boolean);
    const labelled = labelIds.map((id) => find(doc, (e) => e.attrs.id === id)).filter(Boolean).map((e) => textOf(e, { skipHidden: false })).join(" ");
    const name = svg.attrs["aria-label"] ?? (labelled || (titleEl ? textOf(titleEl, { skipHidden: false }) : ""));
    const up = (tags) => { let n = svg.parent; while (n && !tags.includes(n.tag)) n = n.parent; return n; };
    const figure = up(["figure"]);
    const section = up(["section", "article", "main"]);
    let equivalent = "none";
    if (figure && has(figure, (e) => e.tag === "table")) equivalent = "table";
    else if (section && has(section, (e) => e.tag === "table")) equivalent = "table nearby";
    else {
      const ids = (svg.attrs["aria-describedby"] ?? "").split(/\s+/).filter(Boolean);
      const target = ids.map((id) => find(doc, (e) => e.attrs.id === id)).find(Boolean);
      if (target && has(target, (e) => e.tag === "table")) equivalent = "table";
      else if (target && words(textOf(target, { skipHidden: false })) >= 5) equivalent = "text";
      else if (words(name) >= 12) equivalent = "label";
    }
    const locator = /\b(location|locator) map\b/i.test(name);
    charts.push({ name: name.slice(0, 80), equivalent, ...(locator ? { locator: true } : {}) });
  }

  const styles = linkRel("stylesheet").map((e) => e.attrs.href);
  const scripts = findAll(doc, (e) => e.tag === "script" && e.attrs.src).map((e) => e.attrs.src);
  const fonts = linkRel("preload").filter((e) => e.attrs.as === "font").map((e) => e.attrs.href);
  const inlineCss = findAll(doc, (e) => e.tag === "style").reduce((n, e) => n + e.children.join("").length, 0);
  const inlineJs = findAll(doc, (e) => e.tag === "script" && !e.attrs.src && !/json/.test(e.attrs.type ?? "")).reduce((n, e) => n + e.children.join("").length, 0);
  const sized = (list) => list.map((href) => {
    let u = null;
    try { u = new URL(href, origin + url); } catch { return { href, missing: true }; }
    if (u.origin !== origin) return { href: u.href, external: true };
    return { href: u.pathname, ...(dist ? assetBytes(dist, u.pathname, assetCache) ?? { missing: true } : {}) };
  });

  const buf = Buffer.from(html);
  const record = {
    url,
    redirect: refresh ? refresh.replace(/^.*url=/i, "") : null,
    title: titleEl ? textOf(titleEl, { skipHidden: false }) : null,
    description: meta((a) => (a.name ?? "").toLowerCase() === "description"),
    canonical: linkRel("canonical")[0]?.attrs.href ?? null,
    robots: meta((a) => (a.name ?? "").toLowerCase() === "robots"),
    h1: headings.filter((h) => h.startsWith("1 ")).map((h) => h.slice(2)),
    outline: headings,
    jsonLd: [...ld].sort(),
    jsonLdErrors: ldErrors,
    hreflang: linkRel("alternate").filter((e) => e.attrs.hreflang).map((e) => `${e.attrs.hreflang} ${e.attrs.href}`),
    ogImage: meta((a) => (a.property ?? "") === "og:image"),
    links: { internal: internal.length, internalUnique: new Set(internal.map((l) => l.target)).size, external: externalCount, externalHosts: [...externalHosts].sort(), byRegion: linksBy },
    words: words(textOf(body, { skipSvg: true })),
    mainWords: (() => { const m = find(body, (e) => e.tag === "main"); return m ? words(textOf(m, { skipSvg: true })) : null; })(),
    bytes: { html: buf.length, htmlGzip: gz(buf), inlineCss, inlineJs },
    assets: { css: sized(styles), js: sized(scripts), fonts: sized(fonts) },
    charts
  };
  return { record, internal };
}

function sitemapUrls(dist, origin) {
  const out = new Set();
  const read = (file) => {
    if (!existsSync(file)) return;
    const xml = readFileSync(file, "utf8");
    for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
      const loc = decode(m[1]);
      if (/sitemap[^/]*\.xml$/.test(loc)) read(join(dist, new URL(loc).pathname));
      else if (loc.startsWith(origin)) out.add(decodeURI(new URL(loc).pathname));
    }
  };
  read(join(dist, "sitemap.xml"));
  if (!out.size) read(join(dist, "sitemap-index.xml"));
  return out;
}

export function snapshotSite(dist, { origin, now = new Date().toISOString() } = {}) {
  origin = origin.replace(/\/$/, "");
  const assetCache = new Map();
  const pages = {};
  const edges = new Map();
  for (const file of htmlFiles(dist)) {
    const url = urlOf(dist, file);
    const { record, internal } = snapshotPage(readFileSync(file, "utf8"), url, { origin, dist, assetCache });
    pages[url] = record;
    edges.set(url, internal);
  }
  const sitemap = sitemapUrls(dist, origin);
  const linksIn = Object.fromEntries(Object.keys(pages).map((u) => [u, 0]));
  const anchorsIn = {};
  const broken = [];
  for (const [from, list] of edges) {
    for (const t of new Set(list.map((l) => l.target))) {
      if (t === from) continue;
      if (t in linksIn) linksIn[t] += 1;
      else broken.push(`${from} -> ${t}`);
    }
    for (const l of list) if (l.target in pages && l.target !== from) (anchorsIn[l.target] ??= new Set()).add(l.anchor);
  }
  const depth = { "/": 0 };
  const queue = ["/"];
  while (queue.length) {
    const u = queue.shift();
    for (const l of edges.get(u) ?? []) {
      const t = pages[l.target]?.redirect ? pageOf(pages[l.target].redirect, l.target, origin) ?? l.target : l.target;
      if (t in pages && !(t in depth)) { depth[t] = depth[u] + 1; queue.push(t); }
    }
  }
  for (const [u, rec] of Object.entries(pages)) {
    rec.linksIn = linksIn[u];
    rec.depth = depth[u] ?? null;
    rec.inSitemap = sitemap.has(u);
    rec.anchorsIn = anchorsIn[u] ? anchorsIn[u].size : 0;
  }
  const files = {};
  for (const name of ["robots.txt", "sitemap.xml", "sitemap-index.xml", "llms.txt", "feed.xml", "rss.xml", "_redirects", "_headers", "CNAME"]) {
    const f = join(dist, name);
    if (existsSync(f)) { const b = readFileSync(f); files[name] = { bytes: b.length, sha256: sha(b) }; }
  }
  const byExt = {};
  const visit = (d) => {
    for (const name of readdirSync(d)) {
      const full = join(d, name);
      const st = statSync(full);
      if (st.isDirectory()) { visit(full); continue; }
      const ext = (name.match(/\.([a-z0-9]+)$/i)?.[1] ?? "none").toLowerCase();
      (byExt[ext] ??= { files: 0, bytes: 0 }).files += 1;
      byExt[ext].bytes += st.size;
    }
  };
  visit(dist);
  const list = Object.values(pages);
  return {
    tool: "estate-kit-snapshot",
    taken: now,
    origin,
    summary: {
      htmlFiles: list.length,
      redirectStubs: list.filter((p) => p.redirect).length,
      sitemapUrls: sitemap.size,
      sitemapNotBuilt: [...sitemap].filter((u) => !(u in pages)),
      orphans: [...sitemap].filter((u) => u in pages && linksIn[u] === 0 && u !== "/"),
      unreachableFromHome: [...sitemap].filter((u) => u in pages && depth[u] === undefined),
      brokenInternal: broken.length,
      brokenInternalExamples: broken.slice(0, 20),
      bytesByExtension: byExt
    },
    files,
    pages
  };
}

// ---------------------------------------------------------------- diff

const FIELDS = ["title", "description", "canonical", "robots", "h1", "outline", "jsonLd", "jsonLdErrors", "hreflang", "ogImage", "redirect", "inSitemap"];
const NUMERIC = [["words", (p) => p.words], ["links.internal", (p) => p.links.internal], ["links.external", (p) => p.links.external], ["linksIn", (p) => p.linksIn], ["depth", (p) => p.depth], ["bytes.htmlGzip", (p) => p.bytes.htmlGzip], ["charts", (p) => p.charts.length], ["chartsWithoutTable", (p) => p.charts.filter((c) => !c.locator && !c.equivalent.startsWith("table")).length]];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function diffSnapshots(before, after) {
  const b = before.pages;
  const a = after.pages;
  const added = Object.keys(a).filter((u) => !(u in b));
  const removed = Object.keys(b).filter((u) => !(u in a));
  const common = Object.keys(a).filter((u) => u in b);
  const fields = {};
  for (const f of FIELDS) {
    const changed = common.filter((u) => !same(b[u][f], a[u][f]));
    fields[f] = { pages: changed.length, examples: changed.slice(0, 5).map((u) => ({ url: u, before: b[u][f], after: a[u][f] })) };
  }
  const numbers = {};
  for (const [name, get] of NUMERIC) {
    let up = 0, down = 0, sumB = 0, sumA = 0, worst = null;
    for (const u of common) {
      const x = get(b[u]) ?? 0, y = get(a[u]) ?? 0;
      sumB += x; sumA += y;
      if (y > x) up += 1; else if (y < x) down += 1;
      if (!worst || Math.abs(y - x) > Math.abs(worst.after - worst.before)) worst = { url: u, before: x, after: y };
    }
    numbers[name] = { up, down, totalBefore: sumB, totalAfter: sumA, largest: worst && worst.before !== worst.after ? worst : null };
  }
  const files = {};
  for (const name of new Set([...Object.keys(before.files), ...Object.keys(after.files)])) {
    const x = before.files[name], y = after.files[name];
    files[name] = !x ? "added" : !y ? "removed" : x.sha256 === y.sha256 ? "same" : "changed";
  }
  const summary = {};
  for (const k of ["htmlFiles", "redirectStubs", "sitemapUrls", "brokenInternal"]) summary[k] = { before: before.summary[k], after: after.summary[k] };
  for (const k of ["orphans", "unreachableFromHome", "sitemapNotBuilt"]) {
    const x = new Set(before.summary[k]), y = new Set(after.summary[k]);
    summary[k] = { before: x.size, after: y.size, new: [...y].filter((u) => !x.has(u)).slice(0, 20) };
  }
  return { added, removed, common: common.length, fields, numbers, files, summary };
}

export function diffMarkdown(d) {
  const lines = ["# Snapshot diff", "", `Pages in both: ${d.common}. Added: ${d.added.length}. Removed: ${d.removed.length}.`, ""];
  lines.push("| What a crawler reads | Pages changed |", "|---|---:|");
  for (const [f, v] of Object.entries(d.fields)) lines.push(`| ${f} | ${v.pages} |`);
  lines.push("", "| Count per page | Pages up | Pages down | Total before | Total after |", "|---|---:|---:|---:|---:|");
  for (const [n, v] of Object.entries(d.numbers)) lines.push(`| ${n} | ${v.up} | ${v.down} | ${v.totalBefore} | ${v.totalAfter} |`);
  lines.push("", "| Site | Before | After |", "|---|---:|---:|");
  for (const [k, v] of Object.entries(d.summary)) lines.push(`| ${k} | ${v.before} | ${v.after} |`);
  lines.push("", "| File | Change |", "|---|---|");
  for (const [k, v] of Object.entries(d.files)) lines.push(`| ${k} | ${v} |`);
  for (const [f, v] of Object.entries(d.fields)) {
    if (!v.examples.length) continue;
    lines.push("", `## ${f}`, "");
    for (const e of v.examples) lines.push(`- ${e.url}: ${JSON.stringify(e.before)} becomes ${JSON.stringify(e.after)}`);
  }
  if (d.added.length) lines.push("", "## Added", "", ...d.added.slice(0, 50).map((u) => `- ${u}`));
  if (d.removed.length) lines.push("", "## Removed", "", ...d.removed.slice(0, 50).map((u) => `- ${u}`));
  return `${lines.join("\n")}\n`;
}

/** Field names whose change fails the run with --fail-on. */
export function failures(d, fields) {
  const out = [];
  for (const f of fields) {
    if (f === "removed" && d.removed.length) out.push(`${d.removed.length} pages removed`);
    else if (d.fields[f]?.pages) out.push(`${f} changed on ${d.fields[f].pages} pages`);
    else if (f === "orphans" && d.summary.orphans.new.length) out.push(`${d.summary.orphans.new.length} new orphans`);
  }
  return out;
}

function main(argv) {
  const opt = (name) => { const i = argv.indexOf(name); return i === -1 ? null : argv[i + 1]; };
  const out = opt("--out");
  if (argv.includes("--diff")) {
    const [before, after] = argv.slice(argv.indexOf("--diff") + 1).filter((x) => !x.startsWith("--")).slice(0, 2);
    if (!before || !after) throw new Error("usage: estate-kit-snapshot --diff <before.json> <after.json> [--out diff.md] [--fail-on title,canonical]");
    const d = diffSnapshots(JSON.parse(readFileSync(before, "utf8")), JSON.parse(readFileSync(after, "utf8")));
    const md = diffMarkdown(d);
    if (out) writeFileSync(out, md); else process.stdout.write(md);
    if (opt("--json")) writeFileSync(opt("--json"), JSON.stringify(d, null, 1));
    const failOn = opt("--fail-on");
    const bad = failOn ? failures(d, failOn.split(",")) : [];
    if (bad.length) { console.error(`estate-kit-snapshot: ${bad.join("; ")}`); process.exitCode = 1; }
    return;
  }
  const dist = argv.find((x) => !x.startsWith("--") && x !== out && x !== opt("--origin"));
  const origin = opt("--origin");
  if (!dist || !origin) throw new Error("usage: estate-kit-snapshot <dist> --origin https://example.co.uk [--out snapshot.json]");
  const snap = snapshotSite(resolve(dist), { origin });
  const json = JSON.stringify(snap, null, 1);
  if (out) writeFileSync(out, json); else process.stdout.write(json);
  const s = snap.summary;
  console.error(`estate-kit-snapshot: ${s.htmlFiles} HTML files, ${s.sitemapUrls} in the sitemap, ${s.redirectStubs} redirect stubs, ${s.orphans.length} orphans, ${s.brokenInternal} broken internal links`);
}

// realpath on both sides: npm installs a bin as a link, and a vendored copy may sit behind one.
if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  try { main(process.argv.slice(2)); } catch (err) { console.error(err.message); process.exitCode = 2; }
}
