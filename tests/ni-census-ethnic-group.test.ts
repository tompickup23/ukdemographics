/**
 * NISRA's Census 2021 count by ethnic group on the 11 Northern Irish district pages
 * (src/lib/ni-ethnic-group.ts). Every figure is worked out again from the data file; every
 * difference in NISRA's tables is pinned as found on 31 December 2026, so a change in the
 * source breaks a test and has to be looked at; and every cell is read again from the held
 * tables where they are held (they are not in CI).
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import { canReport } from "../src/lib/areas/dataset-coverage";
import { NORTHERN_IRELAND, SCOTLAND, getCouncil, siteMembersOf } from "../src/lib/areas/registry";
import {
  NI_ETHNIC_CITE_SOURCES,
  NI_ETHNIC_CSV_NOTE,
  NI_ETHNIC_DISCLOSURE,
  NI_ETHNIC_SOURCE_LINE,
  NI_ETHNIC_SOURCE_ROWS,
  NI_TOTAL_SOURCE_LINE,
  niEthnicCsvRows,
  niEthnicGroup,
  shareText
} from "../src/lib/ni-ethnic-group";
import { UK_COUNCIL_CODES } from "../src/lib/age-pyramid";
import { ukCouncilCsvRows } from "../src/lib/uk-councils";

const data = JSON.parse(fs.readFileSync("src/data/live/ni-census-ethnic-group.json", "utf8"));
const codes = Object.keys(data.areas).sort();
const sum = (a: number[]) => a.reduce((t, v) => t + v, 0);

// NISRA's labels in NISRA's order.
const LABELS = ["White", "Irish Traveller", "Roma", "Indian", "Chinese", "Filipino", "Pakistani", "Arab", "Other Asian", "Black African", "Black Other", "Mixed", "Other ethnicities"];
// The 11 districts added up, less NISRA's Northern Ireland row, by category.
const DISTRICTS_LESS_NI = [0, -1, 0, 2, 0, 2, -3, 0, 3, 1, 0, 0, 0];
// Each district's 13 categories added up, less its total in table C21001LGD.
const CATEGORIES_LESS_TOTAL: Record<string, number> = {
  N09000001: 3, N09000002: 2, N09000003: 1, N09000004: 0, N09000005: 1, N09000006: -1,
  N09000007: 0, N09000008: -2, N09000009: -1, N09000010: 0, N09000011: 1
};
// Cells of the three tables, read on 31 December 2026: position in the value array, figure.
const PINNED_LGD = [[0, 140880], [26, 321053], [37, 4159], [93, 747], [142, 266]] as const;
const PINNED_NI = [[0, 1837575], [1, 2610], [6, 1599], [12, 3568]] as const;
const PINNED_TOTALS = [[0, 145661], [2, 345418], [10, 163659]] as const;

describe("Northern Ireland census ethnic group: the data", () => {
  it("holds the registry's 11 districts and no other council", () => {
    expect(codes).toEqual([...siteMembersOf(NORTHERN_IRELAND)].sort());
    for (const code of codes) expect(data.areas[code].name).toBe(getCouncil(code)!.name);
    expect(canReport("ni-census-ethnic-group", codes[0]).ok).toBe(true);
    expect(canReport("ni-census-ethnic-group", SCOTLAND).ok).toBe(false);
  });

  it("keeps NISRA's 13 categories, labels and order", () => {
    expect(data.categories.map((c: { label: string }) => c.label)).toEqual(LABELS);
    for (const code of codes) expect(data.areas[code].counts).toHaveLength(13);
  });

  it("pins every difference between the districts and NISRA's Northern Ireland row", () => {
    const found = LABELS.map((_, i) => sum(codes.map((c) => data.areas[c].counts[i])) - data.northernIreland.counts[i]);
    expect(found).toEqual(DISTRICTS_LESS_NI);
    expect(data.differences.districtsMinusNorthernIreland.map((d: { difference: number }) => d.difference)).toEqual(found);
    data.differences.districtsMinusNorthernIreland.forEach((d: { districts: number; northernIreland: number }, i: number) => {
      expect(d.northernIreland).toBe(data.northernIreland.counts[i]);
      expect(d.districts).toBe(sum(codes.map((c) => data.areas[c].counts[i])));
    });
  });

  it("pins every difference between a district's categories and its published total", () => {
    for (const code of codes) {
      const a = data.areas[code];
      expect(a.sumOfCategories).toBe(sum(a.counts));
      expect(a.difference, a.name).toBe(a.sumOfCategories - a.publishedTotal);
      expect(a.difference, a.name).toBe(CATEGORIES_LESS_TOTAL[code]);
    }
    expect(data.differences.categoriesMinusPublishedTotal).toEqual(codes.map((code) => ({ code, difference: CATEGORIES_LESS_TOTAL[code] })));
    expect(data.differences.largestFound).toBe(3);
    // The district totals and the 13 Northern Ireland categories both add to NISRA's population.
    expect(sum(codes.map((c) => data.areas[c].publishedTotal))).toBe(1903175);
    expect(data.northernIreland.sumOfCategories).toBe(1903175);
    expect(sum(data.northernIreland.counts)).toBe(1903175);
  });

  const root = (() => {
    const inputs = JSON.parse(fs.readFileSync("data/model/INPUTS.json", "utf8"));
    const store = String(process.env[inputs.stores.ukd.env] || inputs.stores.ukd.default).replace(/^~/, process.env.HOME ?? "");
    return `${store}/raw/nisra_census_2021_ethnic_group`;
  })();
  const held = ["C21005LGD.json", "C21005NI.json", "C21001LGD.json", "census-2021-frequently-asked-questions.html"].every((f) => fs.existsSync(`${root}/${f}`));
  it.skipIf(!held)("reads every cell again from the held tables", () => {
    const read = (key: string) => {
      const s = data.sources[key];
      const bytes = fs.readFileSync(`${root}/${s.fileName}`);
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(s.fileSha256);
      return JSON.parse(bytes.toString("utf8"));
    };
    const lgd = read("districts"), ni = read("northernIreland"), totals = read("districtTotals");
    for (const [i, v] of PINNED_LGD) expect(lgd.value[i], `C21005LGD ${i}`).toBe(v);
    for (const [i, v] of PINNED_NI) expect(ni.value[i], `C21005NI ${i}`).toBe(v);
    for (const [i, v] of PINNED_TOTALS) expect(totals.value[i], `C21001LGD ${i}`).toBe(v);
    expect(Object.values(lgd.dimension.ETHNIC_GROUP_INTERMEDIATE.category.label)).toEqual(LABELS);
    const districts: string[] = lgd.dimension.LGD2014.category.index;
    districts.forEach((code, d) => {
      const a = data.areas[code];
      expect(a.counts).toEqual(lgd.value.slice(d * 13, d * 13 + 13));
      expect(a.cells).toEqual(a.counts.map((_: number, i: number) => d * 13 + i));
      expect(totals.dimension.LGD2014.category.index[a.publishedTotalCell]).toBe(code);
      expect(a.publishedTotal).toBe(totals.value[a.publishedTotalCell]);
    });
    expect(data.northernIreland.counts).toEqual(ni.value);
    expect(lgd.note[0].startsWith(data.definition)).toBe(true);
    const page = fs.readFileSync(`${root}/census-2021-frequently-asked-questions.html`, "utf8").replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
    expect(page).toContain(data.disclosure.quote);
  });
});

describe("Northern Ireland census ethnic group: what the page states", () => {
  it("gives each count as published and shares on the sum of the categories", () => {
    for (const code of codes) {
      const g = niEthnicGroup(code)!;
      const a = data.areas[code];
      expect(g.rows.map((r) => r.label)).toEqual(LABELS);
      expect(g.rows.map((r) => r.count)).toEqual(a.counts);
      g.rows.forEach((r, i) => {
        expect(r.share).toBeCloseTo((a.counts[i] / sum(a.counts)) * 100, 10);
        expect(r.niShare).toBeCloseTo((data.northernIreland.counts[i] / 1903175) * 100, 10);
      });
      expect(sum(g.rows.map((r) => r.share))).toBeCloseTo(100, 8);
      expect(sum(g.rows.map((r) => r.niShare))).toBeCloseTo(100, 8);
      expect([g.publishedTotal, g.sumOfCategories, g.difference]).toEqual([a.publishedTotal, sum(a.counts), CATEGORIES_LESS_TOTAL[code]]);
    }
    const belfast = niEthnicGroup("N09000003")!;
    expect(shareText(belfast.rows[0].share)).toBe("92.9%"); // 321,053 of 345,419
    expect(belfast.censusDay).toBe("21 March 2021");
  });

  it("never shows a count above nought as 0.0%", () => {
    expect(shareText(0)).toBe("0.0%");
    expect(shareText(0.0499)).toBe("under 0.1%");
    expect(shareText(0.05)).toBe("0.1%");
    for (const code of codes) for (const r of niEthnicGroup(code)!.rows) if (r.count > 0) expect(shareText(r.share)).not.toBe("0.0%");
  });

  it("names publisher, title, table and date, and quotes NISRA with no dash", () => {
    expect(NI_ETHNIC_SOURCE_LINE).toBe("NISRA, Census 2021, Ethnic group, table C21005LGD, NISRA data portal, updated 8 October 2024");
    expect(NI_TOTAL_SOURCE_LINE).toBe("NISRA, Census 2021, Usual resident population, table C21001LGD, NISRA data portal, updated 24 May 2024");
    expect(NI_ETHNIC_DISCLOSURE.pageTitle).toBe("Census 2021 frequently asked questions");
    expect(NI_ETHNIC_DISCLOSURE.readDay).toBe("31 December 2026");
    expect(fs.readFileSync("src/data/live/ni-census-ethnic-group.json", "utf8")).not.toMatch(/[–—]/);
  });

  it("cites every census table the page shows, and the CSV note names every table the CSV holds", () => {
    expect(NI_ETHNIC_CITE_SOURCES).toEqual([
      "Northern Ireland Statistics and Research Agency (NISRA), Census 2021, NISRA data portal: Ethnic group, table C21005LGD (updated 8 October 2024); Ethnic group, table C21005NI (updated 8 October 2024); Usual resident population, table C21001LGD (updated 24 May 2024)"
    ]);
    // Each source id in a district's CSV, with the table it stands for in /data/sources.csv.
    const tables: Record<string, string> = { "ons-myeb3-uk": "MYEB3", "ons-myeb1-uk": "MYEB1", ...Object.fromEntries(NI_ETHNIC_SOURCE_ROWS.map((r) => [r.id, r.table])) };
    const inCsv = new Set(ukCouncilCsvRows(codes[0]).map((r) => tables[String(r.source_id)]));
    expect([...inCsv].sort()).toEqual(["C21001LGD", "C21005LGD", "MYEB1", "MYEB3"]);
    for (const table of inCsv) expect(NI_ETHNIC_CSV_NOTE).toContain(table);
    expect(NI_ETHNIC_CSV_NOTE).not.toContain("C21005NI");
  });

  it("gives a Scottish council none of NISRA's figures", () => {
    for (const code of UK_COUNCIL_CODES.filter((c) => c.startsWith("S12"))) {
      expect(niEthnicGroup(code)).toBeNull();
      expect(niEthnicCsvRows(code)).toEqual([]);
      expect(ukCouncilCsvRows(code).some((r) => String(r.source_id).startsWith("nisra-"))).toBe(false);
    }
  });

  it("writes the published total and 13 counts to each district's CSV, each with its source and cell", () => {
    const ids = NI_ETHNIC_SOURCE_ROWS.map((r) => r.id);
    for (const code of codes) {
      const rows = ukCouncilCsvRows(code).filter((r) => String(r.measure).startsWith("census_"));
      expect(rows).toHaveLength(14);
      expect(niEthnicCsvRows(code)).toHaveLength(14);
      expect(rows[0]).toMatchObject({ measure: "census_usual_residents", value: data.areas[code].publishedTotal, source_id: "nisra-c21001lgd", period: "Census 2021", unit: "persons" });
      rows.slice(1).forEach((r, i) => {
        expect(r).toMatchObject({ measure: "census_ethnic_group", category: `${LABELS[i]} (NISRA category)`, value: data.areas[code].counts[i], source_id: "nisra-c21005lgd" });
        expect(r.source_locator).toBe(`table=C21005LGD;LGD2014=${code};ETHNIC_GROUP_INTERMEDIATE=${i + 1};value index=${data.areas[code].cells[i]}`);
      });
      for (const r of rows) expect(ids).toContain(r.source_id);
    }
  });
});
