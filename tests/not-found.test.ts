import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { STATIC_TITLES, isPerCouncilChart, notFoundPages, titleFromPath, titlePaths } from "../src/lib/not-found";
import { getIndexableSitePaths } from "../src/lib/site";
import { suggest } from "../src/vendor/estate-kit/base/suggest.mjs";

// Estate kit adoption 2 (search plan, 2 December 2026). The kit's own tests cover
// suggest.mjs; these check the list UKD gives it and what it makes of UKD addresses.
const pages = notFoundPages([{ url: "/findings/example/", title: "An example finding" }]);
const top = (path: string) => (suggest(path, pages) as Array<{ url: string }>).map((p) => p.url);
const BANNED = [/—/, /–/, / - /, /&mdash;|&ndash;/];

describe("not found suggestions", () => {
  it("draws every page from the site's indexable paths, less the per council chart pages, plus the findings passed in", () => {
    const indexable = getIndexableSitePaths();
    const urls = pages.map((p) => p.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const u of urls) expect(indexable.includes(u) || u.startsWith("/findings/")).toBe(true);
    expect(urls.length).toBe(indexable.filter((p) => !isPerCouncilChart(p)).length + 1);
    expect(urls.some(isPerCouncilChart)).toBe(false);
    expect(urls).toContain("/population-pyramids/");
    expect(urls).toContain("/population-change/");
  });

  it("gives every page a title, and no title carries a dash", () => {
    for (const p of pages) {
      expect(p.title.trim()).not.toBe("");
      for (const b of BANNED) expect(p.title, p.url).not.toMatch(b);
    }
    for (const t of Object.values(STATIC_TITLES)) for (const b of BANNED) expect(t).not.toMatch(b);
  });

  it("titles places, constituencies, regions and counties by name", () => {
    const title = (u: string) => pages.find((p) => p.url === u)?.title;
    expect(title("/places/burnley/")).toBe("Burnley demographics");
    expect(title("/constituencies/burnley/")).toBe("Burnley constituency");
    expect(title("/places/counties/lancashire/")).toBe("Lancashire county");
    expect(title("/places/regions/north-west/")).toBe("North West region");
  });

  it("finds the page meant from a mistyped or partial address", () => {
    expect(top("/places/burnly/")[0]).toBe("/places/burnley/");
    expect(top("/constituencies/burnly/")[0]).toBe("/constituencies/burnley/");
    expect(top("/population-pyramid/")[0]).toBe("/population-pyramids/");
    expect(top("/methodolgy/")[0]).toBe("/methodology/");
  });

  it("offers the hub, not a tie across councils, for a mistyped chart address", () => {
    const urls = top("/places/burnly/population-pyramid/");
    expect(urls).toContain("/population-pyramids/");
    expect(urls.some(isPerCouncilChart)).toBe(false);
  });

  it("offers nothing when nothing is close", () => {
    expect(top("/zebra-crossing-timetable/")).toEqual([]);
  });

  it("builds a fallback title from the address", () => {
    expect(titleFromPath("/some-new-page/")).toBe("Some new page");
    expect(titlePaths(["/x-y/"], new Map())).toEqual([{ url: "/x-y/", title: "X y" }]);
  });

  it("the 404 page uses the vendored part, keeps noIndex and the guard runs in both workflows", () => {
    const page = fs.readFileSync("src/pages/404.astro", "utf8");
    expect(page).toContain('from "../vendor/estate-kit/base/NotFound.astro"');
    expect(page).toContain("noIndex");
    const step = "run: node src/vendor/estate-kit/verify-vendor.mjs";
    for (const wf of [".github/workflows/site-checks.yml", ".github/workflows/deploy.yml"]) {
      expect(fs.readFileSync(wf, "utf8"), wf).toContain(step);
    }
  });
});
