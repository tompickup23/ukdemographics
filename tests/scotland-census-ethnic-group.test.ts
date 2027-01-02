/**
 * National Records of Scotland's Census 2022 count by ethnic group on the 32 Scottish council
 * pages (src/lib/scotland-ethnic-group.ts). Every sum is worked out again from the data file;
 * every difference is pinned as found on 31 December 2026, so a change in the source breaks a
 * test and has to be looked at; and every figure is read again from its line of the held
 * table where that is held (it is not in CI).
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import { canReport } from "../src/lib/areas/dataset-coverage";
import { NORTHERN_IRELAND, SCOTLAND, getCouncil, siteMembersOf } from "../src/lib/areas/registry";
import { UK_COUNCIL_CODES } from "../src/lib/age-pyramid";
import { councilEthnicBlock, councilEthnicCsvRows } from "../src/lib/council-ethnic-group";
import { SCOTLAND_ETHNIC_CITE_SOURCES, SCOTLAND_ETHNIC_CSV_NOTE, SCOTLAND_ETHNIC_SOURCE_LINE, SCOTLAND_ETHNIC_SOURCE_ROWS, scotlandEthnicBlock, scotlandEthnicCsvRows } from "../src/lib/scotland-ethnic-group";
import { ukCouncilCsvRows, ukCouncils } from "../src/lib/uk-councils";

const FILE = "src/data/live/scotland-census-ethnic-group.json";
const data = JSON.parse(fs.readFileSync(FILE, "utf8"));
const codes = Object.keys(data.areas).sort();
const sum = (a: number[]) => a.reduce((t, v) => t + v, 0);

const ASIAN = "Asian, Asian Scottish or Asian British";
// NRS's labels in NRS's order, after "All people".
const LABELS = [
  "White: Total", "White: White Scottish", "White: Other White British", "White: White Irish", "White: Gypsy/ Traveller", "White: White Polish", "White: Roma", "White: Showperson", "White: Other White",
  "Mixed or multiple ethnic group",
  `${ASIAN}: Total`, `${ASIAN}: Pakistani, Pakistani Scottish or Pakistani British`, `${ASIAN}: Indian, Indian Scottish or Indian British`, `${ASIAN}: Bangladeshi, Bangladeshi Scottish or Bangladeshi British`, `${ASIAN}: Chinese, Chinese Scottish or Chinese British`, `${ASIAN}: Other Asian`,
  "African: Total", "African: African, African Scottish or African British", "African: Other African",
  "Caribbean or Black: Total", "Caribbean or Black: Caribbean, Caribbean Scottish or Caribbean British", "Caribbean or Black: Black, Black Scottish or Black British", "Caribbean or Black: Other Caribbean or Black",
  "Other ethnic groups: Total", "Other ethnic groups: Arab, Arab Scottish or Arab British", "Other ethnic groups: Other ethnic group"
];
/** Each section total's place in LABELS, and those of its categories. */
const SECTIONS: Array<[number, number[]]> = [[0, [1, 2, 3, 4, 5, 6, 7, 8]], [10, [11, 12, 13, 14, 15]], [16, [17, 18]], [19, [20, 21, 22]], [23, [24, 25]]];
const MIXED = 9;
const LEAVES = [...SECTIONS.flatMap(([, parts]) => parts), MIXED].sort((a, b) => a - b);
// As found: the 21 categories less all people; the five sections' categories less their
// totals; the section totals and Mixed less all people.
const FOUND: Record<string, [number, number[], number]> = {
  S12000005: [0, [-4, 0, 0, 4, 0], 0],
  S12000006: [0, [0, 0, 0, 0, 0], 0],
  S12000008: [10, [3, 0, 3, 2, 0], 2],
  S12000010: [1, [-2, 3, 2, 0, -4], 2],
  S12000011: [-5, [-2, 1, 0, 0, -4], 0],
  S12000013: [-1, [0, -5, 0, 0, 0], 4],
  S12000014: [0, [1, -4, 2, 0, 3], -2],
  S12000017: [1, [0, 3, 0, 0, 0], -2],
  S12000018: [2, [0, 0, 0, 1, 0], 1],
  S12000019: [7, [4, 0, 3, 3, -3], 0],
  S12000020: [3, [3, -6, 4, 0, 0], 2],
  S12000021: [-2, [2, 0, -4, 0, 0], 0],
  S12000023: [1, [5, 0, 0, 0, 0], -4],
  S12000026: [-9, [-14, 0, 0, 0, 1], 4],
  S12000027: [0, [-4, 0, 1, 1, 0], 2],
  S12000028: [6, [5, 2, 0, 0, -1], 0],
  S12000029: [-5, [-3, 0, -2, 0, 0], 0],
  S12000030: [8, [3, 1, 0, 0, 4], 0],
  S12000033: [3, [6, 0, -3, 0, 3], -3],
  S12000034: [-7, [0, 3, -1, -2, -4], -3],
  S12000035: [1, [0, 4, 0, 0, -3], 0],
  S12000036: [4, [4, 0, 0, 0, 2], -2],
  S12000038: [-6, [-6, 0, 0, -3, -4], 7],
  S12000039: [-5, [-1, -3, 0, 0, 0], -1],
  S12000040: [-7, [-3, 0, 0, 0, 0], -4],
  S12000041: [-1, [2, -3, 0, 0, 2], -2],
  S12000042: [7, [0, 4, 0, 3, 0], 0],
  S12000045: [-7, [-1, -4, -3, 0, -3], 4],
  S12000047: [4, [1, 3, -1, 1, 0], 0],
  S12000048: [8, [4, 0, 4, 0, 0], 0],
  S12000049: [3, [-1, 3, 0, -7, 3], 5],
  S12000050: [-6, [-2, -1, 0, -3, 0], 0]
};
// Lines of the table, read on 31 December 2026: council, label, figure, line in the file.
const PINNED = [
  ["Clackmannanshire", "All people", 51778, 12],
  ["Scottish Borders", "White: Total", 114602, 22126],
  ["Glasgow City", `${ASIAN}: Pakistani, Pakistani Scottish or Pakistani British`, 30912, 51054],
  ["North Lanarkshire", "All people", 340973, 52743]
] as const;

