/**
 * Meta descriptions on the built site (src/lib/meta-description.ts): every page in the
 * sitemap has one of 70 to 160 characters, and no two pages of one template share one.
 * Reads dist/, so it runs after a build and is skipped without one.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DESCRIPTION_MAX, DESCRIPTION_MIN, fitDescription, trimAtBreak } from "../src/lib/meta-description";

/** The methodology page belongs to another change in flight on 14 December 2026; its description is checked once that lands. */
const PENDING = new Set(["/methodology/"]);

const DIST = "dist";
const built = fs.existsSync(path.join(DIST, "sitemap.xml"));

export function templateOf(p: string): string {
  if (/^\/places\/(regions|counties)\/[^/]+\/population-change\/$/.test(p)) return "change (region, county)";
  if (/^\/places\/(combined-authorities|ceremonial-counties)\/[^/]+\/population-change\/$/.test(p)) return "change (grouped)";
  if (/^\/places\/regions\/[^/]+\/$/.test(p)) return "region";
  if (/^\/places\/counties\/[^/]+\/$/.test(p) && p !== "/places/counties/") return "county";
  if (/^\/places\/[^/]+\/population-pyramid\/$/.test(p)) return "pyramid";
  if (/^\/places\/[^/]+\/population-change\/$/.test(p)) return "change";
  if (/^\/places\/[^/]+\/$/.test(p) && !["/places/counties/", "/places/combined-authorities/", "/places/ceremonial-counties/"].includes(p)) return "place";
  if (/^\/constituencies\/[^/]+\/$/.test(p)) return "constituency";
  if (/^\/findings\/[^/]+\/$/.test(p)) return "finding";
  return "hub";
}

const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

describe("description helper", () => {
  it("adds later parts only while they fit, and the first alternative that fits", () => {
    const a = "A".repeat(100) + ".";
    expect(fitDescription([a, "B".repeat(70), "Short one."])).toBe(`${a} Short one.`);
    expect(fitDescription([a, ["C".repeat(80), "Fits."]])).toBe(`${a} Fits.`);
  });

  it("cuts a long first part at a sentence end, else a clause end, never in a word", () => {
    const s = "First sentence runs to a fair length so that it passes the seventy character floor. Second sentence " + "x ".repeat(60);
    expect(trimAtBreak(s)).toBe("First sentence runs to a fair length so that it passes the seventy character floor.");
    const c = "One long clause that keeps going for quite a while past the floor, then another clause, and then " + "word ".repeat(30);
    const out = trimAtBreak(c)!;
    expect(out.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(out).toMatch(/clause\.$/);
  });
});

describe.skipIf(!built)("meta descriptions on the built site", () => {
  const sitemap = built ? fs.readFileSync(path.join(DIST, "sitemap.xml"), "utf8") : "";
  const pages = [...sitemap.matchAll(/<loc>https:\/\/ukdemographics\.co\.uk([^<]*)<\/loc>/g)].map((m) => m[1]);
  const read = (p: string) => {
    const html = fs.readFileSync(path.join(DIST, p, "index.html"), "utf8");
    return decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "");
  };
  const descriptions = pages.map((p) => ({ p, d: read(p), t: templateOf(p) }));

  it(`every page has ${DESCRIPTION_MIN} to ${DESCRIPTION_MAX} characters`, () => {
    const bad = descriptions.filter(({ p, d }) => !PENDING.has(p) && ([...d].length > DESCRIPTION_MAX || [...d].length < DESCRIPTION_MIN));
    expect(bad.map(({ p, d }) => `${[...d].length} ${p}: ${d}`)).toEqual([]);
  });

  it("no two pages of one template share a description", () => {
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const { p, d, t } of descriptions) {
      const key = `${t}\n${d}`;
      if (seen.has(key)) dupes.push(`${p} = ${seen.get(key)}`);
      else seen.set(key, p);
    }
    expect(dupes).toEqual([]);
  });

  it("no description ends inside a word or breaks the dash rule", () => {
    for (const { p, d } of descriptions) {
      expect(d, p).toMatch(/[.?!)]$/);
      expect(d, p).not.toMatch(/[–—]| - /);
    }
  });
});
