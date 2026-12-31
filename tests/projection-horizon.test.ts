/**
 * The one place that decides what a projected year shows (docs/model/UK_RELEASE_CONTRACT.md,
 * section 3), on every fixture, on the live files and with the switch off.
 */
import { describe, expect, it } from "vitest";
import { FIXTURES, SCOTTISH, makeFixture, stops } from "./fixtures/uk-projections/make.mjs";
import { forecastFails, LIMITS, TODAY } from "../scripts/model/lib/horizon-design.mjs";
import { figureFor, stoppedBecause, totalFor, yearsShown } from "../src/lib/projection-horizon";
import { PROJECTION_YEARS, RUNAWAY_CEILING_PCT, RUNAWAY_MULTIPLE, withheldYearsFor } from "../src/lib/projection-plausibility";
import type { ProjectionFiles, ProjectionYear } from "../src/lib/uk-projection-types";
import { LIVE_FILES, UK_YEARS, ukReleaseOn } from "../src/lib/uk-projections";

const NI = "N92000002", UK = "K02000001", ENFIELD = "E09000010", PENDLE = "E07000122", DISTRICT = "N09000003";
const all = (shown: string) => Object.fromEntries(UK_YEARS.map((y) => [y, shown]));
const secondFrom2041 = { ...all("second only"), "2031": "both" };
const sets: [string, ProjectionFiles][] = [...FIXTURES.map((n): [string, ProjectionFiles] => [n, makeFixture(n) as unknown as ProjectionFiles]), ...(ukReleaseOn() ? [["live", LIVE_FILES] as [string, ProjectionFiles]] : [])];

describe.each(sets)("%s: every area, year and figure", (_, files) => {
  const codes = Object.keys(files.second.areas);
  const record = (code: string, role: "published" | "second") => (role === "second" ? files.second.areas[code] : files.uk.areas[code]?.published ?? files.published.areas[code]);

  it("figureFor is null exactly where withheldYears stops the year, and the file's shares elsewhere", () => {
    for (const code of codes) for (const role of ["published", "second"] as const) for (const y of UK_YEARS) {
      const r = record(code, role);
      expect(figureFor(code, role, y, files), `${code} ${role} ${y}`).toEqual(r.withheldYears!.includes(Number(y)) ? null : r.projections[y]);
    }
  });

  it("yearsShown says which of the two figureFor gives", () => {
    const words = { "true,true": "both", "true,false": "published only", "false,true": "second only", "false,false": "withheld" } as Record<string, string>;
    for (const code of codes) {
      const shown = yearsShown(code, files);
      for (const y of UK_YEARS) expect(shown[y], `${code} ${y}`).toBe(words[String([figureFor(code, "published", y, files) !== null, figureFor(code, "second", y, files) !== null])]);
    }
  });

  it("every stop and reason is what the two tests give on the groups the files hold", () => {
    for (const code of codes) for (const role of ["published", "second"] as const) {
      const r = record(code, role), base = files.uk.areas[code]?.base2021 ?? files.published.areas[code].current;
      const again = stops(base.groups, base.groups_absolute, r.projections), none = files.uk.areas[code]?.noFigure ?? [];
      // A folded group's shares are not in the files, so its reasons cannot be worked out here.
      const held = (r.withheldBecause?.reasons ?? []).filter((x) => !none.includes(x.group));
      expect(held, `${code} ${role}`).toEqual(again.withheldBecause?.reasons ?? []);
      if (!none.length) expect({ withheldYears: r.withheldYears, withheldBecause: r.withheldBecause }, `${code} ${role}`).toEqual({ withheldBecause: undefined, ...again });
      expect(stoppedBecause(code, role, files)).toEqual(r.withheldBecause ?? null);
    }
  });

  it("totalFor gives the total, and nothing for an area or for Northern Ireland among the totals", () => {
    for (const [code, t] of Object.entries(files.uk.totals)) for (const role of ["published", "second"] as const) for (const y of UK_YEARS)
      expect(totalFor(code, role, y, files)).toBe(t[role]?.years[y] ?? null);
    expect(totalFor(NI, "published", "2031", files)).toBeNull();
    expect(totalFor(PENDLE, "published", "2031", files)).toBeNull();
  });

  it("gives a Northern Irish district nothing", () => {
    expect(yearsShown(DISTRICT, files)).toEqual(all("withheld"));
    expect(figureFor(DISTRICT, "second", "2031", files)).toBeNull();
    expect(stoppedBecause(DISTRICT, "published", files)).toBeNull();
  });
});

