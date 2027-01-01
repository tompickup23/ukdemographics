/**
 * The national surfaces and maps of the UK release (docs/model/UK_RELEASE_CONTRACT.md,
 * section 7, session 4), on every fixture: the national share against the file's totals,
 * crossings as decades, no stopped year on any surface, and no list of years typed.
 */
import fs from "node:fs";
import { afterAll, describe, expect, it, vi } from "vitest";
import { FIXTURES, makeFixture } from "./fixtures/uk-projections/make.mjs";
import { crossingDecadeFor, crossingPhrase, firstBelowHalf } from "../src/lib/crossing";
import {
  ENGLAND_AND_WALES,
  NO_RANGE_FOR_TOTAL,
  NO_TEST_REACHES,
  SHARE_TOTALS,
  allWhite,
  crossingStatement,
  nationalShareRows,
  nationalShareWords,
  nationalWhiteBritishShare,
} from "../src/lib/national-share";
import { LEAST_SEAT_SHARE, getPconDemographics } from "../src/lib/pcon-demographics";
import { stoppedNotes, stoppedReason } from "../src/lib/stopped-years";
import type { ProjectionFiles, ProjectionYear, Role } from "../src/lib/uk-projection-types";
import { projectedYears, totalYears, ukReleaseOn } from "../src/lib/uk-projections";
import rawPcon from "../src/data/live/pcon-dataset.json";

const fixtures = FIXTURES.map((n): [string, ProjectionFiles] => [n, makeFixture(n) as unknown as ProjectionFiles]);
const ROLES: Role[] = ["published", "second"];
const ENFIELD = "E09000010", ASHFIELD = "E07000170";

/** A council's share in a year with the file's own flag, read here and not through the site's reader. */
const raw = (files: ProjectionFiles, code: string, role: Role, year: ProjectionYear): number | null => {
  const f: any = (role === "published" ? files.published : files.second).areas[code];
  return f.withheldYears.includes(Number(year)) ? null : f.projections[year].white_british;
};

describe("while the switch is off", () => {
  it.skipIf(ukReleaseOn())("there is no national share on either figure, and no row", () => {
    for (const w of ["projected", "census2021"] as const) {
      expect(nationalWhiteBritishShare("published", "2051", w)).toBeNull();
      expect(nationalShareRows(w)).toEqual([]);
    }
  });
});

describe.each(fixtures)("national share, %s", (_name, files) => {
  const codes = Object.keys(files.published.areas);
  /** Worked out from shares and weights alone, for either weighting. */
  const again = (role: Role, year: ProjectionYear, weight: (code: string) => number) => {
    let top = 0, people = 0;
    for (const code of codes) {
      const v = raw(files, code, role, year) ?? raw(files, code, "second", year)!;
      top += v * weight(code); people += weight(code);
    }
    return top / people;
  };

  it("by projected population is the file's total, for every year and both figures", () => {
    for (const role of ROLES) for (const y of projectedYears(files)) {
      const t = files.uk.totals[ENGLAND_AND_WALES][role]!.years[y]!, s = nationalWhiteBritishShare(role, y, "projected", files)!;
      expect(s).toEqual({ share: t.groups.white_british, groups: t.groups, neither: [], councils: t.areasShown, filled: t.filledFromSecond.length, complete: t.complete });
      expect(Math.abs(s.share - again(role, y, (c) => files.uk.weights[c][y]))).toBeLessThan(0.02);
    }
  });

  it("by 2021 population covers the same councils, with the second figure where the published one is stopped", () => {
    for (const role of ROLES) for (const y of projectedYears(files)) {
      const s = nationalWhiteBritishShare(role, y, "census2021", files)!;
      expect(s.share).toBeCloseTo(again(role, y, (c) => files.published.areas[c].current.total_population), 9);
      expect(s).toMatchObject({ councils: codes.length, complete: true, filled: role === "published" ? codes.filter((c) => raw(files, c, role, y) === null).length : 0 });
    }
  });

  it("gives a row for every projected year, the count stated, and a crossing as two model years", () => {
    for (const w of ["projected", "census2021"] as const) {
      const years = w === "projected" ? totalYears(ENGLAND_AND_WALES, files) : projectedYears(files);
      const rows = nationalShareRows(w, files), words = nationalShareWords(rows, w, { whiteBritish: 74.4, allWhite: 81.7 }, files);
      expect(rows.map((r) => r.year)).toEqual(years);
      expect(words.coverage).toContain(`all ${codes.length} councils`);
      for (const r of rows) expect(words.coverage).toMatch(new RegExp(`(none|\\d+ councils?) in ${r.year}`));
      expect(words.crossing).not.toMatch(/\b(in|around|by) 20\d[^1]/);
      for (const m of words.crossing.matchAll(/between (\d{4}) and (\d{4})/g)) expect(Number(m[2]) - Number(m[1])).toBe(10);
      expect(JSON.stringify(words)).not.toMatch(/[–—]| - |\brange\b/);
    }
  });
});