describe("Scotland census ethnic group: the data", () => {
  it("holds the registry's 32 councils and no other", () => {
    expect(codes).toHaveLength(32);
    expect(codes).toEqual([...siteMembersOf(SCOTLAND)].sort());
    for (const code of codes) expect(data.areas[code].name).toBe(getCouncil(code)!.name);
    expect(canReport("scotland-census-ethnic-group", codes[0]).ok).toBe(true);
    expect(canReport("scotland-census-ethnic-group", NORTHERN_IRELAND).ok).toBe(false);
  });

  it("keeps NRS's 21 categories and five section totals, labels and order", () => {
    expect(data.categories.map((c: { label: string }) => c.label)).toEqual(LABELS);
    expect(LEAVES).toHaveLength(21);
    data.categories.forEach((c: { kind: string }, i: number) => expect(c.kind).toBe(LEAVES.includes(i) ? "category" : "section"));
    for (const code of codes) expect(data.areas[code].counts).toHaveLength(LABELS.length);
  });

  it("pins every difference between the counts and their printed totals", () => {
    const largest = [0, 0, 0];
    for (const code of codes) {
      const a = data.areas[code];
      const c: number[] = a.counts;
      const leaves = sum(LEAVES.map((i) => c[i]));
      const bySection = SECTIONS.map(([total, parts]) => sum(parts.map((i) => c[i])) - c[total]);
      const totals = sum(SECTIONS.map(([total]) => c[total])) + c[MIXED] - a.publishedTotal;
      expect([leaves - a.publishedTotal, bySection, totals], a.name).toEqual(FOUND[code]);
      expect([a.sumOfCategories, a.difference, a.sectionDifferences, a.sectionTotalsDifference]).toEqual([leaves, ...FOUND[code]]);
      [leaves - a.publishedTotal, Math.max(...bySection.map(Math.abs)), totals].forEach((d, i) => { largest[i] = Math.max(largest[i], Math.abs(d)); });
    }
    expect(largest).toEqual([10, 14, 7]);
    expect(data.differences.largestFound).toEqual({ categories: 10, sections: 14, sectionTotals: 7 });
    expect(data.differences.note).toContain("not a limit NRS states");
  });

  it("works Scotland out as the 32 councils added together, in line with NRS's own report", () => {
    const s = data.scotland;
    expect(s.counts).toEqual(LABELS.map((_, i) => sum(codes.map((c) => data.areas[c].counts[i]))));
    expect(s.sumOfCategories).toBe(5439851);
    expect(s.sumOfPublishedTotals).toBe(5439843);
    expect(s.difference).toBe(8);
    // NRS's report of 21 May 2024 gives 77.7% and 9.4% for Scotland.
    expect([1, 2].map((i) => ((s.counts[i] / s.sumOfCategories) * 100).toFixed(1))).toEqual(["77.7", "9.4"]);
    expect(data.differences.reportShares.map((r: { share: number }) => r.share)).toEqual([77.7, 9.4]);
  });

  const inputs = JSON.parse(fs.readFileSync("data/model/INPUTS.json", "utf8"));
  const store = String(process.env[inputs.stores.ukd.env] || inputs.stores.ukd.default).replace(/^~/, process.env.HOME ?? "");
  const pathOf = (id: string) => `${store}/${inputs.inputs.find((i: { id: string }) => i.id === id).storePath}`;
  const ids = ["nrs_census2022_uv201a", "nrs_census_2022_ethnic_group_variable", "nrs_census_2022_ethnic_group_report"];
  it.skipIf(!ids.every((id) => fs.existsSync(pathOf(id))))("reads every figure again from its line of the held table, and NRS's words from the held pages", () => {
    const [table, variable, report] = ids.map((id) => fs.readFileSync(pathOf(id)));
    for (const [bytes, s] of [[table, data.source], [variable, data.variable], [report, data.report]] as const) {
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(s.fileSha256);
    }
    const lines = table.toString("utf8").split("\r\n");
    const row = (council: string, label: string, n: number) => `"Individuals","${council}","All people","Total","${label}",${n}`;
    for (const [council, label, n, line] of PINNED) expect(lines[line - 1]).toBe(row(council, label, n));
    let read = 0;
    for (const code of codes) {
      const a = data.areas[code];
      expect(lines[a.publishedTotalLine - 1]).toBe(row(a.name, "All people", a.publishedTotal));
      LABELS.forEach((label, i) => { expect(lines[a.lines[i] - 1]).toBe(row(a.name, label, a.counts[i])); read++; });
    }
    expect(read).toBe(32 * 26);
    // No other row for all people of all ages, and none for Scotland.
    expect(lines.filter((l) => l.includes('"All people","Total",'))).toHaveLength(32 * 27);
    const plain = (b: Buffer | string) => b.toString().replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    for (const q of data.disclosure) expect(plain(table)).toContain(q);
    for (const q of [...data.roma, data.definition]) expect(plain(variable)).toContain(q);
    expect(plain(report)).toContain("Census Day, 20 March 2022");
    expect(plain(report)).toContain("Published: 21 May 2024");
  });
});

