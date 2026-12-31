import { describe, expect, it } from "vitest";
import { rollUp } from "../scripts/model/lib/group-schemes.mjs";
import { LayoutNotRecognised, parseAge, readScotlandTable, scotlandSchemes, TABLES } from "../scripts/model/lib/scotland-census.mjs";
import { councilMatcher, scottishCouncils } from "../scripts/model/lib/scotland-councils.mjs";
import { councilProjectionsFile } from "../scripts/model/lib/scotland-council-projections-file.mjs";
import { estimates2001File, parsePhsEstimates } from "../scripts/model/lib/scotland-estimates.mjs";
import { parsePhsProjections } from "../scripts/model/lib/scotland-projections.mjs";
import { robotsVerdict } from "../scripts/lib/robots.mjs";

/**
 * Scotland's model inputs. The real files are not in CI, so every fixture here is synthetic,
 * in the layout of the real downloads: the figures mean nothing and only the checks are
 * tested. tests/scotland-base.test.mjs re-reads the held files where they are there.
 */
const councils = scottishCouncils();
const names = [...councils.values()];

type Opts = {
  labels?: string[];
  bands?: string[];
  sexes?: string[];
  areas?: string[];
  edit?: (rows: string[][]) => string[][];
};

/** A long table of ones, with All people totals for ethnic group and sex. */
function fixture(tableId: keyof typeof TABLES, opts: Opts = {}) {
  const categories = TABLES[tableId].categories;
  const labels = opts.labels ?? (categories ? categories.map((c: unknown[]) => c[1] as string) : []);
  const bands = opts.bands ?? ["0 - 4", "5 - 84", "85 and over"];
  const sexes = opts.sexes ?? ["Male", "Female"];
  let rows: string[][] = [];
  for (const area of opts.areas ?? names) {
    for (const sex of ["All people", ...sexes]) {
      for (const band of bands) {
        const people = sex === "All people" ? sexes.length : 1;
        if (!categories) rows.push([area, sex, band, String(people)]);
        else {
          rows.push([area, sex, band, "All people", String(people * labels.length)]);
          for (const label of labels) rows.push([area, sex, band, label, String(people)]);
        }
      }
    }
  }
  if (opts.edit) rows = opts.edit(rows);
  const header = ["Counting", "Council Area", "Sex", "Age", ...(categories ? ["Ethnic group"] : []), "Count"];
  const csv = (r: string[]) => r.map((c, i) => (i === r.length - 1 && /^\d+$/.test(c) ? c : `"${c}"`)).join(",");
  return [
    "SuperWEB2(tm)", "", `"Synthetic Table ${TABLES[tableId].table} - ${TABLES[tableId].title}"`, "", "Filters:", '"Summation Options","Person"', "",
    `${csv(header)},`, ...rows.map((r) => csv(["Person", ...r])), "", "", '"INFO","Synthetic note"', "", "Synthetic footnote", "",
  ].join("\r\n");
}

describe("Scottish council names", () => {
  const match = councilMatcher(councils);
  it("matches codes and printed names, and nothing else", () => {
    expect(match("S12000049")).toBe("S12000049");
    expect(match("Glasgow City")).toBe("S12000049");
    expect(match("Edinburgh, City of")).toBe("S12000036");
    expect(match("Eilean Siar")).toBe("S12000013");
    expect(match("Perth & Kinross")).toBe("S12000048");
    expect(match("Strathclyde")).toBeNull();
    expect(match("S12000046")).toBeNull();
  });
});

