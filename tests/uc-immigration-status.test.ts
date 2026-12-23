import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";

/**
 * uc-immigration-status.json is built by scripts/transform/transform_dwp_uc_immigration_status.py
 * (pandas, odf engine) from DWP's ODS, which is not in git. With the raw file present every
 * count is re-read with SheetJS; in CI the pinned values from the 17 November 2026 edition
 * (Tables 1 and 2) stand in, and only while that edition is the one held.
 */
const read = (p: string) => JSON.parse(fs.readFileSync(path.resolve(p), "utf8"));
const data = read("src/data/live/uc-immigration-status.json");
const manifest = read("data/raw/manifests/dwp_uc_immigration_status.json");
const rawPath = path.resolve("data/raw/dwp_uc_immigration_status", data.source_file.name);
const haveRaw = fs.existsSync(rawPath);

const DASHES = /[–—]| - |&mdash;|&ndash;/;
const EMPLOYMENT = ["not_in_paye_or_self_employment", "paye_only", "self_employment_only", "paye_and_self_employment"];
const DWP_GROUPS = ["CTA - UK, Ireland, Right of Abode", "EEA (Excluding Ireland)", "Non-EEA", "No nationality recorded on digital systems"];
const EDITION = "Universal Credit immigration status and nationality statistics: April 2022 to August 2026";

function status(label: string) {
  const hits = data.by_status.filter((r: any) => r.immigration_status === label);
  expect(hits, label).toHaveLength(1);
  return hits[0];
}

