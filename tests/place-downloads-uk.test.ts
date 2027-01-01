import { describe, expect, it, vi } from "vitest";
import { SCOTTISH, makeFixture } from "./fixtures/uk-projections/make.mjs";

// The projected rows of the place CSVs with the UK release on, read back against the files.
// The invented fixture with the extra year stands in for the three live files.
const { files } = vi.hoisted(() => ({ files: {} as Record<string, any> }));
vi.mock("../src/data/live/ethnic-projections.json", async () => { Object.assign(files, makeFixture("longer")); return { default: files.published }; });
vi.mock("../src/data/live/projections-second.json", async () => { const f = Object.keys(files).length ? files : Object.assign(files, makeFixture("longer")); return { default: f.second }; });
vi.mock("../src/data/live/uk-projections.json", async () => { const f = Object.keys(files).length ? files : Object.assign(files, makeFixture("longer")); return { default: f.uk }; });

const { COLUMNS, PROJECTED_MEASURES, SOURCES, placeCodes, placeRows, projectedRows, toCsv } = await import("../src/lib/place-downloads");
const { projectionSourceRows } = await import("../src/lib/nation-projections");
const { ukCouncilCsvRows } = await import("../src/lib/uk-councils");
const { GET: placeCsv } = await import("../src/pages/data/places/[slug].csv");
const { GROUP_LABELS, rangeWords } = await import("../src/lib/two-figures");
const { placeRange } = await import("../src/lib/projection-ranges");
const { UK_COUNCIL_CODES } = await import("../src/lib/age-pyramid");

const YEARS = ["2031", "2041", "2051", "2061", "2071"];
type Row = Record<string, string | number | undefined>;
/** Every share the file lets a figure show, as measure|period|group -> value. */
const expected = (code: string) => {
  const out: Record<string, number> = {};
  const published = files.published.areas[code] ?? files.uk.areas[code]?.published;
  for (const [role, f] of [["published", published], ["second", files.second.areas[code]]] as const)
    for (const y of YEARS) if (!f.withheldYears.includes(Number(y))) for (const [g, v] of Object.entries(f.projections[y])) out[`${PROJECTED_MEASURES[role]}|${y} projection|${GROUP_LABELS[g as keyof typeof GROUP_LABELS]}`] = v as number;
  return out;
};
const read = (rows: Row[]) => Object.fromEntries(rows.filter((r) => String(r.measure).startsWith("projected_")).map((r) => [`${r.measure}|${r.period}|${r.category}`, r.value]));

describe("the place CSVs with two figures", () => {
  it("read back equal to the files in every council, with no row for a stopped figure", () => {
    expect(placeCodes()).toHaveLength(318);
    for (const code of placeCodes()) expect(read(placeRows(code)), code).toEqual(expected(code));
  });

  it("give a range to the published figure's 2031 and 2041 only, and none to Enfield's stopped 2041", () => {
    for (const code of placeCodes()) for (const r of projectedRows(code, "x") as Row[]) {
      const year = String(r.period).slice(0, 4), held = files.published.areas[code].ranges.years[year];
      if (r.measure === PROJECTED_MEASURES.published && held) {
        const g = Object.keys(GROUP_LABELS).find((k) => GROUP_LABELS[k as keyof typeof GROUP_LABELS] === r.category)!;
        expect([r.low, r.high]).toEqual([held[g].low, held[g].high]);
        expect(r.source_locator).toMatch(code.startsWith("E09") ? /^stratum=london;level=none/ : year === "2031" ? /^stratum=rest;level=80/ : /^stratum=rest;level=none/);
      } else {
        expect([r.low, r.high]).toEqual([undefined, undefined]);
        expect(r.source_locator).toMatch(/^stratum=(?:rest|london);level=none;range=none$/);
      }
    }
    const enfield = projectedRows("E09000010", "Enfield") as Row[];
    expect([...new Set(enfield.filter((r) => r.low !== undefined).map((r) => r.period))]).toEqual(["2031 projection"]);
    expect([...new Set(enfield.filter((r) => r.measure === PROJECTED_MEASURES.published).map((r) => r.period))]).toEqual(["2031 projection"]);
  });

  it("give Scotland's councils both figures with no range, and Northern Ireland's districts none", () => {
    for (const code of UK_COUNCIL_CODES) {
      const rows = (ukCouncilCsvRows(code) as unknown as Row[]).filter((r) => String(r.measure).startsWith("projected_"));
      expect(projectedRows(code, "x")).toEqual([]);
      if (code.startsWith("N")) { expect(rows).toEqual([]); continue; }
      expect(read(rows), code).toEqual(expected(code));
      for (const r of rows) {
        expect(r.source_locator).toContain("range=none;level=none"); expect(r.low).toBeUndefined();
        expect(/not tested in Scotland/i.test(String(r.source_locator)), `${code} ${r.category}`).toBe(["Mixed", "Other"].includes(String(r.category)) || (r.category === "All other groups" && files.uk.areas[code].noFigure.some((g: string) => ["mixed", "other"].includes(g))));
      }
    }
    expect((ukCouncilCsvRows(SCOTTISH.floorLine) as unknown as Row[]).some((r) => r.category === "All other groups")).toBe(true);
  });

  it("give every projected figure once in the file a reader downloads", async () => {
    for (const code of UK_COUNCIL_CODES) {
      const text = await (await placeCsv({ props: { code } } as any) as Response).text();
      const keys = text.split("\n").filter((l) => l.includes(",projected_")).map((l) => l.split(",").slice(0, 5).join(","));
      expect(new Set(keys).size, code).toBe(keys.length);
      expect(keys.length, code).toBe(code.startsWith("N") ? 0 : Object.keys(expected(code)).length);
    }
  });

  it("name a source that sources.csv holds, with no dash and a cell for every column", () => {
    const ids = new Set([...SOURCES, ...projectionSourceRows()].map((s) => s.id).concat("ukd-projection-ranges"));
    expect(projectionSourceRows().map((s) => s.id)).toEqual(["ukd-projection-second", "ukd-uk-projections", "ons-npp-2024"]);
    for (const code of ["E07000117", "E09000010", "W06000015", SCOTTISH.both]) for (const r of (code.startsWith("S") ? ukCouncilCsvRows(code) : projectedRows(code, "x")) as unknown as Row[]) if (String(r.measure).startsWith("projected_")) expect(ids.has(String(r.source_id))).toBe(true);
    const text = toCsv(COLUMNS, projectedRows("E07000117", "Burnley")) + projectionSourceRows().map((s) => Object.values(s).join(" ")).join("\n");
    expect(text).not.toMatch(/[–—]| - /);
    for (const s of projectionSourceRows()) expect(s.url).toMatch(/^https:\/\//);
  });
});

describe("the words beside a range", () => {
  it("lose 2041 where the published figure stops there, and nothing elsewhere", () => {
    const enfield = placeRange("E09000010", 2031)!, burnley = placeRange("E07000117", 2061)!;
    expect(rangeWords(enfield)).not.toContain("2041");
    expect(rangeWords(enfield)).toContain("No range is drawn after 2031, because the figure it goes with is not shown after that year.");
    expect(rangeWords(burnley)).toBe(`${burnley.wording.sentence} ${burnley.horizonRule}`);
    expect(() => rangeWords({ ...enfield, wording: { sentence: "Other words on 2041." } })).toThrow(/wording has changed/);
  });
});