describe("the further year of the national share", () => {
  const files = fixtures.find(([n]) => n === "further")![1], now = { whiteBritish: 74.4, allWhite: 81.7 };
  const of = (code: string) => nationalShareWords(nationalShareRows("projected", files, code), "projected", now, files, code);

  it("is given for the three totals only, with the approved words, and names the council with neither figure", () => {
    const paper = fs.readFileSync("docs/model/UK_HORIZON_AMENDMENT_2071.md", "utf8").replace(/\s+/g, " ");
    for (const code of SHARE_TOTALS) {
      const rows = nationalShareRows("projected", files, code), w = of(code), neither = files.uk.totals[code].published!.years["2071"]!.neitherFigure!;
      expect(rows.at(-1)!.year).toBe("2071");
      expect(w.further).toMatchObject({ year: "2071", label: "Illustration, fifty years on" });
      expect(paper).toContain(w.further!.words);
      expect(w.coverage).toContain(`One council has neither figure left in 2071, and goes into both totals with the second: ${files.published.areas[neither[0]].areaName}.`);
      const last = rows.at(-1)!;
      expect(w.allWhite).toContain(`in 2071 are ${allWhite(last.published).toFixed(1)} per cent`);
    }
    for (const code of ["K02000001", "K03000001", "S92000003"]) expect(totalYears(code, files)).toEqual(projectedYears(files));
  });

  it("is absent where the file has none", () => {
    const complete = fixtures[0][1];
    expect(nationalShareWords(nationalShareRows("projected", complete), "projected", now, complete).further).toBeNull();
  });
});

describe("the crossing words", () => {
  const files = fixtures[0][1];
  const rows = (published: number[], second: number[]) => published.map((p, i) => ({ year: String(2031 + 10 * i), label: "", published: { share: p }, second: { share: second[i] } })) as any;
  const say = (p: number[], s: number[], area = "England and Wales") => crossingStatement(rows(p, s), 74.4, area, files);

  it("give a decade, and of the figure that has not crossed only where it is", () => {
    const t = say([70, 65, 58, 52, 46], [71, 67, 62, 57, 53]);
    expect(t).toBe("If each group keeps growing at the same rate, White British people become fewer than half of the population of England and Wales between 2061 and 2071. If each group keeps adding the same number of people, they are still more than half in 2071, at 53 per cent. Nobody can yet say which is closer.");
  });
  it("say about half, with no decade, within a point of it", () => {
    const t = say([70, 65, 58, 50.16, 45.14], [71, 67, 62, 57, 52.05], "England");
    expect(t).toContain("White British people are about half of the population of England in 2061.");
    expect(t).not.toContain("between");
  });
  it("say two thirds where both are above it", () => {
    expect(say([90, 85, 80, 74, 68.3], [91, 87, 83, 79, 75.7], "Wales")).toBe("White British people are still more than two thirds of the population of Wales in 2071 on both figures: 68 per cent if each group keeps growing at the same rate, and 76 per cent if each group keeps adding the same number of people.");
  });
});

