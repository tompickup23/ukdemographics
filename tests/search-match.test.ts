import { describe, expect, it } from "vitest";
import { fold, prepare, search, figureText, typeText, QUALITY, type SearchIndex } from "../src/lib/search-match";
import { buildSearchIndex } from "../src/lib/site-search";

// The matcher behind the site search (audit of 14 December 2026, D2 and D3).

const index = buildSearchIndex([]);
const prepared = prepare(index);
const find = (q: string) => search(index, prepared, q);
const first = (q: string) => find(q)[0];
const paths = (q: string) => find(q).map((h) => h.path);

describe("fold", () => {
  it("drops accents, case and punctuation", () => {
    expect(fold("Ynys Môn")).toBe("ynys mon");
    expect(fold("YNYS MON")).toBe("ynys mon");
    expect(fold("Bristol, City of")).toBe("bristol city of");
    expect(fold("Weston-super-Mare")).toBe("weston super mare");
    expect(fold("Births by mother's country of birth")).toBe("births by mothers country of birth");
  });
  it("reads & as and, and Saint as St", () => {
    expect(fold("Barrow & Furness")).toBe(fold("Barrow and Furness"));
    expect(fold("Saint Albans")).toBe("st albans");
    expect(fold("St. Albans")).toBe("st albans");
    expect(fold("St. Helens")).toBe(fold("Saint Helens"));
  });
});

describe("site search matcher", () => {
  it("finds Ynys Môn with and without the accent, and from Anglesey", () => {
    for (const q of ["ynys", "Ynys Mon", "ynys môn", "YNYS MÔN"]) {
      expect(first(q).path, q).toBe("/constituencies/ynys-mon/");
    }
    const anglesey = paths("anglesey");
    expect(anglesey[0]).toBe("/places/isle-of-anglesey/");
    // The seat overlaps the Isle of Anglesey council, which is how the site holds the name.
    expect(anglesey).toContain("/constituencies/ynys-mon/");
  });

  it("finds Kingston upon Hull by its plain name, its ONS name and Hull", () => {
    for (const q of ["kingston upon hull", "Kingston upon Hull, City of", "city of kingston upon hull"]) {
      expect(first(q).path, q).toBe("/places/kingston-upon-hull-city-of/");
    }
    expect(paths("hull")).toContain("/places/kingston-upon-hull-city-of/");
    // "kingston" is the start of several names; they come A to Z.
    expect(paths("kingston")).toContain("/places/kingston-upon-hull-city-of/");
    expect(first("Kingston upon Hull").title).toBe("Kingston upon Hull");
  });

  it("finds Bristol under its plain name and as Bristol, City of", () => {
    expect(first("bristol").path).toBe("/places/bristol-city-of/");
    expect(first("Bristol, City of").path).toBe("/places/bristol-city-of/");
    expect(first("city of bristol").path).toBe("/places/bristol-city-of/");
    // Bristol's constituencies follow the council, A to Z.
    expect(paths("bristol").slice(1, 4)).toEqual(["/constituencies/bristol-central/", "/constituencies/bristol-east/", "/constituencies/bristol-north-east/"]);
  });

  it("finds St Albans and St Helens with St, St. or Saint", () => {
    for (const q of ["st albans", "St. Albans", "saint albans", "Saint Alb"]) {
      expect(first(q).path, q).toBe("/places/st-albans/");
    }
    for (const q of ["st helens", "saint helens", "St. Helens"]) {
      expect(paths(q), q).toContain("/places/st-helens/");
    }
  });

  it("finds Barnsley and Sheffield by name and by either code since the code change", () => {
    for (const q of ["barnsley", "E08000016", "e08000038"]) expect(first(q).path, q).toBe("/places/barnsley/");
    for (const q of ["sheffield", "E08000019", "E08000039"]) expect(first(q).path, q).toBe("/places/sheffield/");
  });

  it("reads & as and in constituency names", () => {
    expect(first("barrow & furness").path).toBe("/constituencies/barrow-and-furness/");
    expect(first("Birmingham Hall Green & Moseley").path).toBe("/constituencies/birmingham-hall-green-and-moseley/");
  });

  it("matches word starts in any order, not letters inside words", () => {
    expect(paths("green hall")).toContain("/constituencies/birmingham-hall-green-and-moseley/");
    expect(paths("urnley")).toEqual([]);
  });

  it("brings up a council's pyramid or change page when the query names it", () => {
    expect(first("burnley pyramid").path).toBe("/places/burnley/population-pyramid/");
    expect(first("burnley population pyramid").path).toBe("/places/burnley/population-pyramid/");
    expect(first("Burnley population change").path).toBe("/places/burnley/population-change/");
    expect(first("lancashire population change").path).toBe("/places/counties/lancashire/population-change/");
    expect(first("north west births").path).toBe("/places/regions/north-west/population-change/");
    // Without the word, the area itself comes first and its pages are links under it.
    expect(first("burnley").path).toBe("/places/burnley/");
    expect(find("burnley").filter((h) => h.sub)).toEqual([]);
  });

  it("finds a place with words people add to it", () => {
    expect(first("burnley population").path).toBe("/places/burnley/");
    expect(first("population pyramids").path).toBe("/population-pyramids/");
  });

  it("finds pages by topic", () => {
    expect(paths("migration")).toContain("/migration/");
    expect(paths("births")).toContain("/migration/births-by-mothers-country-of-birth/");
    expect(paths("methodology")[0]).toBe("/methodology/");
    expect(paths("combined authorities")[0]).toBe("/places/combined-authorities/");
  });

  it("puts both Burnleys first, the council before the constituency of the same name", () => {
    const top = find("burnley").slice(0, 2);
    expect(top.map((h) => h.quality)).toEqual([QUALITY.exact, QUALITY.exact]);
    expect(top.map((h) => h.path)).toEqual(["/places/burnley/", "/constituencies/burnley/"]);
  });
});

describe("order ignores every figure", () => {
  const fixture = (pops: number[]): SearchIndex => ({
    version: 2,
    types: { council: "Council" },
    sources: { mye: { label: "mid-2025", publisher: "ONS", line: "x" } },
    subs: {},
    start: [],
    entries: ["Ashford", "Ashfield", "Ash Vale", "Ashby"].map((name, i) => ({ path: `/places/${i}/`, name, type: "council", pop: [pops[i], "mye"] as [number, string] })),
  });
  it("orders by match then A to Z, whatever the populations", () => {
    const a = fixture([1, 2, 3, 4]);
    const b = fixture([400000, 10, 99999, 5]);
    const titles = (ix: SearchIndex) => search(ix, prepare(ix), "ash").map((h) => h.title);
    expect(titles(a)).toEqual(titles(b));
    expect(titles(a)).toEqual(["Ash Vale", "Ashby", "Ashfield", "Ashford"]);
  });
});

describe("result text", () => {
  it("gives a council its type, region and mid-year estimate with the source", () => {
    const burnley = index.entries.find((e) => e.path === "/places/burnley/")!;
    expect(typeText(index, burnley)).toBe("Council, North West");
    expect(typeText(index, burnley, "pyramid")).toBe("Population pyramid, council, North West");
    expect(figureText(index, burnley)).toMatch(/^Population [\d,]+, mid-20\d\d \(ONS\)$/);
  });
});
