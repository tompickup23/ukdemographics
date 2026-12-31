import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";

import { FIXTURES, makeFixture } from "./fixtures/uk-projections/make.mjs";
import { canReport, comparisonPhrase, coverageOf, declaredDatasets } from "../src/lib/areas/dataset-coverage";
import {
  ENGLAND,
  ENGLAND_AND_WALES,
  GREAT_BRITAIN,
  NORTHERN_IRELAND,
  SCOTLAND,
  UNITED_KINGDOM,
  getCouncil,
  siteMembersOf
} from "../src/lib/areas/registry";

const LIVE = "src/data/live";
const files = fs.readdirSync(LIVE).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")).sort();
// Smallest first: a file is declared at the smallest extent that holds its councils.
const EXTENTS = [ENGLAND, ENGLAND_AND_WALES, GREAT_BRITAIN, UNITED_KINGDOM];
const COUNCIL_CODE = /"((?:E0[6789]|W06|S12|N09)\d{6})"/g;

/** The council codes a file carries, as this site's codes, split into current and earlier. */
function councilCodes(name: string): { current: Set<string>; earlier: number } {
  const text = fs.readFileSync(`${LIVE}/${name}.json`, "utf8");
  const current = new Set<string>();
  const earlier = new Set<string>();
  for (const [, code] of text.matchAll(COUNCIL_CODE)) {
    const council = getCouncil(code);
    if (council) current.add(council.siteCode ?? council.code);
    else earlier.add(code);
  }
  return { current, earlier: earlier.size };
}

describe("dataset coverage: declarations", () => {
  it("declares every file in src/data/live, and nothing else", () => {
    expect(declaredDatasets().sort()).toEqual(files);
  });

  it.each(files)("%s is declared as the file itself reads", (name) => {
    const cover = coverageOf(name);
    const { current, earlier } = councilCodes(name);
    if (cover.level === "none") {
      expect(current.size, "a file declared as not keyed by area carries council codes").toBe(0);
      expect(cover.extent).toBeNull();
      return;
    }
    if (cover.level === "council-and-nation") {
      // The UK release. Awaiting, the file holds nothing; published, the councils declared.
      const { status, areas } = JSON.parse(fs.readFileSync(`${LIVE}/${name}.json`, "utf8"));
      expect(cover.extent).toBe(UNITED_KINGDOM);
      if (status === "awaiting") expect(current.size).toBe(0);
      else expect(Object.keys(areas).sort()).toEqual([...cover.completeWithin!.flatMap((c) => siteMembersOf(c)), ...cover.oneArea!].sort());
      return;
    }
    if (cover.level === "constituency") {
      // Constituency files cover Great Britain, except a release that covers England
      // and Wales only, which may carry no Scottish seat (S14 code), and Northern
      // Ireland's own file, which carries only its seats (N05) and districts.
      if (cover.extent === NORTHERN_IRELAND) {
        const text = fs.readFileSync(`${LIVE}/${name}.json`, "utf8");
        expect(text).not.toMatch(/"[EWS]\d{8}"/);
        const ni = new Set(siteMembersOf(NORTHERN_IRELAND));
        for (const code of current) expect(ni.has(code), code).toBe(true);
        return;
      }
      expect([GREAT_BRITAIN, ENGLAND_AND_WALES]).toContain(cover.extent);
      if (cover.extent === ENGLAND_AND_WALES) {
        expect(fs.readFileSync(`${LIVE}/${name}.json`, "utf8")).not.toMatch(/"S14\d{6}"/);
      }
      const allowed = new Set(siteMembersOf(GREAT_BRITAIN));
      for (const code of current) expect(allowed.has(code), code).toBe(true);
      return;
    }
    const smallest = EXTENTS.find((extent) => {
      const members = new Set(siteMembersOf(extent));
      return [...current].every((c) => members.has(c));
    });
    expect(cover.extent, "extent").toBe(smallest);
    expect(cover.count, "count of councils").toBe(current.size);
    const complete = current.size === siteMembersOf(smallest!).length;
    expect(cover.councils).toBe(complete ? "all" : "partial");
    expect(cover.earlierCodes ?? 0, "records on earlier council codes").toBe(earlier);
    if (!complete) expect(cover.note, "a partial file says why").toBeTruthy();
    if (cover.completeWithin) {
      const within = new Set(cover.completeWithin.flatMap((c) => siteMembersOf(c)));
      expect([...current].sort(), "completeWithin names exactly the councils held").toEqual([...within].sort());
    }
  });
});