describe("Scotland census ethnic group: what the page states", () => {
  it("gives each count as published, in NRS's order, with shares on the sum of the categories", () => {
    for (const code of codes) {
      const a = data.areas[code];
      const b = scotlandEthnicBlock(code, a.name)!;
      expect(b.rows.map((r) => r.count)).toEqual(a.counts);
      b.rows.forEach((r, i) => {
        expect(LABELS[i].endsWith(r.label)).toBe(true);
        expect(r.section).toBe(!LEAVES.includes(i));
        expect(r.share).toBeCloseTo((a.counts[i] / a.sumOfCategories) * 100, 10);
        expect(r.nationShare).toBeCloseTo((data.scotland.counts[i] / 5439851) * 100, 10);
      });
      expect(sum(LEAVES.map((i) => b.rows[i].share))).toBeCloseTo(100, 8);
      expect([b.categoryCount, b.publishedTotal, b.sumOfCategories, b.difference]).toEqual([21, a.publishedTotal, a.sumOfCategories, FOUND[code][0]]);
    }
  });

  it("states each difference in words, and none where there is none", () => {
    const words = (code: string) => scotlandEthnicBlock(code, data.areas[code].name)!.noise.text;
    expect(words("S12000026")).toContain("The 21 categories add up to 9 fewer than the published total.");
    expect(words("S12000026")).toContain('the categories under "White: Total" add up to 14 fewer than it');
    expect(words("S12000006")).toContain("Here the 21 categories add up to the published total; for some councils they do not. Each section total here equals the categories beneath it.");
  });

  it("names publisher, title, table and date, and writes no dash", () => {
    expect(SCOTLAND_ETHNIC_SOURCE_LINE).toBe("National Records of Scotland, Scotland's Census 2022, Ethnic group (21) by sex by age (20), table UV201a, downloaded 31 December 2026");
    expect(SCOTLAND_ETHNIC_CITE_SOURCES).toEqual(["National Records of Scotland, Scotland's Census 2022: Ethnic group (21) by sex by age (20), table UV201a (downloaded 31 December 2026)"]);
    for (const table of ["MYEB3", "MYEB1", "UV201a"]) expect(SCOTLAND_ETHNIC_CSV_NOTE).toContain(table);
    const b = scotlandEthnicBlock("S12000049", "Glasgow City")!;
    expect(b.intro).toContain("on 20 March 2022");
    expect(b.intro).toContain("a year after the one in the rest of the UK");
    expect(JSON.stringify(b)).not.toMatch(/[\u2013\u2014]| - /);
  });

  it("keeps the two nations apart, and gives no other council a block", () => {
    for (const code of UK_COUNCIL_CODES) {
      const scottish = code.startsWith("S12");
      expect(councilEthnicBlock(code, "x")!.key).toBe(scottish ? "scotland-ethnic" : "ni-ethnic");
      expect(scotlandEthnicBlock(code, "x") === null).toBe(!scottish);
      expect(councilEthnicCsvRows(code).every((r) => r.source_id.startsWith(scottish ? "nrs-" : "nisra-"))).toBe(true);
    }
    expect(councilEthnicBlock("E07000117", "Burnley")).toBeNull();
    expect(councilEthnicCsvRows("E07000117")).toEqual([]);
  });

  it("lists no councils by an ethnic group: the file is in code order and the lists are A to Z", () => {
    expect(Object.keys(data.areas)).toEqual(codes);
    const names = ukCouncils().filter((c) => c.country === "Scotland").map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    // Only the council's own page and CSV, the data page's source line and sources.csv read it.
    const readers = fs.readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.(astro|ts)$/.test(f) && /scotland-(census-)?ethnic-group"|scotland-census-ethnic-group\.json"/.test(fs.readFileSync(`src/${f}`, "utf8"))).sort();
    expect(readers).toEqual(["lib/council-ethnic-group.ts", "lib/scotland-ethnic-group.ts", "pages/data/index.astro", "pages/data/sources.csv.ts", "pages/sitemap.xml.ts"]);
  });

  it("writes the published total and every count to each council's CSV, each with its line in the file", () => {
    const source = SCOTLAND_ETHNIC_SOURCE_ROWS[0];
    expect([source.id, source.table, source.sha256]).toEqual(["nrs-uv201a", "UV201a", data.source.fileSha256]);
    for (const code of codes) {
      const a = data.areas[code];
      const rows = ukCouncilCsvRows(code).filter((r) => String(r.measure).startsWith("census_"));
      expect(rows).toHaveLength(27);
      expect(scotlandEthnicCsvRows(code)).toHaveLength(27);
      expect(rows[0]).toMatchObject({ measure: "census_usual_residents", value: a.publishedTotal, source_id: source.id, period: "Census 2022", unit: "persons" });
      rows.slice(1).forEach((r, i) => {
        expect(r).toMatchObject({ measure: LEAVES.includes(i) ? "census_ethnic_group" : "census_ethnic_group_section_total", category: LABELS[i] === "White: Roma" ? expect.stringContaining(`${LABELS[i]} (NRS category). NRS says`) : `${LABELS[i]} (NRS category)`, value: a.counts[i], source_id: source.id });
        expect(r.source_locator).toBe(`table=UV201a;Council Area 2019=${a.name};Sex=All people;Age=Total;file line=${a.lines[i]}`);
      });
    }
  });

  it("sends NRS's Roma caution with the Roma count in every CSV and in sources.csv", () => {
    for (const code of codes) {
      const page = scotlandEthnicBlock(code, data.areas[code].name)!.notes.find((n) => n.id === "roma")!.text;
      for (const q of data.roma) expect(page).toContain(q);
      const flagged = ukCouncilCsvRows(code).filter((r) => String(r.category).includes(page));
      expect(flagged.map((r) => [String(r.category).split(" (NRS category)")[0], r.value])).toEqual([["White: Roma", data.areas[code].counts[LABELS.indexOf("White: Roma")]]]);
      expect(SCOTLAND_ETHNIC_SOURCE_ROWS[0].note).toContain(page);
    }
    expect(SCOTLAND_ETHNIC_SOURCE_ROWS[0].note).toContain(data.variable.url);
  });
});
