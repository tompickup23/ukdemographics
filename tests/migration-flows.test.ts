import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import flows from "../src/data/live/migration-flows.json";
import ltim from "../src/data/live/ons-ltim.json";

/**
 * migration-flows.json is built by scripts/transform/transform_ons_ltim_flows.py
 * (openpyxl) from Tables 7a to 7d of the ONS long-term international migration
 * workbook. The workbook is not in git. Where it is on disk, every value is read
 * again here with a different reader (SheetJS) and a different way of finding the
 * columns: by the sex and age printed in the header, not by position. In CI the
 * workbook is absent, those checks skip, and the rest still run: two figures pinned
 * from the workbook, the shape, rounding, and agreement with ons-ltim.json.
 */
const data = flows as any;
const series = (ltim as any).time_series_by_nationality;
const GROUPS = ["british", "eu_plus_visa", "eu_settled", "non_eu_plus"] as const;
const SHEETS: Record<string, string> = { british: "7a", eu_plus_visa: "7b", eu_settled: "7c", non_eu_plus: "7d" };
const FLOWS = ["immigration", "emigration", "net_migration"];
const SEXES = ["all", "male", "female"];
const AGES = ["all", "under_16", "16_24", "25_34", "35_44", "45_54", "55_64", "65_plus"];

const XLSX_PATH = path.resolve("data/raw/ons_ltim", data.source_file.name);
const haveWorkbook = fs.existsSync(XLSX_PATH);

const stem = (p: string) => p.replace(/(\s+[PR])+$/, "");
const markers = (p: string) => (p.match(/(\s+[PR])+$/)?.[0] ?? "").trim().split(/\s+/).filter(Boolean);

function row(group: string, period: string, flow: string, sex: string) {
  const hits = data.by_age_sex[group].filter(
    (r: any) => r.period === period && r.flow === flow && r.sex === sex,
  );
  expect(hits, `${group} ${period} ${flow} ${sex}`).toHaveLength(1);
  return hits[0];
}

const periodsOf = (group: string): string[] =>
  Array.from(new Set(data.by_age_sex[group].map((r: any) => r.period))) as string[];