describe("census table readers", () => {
  it.each(["uv201a", "dc2101sc", "s235", "s201"] as const)("%s reads a complete table and checks its totals", (id) => {
    const out = readScotlandTable(id, fixture(id));
    expect(out.councils.size).toBe(32);
    expect(out.ageBands.map((b) => b.key)).toEqual(["0-4", "5-84", "85-"]);
    expect(out.ethnicCodes.length).toBe(TABLES[id].categories!.length);
    expect(out.checks.totalRowsFor).toEqual(["sex", "ethnic"]);
    expect(out.checks).toMatchObject({ largestStep: 0, largestFinest: 0 });
    expect(out.constant).toEqual({ Counting: "Person" });
    expect(out.notes).toEqual(["INFO: Synthetic note", "Synthetic footnote"]);
    expect(out.printedNames.size).toBe(32);
  });

  it("maps every category of each census to one UK group in the Scotland scheme", () => {
    for (const [id, n] of [["uv201a", 21], ["dc2101sc", 19], ["s235", 14]] as const) {
      const schemes = scotlandSchemes(id);
      const counts = Object.fromEntries(TABLES[id].categories!.map((c: unknown[]) => [c[0], 1]));
      const uk = rollUp("scotland", counts, "uk", schemes);
      expect(Object.values(uk).reduce((t: number, v) => t + (v as number), 0)).toBe(n);
      expect(Object.keys(uk).sort()).toEqual(["asian", "black", "mixed", "other", "white"]);
    }
  });

  it("has no scheme for S201, whose Other runs across three broad groups", () => {
    expect(() => scotlandSchemes("s201")).toThrow(/no ethnic group scheme/);
  });

  it("treats a section total as a total and never as a group", () => {
    const withSections = (n: number) => fixture("uv201a", {
      edit: (rows) => rows.flatMap((r) => (r[3] === "African: African, African Scottish or African British" ? [[...r.slice(0, 3), "African: Total", String(Number(r[4]) * n)], r] : [r])),
    });
    const out = readScotlandTable("uv201a", withSections(2));
    expect(out.ethnicCodes).toHaveLength(21);
    expect(out.checks.steps.section.checked).toBe(32 * 3 * 3);
    expect(() => readScotlandTable("uv201a", withSections(3))).toThrow(/African: Total says 6, its parts by section add to 4/);
  });

  it("refuses a file that says it is another table", () => {
    expect(() => readScotlandTable("s235", fixture("s201"))).toThrow(/says it is table S201, not S235/);
  });

  it("refuses figures after the end of the table, and two names for one council", () => {
    const text = fixture("dc1117sc");
    expect(() => readScotlandTable("dc1117sc", `${text}\r\n"Person","Fife","Male","0 - 4",1`)).toThrow(/more than one shape/);
    const twice = fixture("dc1117sc", { edit: (rows) => rows.map((r) => (r[0] === "Na h-Eileanan Siar" && r[1] === "Male" ? ["Eilean Siar", ...r.slice(1)] : r)) });
    expect(() => readScotlandTable("dc1117sc", twice)).toThrow(/"Na h-Eileanan Siar" and "Eilean Siar" are both/);
  });

  it("reads an age by sex table with single years", () => {
    const bands = [...Array.from({ length: 90 }, (_, a) => String(a)), "90 and over"];
    const out = readScotlandTable("uv102a", fixture("uv102a", { bands }));
    expect(out.singleYears).toBe(true);
    expect(out.ageBands.length).toBe(91);
  });

  it("refuses an unknown label and names it", () => {
    const text = fixture("uv201a", { edit: (rows) => rows.map((r) => (r[3] === "White: Roma" ? [...r.slice(0, 3), "Martian", r[4]] : r)) });
    expect(() => readScotlandTable("uv201a", text)).toThrow(/unknown labels.*"Martian"/);
  });

  it("will not take a bare Other from a 2011 table", () => {
    const text = fixture("dc2101sc", { edit: (rows) => rows.map((r) => (r[3] === "African: Other African" ? [...r.slice(0, 3), "Other", r[4]] : r)) });
    expect(() => readScotlandTable("dc2101sc", text)).toThrow(/unknown labels.*"Other"/);
  });

  it("refuses a missing council", () => {
    const text = fixture("uv201a", { areas: names.slice(1) });
    expect(() => readScotlandTable("uv201a", text)).toThrow(new RegExp(`councils absent: ${names[0]}`));
  });

  it("refuses a total that does not add up, unless within a stated tolerance", () => {
    let done = false;
    const text = fixture("uv201a", {
      edit: (rows) => rows.map((r) => {
        if (done || r[3] !== "All people") return r;
        done = true;
        return [...r.slice(0, 4), String(Number(r[4]) + 2)];
      }),
    });
    expect(() => readScotlandTable("uv201a", text)).toThrow(/do not add up.*largest gap 2/);
    expect(readScotlandTable("uv201a", text, { tolerance: 2 }).checks.largestStep).toBe(2);
  });

  it("refuses a table with no sex split", () => {
    const text = fixture("uv201a", { sexes: [] });
    expect(() => readScotlandTable("uv201a", text)).toThrow(LayoutNotRecognised);
  });

  it("refuses age bands with a gap", () => {
    const text = fixture("uv201a", { bands: ["0 - 4", "10 - 84", "85 and over"] });
    expect(() => readScotlandTable("uv201a", text)).toThrow(/gap or overlap at age 5/);
  });

  it("reports a layout it does not know and reads nothing", () => {
    const wide = ["Table UV201a", "Council Area,White Scottish,Other White British", "Fife,10,2", "Angus,9,1"].join("\n");
    let caught: InstanceType<typeof LayoutNotRecognised> | null = null;
    try {
      readScotlandTable("uv201a", wide);
    } catch (err) {
      caught = err as InstanceType<typeof LayoutNotRecognised>;
    }
    expect(caught).toBeInstanceOf(LayoutNotRecognised);
    expect(caught!.message).toContain("Other White British");
    expect(caught!.layout.width).toBe(3);
  });

  it("reads the age labels it claims to and no others", () => {
    expect(parseAge("Under 1")).toMatchObject({ lo: 0, hi: 0 });
    expect(parseAge("16 to 17")).toMatchObject({ lo: 16, hi: 17 });
    expect(parseAge("Aged 85 years and over")).toMatchObject({ lo: 85, hi: Infinity });
    expect(parseAge("All people")).toEqual({ total: true });
    expect(parseAge("Pensioners")).toBeNull();
  });
});

