import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * migrant-journey.json is built by scripts/transform/transform_ho_migrant_journey.py
 * (openpyxl) by summing the MJ_D01 record table of the Home Office's Migrant journey
 * detailed datasets, a 72.7 MB workbook that is not in git. With the raw file present, a
 * second reader here streams the record sheet's XML straight out of the zip and sums it
 * again, so every count in the file is checked. In CI the pinned values stand in: they are
 * the publisher's own MJ_D01 pivot (2020 cohort at the end of 2025) and the shares the
 * 2025 report quotes for that cohort.
 */
const read = (p: string) => JSON.parse(fs.readFileSync(path.resolve(p), "utf8"));
const data = read("src/data/live/migrant-journey.json");
const manifest = read("data/raw/manifests/ho_migrant_journey.json");
const rawPath = path.resolve("data/raw/ho_migrant_journey", data.source_file.name);
const haveRaw = fs.existsSync(rawPath) && spawnSync("unzip", ["-v"]).status === 0;

const DASHES = /[–—]| - |&mdash;|&ndash;/;
const STATUS: Record<string, string> = {
  "Valid leave to remain": "valid_leave",
  "Indefinite leave to remain": "indefinite_leave",
  Expired: "expired",
};

function series(level: string, group = "", type = "", sub = "", cohort = 2020) {
  const hits = data.series.filter(
    (s: any) =>
      s.level === level &&
      (s.initial_leave_type_group ?? "") === group &&
      (s.initial_leave_type ?? "") === type &&
      (s.initial_leave_subgroup ?? "") === sub &&
      s.cohort === cohort,
  );
  expect(hits, `${level} ${group} ${type} ${sub} ${cohort}`).toHaveLength(1);
  return hits[0];
}
const at = (s: any, year: number) => s.by_year.find((y: any) => y.year === year);