describe("Universal Credit by immigration status file", () => {
  it("names its source and matches the manifest", () => {
    expect(data.source).toBe("Department for Work and Pensions");
    expect(data.source_title).toMatch(/^Universal Credit immigration status and nationality statistics: /);
    expect(data.source_file.sha256).toBe(manifest.current.fileSha256);
    expect(data.source_file.url).toBe(manifest.current.sourceUrl);
    expect(data.geography).toBe("Great Britain");
    expect(data.release_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(data.next_release > data.release_date).toBe(true);
    expect(data.statistics_status).toMatch(/statistics in development/);
    expect(data.tables.by_status.notes.length).toBeGreaterThan(5);
  });

  it("pins the 17 November 2026 edition", () => {
    if (data.source_title !== EDITION) return;
    expect(data.release_date).toBe("2026-11-17");
    expect(data.next_release).toBe("2027-02-16");
    const aug26 = (label: string) => status(label).months.find((m: any) => m.month === "2026-08").people;
    expect(aug26("CTA - UK, Ireland, Right of Abode")).toBe(7083698);
    expect(aug26("EU Settlement Scheme")).toBe(736195);
    expect(aug26("Refugee")).toBe(131691);
    const cta = data.by_status_nationality_employment.find(
      (r: any) => r.immigration_status === "CTA - UK, Ireland, Right of Abode" && r.nationality_group === "CTA - UK, Ireland, Right of Abode",
    );
    expect(cta.months.find((m: any) => m.month === "2026-07")).toMatchObject({
      not_in_paye_or_self_employment: 4550170,
      paye_only: 1996704,
      self_employment_only: 419027,
      paye_and_self_employment: 82172,
    });
  });

  it("marks the last three months of each table provisional, and only those", () => {
    for (const rows of [data.by_status, data.by_status_nationality_employment]) {
      for (const r of rows) {
        const months = r.months.map((m: any) => m.month);
        expect(months).toEqual([...months].sort());
        r.months.forEach((m: any, i: number) => expect(m.provisional, `${r.immigration_status} ${m.month}`).toBe(i >= months.length - 3));
      }
    }
  });

  it("keeps DWP's nationality groups as published and holds no individual nationality", () => {
    for (const r of data.by_status_nationality_employment) expect(DWP_GROUPS).toContain(r.nationality_group);
    expect(JSON.stringify(data)).not.toMatch(/"(british|eu_plus|non_eu_plus)"/);
    const statuses = data.by_status.map((r: any) => r.immigration_status);
    expect([...new Set(data.by_status_nationality_employment.map((r: any) => r.immigration_status))]).toEqual(statuses);
  });

  it("has a count or a marked null in every cell", () => {
    for (const r of data.by_status) for (const m of r.months) {
      if (m.people === null) expect(m.marker).toMatch(/^\[[a-z]\]$/);
      else expect(Number.isInteger(m.people)).toBe(true);
    }
    for (const r of data.by_status_nationality_employment) for (const m of r.months) {
      for (const f of EMPLOYMENT) {
        if (m[f] === null) expect(m.markers?.[f], `${r.immigration_status} ${m.month} ${f}`).toMatch(/^\[[a-z]\]$/);
        else expect(Number.isInteger(m[f])).toBe(true);
      }
    }
  });

  // DWP's own category labels ("CTA - UK, Ireland, Right of Abode") are kept verbatim
  // wherever they appear, notes included; every other dash is a failure.
  it("carries no dashes outside DWP's verbatim category labels", () => {
    const labels = [...DWP_GROUPS, ...data.by_status.map((r: any) => r.immigration_status)];
    const strings: string[] = [];
    const walk = (v: any) => {
      if (typeof v === "string") strings.push(v);
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(data);
    for (const s of strings) {
      const stripped = labels.reduce((t, l) => t.split(l).join(""), s);
      expect(DASHES.test(stripped), s).toBe(false);
    }
  });

  it.runIf(haveRaw)("re-reads every count from the raw workbook with a second reader", () => {
    const wb = XLSX.read(fs.readFileSync(rawPath), { cellDates: true });
    const grid = (name: string) => {
      const ws = wb.Sheets[name];
      // DWP styles some text headers with a date format. xlsx 0.20 sheet_to_json reads any
      // cell with a date format as a date, so a text cell would come back null: drop the format.
      for (const [ref, cell] of Object.entries<any>(ws)) if (ref[0] !== "!" && cell?.t === "s") delete cell.z;
      return XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, raw: true, defval: null });
    };
    const ym = (v: any) => {
      if (v instanceof Date) {
        // SheetJS gives midnight local time for a date-only cell; add half a day before reading the month.
        const d = new Date(v.getTime() + 12 * 3600 * 1000);
        return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      }
      throw new Error(`month header ${v}`);
    };
    const num = (v: any) => (typeof v === "number" ? v : /^\s*[\d,]+\s*$/.test(String(v)) ? Number(String(v).replace(/[\s,]/g, "")) : null);
    let checked = 0;

    const t1 = grid("Table_1");
    const h1 = t1.findIndex((r) => r[0] === "Immigration status");
    for (const line of t1.slice(h1 + 1)) {
      if (!line[0]) { if (checked) break; else continue; }
      const out = status(String(line[0]).trim());
      for (let j = 2; j < t1[h1].length; j++) {
        if (t1[h1][j] == null) continue;
        const m = out.months.find((x: any) => x.month === ym(t1[h1][j]));
        expect(m.people, `${line[0]} ${m.month}`).toBe(num(line[j]));
        checked++;
      }
    }
    expect(checked).toBe(data.by_status.length * data.by_status[0].months.length);

    const t2 = grid("Table_2");
    const h2 = t2.findIndex((r) => r[0] === "Immigration status");
    const monthRow = t2[h2 - 1];
    const keys: Record<string, string> = {
      "Not in employment (PAYE) or self-employment": "not_in_paye_or_self_employment",
      "In employment (PAYE) only": "paye_only",
      "In self-employment only": "self_employment_only",
      "In both employment (PAYE) and self-employment": "paye_and_self_employment",
    };
    let st = "";
    let checked2 = 0;
    for (const line of t2.slice(h2 + 2)) {
      if (!line[0] && !line[3]) { if (checked2) break; else continue; }
      if (line[0]) st = String(line[0]).trim();
      const out = data.by_status_nationality_employment.find((r: any) => r.immigration_status === st && r.nationality_group === String(line[3]).trim());
      expect(out, `${st} ${line[3]}`).toBeTruthy();
      let month = "";
      for (let j = 4; j < line.length; j++) {
        if (monthRow[j] != null) month = ym(monthRow[j]);
        const label = String(t2[h2 + 1][j] ?? "").replace(/\s+/g, " ").trim();
        if (!keys[label]) continue;
        const m = out.months.find((x: any) => x.month === month);
        const cell = line[j];
        if (typeof cell === "string" && /^\[[a-z]\]$/.test(cell.trim())) {
          expect(m[keys[label]]).toBeNull();
          expect(m.markers[keys[label]]).toBe(cell.trim());
        } else {
          expect(m[keys[label]], `${st} ${line[3]} ${month} ${label}`).toBe(num(cell));
        }
        checked2++;
      }
    }
    expect(checked2).toBe(data.by_status_nationality_employment.length * data.by_status_nationality_employment[0].months.length * 4);
  });
});
