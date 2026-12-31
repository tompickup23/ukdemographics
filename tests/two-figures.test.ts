import { describe, expect, it } from "vitest";
import { makeFixture, FIXTURES, SCOTTISH } from "./fixtures/uk-projections/make.mjs";
import { yearsShown } from "../src/lib/projection-horizon";
import { projectedYears } from "../src/lib/uk-projections";
import { NO_TEST_SENTENCE, listOf, twoFiguresView, type FigureRanges, type TwoFiguresProps } from "../src/lib/two-figures";
import type { GroupKey, ProjectionFiles, ProjectionYear } from "../src/lib/uk-projection-types";

// What TwoFigures.astro shows for an area, on the invented fixtures of the UK release.

const all = Object.fromEntries((FIXTURES as readonly string[]).map((name) => [name, makeFixture(name) as unknown as ProjectionFiles]));
const props = (files: ProjectionFiles, code: string): TwoFiguresProps => {
  const uk = files.uk.areas[code], ew = files.published.areas[code] as unknown as (TwoFiguresProps["published"] & { ranges?: { years: FigureRanges } }) | undefined;
  return {
    published: uk?.published ?? ew!, second: files.second.areas[code], scheme: uk?.scheme ?? "six", notes: uk?.notes,
    ranges: ew?.ranges?.years, yearsShown: yearsShown(code, files)
  };
};
const view = (name: string, code: string) => twoFiguresView(props(all[name], code), all[name]);
const block = (name: string, code: string, year: string) => view(name, code).blocks.find((b) => b.year === year)!;
const text = (v: ReturnType<typeof view>) => [...v.notes, v.floorNote ?? "", ...Object.values(v.headings), ...v.blocks.flatMap((b) => [b.label, ...b.words, ...b.rows.flatMap((r) => Object.values(r))])].join(" ");

