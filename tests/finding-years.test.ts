import { describe, expect, it } from "vitest";
import { findingYearNote } from "../src/lib/finding-years";
import { LIVE_FILES } from "../src/lib/uk-projections";
import type { ProjectionFiles } from "../src/lib/uk-projection-types";

const on: ProjectionFiles = { ...LIVE_FILES, uk: { ...LIVE_FILES.uk, status: "published" } };
const note = (heads: string[], body = "") => findingYearNote(heads, body, on);

describe("the year labels beside findings", () => {
  it("names each year after 2031 that the words give, with its label", () => {
    const both = note(["43% in 2021, 20% by 2041 and 16% by 2051"])!;
    expect(both).toContain("2041 is labelled carried on");
    expect(both).toContain("2051 is labelled illustration");
    expect(both).toContain("No test reaches these years.");
    expect(note([], "Projected 51% by 2061.")).toContain("No test reaches this year.");
  });
  it("is silent with no later year, and on a year in the body with no percentage beside it", () => {
    expect(note(["33% by 2031"], "The Act lasts until 2041.")).toBeNull();
  });
  it("is silent while the release is off", () => {
    expect(findingYearNote(["16% by 2051"], "", { ...on, uk: { ...on.uk, status: "draft" } } as unknown as ProjectionFiles)).toBeNull();
  });
  it("holds no dash or word that makes the two figures a range", () => {
    expect(note(["20% by 2041, 16% by 2051, 12% by 2061"])).not.toMatch(/[–—]| - |\b(?:range|highest|lowest|upper|lower|limit|likely)\b/);
  });
});