describe("Migrant journey stay rates file", () => {
  it("names its source and matches the manifest", () => {
    expect(data.source).toBe("Home Office");
    expect(data.source_title).toMatch(/^Migrant journey: \d{4} report$/);
    expect(data.source_file.sha256).toBe(manifest.current.fileSha256);
    expect(data.source_file.url).toBe(manifest.current.sourceUrl);
    expect(data.table.code).toBe("MJ_D01");
    expect(data.release_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(data.next_release === null || data.next_release > data.release_date).toBe(true);
  });

  it("pins the publisher's pivot and the 2025 report's shares", () => {
    if (data.source_title !== "Migrant journey: 2025 report") return;
    expect(data.release_date).toBe("2026-05-21");
    // MJ_D01 pivot as saved by the publisher: 2020 cohort, end of 2025.
    const work = at(series("group", "Work"), 2025);
    expect(work).toMatchObject({ expired: 41665, indefinite_leave: 30397, valid_leave: 27623, journeys: 99685 });
    expect(at(series("all"), 2025).journeys).toBe(344058);
    expect(at(series("group", "Study"), 2025)).toMatchObject({ expired: 106274, indefinite_leave: 282, valid_leave: 72605 });
    // Migrant journey: 2025 report, work and family sections: 42% of the 2020 Work
    // cohort, 79% of Temporary Worker, 29% of Worker and 14% of Family had expired leave
    // after 5 years; 30% of the Work cohort held ILR.
    expect(Math.round(work.share_expired * 100)).toBe(42);
    expect(Math.round(work.share_indefinite_leave * 100)).toBe(30);
    expect(Math.round(at(series("type", "Work", "Temporary Worker"), 2025).share_expired * 100)).toBe(79);
    expect(Math.round(at(series("type", "Work", "Worker"), 2025).share_expired * 100)).toBe(29);
    expect(Math.round(at(series("group", "Family"), 2025).share_expired * 100)).toBe(14);
  });

  it("adds up: statuses to journeys, shares to counts, types to groups", () => {
    for (const s of data.series) {
      for (const y of s.by_year) {
        expect(y.valid_leave + y.indefinite_leave + y.expired).toBe(y.journeys);
        expect(y.year - s.cohort).toBe(Number(y.years_into_journey.split(" ")[0]));
        for (const f of ["valid_leave", "indefinite_leave", "expired"]) {
          // Rounded to four places in Python, which rounds halves to even.
          expect(Math.abs(y[`share_${f}`] - y[f] / y.journeys)).toBeLessThanOrEqual(0.00005 + 1e-12);
        }
      }
    }
    const sumOf = (rows: any[], cohort: number, year: number) =>
      rows.reduce((t, s) => t + (s.cohort === cohort ? (at(s, year)?.journeys ?? 0) : 0), 0);
    const groups = data.series.filter((s: any) => s.level === "group");
    for (const a of data.series.filter((s: any) => s.level === "all")) {
      for (const y of a.by_year) {
        expect(sumOf(groups, a.cohort, y.year), `${a.cohort} ${y.year}`).toBe(y.journeys);
        for (const g of groups.filter((s: any) => s.cohort === a.cohort)) {
          const types = data.series.filter((s: any) => s.level === "type" && s.initial_leave_type_group === g.initial_leave_type_group);
          const gy = at(g, y.year);
          if (gy) expect(sumOf(types, a.cohort, y.year)).toBe(gy.journeys);
        }
      }
    }
  });

  it("holds route only: no nationality, region or individual figure", () => {
    const keys = new Set<string>();
    const walk = (v: any) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { keys.add(k); walk(x); }
    };
    walk(data.series);
    for (const k of keys) expect(k).not.toMatch(/nationality|region|country/i);
  });

  // Visa names such as "Tier 2 - General", the sheet name "Data - MJ_D01" and the visa
  // list in the publisher's note 13 are kept verbatim; every other string carries no dash.
  it("carries no dashes outside verbatim visa names", () => {
    const strings: string[] = [];
    const walk = (v: any, key = "") => {
      if (typeof v === "string") {
        if (!["initial_leave_type", "initial_leave_subgroup", "record_sheet"].includes(key)) strings.push(v);
      } else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k);
    };
    walk({ ...data, notes: data.notes.filter((n: any) => n.number !== 13) });
    for (const s of strings) expect(DASHES.test(s), s).toBe(false);
  });

  it.runIf(haveRaw)("re-sums every count from the raw record table with a second reader", async () => {
    const unzip = (entry: string) => spawnSync("unzip", ["-p", rawPath, entry], { maxBuffer: 64 * 1024 * 1024 }).stdout.toString("utf8");
    const decode = (s: string) =>
      s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
    const shared = [...unzip("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
      decode([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")),
    );
    const wbXml = unzip("xl/workbook.xml");
    const rid = wbXml.match(/<sheet name="Data - MJ_D01\s*" sheetId="\d+" r:id="(rId\d+)"/)?.[1];
    const target = unzip("xl/_rels/workbook.xml.rels").match(new RegExp(`Id="${rid}"[^>]*Target="([^"]+)"`))?.[1];
    expect(target, "record sheet").toBeTruthy();

    const sums = new Map<string, Record<string, number>>();
    const add = (key: string, status: string, n: number) => {
      const rec = sums.get(key) ?? { valid_leave: 0, indefinite_leave: 0, expired: 0 };
      rec[STATUS[status]] += n;
      sums.set(key, rec);
    };
    let rows = 0;
    await new Promise<void>((resolve, reject) => {
      const p = spawn("unzip", ["-p", rawPath, `xl/${target!.replace(/^\/?xl\//, "")}`]);
      let buf = "";
      p.stdout.setEncoding("utf8");
      p.stdout.on("data", (chunk: string) => {
        buf += chunk;
        let end;
        while ((end = buf.indexOf("</row>")) >= 0) {
          const row = buf.slice(0, end);
          buf = buf.slice(end + 6);
          const cells: Record<string, string> = {};
          for (const c of row.matchAll(/<c r="([A-N])\d+"([^>]*?)(?:\/>|>(?:<v>([^<]*)<\/v>|<is>[\s\S]*?<\/is>)?<\/c>)/g)) {
            if (c[3] === undefined) continue;
            cells[c[1]] = /t="s"/.test(c[2]) ? shared[Number(c[3])] : c[3];
          }
          const cohort = Number(cells.A);
          if (!Number.isInteger(cohort) || cohort < 1900 || !cells.N) continue;
          const [group, type, sub, year, status, n] = [cells.B, cells.C, cells.D, Number(cells.H), cells.I, Number(cells.N)];
          rows++;
          add(`all|||${cohort}|${year}`, status, n);
          add(`group|${group}||${cohort}|${year}`, status, n);
          add(`type|${group}|${type}|${cohort}|${year}`, status, n);
          if (sub !== type) add(`subgroup|${group}|${type}|${sub}|${cohort}|${year}`, status, n);
        }
      });
      p.on("error", reject);
      p.on("close", () => resolve());
    });
    expect(rows).toBe(data.table.rows_read);

    let checked = 0;
    for (const s of data.series) {
      for (const y of s.by_year) {
        const parts = [s.level, s.initial_leave_type_group ?? "", s.initial_leave_type ?? ""];
        if (s.level === "subgroup") parts.push(s.initial_leave_subgroup);
        const key = [...parts, s.cohort, y.year].join("|");
        const want = sums.get(key);
        expect(want, key).toBeTruthy();
        expect({ valid_leave: y.valid_leave, indefinite_leave: y.indefinite_leave, expired: y.expired }, key).toEqual(want);
        checked++;
      }
    }
    expect(checked).toBe(sums.size);
  }, 120_000);
});
