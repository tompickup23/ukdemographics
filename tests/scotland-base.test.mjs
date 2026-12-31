import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe as describeFile, FILES } from "../scripts/fetch/adopt-scotland-census.mjs";
import { against2001Estimates, buildFiles, INPUT_IDS, openInput, printedByCategory, readInputs, SCALING_LIMIT } from "../scripts/model/build_scotland_base.mjs";
import { heldPath, loadManifest } from "../scripts/model/lib/inputs.mjs";
import { AGES as RUNNER_AGES, checkCensus, checkGroups, councilsOf } from "../scripts/model/lib/nation-inputs.mjs";
import {
  assertBase, BACKTEST_GROUPS, checkMembers, fitCouncil, FORECAST_GROUPS, groupsFile, scaleToTotals, shapeThroughBands, singleYears, toGroups, yearsFromBands,
} from "../scripts/model/lib/scotland-base.mjs";
import { compareS201, FOUND_GAPS, TABLES } from "../scripts/model/lib/scotland-census.mjs";

/**
 * Scotland's census bases. The first block needs no file and runs in CI. The second re-reads
 * the six held NRS files, pins cells by line, and is skipped where a file is not held.
 */
const manifest = loadManifest();
const record = JSON.parse(readFileSync("docs/model/scotland-base-record.json", "utf8"));
const adopted = JSON.parse(readFileSync("data/raw/manifests/nrs_census_tables.json", "utf8"));
const estimates = JSON.parse(readFileSync("src/data/live/age-pyramids-uk.json", "utf8"));
const sum = (a) => a.reduce((x, y) => x + y, 0);

describe("the record of the six downloads", () => {
  it("agrees between the manifest, INPUTS.json and the build record", () => {
    expect(Object.keys(adopted.current).sort()).toEqual(Object.keys(TABLES).sort());
    for (const [key, a] of Object.entries(adopted.current)) {
      const input = manifest.inputs.find((i) => i.id === a.inputId);
      expect(input).toMatchObject({ sha256: a.fileSha256, bytes: a.sizeBytes, title: a.title, publisher: "National Records of Scotland" });
      expect(record.sources.find((s) => s.id === a.inputId).sha256).toBe(a.fileSha256);
      expect(a.title).toContain(`Table ${TABLES[key].table} `);
      expect(a.title).toContain(TABLES[key].title);
    }
    expect(adopted.current.uv201a.footnotes.join(" ")).toContain("Cells might not sum to sub totals and totals");
    expect(adopted.current.dc2101sc.footnotes.join(" ")).toContain("some records have been swapped between different geographic areas");
  });

  it("states the gaps found in the 2022 files, and none in 2011 and 2001", () => {
    for (const key of Object.keys(TABLES)) {
      const { largestStep, largestFinest } = record.tableChecks[key];
      expect({ step: largestStep, finest: largestFinest }, key).toEqual(FOUND_GAPS[key] ?? { step: 0, finest: 0 });
    }
    expect(record.fitChecks[2022].groupsAgainstEveryone.largestGap).toBe(SCALING_LIMIT[2022]);
    expect(record.s201AgainstS235).toMatchObject({ checked: 32 * 2 * 23 * 5, largest: 0 });
  });
});

describe("the proposed merged groups", () => {
  it.each([["back-test", BACKTEST_GROUPS, [2001, 2011, 2022], 12], ["forecast", FORECAST_GROUPS, [2011, 2022], 14]])("%s: every printed category is in one group and the runner accepts the list", (stage, groups, years, n) => {
    expect(groups).toHaveLength(n);
    for (const y of years) checkMembers(groups, y);
    expect(checkGroups(groupsFile(groups, years), "scotland", years, { scored: stage === "back-test" })).toEqual([]);
  });

  it("keeps all six broad groups in both lists", () => {
    for (const list of [BACKTEST_GROUPS, FORECAST_GROUPS]) expect([...new Set(list.map((g) => g.broad))].sort()).toEqual(["asian", "black", "mixed", "other", "white_british", "white_other"]);
  });

  it("refuses a category left out or moved to another broad group", () => {
    const without = BACKTEST_GROUPS.map((g) => (g.code === "OTH" ? { ...g, members: { ...g.members, 2022: ["OTH"] } } : g));
    expect(() => checkMembers(without, 2022)).toThrow(/Arab.*is in 0 groups/);
    const moved = BACKTEST_GROUPS.map((g) => (g.code === "OTH" ? { ...g, members: { ...g.members, 2011: ["OTH", "ARB", "OAS"] } } : g.code === "OAS" ? { ...g, members: { ...g.members, 2011: [] } } : g));
    expect(() => checkMembers(moved, 2011)).toThrow(/Other Asian.*is asian in the census scheme and other/);
  });
});

