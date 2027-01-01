/**
 * Every address in the built sitemap carries a lastmod (register row R625).
 *
 * Dates come from src/pages/sitemap.xml.ts: the data release behind a page, or the last
 * commit to the page's own code, data and words (src/lib/static-page-sources.ts), never
 * the build date. With no git history (a shallow clone) the git-dated pages go without a
 * lastmod, so this test fails there: the deploy and site-check workflows check out with
 * full history. Reads dist/, so it runs after a build and is skipped without one.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { staticPageSources } from "../src/lib/static-page-sources";
import { UK_PUBLISH_TOKEN, UK_RELEASE_DATE } from "../src/lib/uk-release";
import { ukCouncils } from "../src/lib/uk-councils";

/**
 * Addresses allowed to go without a lastmod, each with the reason no honest date exists.
 * Empty since 24 December 2026: every address has a rule.
 */
const NO_LASTMOD: Record<string, string> = {};

const SITEMAP = path.join("dist", "sitemap.xml");
const built = fs.existsSync(SITEMAP);
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function entries(xml: string): Array<{ loc: string; lastmod: string | null }> {
  return [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => ({
    loc: m[1].match(/<loc>([^<]+)<\/loc>/)![1].replace(/^https:\/\/ukdemographics\.co\.uk/, ""),
    lastmod: m[1].match(/<lastmod>([^<]+)<\/lastmod>/)?.[1] ?? null,
  }));
}

describe.skipIf(!built)("sitemap lastmod on the built site", () => {
  const list = built ? entries(fs.readFileSync(SITEMAP, "utf8")) : [];

  it("reads a sitemap of real size", () => {
    expect(list.length).toBeGreaterThan(1000);
  });

  it("gives every address a lastmod, outside the named allow-list", () => {
    const missing = list.filter((e) => e.lastmod === null && !(e.loc in NO_LASTMOD)).map((e) => e.loc);
    expect(missing).toEqual([]);
  });

  it("writes every lastmod as a calendar date no later than today", () => {
    const today = new Date().toISOString().slice(0, 10);
    const bad = list.filter((e) => e.lastmod !== null && (!ISO.test(e.lastmod) || e.lastmod > today)).map((e) => `${e.loc} ${e.lastmod}`);
    expect(bad).toEqual([]);
  });

  // The newest of the findings' own dates, read from their frontmatter.
  const newestFinding = () => {
    const dir = path.join("src", "content", "findings");
    return fs.readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => {
      const front = fs.readFileSync(path.join(dir, f), "utf8").split(/^---$/m)[1]
        // A date given by the UK release's token reads as its date, as in src/content.config.ts.
        .replaceAll(UK_PUBLISH_TOKEN, UK_RELEASE_DATE ?? "");
      const field = (name: string) => front.match(new RegExp(`^${name}:\\s*["']?(\\d{4}-\\d{2}-\\d{2})`, "m"))?.[1];
      return (field("updated") ?? field("date"))!;
    }).sort().at(-1)!;
  };
  const lastmodOf = (loc: string) => list.find((e) => e.loc === loc)?.lastmod;

  it("dates /findings/ by the newest finding, not by the newest page", () => {
    expect(lastmodOf("/findings/")).toBe(newestFinding());
  });

  it("dates the homepage by the later of its own files and the newest finding", () => {
    const own = execFileSync("git", ["log", "-1", "--format=%cs", "--", ...staticPageSources("/")!], { encoding: "utf8" }).trim();
    expect(lastmodOf("/")).toBe([own, newestFinding()].sort().at(-1));
  });

  it("dates the Scottish council pages, the Northern Irish district pages and the 43 pyramids each by their own record", () => {
    const byLoc = new Map(list.map((e) => [e.loc, e.lastmod]));
    const record = JSON.parse(fs.readFileSync("src/data/lookups/uk-council-pages.json", "utf8")) as Record<"scotland" | "northernIreland" | "pyramids", { revised: string }>;
    const councils = ukCouncils();
    const sets: Array<[string, string[], number]> = [
      [record.scotland.revised, councils.filter((c) => c.country === "Scotland").map((c) => c.path), 32],
      [record.northernIreland.revised, councils.filter((c) => c.country === "Northern Ireland").map((c) => c.path), 11],
      [record.pyramids.revised, councils.map((c) => c.pyramidPath), 43],
    ];
    for (const [revised, paths, size] of sets) {
      expect(paths).toHaveLength(size);
      for (const loc of paths) expect(byLoc.get(loc), loc).toBe(revised);
    }
    // The census counts came after the pyramids were last changed, and did not re-date them.
    expect(record.pyramids.revised < record.scotland.revised).toBe(true);
    expect(record.pyramids.revised < record.northernIreland.revised).toBe(true);
  });

  it("keeps the allow-list to addresses the sitemap still lists and still leaves undated", () => {
    const byLoc = new Map(list.map((e) => [e.loc, e.lastmod]));
    for (const loc of Object.keys(NO_LASTMOD)) {
      expect(byLoc.has(loc), loc).toBe(true);
      expect(byLoc.get(loc), loc).toBeNull();
    }
  });
});
