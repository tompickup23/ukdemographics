import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { breaks, scan } from "../scripts/check/published-birthplace-religion.mjs";
import { placeCodes, placeRows } from "../src/lib/place-downloads";

// Country of birth and religion show the 2011 and 2021 Censuses only (December 2026,
// audit D1). scripts/check/published-birthplace-religion.mjs fails a built page or CSV
// that shows a projected year of either; it runs in CI after the build. These tests hold
// the check itself to its job, and the page code to never reading the projected years.

function fixture(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), "ukd-birthplace-"));
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), body);
  }
  return dir;
}

describe("published-birthplace-religion check", () => {
  it("fails the figures and the label the place pages used to show", () => {
    for (const shown of [
      "Foreign-born (2051 projected) 53.9%",
      "Muslim population projected: 21.0% by 2051",
      "The foreign-born share is projected to rise by 41.2pp between 2021 and 2051",
      "5 areas projected foreign-born majority by 2051",
      "Census 2021 country of birth (ONS) observed; later years projected from the Hamilton-Perry ethnic projection",
      "Census 2021 (ONS) observed, religion later years projected from the Hamilton-Perry ethnic projection",
    ]) expect(breaks(shown), shown).not.toBeNull();
    expect(scan(fixture({ "places/x/index.html": "<p>Muslim population projected: 21.0% by 2051</p>" })).failures).toHaveLength(1);
    expect(scan(fixture({ "places/x/index.html": "<figcaption>Source: Census 2021 country of birth (ONS) observed; later years projected from the Hamilton-Perry ethnic projection.</figcaption>" })).failures).toHaveLength(1);
  });

  it("passes the observed Census figures and the ethnic projection", () => {
    for (const ok of [
      "Born outside the UK (2021) 12.7%",
      "Born outside the UK, change +5.0pp",
      "Muslim (2021) 14.8%",
      "This site does not project religion",
      "White British is 42.9% at the 2021 Census, projected 15.7% for 2051",
      "Related findings 87 local authorities projected minority White British by 2051 Arab share of the population projected to at least triple by 2051 in 65 of 311 council areas Academic ethnic projections over-predicted White British shares Births to mothers born outside the UK by country of birth, 2025",
    ]) expect(breaks(ok), ok).toBeNull();
  });

  it("fails a built page, a CSV row and JSON-LD, and passes a clean build", () => {
    const bad = fixture({
      "places/burnley/index.html": "<main><p>Foreign-born (2051 projected) <span>53.9%</span></p></main>",
      "data/places/burnley.csv": "area_code,area_name,measure,category,period,value\nE07000117,Burnley,foreign_born_share,Foreign-born,2051 projection,53.9\n",
      "data/births.csv": "code,name,year,births\nE06000055,Bedford country of birth,2025,2061\n",
      "places/chichester/index.html": '<script type="application/ld+json">{"description":"Muslim share in 2051 is 1.2%."}</script>',
    });
    expect(scan(bad).failures).toHaveLength(3);
    const clean = fixture({
      "places/burnley/index.html": "<main><p>Born outside the UK (2011) 7.7%</p><p>Born outside the UK (2021) 12.7%</p></main>",
      "releases/index.html": "<p>Foreign-born 53.9% by 2051 was withdrawn.</p>",
      "data/births.csv": "code,name,year,births\nE06000055,Bedford country of birth,2025,2061\n",
    });
    expect(scan(clean).failures).toEqual([]);
  });

  it("fails the Birmingham sentence withdrawn on 25 December 2026, and passes the notice that records it", () => {
    const sentence = "The projection puts Muslim at 47.5% in 2041 and 53.5% in 2051, so the Muslim share passes half between 2041 and 2051.";
    const page = "findings/birmingham-demographic-transformation/index.html";
    expect(scan(fixture({ [page]: `<p>${sentence}</p>` })).failures).toHaveLength(1);
    expect(scan(fixture({ [page]: `<blockquote><p>${sentence}</p></blockquote>` })).failures).toEqual([]);
  });
});

describe("JSON files", () => {
  it("reads each string value on its own, so neighbouring entries do not combine", () => {
    const index = JSON.stringify({ entries: [{ name: "Religion in Birmingham" }, { name: "Share by 2051", figure: "16%" }] });
    expect(scan(fixture({ "search-index.json": index })).failures).toHaveLength(0);
    const bad = JSON.stringify({ entries: [{ name: "Muslim share reaches 53.5% in 2051" }] });
    expect(scan(fixture({ "search-index.json": bad })).failures).toHaveLength(1);
  });
});

describe("page code", () => {
  it("never reads a projected year of country of birth or religion", () => {
    const files = [
      "src/pages/places/[slug].astro",
      "src/pages/index.astro",
      "src/pages/national.astro",
      "src/pages/compare.astro",
      "src/pages/constituencies/[slug].astro",
      "src/lib/pcon-demographics.ts",
    ];
    const PROJECTED = /foreignBornPct2051|muslimPct2051|nativity\??\.\[?["']?20[3-6]1|religion\??\.\[?["']?20[3-6]1|housingImplication|getNativityData/;
    for (const f of files) {
      const code = readFileSync(f, "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
      expect(PROJECTED.test(code), f).toBe(false);
    }
  });

  it("puts no country of birth or religion projection in a place CSV", () => {
    for (const code of placeCodes()) {
      for (const r of placeRows(code)) {
        if (/birth|religio|muslim|christian/i.test(`${r.measure} ${r.category}`)) {
          expect(String(r.period), `${code} ${r.measure}`).not.toMatch(/20[3-6]1/);
        }
      }
    }
  });
});
