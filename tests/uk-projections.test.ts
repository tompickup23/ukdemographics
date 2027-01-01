/**
 * The three projection files of the UK release (docs/model/UK_RELEASE_CONTRACT.md, section 2):
 * their shape, the councils they hold and the totals, worked out again from shares and weights.
 * The live files run through the same checks as the fixtures once they are published. Until
 * then they are held to be empty. Session 2 adds the pins of the release run.
 */
import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { FIXTURES, SCOTTISH, makeFixture } from "./fixtures/uk-projections/make.mjs";
import { siteMembersOf } from "../src/lib/areas/registry";
import { PLACE_COUNT } from "../src/lib/coverage";
import { UK_PROJECTION_PAGE_PATHS, getIndexableSitePaths, getPublicPlaceAreas, lastProjectedYear } from "../src/lib/site";
import type { GroupKey, ProjectionFiles, ProjectionYear, Shares } from "../src/lib/uk-projection-types";
import {
  LIVE_FILES,
  checkProjectionFiles,
  figureHeading,
  formatProjectedCouncilCount,
  projectedCouncilCounts,
  projectedYears,
  projectionFileErrors,
  totalName,
  totalRecord,
  totalYears,
  ukAreaRecord,
  ukReleaseOn,
  yearLabel,
} from "../src/lib/uk-projections";

const NI = "N92000002", UK = "K02000001", GB = "K03000001", SCOTLAND = "S92000003", EW = "K04000001";
const fixture = (name: string) => makeFixture(name) as unknown as ProjectionFiles;
const sets: [string, ProjectionFiles][] = [...FIXTURES.map((n): [string, ProjectionFiles] => [n, fixture(n)]), ...(ukReleaseOn() ? [["live", LIVE_FILES] as [string, ProjectionFiles]] : [])];
const sha = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

/** The two scored records, by the hashes the contract gives (section 4.2). */
const RECORDS = {
  S92000003: ["docs/model/scotland-back-test-2026-12-31.json", "8f6baf566c0dd76b39cc938ac1327fa934447fa53ef354a88e33c9c80701664b"],
  N92000002: ["docs/model/ni-back-test-2026-12-31.json", "3fd88d2bc09717f3f69df46fd8ccd8fc56b6044bf33a4bcde498f03fc11fb40f"],
} as const;

describe("the live files", () => {
  it("keep the contract, and hold nothing while they are awaiting", () => {
    expect(projectionFileErrors(LIVE_FILES)).toEqual([]);
    if (ukReleaseOn()) return;
    expect(LIVE_FILES.uk.status).toBe("awaiting");
    expect(LIVE_FILES.second.status).toBe("awaiting");
    expect(ukAreaRecord("S12000036")).toBeNull();
    expect(totalRecord(UK)).toBeNull();
    expect(formatProjectedCouncilCount()).toBe("318 councils");
    const paths = getIndexableSitePaths();
    for (const p of UK_PROJECTION_PAGE_PATHS) expect(paths).not.toContain(p);
  });

  it("leave ethnic-projections.json and the readers of it at 318 councils", () => {
    expect(Object.keys(LIVE_FILES.published.areas).sort()).toEqual(siteMembersOf(EW).slice().sort());
    expect(PLACE_COUNT).toBe(318);
    expect(getPublicPlaceAreas()).toHaveLength(318);
    expect(lastProjectedYear("E07000117")).toBe(Number(projectedYears().at(-1)));
    if (ukReleaseOn()) return;
    for (const a of getPublicPlaceAreas()) expect(a.wbiPct2041, a.areaCode).toBe(LIVE_FILES.published.areas[a.areaCode].projections["2041"].white_british);
  });

  it("carry no fixture marker", () => {
    for (const f of [LIVE_FILES.published, LIVE_FILES.second, LIVE_FILES.uk]) expect(f).not.toHaveProperty("fixture");
  });

  it("rest on the two scored records, unchanged", () => {
    for (const [file, hash] of Object.values(RECORDS)) expect(sha(file), file).toBe(hash);
  });
});