describe.each(fixtures)("crossings, %s", (_name, files) => {
  it("fall between two years that figure shows, on both figures", () => {
    const years = ["2021", ...projectedYears(files)];
    let published = 0;
    for (const code of Object.keys(files.published.areas)) for (const role of ROLES) {
      const now = (files.published.areas[code].current as any).census_groups.white_british;
      const d = crossingDecadeFor(code, role, files);
      if (d === "already") { expect(now).toBeLessThan(50); continue; }
      const shares = projectedYears(files).map((y) => raw(files, code, role, y));
      const first = shares.findIndex((v) => v === null || v < 50);
      if (first < 0 || shares[first] === null) { expect(d, code).toBeNull(); continue; }
      expect(d, code).toEqual({ from: Number(years[first]), to: Number(years[first + 1]) });
      if (role === "published") published++;
    }
    expect(published).toBeGreaterThan(20);
  });
});

describe("a crossing", () => {
  it("is found in a year after 2061, is never a single year, and stops with the figure", () => {
    const d = firstBelowHalf(74.4, [[2031, 70], [2041, 65], [2051, 58], [2061, 51], [2071, 46]]);
    expect(crossingPhrase(d, 2071)).toBe("first falls below half between 2061 and 2071");
    expect(crossingPhrase(firstBelowHalf(74.4, [[2031, 70], [2041, null], [2051, 40]]), 2051)).toBe("is still half or more in 2051");
    expect(crossingPhrase(firstBelowHalf(40, []), 2061)).toBe("was already below half at the 2021 Census");
  });
});

describe.each(fixtures)("constituencies, %s", (_name, files) => {
  const pcons = Object.values((rawPcon as any).pcons) as any[];
  it("rest only on councils that show 2051, and give nothing under half the seat", () => {
    let none = 0;
    for (const p of pcons) {
      const got = getPconDemographics(p, files);
      if (!got) continue;
      const parts = p.constituentLas.map((l: any) => ({ share: l.postcodeShare, code: ({ E08000038: "E08000016", E08000039: "E08000019" } as any)[l.ladCode] ?? l.ladCode })).filter((l: any) => files.published.areas[l.code] && l.share > 0);
      const held = parts.map((l: any) => ({ ...l, wb: raw(files, l.code, "published", "2051") })).filter((l: any) => l.wb !== null);
      const sum = (xs: any[]) => xs.reduce((t, x) => t + x.share, 0);
      if (held.length === 0 || sum(held) < sum(parts) * LEAST_SEAT_SHARE) {
        expect(got.wbi2051, p.name).toBeNull();
        expect(got.notes.join(" "), p.name).toContain("There is no estimate for 2051");
        none++;
      } else {
        expect(got.wbi2051, p.name).toBeCloseTo(held.reduce((t: number, x: any) => t + x.share * x.wb, 0) / sum(held), 9);
        expect(got.notes.join(" "), p.name).toContain("2051 is labelled illustration.");
        expect(got.notes.some((n) => n.includes("no published figure for 2051")), p.name).toBe(held.length < parts.length);
      }
    }
    expect(none).toBeGreaterThan(0);
    const ashfield = pcons.find((p) => p.name === "Ashfield");
    if (raw(files, ASHFIELD, "published", "2051") === null) expect(getPconDemographics(ashfield, files)!.wbi2051).toBeNull();
  });
});

describe("the reason a figure is stopped", () => {
  const files = fixtures[0][1];
  it("is the approved sentence for the test that stopped it", () => {
    expect(stoppedNotes("2041", undefined, files)).toEqual(["Enfield has no figure for 2041. At the same rate, the Other group would grow faster than it did in any council in England and Wales over twenty years, from a similar starting share."]);
    expect(stoppedReason("E09000003", "published", files)).toMatch(/^At the same rate, (one group would pass a quarter of the population at three times its 2021 share or more|the .+ groups? would (each )?grow faster .+)\.$/);
    expect(stoppedReason(ENFIELD, "second", files)).toBeNull();
    for (const code of Object.keys(files.published.areas)) expect(stoppedReason(code, "published", files) ?? "").not.toMatch(/\d\.\d|combined/);
  });
});