describe("the split into single years, on invented figures", () => {
  const flat = new Array(91).fill(10);
  const bands = [{ from: 0, to: 4 }, { from: 5, to: 14 }, { from: 15, to: 74 }, { from: 75, to: 90 }];

  it("splits only the bands, by the estimate's shape, and keeps their totals", () => {
    const table = [...Array.from({ length: 85 }, (_, a) => ({ key: `${a}-${a}`, lo: a, hi: a })), { key: "85-89", lo: 85, hi: 89 }, { key: "90-94", lo: 90, hi: 94 }, { key: "95-", lo: 95, hi: Infinity }];
    const rows = Object.fromEntries(table.map((b) => [b.key, { all: b.lo < 85 ? b.lo : 30 }]));
    const estimate = flat.map((v, a) => (a === 85 ? 20 : v));
    const out = singleYears(rows, table, estimate, "test");
    expect(out[84]).toBe(84);
    expect(out.slice(85, 90)).toEqual([10, 5, 5, 5, 5]);
    expect(out[90]).toBe(60);
    expect(sum(yearsFromBands([5, 10, 60, 7], bands, flat, "test"))).toBeCloseTo(82, 9);
    expect(() => yearsFromBands([5, 10, 60, 7], bands, new Array(91).fill(0), "test")).toThrow(/nobody in the estimate/);
  });

  it("scales within the limit and refuses past it", () => {
    const counts = { WSC: { M: [99, 1, 1, 1], F: [1, 1, 1, 1] }, IND: { M: [1, 0, 0, 0], F: [0, 0, 0, 0] } };
    const totals = { M: [102, 1, 1, 1], F: [1, 1, 1, 1] };
    const { scaled, gaps } = scaleToTotals(counts, totals, bands, { limit: 2, where: "test" });
    expect(scaled.WSC.M[0] + scaled.IND.M[0]).toBeCloseTo(102, 9);
    expect(Math.max(...gaps.map((g) => g.gap))).toBe(2);
    expect(() => scaleToTotals(counts, totals, bands, { limit: 1, where: "test" })).toThrow(/more than 1 apart/);
  });

  it("meets the bands and everyone's single years together, and the check catches a wrong cell", () => {
    const counts = { WSC: { M: [45, 90, 500, 160], F: [50, 100, 600, 160] }, IND: { M: [5, 10, 100, 0], F: [0, 0, 0, 0] } };
    const ages = { M: flat, F: flat };
    const scotlandShapes = Object.fromEntries(Object.keys(counts).map((c) => [c, { M: shapeThroughBands(counts[c].M, bands, flat), F: shapeThroughBands(counts[c].F, bands, flat) }]));
    const { cells } = fitCouncil({ counts, ages, scotlandShapes, bands });
    const groups = [{ code: "WSC", members: { 2022: ["WSC"] } }, { code: "IND", members: { 2022: ["IND"] } }];
    const areas = { X: toGroups(cells, groups, 2022) };
    const check = () => assertBase(areas, { councils: ["X"], groups, year: 2022, ages: { X: ages }, bandCounts: { X: counts }, bands, where: "test" });
    expect(check()).toMatchObject({ councils: 1, ageCells: 182, bandCells: 16 });
    areas.X.IND.M[3] += 1;
    expect(check).toThrow(/M age 3/);
  });
});

const held = Object.values(INPUT_IDS).every((id) => {
  const input = manifest.inputs.find((i) => i.id === id);
  return existsSync(input.path) || existsSync(heldPath(manifest, input));
});