describe("migration flows by age and sex: file", () => {
  it("is the same workbook and release as ons-ltim.json", () => {
    expect(data.source_file.sha256).toBe((ltim as any).source_file.sha256);
    expect(data.source_file.name).toBe((ltim as any).source_file.name);
    expect(data.release_date).toBe((ltim as any).release_date);
    expect(data.next_release).toBe((ltim as any).next_release);
    expect(data.source_title).toBe((ltim as any).source_title);
    expect(data.source).toContain(data.source_title);
    expect(data.source_url).toContain("ons.gov.uk");
    expect(data.notes.length).toBeGreaterThan(0);
  });

  // Pinned from the workbook, Table 7a and Table 7d, row "YE Jun 26 P", column
  // "All / All Ages" (ONS, Long-term international migration, provisional: year
  // ending June 2026, released 26 November 2026).
  it("holds the pinned year ending June 2026 figures", () => {
    const british = row("british", "YE Jun 26", "emigration", "all");
    expect(british.ages.all).toBe(245000);
    expect(british.provisional).toBe(true);
    expect(row("non_eu_plus", "YE Jun 26", "immigration", "all").ages.all).toBe(550000);
  });

  it("has every period, flow, sex and age band once in each group", () => {
    for (const g of GROUPS) {
      const periods = periodsOf(g);
      expect(periods.length, g).toBeGreaterThan(0);
      expect(data.by_age_sex[g]).toHaveLength(periods.length * FLOWS.length * SEXES.length);
      for (const r of data.by_age_sex[g]) {
        expect(r.period).toMatch(/^YE (Mar|Jun|Sep|Dec) \d{2}$/);
        expect(typeof r.provisional).toBe("boolean");
        expect(typeof r.revised).toBe("boolean");
        expect(Object.keys(r.ages)).toEqual(AGES);
        for (const a of AGES) expect(r.ages[a] === null || Number.isInteger(r.ages[a])).toBe(true);
      }
      for (const p of periods) for (const f of FLOWS) for (const s of SEXES) row(g, p, f, s);
    }
  });

  // ONS rounds each figure to the nearest thousand from unrounded estimates (notes 1
  // and 2), so two rounded parts can miss the rounded total by a thousand.
  it("has men plus women within rounding of all people, in every age band", () => {
    for (const g of GROUPS) {
      for (const p of periodsOf(g)) {
        for (const f of FLOWS) {
          const [all, m, w] = SEXES.map((s) => row(g, p, f, s).ages);
          for (const a of AGES) {
            if (all[a] === null || m[a] === null || w[a] === null) continue;
            expect(Math.abs(m[a] + w[a] - all[a]), `${g} ${p} ${f} ${a}`).toBeLessThanOrEqual(1000);
          }
        }
      }
    }
  });

  it("has net migration within rounding of immigration minus emigration", () => {
    for (const g of GROUPS) {
      for (const p of periodsOf(g)) {
        for (const s of SEXES) {
          const [im, em, net] = FLOWS.map((f) => row(g, p, f, s).ages);
          for (const a of AGES) {
            if (im[a] === null || em[a] === null || net[a] === null) continue;
            expect(Math.abs(im[a] - em[a] - net[a]), `${g} ${p} ${s} ${a}`).toBeLessThanOrEqual(1000);
          }
        }
      }
    }
  });

  it("matches Table 1 for British and non-EU+ nationals, period by period", () => {
    for (const g of ["british", "non_eu_plus"]) {
      for (const p of periodsOf(g)) {
        for (const f of FLOWS) {
          const hits = series[g].filter((r: any) => stem(r.period) === p && r.flow === f);
          expect(hits, `Table 1 ${g} ${f} ${p}`).toHaveLength(1);
          expect(row(g, p, f, "all").ages.all, `${g} ${f} ${p}`).toBe(hits[0].value);
        }
      }
    }
  });

  // Table 1 marks a period once for all nationalities; Tables 7a to 7d mark each group.
  // In this release YE Jun 25 is "P R" in Table 1: British still provisional (note 22),
  // the other groups revised. So Table 1's markers are the union of the four groups'.
  it("has P and R markers whose union over the groups is Table 1's marker", () => {
    for (const p of periodsOf("british")) {
      const t1 = series.british.filter((r: any) => stem(r.period) === p && r.flow === "immigration");
      expect(t1, `Table 1 ${p}`).toHaveLength(1);
      const union = new Set<string>();
      for (const g of GROUPS) {
        const r = row(g, p, "immigration", "all");
        if (r.provisional) union.add("P");
        if (r.revised) union.add("R");
      }
      expect([...union].sort(), p).toEqual([...new Set(markers(t1[0].period))].sort());
    }
  });

  it("matches Table 8 for EU+ visa holders and EU settled status holders", () => {
    const table8 = (ltim as any).eu_plus_breakdown;
    const cols: Record<string, string> = { eu_plus_visa: "eu_plus_visa_holder", eu_settled: "eu_settled_status" };
    for (const g of ["eu_plus_visa", "eu_settled"]) {
      for (const p of periodsOf(g)) {
        for (const f of FLOWS) {
          const hits = table8.filter((r: any) => stem(r.period) === p && r.flow === f);
          expect(hits, `Table 8 ${f} ${p}`).toHaveLength(1);
          expect(row(g, p, f, "all").ages.all, `${g} ${f} ${p}`).toBe(hits[0][cols[g]]);
        }
      }
    }
  });

  it("carries no dash in any string", () => {
    const strings: string[] = [];
    const walk = (v: any) => {
      if (typeof v === "string") strings.push(v);
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(data);
    for (const s of strings) expect(s, s).not.toMatch(/[‒–—―]| - |&[mn]dash;/);
  });
});

describe.skipIf(!haveWorkbook)("migration flows by age and sex: re-read from the workbook", () => {
  const wb = haveWorkbook ? XLSX.read(fs.readFileSync(XLSX_PATH)) : (null as any);

  it("is the workbook the file names", () => {
    const sha = createHash("sha256").update(fs.readFileSync(XLSX_PATH)).digest("hex");
    expect(sha).toBe(data.source_file.sha256);
  });

  for (const g of GROUPS) {
    it(`has every value in Table ${SHEETS[g]} as published`, () => {
      const rows: any[][] = XLSX.utils.sheet_to_json(wb.Sheets[SHEETS[g]], { header: 1, blankrows: false });
      const headerAt = rows.findIndex((r) => r[0] === "Flow" && r[1] === "Period");
      expect(headerAt, "header row").toBeGreaterThan(-1);
      // Each header cell reads "<Sex>\n<Age>", for example "Female\n16 - 24".
      const colOf = new Map<string, number>();
      rows[headerAt].forEach((h: any, i: number) => {
        const parts = String(h ?? "").split("\n").map((x) => x.trim());
        if (parts.length !== 2) return;
        const sex = parts[0].toLowerCase();
        const age =
          parts[1] === "All Ages" ? "all"
          : parts[1] === "Under 16" ? "under_16"
          : parts[1] === "65+" ? "65_plus"
          : parts[1].replace(/\s*-\s*/, "_");
        colOf.set(`${sex}|${age}`, i);
      });
      expect(colOf.size).toBe(SEXES.length * AGES.length);

      let seen = 0;
      for (const r of rows.slice(headerAt + 1)) {
        if (!r[0] || !r[1]) continue;
        const flow = String(r[0]).trim().toLowerCase().replace(/ /g, "_");
        const period = String(r[1]).trim();
        for (const s of SEXES) {
          const ours = row(g, stem(period), flow, s);
          expect(ours.provisional, period).toBe(markers(period).includes("P"));
          expect(ours.revised, period).toBe(markers(period).includes("R"));
          for (const a of AGES) {
            const cell = r[colOf.get(`${s}|${a}`)!];
            const want = typeof cell === "number" ? cell : null;
            expect(ours.ages[a], `${SHEETS[g]} ${period} ${flow} ${s} ${a}`).toBe(want);
          }
          seen++;
        }
      }
      expect(seen).toBe(data.by_age_sex[g].length);
    });
  }
});
