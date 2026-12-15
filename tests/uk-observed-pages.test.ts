/**
 * The pages of the UK observed layer, stage 1: pyramids for the United Kingdom, Great
 * Britain, Northern Ireland and Scotland (src/components/UkPyramidPage.astro).
 */
import { describe, expect, it } from "vitest";

import {
  ENGLAND_AND_WALES,
  PYRAMID_BASE_YEAR,
  PYRAMID_LATEST_YEAR,
  PYRAMID_SOURCE_LINE,
  UK_PYRAMID_CODES,
  UK_PYRAMID_SOURCE,
  pyramidCodes,
  pyramidCsvRows,
  pyramidFor,
  pyramidSentences,
  renderPyramidSvg,
  sourceOf,
  ukPyramidPath
} from "../src/lib/age-pyramid";
import { pyramidImageCodes, pyramidImagePage, pyramidImageText } from "../src/lib/pyramid-image";
import { UK_PYRAMID_PAGE_PATHS, buildPlacePath, getIndexableSitePaths, getPublicPlaceAreas, slugifyAreaName } from "../src/lib/site";
import { allCouncils } from "../src/lib/areas/registry";
import placeIdentities from "../src/data/lookups/place-identities.json";
import { listYears, ukChangeAddsUp, ukChangeFailingYears, ukChangeMissAmount, ukChangeMisses } from "../src/lib/uk-observed";
import { DASHES } from "../src/lib/map";

describe("UK layer pyramid pages", () => {
  it("are the four areas in ONS code order, at the addresses the sitemap lists", () => {
    expect(UK_PYRAMID_CODES).toEqual([...UK_PYRAMID_CODES].sort());
    expect(UK_PYRAMID_CODES.map(ukPyramidPath)).toEqual([...UK_PYRAMID_PAGE_PATHS]);
    const sitemap = new Set(getIndexableSitePaths());
    for (const p of UK_PYRAMID_PAGE_PATHS) expect(sitemap.has(p), p).toBe(true);
  });

  it("take /places/<slug>/ names that no council, redirect or section holds", () => {
    const slugs = UK_PYRAMID_PAGE_PATHS.map((p) => p.split("/")[2]);
    expect(slugs).toEqual(["united-kingdom", "great-britain", "northern-ireland", "scotland"]);
    const taken = new Set<string>([
      "regions",
      "counties",
      // The 318 council profiles, and every UK council by its registry name, so that a
      // Scottish or Northern Irish council page added later cannot take one of these.
      ...getPublicPlaceAreas().map((a) => buildPlacePath(a).split("/")[2]),
      ...allCouncils().map((c) => slugifyAreaName(c.name)),
      ...Object.keys((placeIdentities as { redirects: Record<string, string> }).redirects).map((from) => from.split("/").filter(Boolean).at(-1)!)
    ]);
    expect(allCouncils()).toHaveLength(361);
    for (const slug of slugs) expect(taken.has(slug), slug).toBe(false);
  });

  it("give every page a title of 85 characters or fewer with the suffix", () => {
    for (const code of UK_PYRAMID_CODES) {
      const title = `${pyramidFor(code)!.name} population pyramid: age and sex, ${PYRAMID_BASE_YEAR} to ${PYRAMID_LATEST_YEAR} | UK Demographics`;
      expect(title.length, title).toBeLessThanOrEqual(85);
    }
  });

  it("cite the UK edition, table MYEB4, on the chart, in the CSV and on the image", () => {
    for (const code of UK_PYRAMID_CODES) {
      const p = pyramidFor(code)!;
      expect(sourceOf(p)).toBe(UK_PYRAMID_SOURCE);
      const svg = renderPyramidSvg(p, { year: PYRAMID_LATEST_YEAR, compareYear: PYRAMID_BASE_YEAR });
      expect(svg).toContain("United Kingdom, table MYEB4, published 1 October 2026.");
      expect(svg).not.toContain("29 July 2026");
      expect(new Set(pyramidCsvRows(p).map((r) => r.source_id))).toEqual(new Set(["ons-myeb4-uk"]));
      expect(pyramidImagePage(code)).toBe(ukPyramidPath(code));
      expect(pyramidImageText(code).caption).toContain(UK_PYRAMID_SOURCE.line);
    }
  });

  it("leave England and Wales and its councils on their own edition", () => {
    for (const code of [ENGLAND_AND_WALES, pyramidCodes()[0]]) {
      const p = pyramidFor(code)!;
      expect(p.source).toBeUndefined();
      expect(sourceOf(p).line).toBe(PYRAMID_SOURCE_LINE);
      expect(renderPyramidSvg(p, { year: PYRAMID_LATEST_YEAR, compareYear: null })).toContain("table MYEB1, published 29 July 2026.");
    }
    expect(pyramidCodes()).toHaveLength(318);
    expect(pyramidImageCodes()).toHaveLength(1 + 318 + 4 + 43);
  });

  it("put the article before the United Kingdom only in running text, and use no dashes", () => {
    expect(pyramidSentences(pyramidFor("K02000001")!)[0]).toMatch(/^At mid-\d{4} the United Kingdom had/);
    expect(pyramidSentences(pyramidFor("S92000003")!)[0]).toMatch(/^At mid-\d{4} Scotland had/);
    // "Great Britain" takes no article in running text.
    expect(pyramidSentences(pyramidFor("K03000001")!)[0]).toMatch(/^At mid-\d{4} Great Britain had/);
    for (const code of UK_PYRAMID_CODES) expect(pyramidSentences(pyramidFor(code)!).join(" ")).not.toMatch(DASHES);
  });

  it("say from the data why there is no population change page", () => {
    expect(ukChangeAddsUp("N92000002")).toBe(true);
    for (const code of ["K02000001", "K03000001", "S92000003"]) expect(ukChangeAddsUp(code)).toBe(false);
    expect(listYears(ukChangeFailingYears("S92000003"))).toBe("mid-2012, mid-2017 and mid-2020");
    // The amounts the page states: the parts miss by 100 in each of those years, for Scotland,
    // Great Britain and the UK alike (ONS table MYEB5, MYE25UK).
    const misses = (code: string) => ukChangeMisses(code).map((m) => [m.year, m.parts - m.table]);
    expect(misses("S92000003")).toEqual([[2012, -100], [2017, 100], [2020, 100]]);
    for (const code of ["K02000001", "K03000001", "S92000003"]) {
      expect(ukChangeMissAmount(code)).toBe("by 100");
      expect(misses(code)).toEqual(misses("S92000003"));
    }
    expect(ukChangeMisses("N92000002")).toEqual([]);
  });
});