describe.skipIf(!held)("the held NRS files", () => {
  const { d, sources } = held ? readInputs(manifest) : {};
  const built = held ? buildFiles(d, sources) : null;
  const lines = (key) => openInput(manifest, INPUT_IDS[key]).bytes.toString("utf8").split("\r\n");

  // [table, line in the file, the row as printed, council, sex, band, category]
  const GLA = "S12000049", EDI = "S12000036", FIF = "S12000047", ELS = "S12000013", ORK = "S12000023", MID = "S12000019";
  it.each([
    ["uv201a", 51813, '"Individuals","Glasgow City","Female","20 - 24","Asian, Asian Scottish or Asian British: Chinese, Chinese Scottish or Chinese British",2247', GLA, "F", "20-24", "CHI"],
    ["uv201a", 22100, '"Individuals","Orkney Islands","Male","85 and over","White: White Scottish",191', ORK, "M", "85-", "WSC"],
    ["uv201a", 35739, '"Individuals","City of Edinburgh","All people","Total","White: White Polish",16351', EDI, "T", "T", "WPL"],
    ["uv201a", 16779, '"Individuals","Midlothian","Male","45 - 49","All people",2865', MID, "M", "45-49", "T"],
    ["uv102a", 7903, '"Individuals","Glasgow City","19","Female",5458', GLA, "F", "19-19", "all"],
    ["uv102a", 1577, '"Individuals","Na h-Eileanan Siar","85 and over","Male",311', ELS, "M", "85-", "all"],
    ["dc2101sc", 37469, '"Person","Resident","Edinburgh, City of","Females:","20 to 24","White: Polish",843', EDI, "F", "20-24", "WPL"],
    ["dc2101sc", 49604, '"Person","Resident","Glasgow City","Males:","30 to 34","African: African, African Scottish or African British",990', GLA, "M", "30-34", "AFR"],
    ["dc1117sc", 1940, '"Person","Resident","Fife","18","Males",2303', FIF, "M", "18-18", "all"],
    ["dc1117sc", 1614, '"Person","Resident","Eilean Siar","95 and over","Females",50', ELS, "F", "95-", "all"],
    ["s235", 17688, '"Person","Glasgow City"," Males","5 to 7","Pakistani",494', GLA, "M", "5-7", "PAK"],
    ["s235", 34558, '"Person","Eilean Siar"," Females","90 and over","White Scottish",203', ELS, "F", "90-", "WSC"],
    ["s201", 7084, '"Person","Residents","Glasgow City"," Males","5-7","Pakistani and other South Asian",574', GLA, "M", "5-7", "PSA"],
  ])("%s line %i", (key, line, printed, council, sex, band, category) => {
    expect(lines(key)[line - 1]).toBe(printed);
    expect(d[key].printedTotal(council, sex, band, category)).toBe(Number(printed.split(",").at(-1)));
  });

  it("describe themselves as the manifest records", () => {
    for (const key of Object.keys(FILES)) {
      const says = describeFile(key, openInput(manifest, INPUT_IDS[key]).bytes), a = adopted.current[key];
      expect({ title: says.title, breakdown: says.breakdown, areaType: says.areaType, footnotes: says.footnotes }).toEqual({ title: a.title, breakdown: a.breakdown, areaType: a.areaType, footnotes: a.footnotes });
    }
  });

  it("give the totals, comparisons and outputs in the committed record", () => {
    for (const key of Object.keys(TABLES)) expect(d[key].checks).toEqual(record.tableChecks[key]);
    expect(compareS201(d.s201, d.s235)).toEqual(record.s201AgainstS235);
    expect(against2001Estimates(d)).toEqual(record.councilTotals2001AgainstMid2001);
    for (const y of [2001, 2011, 2022]) expect(printedByCategory(d, y)).toEqual(record.personsByPrintedCategory[y]);
    for (const [name, doc] of Object.entries(built.files)) expect(createHash("sha256").update(JSON.stringify(doc)).digest("hex"), name).toBe(record.outputs[name].sha256);
  });

  it("2011 agrees with 2011 between the two tables, and 2022 does not by up to the gap stated", () => {
    expect(built.b[2011].checks.groupsAgainstEveryone).toMatchObject({ cells: 1280, equal: 1280, largestGap: 0 });
    expect(built.b[2022].checks.groupsAgainstEveryone.largestGap).toBe(19);
  });

  it("pass the runner's own checks and say they are fitted", () => {
    const councils = councilsOf("scotland", estimates), names = Object.fromEntries(councils.map((c) => [c, estimates.areas[c].name]));
    for (const [stage, years] of [["forecast", [2011, 2022]], ["backtest", [2001, 2011, 2022]]]) {
      const codes = built.files[`${stage}/groups.json`].groups.map((g) => g.code);
      for (const y of years) {
        const doc = built.files[`${stage}/census_${y}.json`];
        expect(checkCensus(doc, "scotland", y, codes, councils, names)).toEqual([]);
        expect(doc.fitted).toBe(true);
        expect(doc.ageMethod).toMatch(/^FITTED/);
        expect(doc.ages).toEqual(RUNNER_AGES);
      }
    }
  });

  it("keep a printed 2011 and 2001 band when a group's fitted years are added up", () => {
    const pak = built.files["backtest/census_2001.json"].areas[GLA].PAK.M;
    expect(pak[5] + pak[6] + pak[7]).toBeCloseTo(494, 6);
    const pol = built.files["forecast/census_2011.json"].areas[EDI].WPL.F;
    expect(sum([20, 21, 22, 23, 24].map((a) => pol[a]))).toBeCloseTo(843, 6);
  });
});