describe("the parts the fixtures give out", () => {
  const at = Object.fromEntries(sets) as Record<string, ProjectionFiles>;
  it("both, the second only from 2041, and a floor line", () => {
    for (const name of FIXTURES) {
      expect(yearsShown(SCOTTISH.both, at[name])).toEqual(all("both"));
      expect(yearsShown(SCOTTISH.secondOnly, at[name])).toEqual(secondFrom2041);
      expect(yearsShown(NI, at[name])).toEqual(secondFrom2041);
      expect(figureFor(SCOTTISH.floorLine, "published", "2061", at[name])).toHaveProperty("all_other");
    }
  });
  it("one council on neither figure, only in incomplete, which leaves the UK incomplete", () => {
    expect(yearsShown(SCOTTISH.stopped, at.incomplete)).toEqual({ ...all("withheld"), "2031": "both" });
    expect(yearsShown(SCOTTISH.stopped, at.complete)).toEqual(all("both"));
    expect(totalFor(UK, "second", "2041", at.incomplete)!.complete).toBe(false);
    expect(totalFor(UK, "published", "2061", at.complete)!.complete).toBe(true);
    expect(totalFor(UK, "published", "2041", at.complete)!.filledFromSecond).toContain(NI);
  });
  it("no Mixed or Other of their own in folded, for a council, Scotland or the UK", () => {
    for (const shares of [figureFor(SCOTTISH.both, "published", "2031", at.folded)!, totalFor("S92000003", "second", "2031", at.folded)!.groups, totalFor(UK, "published", "2031", at.folded)!.groups]) {
      expect(shares).toHaveProperty("all_other");
      expect(shares).not.toHaveProperty("mixed");
      expect(shares).not.toHaveProperty("other");
    }
    expect(stoppedBecause(SCOTTISH.secondOnly, "published", at.folded)!.groups).toEqual(["mixed"]);
  });
});

describe("with the switch off", () => {
  const files = { ...LIVE_FILES, uk: { ...LIVE_FILES.uk, status: "awaiting" } } as ProjectionFiles;
  it("answers for the 318 by today's rule, with no second figure and no other area", () => {
    for (const [code, a] of Object.entries(files.published.areas)) {
      const withheld = withheldYearsFor(a).years, shown = yearsShown(code, files);
      for (const y of UK_YEARS) expect(shown[y], `${code} ${y}`).toBe(withheld.includes(Number(y)) ? "withheld" : "published only");
    }
    for (const code of [SCOTTISH.both, NI, DISTRICT]) expect(yearsShown(code, files)).toEqual(all("withheld"));
    expect(totalFor(UK, "published", "2031", files)).toBeNull();
  });
  it("reads the rule and not the flag, so a fixture's flag has no effect", () => {
    const f = makeFixture("complete") as unknown as ProjectionFiles;
    const off = { ...f, uk: { ...f.uk, status: "awaiting" } } as ProjectionFiles;
    expect(figureFor(ENFIELD, "published", "2041", f)).toBeNull();
    expect(figureFor(ENFIELD, "published", "2041", off)).toEqual(f.published.areas[ENFIELD].projections["2041"]);
    expect(figureFor(ENFIELD, "second", "2041", off)).toBeNull();
  });
});

describe("the limits", () => {
  it("are the ones the site's rule has, and a forecast on its limit is not over it", () => {
    expect(TODAY).toEqual({ ceilingPct: RUNAWAY_CEILING_PCT, multiple: RUNAWAY_MULTIPLE });
    const flat = { white_other: 3, asian: 3, black: 3, mixed: 2, other: 1 };
    const forecast = (mixed: number) => Object.fromEntries([2021, ...PROJECTION_YEARS].map((y) => [y, { ...flat, mixed: y >= 2041 ? mixed : 2 }]));
    const persons = Object.fromEntries(Object.keys(flat).map((g) => [g, 5000]));
    expect(LIMITS.mixed[3]).toBe(2.48);
    expect(forecastFails(forecast(4.96), persons).from).toBeNull();
    expect(forecastFails(forecast(4.97), persons).from).toBe(2041);
  });
});