describe.each(sets)("%s", (name, files) => {
  const { published, second, uk } = files, UK_YEARS = projectedYears(files);

  it("keeps the contract's shape", () => {
    expect(projectionFileErrors(files)).toEqual([]);
    expect(checkProjectionFiles(files)).toBe(files);
  });

  it("holds the 318, the 32 and Northern Ireland as one area, and no district", () => {
    const ew = siteMembersOf(EW), scotland = siteMembersOf(SCOTLAND);
    expect(Object.keys(published.areas).sort()).toEqual([...ew].sort());
    expect(Object.keys(uk.areas).sort()).toEqual([...scotland, NI].sort());
    expect(Object.keys(second.areas).sort()).toEqual([...ew, ...scotland, NI].sort());
    expect(Object.keys(second.areas)).toHaveLength(351);
    expect(projectedCouncilCounts(files)).toEqual({ englandAndWales: 318, scotland: 32, all: 350 });
    expect(JSON.stringify([uk, second])).not.toMatch(/"N09\d{6}"/);
  });

  it("has no ranges on any record of the two new files", () => {
    expect(JSON.stringify([uk, second])).not.toMatch(/"(ranges|level_pct|low|high)"/);
  });

  it("names each nation's result and the record behind it", () => {
    expect(uk.nations.E92000001?.backTest.result).toBe("benchmark");
    expect(uk.nations.W92000004?.backTest.result).toBe("benchmark");
    expect(uk.nations.S92000003).toMatchObject({ status: "central-only", backTest: { result: "pass-without-ranges" }, areasTested: 32 });
    expect(uk.nations.N92000002).toMatchObject({ status: "central-only", backTest: { result: "pass" }, areasTested: 1 });
    for (const nation of ["S92000003", "N92000002"] as const) expect([uk.nations[nation]!.backTest.record, uk.nations[nation]!.backTest.recordSha256]).toEqual(RECORDS[nation]);
  });

  it("gives weights that add up to each nation's population", () => {
    for (const [code, prefix] of [["E92000001", "E"], ["W92000004", "W"], [SCOTLAND, "S"], [NI, "N"]]) for (const y of UK_YEARS) {
      const sum = Object.entries(uk.weights).filter(([c]) => c.startsWith(prefix)).reduce((t, [, w]) => t + w[y], 0);
      expect(Math.abs(sum - uk.totals[code].population.years[y]), `${code} ${y}`).toBeLessThanOrEqual(1);
    }
    for (const [code, t] of Object.entries(uk.totals)) expect(Object.keys(t.population.years).map(Number), code).toEqual(Array.from({ length: Number(totalYears(code, files).at(-1)) - 2023 }, (_, i) => 2024 + i));
  });

  it("gives every total its members' shares, weighted, with the second figure where the published one is stopped", () => {
    const of = (code: string) => (code.startsWith("S") || code === NI ? uk.areas[code].published : published.areas[code]);
    const members: Record<string, string[]> = { [EW]: siteMembersOf(EW), E92000001: siteMembersOf("E92000001"), W92000004: siteMembersOf("W92000004"), [SCOTLAND]: siteMembersOf(SCOTLAND), [GB]: siteMembersOf(GB), [UK]: [...siteMembersOf(GB), NI] };
    for (const [code, codes] of Object.entries(members)) for (const role of ["published", "second"] as const) for (const y of UK_YEARS) {
      const at = `${code} ${role} ${y}`, row = uk.totals[code][role]!.years[y]!;
      // A group a council folds is somewhere between none and all of its line.
      const low: Record<string, number> = {}, high: Record<string, number> = {}, filled: string[] = [];
      let shown = 0, people = 0, all = 0;
      for (const c of codes) {
        const w = uk.weights[c][y], open = (r: "published" | "second") => !(r === "second" ? second.areas[c] : of(c)).withheldYears!.includes(Number(y));
        all += w;
        const use = role === "published" && open("published") ? "published" : open("second") ? "second" : null;
        if (!use) continue;
        if (use !== role) filled.push(c);
        shown++; people += w;
        const shares = (use === "second" ? second.areas[c] : of(c)).projections[y], none = uk.areas[c]?.noFigure ?? [];
        for (const g of Object.keys(row.groups) as GroupKey[]) {
          const own = g === "white" ? shares.white ?? shares.white_british! + (shares.white_other ?? 0)
            : g === "all_other" ? uk.totals[code].noFigure!.reduce((t, k) => t + (shares[k] ?? 0), 0) : shares[g] ?? 0;
          const line = g === "all_other" ? uk.totals[code].noFigure!.filter((k) => none.includes(k)) : none.includes(g) ? [g] : g === "white" && none.includes("white_other") ? [g] : [];
          const certain = g === "all_other" && line.length === none.length ? shares.all_other ?? 0 : 0;
          low[g] = (low[g] ?? 0) + w * (own + certain);
          high[g] = (high[g] ?? 0) + w * (own + (line.length ? shares.all_other! : 0));
        }
      }
      for (const g of Object.keys(row.groups) as GroupKey[]) {
        expect(row.groups[g]!, `${at} ${g}`).toBeGreaterThanOrEqual(low[g] / people - 0.02);
        expect(row.groups[g]!, `${at} ${g}`).toBeLessThanOrEqual(high[g] / people + 0.02);
      }
      expect({ shown: row.areasShown, of: row.areasInTotal, complete: row.complete, filled: row.filledFromSecond }, at).toEqual({ shown, of: codes.length, complete: shown === codes.length, filled: filled.sort() });
      expect(Math.abs(row.populationShownPct - (100 * people) / all), at).toBeLessThanOrEqual(0.02);
    }
  });

  it("gives Northern Ireland population only among the totals", () => {
    expect(uk.totals[NI]).toMatchObject({ published: null, second: null });
    expect(uk.totals[NI].noneBecause).toBeTruthy();
  });
});

