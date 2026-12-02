import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";

/**
 * visa-holder-paye.json is built by scripts/transform/transform_ho_visa_earnings.py
 * (pandas, odf engine) from the Home Office ODS, which is not in git. When the raw file
 * is present these checks re-read every value with a second reader (SheetJS), so a
 * shifted column or a misread suppression marker fails here. In CI, without the file, the
 * pinned values below stand in: Skilled Worker main applicants, entry clearance, year
 * ending March 2026, table 1.7 IT_EC07 (published 26 November 2026).
 */
const read = (p: string) => JSON.parse(fs.readFileSync(path.resolve(p), "utf8"));
const data = read("src/data/live/visa-holder-paye.json");
const manifest = read("data/raw/manifests/ho_visa_earnings.json");
const rawPath = path.resolve("data/raw/ho_visa_earnings", data.source_file.name);
const haveRaw = fs.existsSync(rawPath);

const DASHES = /[–—]| - |&mdash;|&ndash;/;
const FIELDS = [
  "count_with_paye_earnings",
  "median_annual_earnings_gbp",
  "count_eligible_to_earn",
  "percent_with_paye_earnings",
  "count_with_income_tax_liability",
  "total_income_tax_liability_gbp_m",
  "median_income_tax_liability_gbp",
];

function row(grant: string, subgroup: string, applicant: string) {
  const hits = data.rows.filter(
    (r: any) => r.grant_type === grant && r.visa_type_subgroup === subgroup && r.applicant_type === applicant,
  );
  expect(hits, `${grant} ${subgroup} ${applicant}`).toHaveLength(1);
  return hits[0];
}