describe("maps on a fixture", () => {
  afterAll(() => { vi.doUnmock("../src/data/live/ethnic-projections.json"); vi.doUnmock("../src/data/live/projections-second.json"); vi.doUnmock("../src/data/live/uk-projections.json"); vi.resetModules(); });
  it.each(fixtures)("%s: every value is the file's, a stopped one is blank with its reason, and no later year appears", { timeout: 120_000 }, async (_name, files) => {
    vi.resetModules();
    vi.doMock("../src/data/live/ethnic-projections.json", () => ({ default: files.published }));
    vi.doMock("../src/data/live/projections-second.json", () => ({ default: files.second }));
    vi.doMock("../src/data/live/uk-projections.json", () => ({ default: files.uk }));
    const { PROJECTED_YEARS } = await import("../src/lib/map/indicators");
    const { RANGE_YEARS } = await import("../src/lib/projection-ranges");
    const { groupProjection, STOPPED_CELL } = await import("../src/lib/map/group-projection");
    const { regionFrame } = await import("../src/lib/map/geo");
    const { ethnicityFrames, timelineAreas } = await import("../src/lib/map/timeline");
    const { gzipSync } = await import("node:zlib");
    // The tested step and the one carried on, which are the years with a range.
    expect(PROJECTED_YEARS).toEqual([...RANGE_YEARS]);

    const frames = ethnicityFrames() as any;
    let stopped = 0;
    for (const [group, { years }] of Object.entries(frames) as [string, any][]) for (const f of years.filter((x: any) => x.kind === "projection")) timelineAreas.forEach((a, i) => {
      const area: any = files.published.areas[a.areaCode], [value, , range] = f.rows[i];
      if (area.withheldYears.includes(f.year)) { stopped++; expect([value, range]).toEqual(["n/a", STOPPED_CELL]); return; }
      expect(value).toBe(`${area.projections[f.year][group].toFixed(1)}%`);
      expect(range).toMatch(/\d/);
    });
    expect(stopped).toBeGreaterThan(0);
    expect(gzipSync(JSON.stringify(frames)).length).toBeLessThan(60 * 1024);

    const london = groupProjection(regionFrame("london")), row = london.rows.find((r) => r.code === ENFIELD)!;
    expect(row.years[1]).toEqual({ year: 2041, value: "n/a", range: STOPPED_CELL });
    expect(row.years[0].value).toMatch(/%$/);
    const notes = london.notes.join(" ");
    expect(notes).toContain("Enfield has no figure for 2041. At the same rate,");
    expect(notes).toContain("2031 is labelled tested step, and 2041 is labelled carried on");
    expect(london.svg).not.toContain("2051");
    expect(london.svg).not.toContain(files.published.areas[ENFIELD].projections["2041"].white_british!.toFixed(1) + "%<");
    const wales = groupProjection(regionFrame("wales"));
    expect(wales.notes.join(" ")).not.toContain("has no figure");
  });
});

describe("the pages", () => {
  const read = (p: string) => fs.readFileSync(p, "utf8");
  const pages = ["index", "national", "compare", "pressure", "your-area", "places/index", "places/regions/[region]"].map((p) => `src/pages/${p}.astro`);
  it("type no list of projected years and no last year", () => {
    for (const p of [...pages, "src/lib/crossing.ts", "src/lib/national-share.ts", "src/lib/map/indicators.ts", "src/lib/map/timeline.ts", "src/lib/map/group-projection.ts"]) {
      const code = read(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      expect(code, p).not.toMatch(/2031, ?2041,? (?:and )?2051|\b2071\b/);
      if (p.startsWith("src/pages")) expect(code, p).not.toContain("to 2061");
    }
  });
  it("read what may be shown and never a stopped year from the file", () => {
    for (const p of pages) expect(read(p), p).not.toMatch(/projections\??\.?\[["'`]?20/);
    expect(read("src/pages/national.astro")).toContain('nationalShareRows("projected")');
    expect(read("src/pages/index.astro")).toContain("nationalShareRows(HOME_SHARE_WEIGHTING)");
  });
  it("use the approved sentences as the built-site gate has them", async () => {
    const { APPROVED } = await import("../scripts/check/uk-projection-rules.mjs");
    expect(NO_TEST_REACHES).toContain(APPROVED[0]);
    expect(APPROVED).toContain(NO_RANGE_FOR_TOTAL);
  });
});