describe("PHS council projections reader", () => {
  const header = ["Year", "CA", "CAQF", "Sex", "SexQF", "AllAges", ...Array.from({ length: 90 }, (_, a) => `Age${a}`), "Age90plus"];
  const row = (year: number, ca: string, sex: string, n: number) => [year, ca, "", sex, "", n * 91, ...Array(91).fill(n)].join(",");
  const file = (edit: (lines: string[]) => string[] = (l) => l) => {
    const lines: string[] = [];
    for (const [ca, k] of [["S92000003", 32], ...[...councils.keys()].map((c) => [c, 1])] as [string, number][]) {
      lines.push(row(2022, ca, "Female", k), row(2022, ca, "Male", k), row(2022, ca, "All", 2 * k));
    }
    return [header.join(","), ...edit(lines)].join("\n");
  };
  const read = (text: string) => parsePhsProjections(text, { years: [2022] });

  it("returns 32 councils by sex and single year of age", () => {
    const out = read(file());
    expect(out.councils.size).toBe(32);
    expect(out.councils.get("S12000047")!.F[2022]).toHaveLength(91);
    expect(out.scotland.M[2022][90]).toBe(32);
  });

  it("writes the council projections file in the runner's shape, figures unchanged", () => {
    const input = { id: "x", storePath: "raw/x.csv", sha256: "0", publisher: "P", title: "T", edition: "2022-based" };
    const out = councilProjectionsFile(read(file()), { names: councils, input });
    expect(out.nation).toBe("scotland");
    expect(Object.keys(out.areas)).toHaveLength(32);
    expect(out.ages).toHaveLength(91);
    expect(out.areas.S12000047.name).toBe("Fife");
    expect(out.areas.S12000047.M[2022]).toEqual(Array(91).fill(1));
    expect(out.sources[0].id).toBe("x");
  });

  it("refuses when the councils do not add to Scotland", () => {
    const text = file((lines) => lines.map((l) => (l.startsWith("2022,S92000003,,Female") ? row(2022, "S92000003", "Female", 33) : l.startsWith("2022,S92000003,,All") ? row(2022, "S92000003", "All", 65) : l)));
    expect(() => read(text)).toThrow(/32 councils add to 32, the Scotland row says 33/);
  });

  it("refuses a missing row, an unknown code and a wrong total", () => {
    expect(() => read(file((l) => l.slice(0, -1)))).toThrow(/no row for/);
    expect(() => read(file((l) => [...l, row(2022, "S12000046", "All", 2)]))).toThrow(/unknown council code/);
    expect(() => read(file((l) => [l[0].replace(",2912,", ",2913,"), ...l.slice(1)]))).toThrow(/AllAges says 2913/);
  });
});

describe("PHS council estimates reader", () => {
  const header = ["Year", "CA", "CAQF", "Sex", "SexQF", "AllAges", ...Array.from({ length: 90 }, (_, a) => `Age${a}`), "Age90plus"];
  const rows = (year: number) =>
    [["S92000003", 32], ...[...councils.keys()].map((c) => [c, 1])].flatMap(([ca, k]) =>
      (["Female", "Male", "All"] as const).map((sex) => {
        const n = (sex === "All" ? 2 : 1) * (k as number);
        return [year, ca, "", sex, "", n * 91, ...Array(91).fill(n)].join(",");
      })
    );

  it("takes one year from the file and writes it in the runner's shape", () => {
    const text = [header.join(","), ...rows(2000), ...rows(2001)].join("\n");
    const input = { id: "e", storePath: "raw/e.csv", sha256: "0", publisher: "P", title: "T", edition: "E" };
    const out = estimates2001File(parsePhsEstimates(text, 2001, { councils }), { input });
    expect(out.year).toBe(2001);
    expect(Object.keys(out.areas)).toHaveLength(32);
    expect(out.areas.S12000047.F).toEqual(Array(91).fill(1));
    expect(() => parsePhsEstimates(text, 2002, { councils })).toThrow(/no rows for 2002/);
  });
});

describe("robots.txt reading", () => {
  const phs = "User-agent: *\nDisallow: /dataset/rate/\nDisallow: /dataset/*/history\nDisallow: /api/\nCrawl-Delay: 10\n";
  it("allows a dataset file and refuses the barred paths", () => {
    expect(robotsVerdict(phs, "/dataset/abc/resource/def/download/x.csv")).toMatchObject({ allowed: true, crawlDelay: 10 });
    expect(robotsVerdict(phs, "/api/3/action/x").allowed).toBe(false);
    expect(robotsVerdict(phs, "/dataset/abc/history").allowed).toBe(false);
    expect(robotsVerdict("User-agent: *\nDisallow: /\n", "/a").allowed).toBe(false);
  });
});