describe("the words and names", () => {
  const files = fixture("incomplete");
  it("label each year by its basis", () => {
    const longer = fixture("longer"), years = projectedYears(longer);
    expect(years).toEqual([...projectedYears(files), String(Number(projectedYears(files).at(-1)) + 10)]);
    expect(years.map((y) => yearLabel(y, longer))).toEqual(["Tested step", "Carried on", ...years.slice(2).map(() => "Illustration")]);
    expect(() => yearLabel(years.at(-1)!, files)).toThrow(/not a projected year/);
  });
  it("name the further year of three totals, and leave every other list of years alone", () => {
    const f = fixture("further"), last = String(Number(projectedYears(files).at(-1)) + 10) as ProjectionYear;
    expect(projectedYears(f)).toEqual(projectedYears(files));
    for (const code of [EW, "E92000001", "W92000004"]) expect(totalYears(code, f), code).toEqual([...projectedYears(f), last]);
    for (const code of [SCOTLAND, GB, UK, NI]) expect(totalYears(code, f), code).toEqual(projectedYears(f));
    expect(yearLabel(last, f)).toBe("Illustration, fifty years on");
    expect(f.uk.totals[EW].published!.years[last]).toMatchObject({ complete: true, areasShown: 318, neitherFigure: [expect.any(String)] });
  });
  it("head a figure by the rule its file names, whichever role it has", () => {
    expect(figureHeading("published")).toBe("If each group keeps growing at the same rate");
    expect(figureHeading("second")).toBe("If each group keeps adding the same number of people");
    const swapped = { ...files, uk: { ...files.uk, rules: { published: "same-number", second: "same-rate" } as const } };
    expect(figureHeading("published", swapped)).toBe("If each group keeps adding the same number of people");
  });
  it("give a total its area's name only when it is complete", () => {
    const t = totalRecord(SCOTLAND, files)!;
    expect(totalName(t, t.published!.years["2031"]!)).toBe("Scotland");
    expect(totalName(t, t.published!.years["2041"]!)).toBe("The 31 of 32 areas shown in Scotland");
  });
});

