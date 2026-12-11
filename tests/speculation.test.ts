import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_EXCLUDE, DEFAULT_SKIP } from "../src/vendor/estate-kit/base/speculation.mjs";
import { KIT_QUERY_PATTERN, QUERY_PATTERN, SPECULATION_EXCLUDE, siteSpeculationRules } from "../src/lib/speculation";

// The rules both layouts emit (src/components/SpeculationRules.astro).
const expected = siteSpeculationRules();
const skipped = (expected.prefetch[0]!.where.and[1] as { not: { href_matches: string[] } }).not.href_matches;

const BLOCK = /<script type="speculationrules"[^>]*>([\s\S]*?)<\/script>/g;
const REDIRECT = /http-equiv="refresh"/;

describe("speculation rules", () => {
  it("prefetch only, on hover or pointer down, for same-site pages", () => {
    expect(Object.keys(expected)).toEqual(["prefetch"]);
    expect(expected.prefetch).toHaveLength(1);
    const rule = expected.prefetch[0]!;
    expect(rule.eagerness).toBe("moderate");
    expect(rule.where.and[0]).toEqual({ href_matches: "/*" });
    expect(rule.where.and[2]).toEqual({ not: { selector_matches: DEFAULT_SKIP } });
  });

  it("skips downloads, media, cards, feeds, sitemaps, machine files and queries", () => {
    expect(skipped).toEqual([...DEFAULT_EXCLUDE.map((p: string) => (p === KIT_QUERY_PATTERN ? QUERY_PATTERN : p)), ...SPECULATION_EXCLUDE]);
    for (const p of ["/data/*.csv", "/media/*", "/og/*", "/feed.xml", "/sitemap*", "/*.csv", "/*.xml", "/*.png", QUERY_PATTERN]) {
      expect(skipped).toContain(p);
    }
    expect(skipped).not.toContain(KIT_QUERY_PATTERN);
    // Every pattern is a same-site path, so an external link cannot match the include.
    for (const p of skipped) expect(p.startsWith("/")).toBe(true);
  });

  // The kit still ships the pattern this site corrects. When this fails, the kit has been
  // fixed and vendored again: drop the correction and render <Speculation /> itself.
  it("the vendored kit still carries the query pattern the site corrects", () => {
    expect(DEFAULT_EXCLUDE).toContain(KIT_QUERY_PATTERN);
  });

  // URLPattern is global from Node 23.8 (CI runs Node 22, where this is skipped).
  const URLPatternCtor = (globalThis as { URLPattern?: new (p: string, b: string) => { test(u: string): boolean } }).URLPattern;
  it.skipIf(!URLPatternCtor)("the corrected pattern matches only addresses with a query; the kit's matches every page", () => {
    const base = "https://ukdemographics.co.uk/about/";
    const kit = new URLPatternCtor!(KIT_QUERY_PATTERN, base);
    const site = new URLPatternCtor!(QUERY_PATTERN, base);
    for (const u of ["/places/burnley/", "/methodology/"]) {
      expect(kit.test(new URL(u, base).href)).toBe(true);
      expect(site.test(new URL(u, base).href)).toBe(false);
    }
    expect(site.test(new URL("/search/?q=burnley", base).href)).toBe(true);
  });

  it.each(["BaseLayout", "MapLayout"])("%s renders the rules once, at the end of <body>", (name) => {
    const src = fs.readFileSync(path.resolve(`src/layouts/${name}.astro`), "utf8");
    expect(src).toContain('import SpeculationRules from "../components/SpeculationRules.astro";');
    const uses = src.match(/<SpeculationRules\b[^>]*\/>/g) ?? [];
    expect(uses).toEqual(["<SpeculationRules />"]);
    const at = src.indexOf(uses[0] ?? "");
    expect(at).toBeGreaterThan(src.lastIndexOf("<footer"));
    expect(at).toBeLessThan(src.indexOf("</body>"));
  });

  // After a build: every page drawn by a layout carries exactly one block, and it is the expected one.
  const dist = path.resolve("dist");
  const hasDist = fs.existsSync(path.join(dist, "places"));
  it.skipIf(!hasDist)("every built page emits exactly one block with the expected rules", () => {
    const pages: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith(".html")) pages.push(p);
      }
    };
    walk(dist);
    const wrong: string[] = [];
    let checked = 0;
    for (const file of pages) {
      const html = fs.readFileSync(file, "utf8");
      if (REDIRECT.test(html)) continue; // Redirect stubs are not drawn by a layout.
      const blocks = [...html.matchAll(BLOCK)];
      checked++;
      if (blocks.length !== 1) { wrong.push(`${path.relative(dist, file)}: ${blocks.length} blocks`); continue; }
      expect(JSON.parse(blocks[0]![1]!), path.relative(dist, file)).toEqual(expected);
    }
    expect(wrong).toEqual([]);
    expect(checked).toBeGreaterThan(1000);
  });
});