describe("visa holder PAYE earnings and Income Tax file", () => {
  it("names its source and matches the manifest", () => {
    expect(data.source).toBe("Home Office");
    expect(data.source_title).toMatch(/^Visa holder earnings, employment and Income Tax statistics, year ending March \d{4}$/);
    expect(data.source_url).toMatch(/^https:\/\/www\.gov\.uk\/government\/statistics\//);
    expect(data.source_file.sha256).toBe(manifest.current.fileSha256);
    expect(data.source_file.name).toBe(manifest.current.fileName);
    expect(data.source_file.url).toBe(manifest.current.sourceUrl);
    expect(data.release_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    if (data.next_release === null) expect(data.next_release_note).toMatch(/To be confirmed/i);
  });

  it("pins Skilled Worker main applicants, entry clearance, year ending March 2026", () => {
    if (data.source_title !== "Visa holder earnings, employment and Income Tax statistics, year ending March 2026") return;
    const y = row("entry_clearance", "Skilled Worker", "Main Applicant").by_year.find((b: any) => b.year_ending === "March 2026");
    expect(y.count_with_income_tax_liability).toBe(117143);
    expect(y.median_income_tax_liability_gbp).toBe(6400);
    expect(y.total_income_tax_liability_gbp_m).toBe(3015.21);
    expect(y.count_eligible_to_earn).toBe(156095);
    expect(y.median_annual_earnings_gbp).toBe(51600);
  });

  it("keeps suppressed cells as null and names them", () => {
    let suppressed = 0;
    for (const r of data.rows) {
      for (const y of r.by_year) {
        const nulls = FIELDS.filter((f) => y[f] === null);
        expect(y.suppressed_fields.sort(), `${r.visa_type_subgroup} ${y.year_ending}`).toEqual(nulls.sort());
        expect(y.suppressed).toBe(nulls.length > 0);
        for (const f of FIELDS) if (y[f] !== null) expect(typeof y[f]).toBe("number");
        suppressed += nulls.length;
      }
    }
    // Table 2.7 has whole rows of [c] (High Potential Individual dependants, extensions).
    expect(suppressed).toBeGreaterThan(0);
  });

  it("is internally consistent", () => {
    for (const r of data.rows) {
      expect(["entry_clearance", "extension_of_stay"]).toContain(r.grant_type);
      expect(["Work", "Study", "Family"]).toContain(r.visa_type_group);
      expect(r.by_year.map((y: any) => y.year_ending)).toEqual(data.years);
      for (const y of r.by_year) {
        if (y.count_with_paye_earnings !== null && y.count_eligible_to_earn !== null) {
          expect(y.count_with_paye_earnings, r.visa_type_subgroup).toBeLessThanOrEqual(y.count_eligible_to_earn);
          // The published percentage is rounded to whole points from the unrounded counts.
          const pct = (100 * y.count_with_paye_earnings) / y.count_eligible_to_earn;
          if (y.percent_with_paye_earnings !== null) expect(Math.abs(pct - y.percent_with_paye_earnings)).toBeLessThanOrEqual(0.51);
        }
        if (y.count_with_income_tax_liability !== null && y.count_with_paye_earnings !== null) {
          expect(y.count_with_income_tax_liability).toBeLessThanOrEqual(y.count_with_paye_earnings);
        }
      }
    }
  });

  it("holds no nationality or industry breakdown and is not ranked by value", () => {
    const text = JSON.stringify(data.rows);
    expect(text).not.toMatch(/nationality|industry/i);
    const order = data.rows.map((r: any) => [r.grant_type, r.visa_type_group, r.visa_type_subgroup, r.applicant_type].join("|"));
    const groups = ["Work", "Study", "Family"];
    const sorted = [...data.rows]
      .sort(
        (a: any, b: any) =>
          Number(a.grant_type !== "entry_clearance") - Number(b.grant_type !== "entry_clearance") ||
          groups.indexOf(a.visa_type_group) - groups.indexOf(b.visa_type_group) ||
          (a.visa_type_subgroup < b.visa_type_subgroup ? -1 : a.visa_type_subgroup > b.visa_type_subgroup ? 1 : 0) ||
          (a.applicant_type < b.applicant_type ? -1 : a.applicant_type > b.applicant_type ? 1 : 0),
      )
      .map((r: any) => [r.grant_type, r.visa_type_group, r.visa_type_subgroup, r.applicant_type].join("|"));
    expect(order).toEqual(sorted);
  });

  // Publisher category labels are kept verbatim, as the repo keeps other Home Office labels
  // ("Dependant - Global Business Mobility"); a page shows them through its own display
  // label. Every other string, prose included, carries no dash.
  it("carries the publisher's caveats as strings, with no dashes outside verbatim labels", () => {
    const keys = data.caveats.map((c: any) => c.key);
    for (const k of ["paye_only", "no_national_insurance", "no_self_assessment", "switch_detection", "settlement_not_detected", "match_rate", "unmatched_counted_as_no_earnings", "lower_bound"]) {
      expect(keys).toContain(k);
    }
    expect(data.caveats.find((c: any) => c.key === "lower_bound").text).toMatch(/best interpreted as lower bounds\.$/);
    for (const c of data.caveats) {
      expect(typeof c.text).toBe("string");
      expect(c.text.length).toBeGreaterThan(20);
    }
    const strings: string[] = [];
    const LABELS = new Set(["visa_type_subgroup"]);
    const walk = (v: any, key = "") => {
      if (typeof v === "string") {
        if (!LABELS.has(key)) strings.push(v);
      } else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => walk(x, Array.isArray(v) ? key : k));
    };
    walk(data);
    for (const s of strings) expect(DASHES.test(s), s).toBe(false);
  });

  it.runIf(haveRaw)("re-reads every value from the raw workbook with a second reader", () => {
    const wb = XLSX.read(fs.readFileSync(rawPath));
    const sheetFor = (code: string) => {
      const names = wb.SheetNames.filter((n) => n.endsWith("_" + code));
      expect(names, code).toHaveLength(1);
      return XLSX.utils.sheet_to_json<any[]>(wb.Sheets[names[0]], { header: 1, raw: true, defval: null });
    };
    const codes: Record<string, string[]> = {
      entry_clearance: ["ME_EC01", "PROP_EC04", "IT_EC07"],
      extension_of_stay: ["ME_EXT01", "PROP_EXT04", "IT_EXT07"],
    };
    const header: Record<string, string> = {
      count_with_paye_earnings: "Count of those found to have PAYE earnings",
      median_annual_earnings_gbp: "Median annual earnings",
      count_eligible_to_earn: "Count of those eligible to earn",
      percent_with_paye_earnings: "Proportion found to have PAYE earnings",
      count_with_income_tax_liability: "Count of those found to have a PAYE Income Tax liability",
      total_income_tax_liability_gbp_m: "Total Income Tax liability",
      median_income_tax_liability_gbp: "Median Income Tax liability",
    };
    let checked = 0;
    for (const [grant, list] of Object.entries(codes)) {
      const rowsOut = data.rows.filter((r: any) => r.grant_type === grant);
      const keysInSheets = new Set<string>();
      for (const code of list) {
        const t = sheetFor(code);
        const h = t.findIndex((r) => r[0] === "Visa type group" && r[1] === "Visa type subgroup");
        const labels = t[h].map((v: any) => String(v ?? "").replace(/\s+/g, " ").trim());
        for (const line of t.slice(h + 1)) {
          if (!line[0]) continue;
          keysInSheets.add(`${line[0]}|${line[1]}|${line[2]}`);
          const out = rowsOut.find((r: any) => r.visa_type_group === line[0] && r.visa_type_subgroup === line[1] && r.applicant_type === line[2]);
          expect(out, `${code} ${line[1]} ${line[2]}`).toBeTruthy();
          for (const y of out.by_year) {
            const yy = y.year_ending.split(" ")[1];
            for (const [field, stem] of Object.entries(header)) {
              const j = labels.findIndex((l: string) => l.startsWith(`${stem} YE Mar ${yy}`));
              if (j < 0) continue;
              const cell = line[j];
              if (cell === "[c]") {
                expect(y[field], `${code} ${line[1]} ${field} ${yy}`).toBeNull();
              } else if (field === "percent_with_paye_earnings") {
                const pct = typeof cell === "number" ? Math.round(cell * 100) : Number(String(cell).replace("%", ""));
                expect(y[field], `${code} ${line[1]} ${yy}`).toBe(pct);
              } else {
                expect(y[field], `${code} ${line[1]} ${field} ${yy}`).toBeCloseTo(Number(cell), 2);
              }
              checked++;
            }
          }
        }
      }
      expect(rowsOut.length).toBe(keysInSheets.size);
    }
    expect(checked).toBe(data.rows.length * data.years.length * FIELDS.length);
  });
});