describe("the two figures, side by side", () => {
  it("gives every projected year of the files a block, with the published figure first", () => {
    for (const [name, files] of Object.entries(all)) {
      const v = view(name, "E07000117");
      expect(v.blocks.map((b) => b.year)).toEqual(projectedYears(files));
      expect(v.headings).toEqual({ published: "If each group keeps growing at the same rate", second: "If each group keeps adding the same number of people" });
      for (const b of v.blocks) {
        expect(b.roles).toEqual(["published", "second"]);
        for (const r of b.rows) {
          expect(r.published).toBe(`${files.published.areas.E07000117.projections[b.year][r.group]!.toFixed(1)}%`);
          expect(r.second).toBe(`${files.second.areas.E07000117.projections[b.year][r.group]!.toFixed(1)}%`);
        }
      }
    }
    expect(view("longer", "E07000117").blocks.at(-1)).toMatchObject({ year: "2071", label: "Illustration" });
  });

  it("labels the years and says what each rests on, with the approved words from 2041", () => {
    const [tested, carried, ...rest] = view("complete", "E07000117").blocks;
    expect([tested.label, carried.label, ...rest.map((b) => b.label)]).toEqual(["Tested step", "Carried on", "Illustration", "Illustration"]);
    expect(tested.words).toEqual(["One step of ten years, the length of step that was tested."]);
    for (const b of [carried, ...rest]) expect(b.words).toEqual([NO_TEST_SENTENCE]);
  });

  it("gives a range for the published figure's 2031 and 2041 only, and none in a stopped year", () => {
    const v = view("longer", "E07000117");
    expect(v.blocks.map((b) => b.hasRange)).toEqual([true, true, false, false, false]);
    // Enfield keeps a 2041 range in the file, and its published figure stops there.
    expect(Object.keys(props(all.complete, "E09000010").ranges!)).toContain("2041");
    expect(view("complete", "E09000010").blocks.map((b) => b.hasRange)).toEqual([true, false, false, false]);
    for (const code of Object.keys(all.complete.uk.areas)) expect(view("complete", code).blocks.some((b) => b.hasRange), code).toBe(false);
  });

  it("shows the second alone where the published figure stops, with the reason", () => {
    const enfield = view("complete", "E09000010").blocks;
    expect(enfield.map((b) => b.shown)).toEqual(["both", "second only", "second only", "second only"]);
    expect(enfield[1].words.join(" ")).toBe(
      "No test reaches this year. At the same rate, the Other group would grow faster than it did in any council in England and Wales over twenty years, from a similar starting share. So that figure is not shown. The one that is shown is not a best estimate.");
    expect(enfield[2].words.join(" ")).toBe("No test reaches this year. The figure at the same rate stopped at 2041, for every group, and no later year of it is shown. The one that is shown is not a best estimate.");
    for (const b of enfield.slice(1)) expect(b.rows.every((r) => r.published === "" && r.range === "" && r.second !== "")).toBe(true);
    // Dartford stops at 2061 by the 25 per cent rule.
    expect(block("complete", "E07000107", "2061").words.join(" ")).toContain("At the same rate, one group would pass a quarter of the population at three times its 2021 share or more. So that figure is not shown.");
  });

  it("shows neither where both stop, and gives each reason", () => {
    const b = block("incomplete", SCOTTISH.stopped, "2041");
    expect(b).toMatchObject({ shown: "withheld", roles: [], rows: [] });
    expect(b.words.join(" ")).toMatch(/At the same rate, the Mixed group .* Adding the same number of people, the Mixed group .* So neither figure is shown for this year\.$/);
    expect(b.words.join(" ")).not.toContain("best estimate");
  });

  it("takes its rows from the shares: a folded line and Northern Ireland's five groups need nothing", () => {
    const labels = (name: string, code: string) => block(name, code, "2031").rows.map((r) => r.label);
    expect(labels("folded", SCOTTISH.both)).toEqual(["White British", "White Other", "Asian", "Black", "All other groups"]);
    expect(labels("complete", "N92000002")).toEqual(["White", "Asian", "Black", "Mixed", "Other"]);
    const uk = all.folded.uk.totals.K02000001;
    const shares = (role: "published" | "second") => ({ projections: Object.fromEntries(Object.entries(uk[role]!.years).map(([y, t]) => [y, t!.groups])) as Record<ProjectionYear, Partial<Record<GroupKey, number>>> });
    const both = Object.fromEntries(projectedYears(all.folded).map((y) => [y, "both"])) as TwoFiguresProps["yearsShown"];
    const v = twoFiguresView({ published: shares("published"), second: shares("second"), scheme: "five", yearsShown: both }, all.folded);
    expect(v.blocks[0].rows.map((r) => r.label)).toEqual(["White", "Asian", "Black", "All other groups"]);
    expect(() => twoFiguresView({ published: shares("published"), second: shares("second"), scheme: "six", yearsShown: both }, all.folded)).toThrow(/not a group of the six/);
  });

  it("prints a note only where one of its groups has a figure", () => {
    expect(view("complete", SCOTTISH.both).notes).toHaveLength(1);
    const p = props(all.folded, SCOTTISH.both);
    expect(twoFiguresView({ ...p, notes: [{ groups: ["mixed"], text: "a note" }] }, all.folded).notes).toEqual([]);
  });

  it("never names the gap, and uses no dash", () => {
    for (const code of ["E07000117", "E09000010", "E07000107", "W06000015", SCOTTISH.secondOnly]) {
      const said = text(view("complete", code)).replaceAll(NO_TEST_SENTENCE, "").replaceAll("The one that is shown is not a best estimate.", "");
      expect(said).not.toMatch(/[–—]| - /);
      expect(said).not.toMatch(/\b(?:gap|between|highest|lowest|upper|likely|cautious|estimate)\b/i);
    }
  });

  it("joins a list as the site writes one", () => {
    expect([[2031], [2031, 2041], [2031, 2041, 2051]].map(listOf)).toEqual(["2031", "2031 and 2041", "2031, 2041 and 2051"]);
  });
});