describe("the check refuses", () => {
  const broken = (change: (f: any) => void, name = "complete") => { const f = fixture(name); change(f); return projectionFileErrors(f).join("\n"); };
  const council = SCOTTISH.both;
  const shares = (s: Shares, y: ProjectionYear = "2031") => ({ [y]: s });
  it.each<[string, (f: any) => void, RegExp]>([
    ["one file published without the other", (f) => { f.second.status = "awaiting"; }, /files disagree/],
    ["an awaiting file with a record", (f) => { f.uk.status = f.second.status = "awaiting"; }, /awaiting holds areas/],
    ["two model versions", (f) => { f.second.modelVersion = "another"; }, /one model version/],
    ["a year the list does not name", (f) => { const p = f.uk.areas[council].published.projections; p["2091"] = p["2031"]; }, /yearBasis does not name/],
    ["a later year missing from one area", (f) => { f.uk.yearBasis["2071"] = f.published.yearBasis["2071"] = "illustration"; }, /2071: no shares/],
    ["a later year called tested", (f) => { f.uk.yearBasis["2051"] = "tested"; }, /2051 is not illustration/],
    ["a range in Scotland", (f) => { f.uk.areas[council].ranges = {}; }, /no range/],
    ["a range on a total", (f) => { f.uk.totals[UK].published.years["2031"].ranges = {}; }, /no total has a range/],
    ["shares that do not add up", (f) => { f.uk.areas[council].published.projections["2031"].asian += 1; }, /do not add up/],
    ["a group missing", (f) => { Object.assign(f.uk.areas[council].published.projections, shares({ white_british: 100 })); }, /expected/],
    ["a stopped year followed by an open one", (f) => { f.uk.areas[SCOTTISH.secondOnly].published.withheldYears = [2041]; }, /every later year/],
    ["a stopped year with no reason", (f) => { delete f.uk.areas[SCOTTISH.secondOnly].published.withheldBecause; }, /no reason/],
    ["a line of one group", (f) => { f.uk.areas[SCOTTISH.floorLine].noFigure = ["black"]; }, /under another name/],
    ["a Scottish figure for Mixed with no note", (f) => { f.uk.areas[council].notes = []; }, /mixed with no note/],
    ["White British for the UK", (f) => { f.uk.totals[UK].scheme = "six"; }, /White British is not given/],
    ["a total called complete with an area missing", (f) => { f.uk.totals[UK].published.years["2031"].areasShown = 350; }, /complete is wrong/],
    ["a record with no second figure", (f) => { delete f.second.areas[council]; }, /second: no forecast/],
    ["a record with no weight", (f) => { delete f.uk.weights[council]; }, /no weight/],
    ["a second figure for an area with no record", (f) => { f.second.areas.N09000003 = f.second.areas[council]; }, /no published record/],
  ])("%s", (_, change, expected) => expect(broken(change)).toMatch(expected));
  it.each<[string, (f: any) => void, RegExp]>([
    ["the further year on a council", (f) => { const p = f.published.areas.E07000117.projections; p["2071"] = p["2061"]; }, /E07000117 published 2071: a year yearBasis does not name/],
    ["the further year on a council's second figure", (f) => { const p = f.second.areas.E07000117.projections; p["2071"] = p["2061"]; }, /E07000117 second 2071/],
    ["the further year in Scotland", (f) => { const y = f.uk.totals[SCOTLAND].published.years; y["2071"] = y["2061"]; }, /S92000003 published 2071: a year this total may not hold/],
    ["the further year in the United Kingdom", (f) => { const y = f.uk.totals[UK].second.years; y["2071"] = y["2061"]; }, /K02000001 second 2071: a year this total may not hold/],
    ["the United Kingdom among the further totals", (f) => { f.uk.furtherTotals.codes.push(UK); }, /only England and Wales, England, and Wales/],
    ["a weight for the further year", (f) => { f.uk.weights.E07000117["2071"] = 1; }, /a weight for a year/],
    ["the further year among the projected years", (f) => { f.uk.furtherTotals.yearBasis = { "2061": "fifty-years" }; }, /ten after the last projected year/],
    ["a further year called an illustration only", (f) => { f.uk.furtherTotals.yearBasis["2071"] = "illustration"; }, /on the basis fifty-years/],
    ["two further years", (f) => { f.uk.furtherTotals.yearBasis["2081"] = "fifty-years"; }, /is one year/],
    ["a further total missing", (f) => { delete f.uk.totals[EW].second.years["2071"]; }, /K04000001 second 2071: missing/],
    ["a range on a further total", (f) => { f.uk.totals[EW].published.years["2071"].ranges = {}; }, /no total has a range/],
    ["a further total that does not say who has neither figure", (f) => { delete f.uk.totals[EW].published.years["2071"].neitherFigure; }, /are named in the further year/],
    ["a council with neither figure named before the further year", (f) => { f.uk.totals[EW].published.years["2061"].neitherFigure = []; }, /and in no other/],
    ["a population that stops short", (f) => { delete f.uk.totals[EW].population.years["2071"]; }, /does not end at 2071/],
  ])("%s", (_, change, expected) => expect(broken(change, "further")).toMatch(expected));
  it("and stops the build", () => {
    const f = fixture("complete");
    f.second.status = "awaiting";
    expect(() => checkProjectionFiles(f)).toThrow(/UK_RELEASE_CONTRACT/);
  });
});