describe("dataset coverage: what may be reported", () => {
  it("allows an England and Wales file for areas inside England and Wales", () => {
    expect(canReport("population-estimates", "E10000017")).toEqual({ ok: true });
    expect(canReport("population-estimates", ENGLAND_AND_WALES)).toEqual({ ok: true });
    expect(canReport("population-estimates", "E07000117")).toEqual({ ok: true });
  });

  it("refuses a United Kingdom or Scottish figure from an England and Wales file", () => {
    for (const area of [UNITED_KINGDOM, GREAT_BRITAIN, SCOTLAND, "S12000036"]) {
      const result = canReport("population-estimates", area);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toMatch(/covers England and Wales only/);
    }
  });

  it("refuses a Welsh or England and Wales figure from an England file", () => {
    expect(canReport("council-tax-spd", ENGLAND).ok).toBe(true);
    expect(canReport("council-tax-spd", ENGLAND_AND_WALES).ok).toBe(false);
    expect(canReport("council-tax-spd", "W06000015").ok).toBe(false);
  });

  it("allows a United Kingdom file anywhere", () => {
    expect(canReport("income-taxpayers-la", UNITED_KINGDOM).ok).toBe(true);
    expect(canReport("income-taxpayers-la", SCOTLAND).ok).toBe(true);
  });

  it("refuses to add up a service file or a file keyed by no area", () => {
    const service = canReport("asc-dashboard", ENGLAND);
    expect(service.ok).toBe(false);
    if (!service.ok) expect(service.reason).toMatch(/keyed by upper-tier/);
    expect(canReport("ons-ltim", ENGLAND).ok).toBe(false);
  });

  it("throws for a file or an area it does not know", () => {
    expect(() => canReport("no-such-file", ENGLAND)).toThrow(/not declared/);
    expect(() => canReport("population-estimates", "E99999999")).toThrow(/neither a council/);
  });

  it("words a comparison by what the file covers, never as national", () => {
    expect(comparisonPhrase("nino-dashboard")).toBe("councils in England");
    expect(comparisonPhrase("asc-dashboard")).toBe("upper-tier councils in England");
    expect(comparisonPhrase("crime-dashboard")).toBe("councils in England and Wales");
    expect(comparisonPhrase("nino-historical")).toBe("councils in the United Kingdom");
    expect(() => comparisonPhrase("ons-ltim")).toThrow();
  });
});

describe("dataset coverage: the UK release", () => {
  const second = coverageOf("projections-second"), uk = coverageOf("uk-projections");

  it("is declared as each fixture holds it", () => {
    for (const name of FIXTURES) {
      const files = makeFixture(name);
      for (const [cover, file] of [[second, files.second], [uk, files.uk]] as const) {
        const councils = Object.keys(file.areas).filter((c) => !cover.oneArea!.includes(c));
        expect(councils.sort()).toEqual(cover.completeWithin!.flatMap((c) => siteMembersOf(c)).sort());
        expect(councils).toHaveLength(cover.count!);
      }
      expect(Object.keys(files.uk.totals).sort()).toEqual([...uk.totals!, ...uk.oneArea!].sort());
    }
  });

  it("answers for no area while the files are awaiting", () => {
    if (JSON.parse(fs.readFileSync(`${LIVE}/uk-projections.json`, "utf8")).status !== "awaiting") return;
    for (const area of ["S12000036", NORTHERN_IRELAND, UNITED_KINGDOM]) expect(canReport("uk-projections", area)).toEqual({ ok: false, reason: "uk-projections is awaiting its release and holds no figure" });
  });

  it("once on, answers for what each file holds and refuses a Northern Irish district", async () => {
    vi.resetModules();
    vi.doMock("../src/lib/uk-projections", () => ({ ukReleaseOn: () => true }));
    try {
      const { canReport: on } = await import("../src/lib/areas/dataset-coverage");
      for (const area of ["S12000036", SCOTLAND, NORTHERN_IRELAND, GREAT_BRITAIN, UNITED_KINGDOM, ENGLAND_AND_WALES]) expect(on("uk-projections", area), area).toEqual({ ok: true });
      for (const area of ["S12000036", "E07000117", "W06000015", NORTHERN_IRELAND]) expect(on("projections-second", area), area).toEqual({ ok: true });
      for (const file of ["uk-projections", "projections-second"]) {
        const district = on(file, "N09000003");
        expect(district.ok).toBe(false);
        if (!district.ok) expect(district.reason).toMatch(/holds Northern Ireland as one area/);
      }
      expect(on("uk-projections", "E07000117").ok).toBe(false);
      for (const area of ["E12000002", UNITED_KINGDOM]) {
        const total = on("projections-second", area);
        expect(total.ok).toBe(false);
        if (!total.ok) expect(total.reason).toMatch(/never added up/);
      }
      expect(() => on("uk-projections", "E99999999")).toThrow(/neither a council/);
      expect(on("population-estimates", ENGLAND)).toEqual({ ok: true });
    } finally {
      vi.doUnmock("../src/lib/uk-projections");
      vi.resetModules();
    }
  });
});
