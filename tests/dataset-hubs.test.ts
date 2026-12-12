import fs from "node:fs";
import { describe, expect, it } from "vitest";

import {
  BIRTHS_CSV_COLUMNS,
  BIRTHS_JOINT_CODES,
  COUNCILS,
  TENURE_ALL_GROUPS,
  TENURE_CSV_COLUMNS,
  TENURE_GROUPS,
  birthsAnswer,
  birthsChartValues,
  birthsCsvRows,
  birthsRows,
  tenureAnswer,
  tenureCovered,
  tenureCsvRows,
  tenureFigures,
  tenureRows,
  BIRTHS_SOURCE,
  TENURE_SOURCE,
  sourceLine
} from "../src/lib/dataset-hubs";
import { DATASET_HUB_PATHS } from "../src/lib/dataset-hub-paths";
import { PLACE_COUNT } from "../src/lib/coverage";
import { getIndexableSitePaths } from "../src/lib/site";
import { DASHES, LOADED_WORDS, RANKING_WORDS } from "../src/lib/map";

// The data files are read again here with fs, not through the module under test, so a
// mistake in its joins or field names shows as a mismatch.
const read = (p: string) => JSON.parse(fs.readFileSync(p, "utf8"));
const births = read("src/data/live/births-by-mother-cob.json");
const tenure = read("src/data/live/census-tenure-ethnic.json");
const aliases: Record<string, string> = read("src/data/lookups/area-code-aliases.json").aliases;
const raw = (areas: Record<string, any>, code: string) => {
  const hit = Object.entries(areas).find(([k]) => (aliases[k] ?? k) === code);
  return hit ? hit[1] : undefined;
};

const PAGES = [
  "src/pages/migration/births-by-mothers-country-of-birth.astro",
  "src/pages/housing/tenure-by-ethnic-group.astro",
];

describe("coverage", { timeout: 30_000 }, () => {
  it("lists every council with a place page, A to Z by name", () => {
    expect(COUNCILS.length).toBe(PLACE_COUNT);
    const names = COUNCILS.map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    const paths = new Set(getIndexableSitePaths());
    for (const c of COUNCILS) expect(paths.has(c.href), c.href).toBe(true);
  });

  it("holds a births or tenure row for most councils", () => {
    const own = birthsRows().filter((r) => r.births).length;
    expect(own + BIRTHS_JOINT_CODES.length).toBe(PLACE_COUNT);
    const formed = tenureRows().filter((r) => !r.area);
    expect(tenureCovered() + formed.length).toBe(PLACE_COUNT);
    for (const r of formed) expect(r.predecessors.length).toBeGreaterThan(1);
  });

  it("puts both hubs in the indexable set", () => {
    for (const p of DATASET_HUB_PATHS) expect(getIndexableSitePaths()).toContain(p);
  });
});

describe("every value is the data file's", { timeout: 30_000 }, () => {
  it("births: every council's counts and published share", () => {
    for (const r of birthsRows()) {
      if (!r.births) { expect(r.joint).toBe(true); continue; }
      const a = raw(births.areas, r.code);
      expect(r.births.totalBirths).toBe(a.totalBirths);
      expect(r.births.ukBornMother).toBe(a.ukBornMother);
      expect(r.births.nonUkBornMother).toBe(a.nonUkBornMother);
      expect(r.births.nonUkBornMotherPct).toBe(a.nonUkBornMotherPct);
      // The published share agrees with its inputs to rounding.
      expect(Math.abs((a.nonUkBornMother / a.totalBirths) * 100 - a.nonUkBornMotherPct)).toBeLessThan(0.06);
      expect(a.ukBornMother + a.nonUkBornMother).toBeLessThanOrEqual(a.totalBirths);
    }
    expect(birthsChartValues().length).toBe(birthsRows().filter((r) => r.births).length + 1);
  });

  it("tenure: every council and group, with the share worked from the two counts shown", () => {
    for (const r of tenureRows()) {
      if (!r.area) continue;
      const a = raw(tenure.areas, r.code);
      for (const g of ["Total", ...TENURE_GROUPS.map((x) => x.key)]) {
        const f = tenureFigures(r.area.byEthnic[g])!;
        expect(f.households).toBe(a.byEthnic[g].Total);
        expect(f.owned).toBe(a.byEthnic[g].Owned);
        // The fetch script stored its own share; ours, worked separately, must agree.
        if (a.byEthnic[g].Total > 0) expect(f.ownedShare, `${r.name} ${g}`).toBe(a.byEthnic[g].ownershipPct);
      }
    }
  });

  it("CSVs carry source and date on every row and match the tables", () => {
    for (const [cols, rows, src] of [
      [BIRTHS_CSV_COLUMNS, birthsCsvRows(), BIRTHS_SOURCE],
      [TENURE_CSV_COLUMNS, tenureCsvRows(), TENURE_SOURCE],
    ] as const) {
      expect(cols).toContain("source");
      expect(cols).toContain("source_date");
      for (const row of rows) {
        expect(row.source).toBe(sourceLine(src));
        expect(row.source_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        for (const c of cols) expect(row[c], c).not.toBeUndefined();
      }
    }
    expect(birthsCsvRows().length).toBe(birthsRows().filter((r) => r.births).length + 2);
    const formed = tenureRows().filter((r) => !r.area).flatMap((r) => r.predecessors);
    expect(tenureCsvRows().length).toBe((tenureCovered() + formed.length) * TENURE_ALL_GROUPS.length);
  });
});

describe("the words", () => {
  const numbersIn = (s: string) => [...s.matchAll(/\d[\d,]*(?:\.\d)?/g)].map((m) => m[0].replace(/,/g, ""));

  it("answer in two sentences whose numbers are all in the data", () => {
    const ew = births.areas.K04000001;
    const allowed = new Set<string>([
      "2026", "21", "2021", "27", "2025", String(births.areas["K04000001, J99000001"].totalBirths),
      String(births.year), String(ew.totalBirths), String(ew.nonUkBornMother), String(ew.nonUkBornMotherPct), String(tenureCovered()),
      "134", "6",
    ]);
    for (const answer of [birthsAnswer(), tenureAnswer()]) {
      expect(answer).toHaveLength(2);
      for (const n of numbersIn(answer.join(" "))) expect(allowed.has(n), `${n} in ${answer.join(" ")}`).toBe(true);
    }
  });

  it("put no dash, ranking word or loaded word in anything people read", () => {
    const texts = [...birthsAnswer(), ...tenureAnswer(), sourceLine(BIRTHS_SOURCE), sourceLine(TENURE_SOURCE)];
    // The markup of each page: everything after the frontmatter.
    for (const p of [...PAGES, "src/components/DatasetHub.astro"]) texts.push(fs.readFileSync(p, "utf8").split(/^---$/m).slice(2).join("---").replace(/<style>[\s\S]*<\/style>/, ""));
    for (const t of texts) {
      expect(DASHES.test(t), t.slice(0, 120)).toBe(false);
      expect(LOADED_WORDS.test(t), t.slice(0, 120)).toBe(false);
    }
    for (const t of texts.slice(0, 6)) expect(RANKING_WORDS.test(t), t).toBe(false);
  });

  it("orders no area by a value on the hub pages", () => {
    for (const p of PAGES) expect(fs.readFileSync(p, "utf8")).not.toMatch(/\.(sort|toSorted)\s*\(/);
  });
});
