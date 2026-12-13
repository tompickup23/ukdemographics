/**
 * The British emigration finding, src/content/findings/british-emigration-180k-undercount.md.
 *
 * Figures the site's own migration data holds (src/data/live/ons-ltim.json, built from
 * ONS's November 2026 LTIM workbook) are read from that file, so the finding and the
 * /migration/ page cannot drift apart. Figures that are only in an ONS article's chart
 * data, an older edition of the dataset or ONS text are pinned in
 * tests/fixtures/british-emigration-sources.json with document, table and sha256. The
 * test then checks the arithmetic the piece does on them and that the piece prints each
 * figure.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import ltim from "../src/data/live/ons-ltim.json";
import src from "./fixtures/british-emigration-sources.json";

const raw = readFileSync(
  join(process.cwd(), "src", "content", "findings", "british-emigration-180k-undercount.md"),
  "utf8"
);
const [, frontmatter, body] = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)!;
// Blockquote markers and line breaks removed, so a quote wrapped across lines still matches.
const text = (frontmatter + "\n" + body).replace(/\n>\s?/g, " ").replace(/\s+/g, " ");
const fmt = (n: number) => Math.abs(n).toLocaleString("en-GB");

type Row = { period: string; flow: string; value: number };
const series = ltim.time_series_by_nationality as Record<string, Row[]>;
const value = (nat: string, flow: string, period: string): number => {
  const row = series[nat].find((r) => r.flow === flow && r.period.replace(/(\s+[PR])+$/, "") === period);
  if (!row) throw new Error(`no ${nat} ${flow} ${period} in ons-ltim.json`);
  return row.value;
};

describe("British emigration finding: figures the site's migration data holds", () => {
  it("reads the November 2026 workbook", () => {
    expect(ltim.source_file.sha256).toBe("589660bb050a4706aecb79c5615e2cdac1cb259b3d76ee67d774c1b47127cafc");
    expect(ltim.release_date).toBe("2026-11-26");
  });

  it.each([
    ["YE Dec 21", 233000],
    ["YE Dec 22", 247000],
    ["YE Dec 23", 255000],
    ["YE Dec 24", 257000]
  ])("British emigration %s is %i, as in the November 2025 column of the table", (period, expected) => {
    expect(value("british", "emigration", period)).toBe(expected);
    expect(src.improving_nov2025_fig03.british_emigration[period as "YE Dec 24"].nov2025).toBe(expected);
    expect(text).toContain(fmt(expected));
  });

  it("British net migration for the three completed years matches the table", () => {
    for (const p of ["YE Dec 21", "YE Dec 22", "YE Dec 23"] as const) {
      expect(value("british", "net_migration", p)).toBe(src.improving_nov2025_fig03.british_net_migration[p].nov2025);
    }
  });

  it("net migration fell from 848,000 to 331,000 between the years ending December 2023 and 2024, 517,000", () => {
    const y23 = value("all", "net_migration", "YE Dec 23");
    const y24 = value("all", "net_migration", "YE Dec 24");
    expect([y23, y24]).toEqual([848000, 331000]);
    expect(y23 - y24).toBe(517000);
    for (const n of [y23, y24, y23 - y24]) expect(text).toContain(fmt(n));
  });

  it("the revised peak is 944,000 in the year ending March 2023", () => {
    expect(value("all", "net_migration", "YE Mar 23")).toBe(944000);
    expect(text).toContain("944,000 in YE March 2023");
  });

  it("the year ending June 2026 British figures", () => {
    expect(value("british", "immigration", "YE Jun 26")).toBe(109000);
    expect(value("british", "emigration", "YE Jun 26")).toBe(245000);
    expect(value("british", "net_migration", "YE Jun 26")).toBe(-137000);
    expect(text).toContain("245,000 British nationals emigrated and 109,000 arrived");
    expect(text).toContain("negative 137,000");
  });

  it("the 90% interval around British emigration, year ending December 2024", () => {
    const u = ltim.uncertainty_intervals.find((r) => r.flow === "emigration" && r.period === "YE Dec 24")!;
    expect(u.british).toEqual({ estimate: 257000, lower: 243000, upper: 272000 });
    expect(ltim.uncertainty.level_percent).toBe(90);
    expect(ltim.uncertainty.ons_note).toContain("mainly quantifying uncertainty associated with adjustments");
    expect(text).toContain("90% interval of 243,000 to 272,000");
  });
});

describe("British emigration finding: figures from ONS documents outside the live data", () => {
  const t5 = src.ltim_may2026_table5["YE Dec 24"];
  const fig03 = src.improving_nov2025_fig03;
  const fig02 = src.improving_nov2025_fig02.net_migration_all;

  it("77,000 to 257,000 is in Table 5 of May 2026 and in the November 2025 figure data", () => {
    expect([t5["May 25"].emigration_british, t5["Nov 25"].emigration_british]).toEqual([77000, 257000]);
    expect(fig03.british_emigration["YE Dec 24"]).toEqual({ may2025: 77000, nov2025: 257000 });
    expect(t5["May 26"].emigration_british).toBe(value("british", "emigration", "YE Dec 24"));
    expect(text).toMatch(/stat_value: "77,000 → 257,000"/);
  });

  it("the difference is 180,000", () => {
    expect(fig03.british_emigration["YE Dec 24"].nov2025 - fig03.british_emigration["YE Dec 24"].may2025).toBe(180000);
    expect(text).toContain("The difference is 180,000");
  });

  it("the old estimates for June 2021 to December 2024 ranged from 76,000 to 135,000", () => {
    const old = Object.values(fig03.british_emigration).map((v) => v.may2025);
    expect(Math.min(...old)).toBe(76000);
    expect(Math.max(...old)).toBe(135000);
    expect(text).toContain("ranged from 76,000 to 135,000");
  });

  it("each calendar year row in the table is printed", () => {
    for (const p of ["YE Dec 21", "YE Dec 22", "YE Dec 23", "YE Dec 24"] as const) {
      const e = fig03.british_emigration[p];
      const n = fig03.british_net_migration[p];
      const sign = (x: number) => (x > 0 ? `+${fmt(x)}` : `-${fmt(x)}`);
      expect(text).toContain(`| ${fmt(e.may2025)} | ${fmt(e.nov2025)} | ${sign(n.may2025)} | ${sign(n.nov2025)} |`);
    }
  });

  it("ONS's 650,000 four-year emigration revision agrees with the yearly rows to within rounding", () => {
    const sum = (["YE Dec 21", "YE Dec 22", "YE Dec 23", "YE Dec 24"] as const)
      .map((p) => fig03.british_emigration[p].nov2025 - fig03.british_emigration[p].may2025)
      .reduce((a, b) => a + b, 0);
    expect(Math.abs(sum - src.improving_nov2025_text.british_emigration_revision_4yr)).toBeLessThanOrEqual(2000);
    expect(text).toContain("650,000");
    expect(text).toContain("344,000");
  });

  it("British immigration for December 2024 went from 60,000 to 143,000", () => {
    expect(fig03.british_immigration["YE Dec 24"]).toEqual({ may2025: 60000, nov2025: 143000 });
    expect(t5["May 25"].immigration_british).toBe(60000);
    expect(t5["Nov 25"].immigration_british).toBe(143000);
    expect(text).toContain("from 60,000 to 143,000");
  });

  it("net migration for December 2024 went from 431,000 to 345,000, and the parts add up", () => {
    expect(fig02["YE Dec 24"]).toEqual({ may2025: 431000, nov2025: 345000 });
    expect([t5["May 25"].net_all, t5["Nov 25"].net_all]).toEqual([431000, 345000]);
    const parts = {
      british: t5["Nov 25"].net_british - t5["May 25"].net_british,
      eu: t5["Nov 25"].net_eu_plus - t5["May 25"].net_eu_plus,
      nonEu: t5["Nov 25"].net_non_eu_plus - t5["May 25"].net_non_eu_plus
    };
    expect(parts).toEqual({ british: -97000, eu: 27000, nonEu: -16000 });
    expect(parts.british + parts.eu + parts.nonEu).toBe(345000 - 431000);
    expect(text).toContain("Of the 86,000 revision, British nationals account for a fall of 97,000, EU+ nationals a rise of 27,000 and non-EU+ nationals a fall of 16,000");
  });

  it("the completed December 2024 estimate is the live figure, and 100,000 below the first", () => {
    expect(src.ltim_may2026_table5.table1_C167_net_all_YE_Dec_24).toBe(value("all", "net_migration", "YE Dec 24"));
    expect(t5["May 25"].net_all - t5["May 26"].net_all).toBe(100000);
  });

  it("906,000 and 944,000 are for different periods", () => {
    expect(fig02["YE Jun 23"].may2025).toBe(906000);
    expect(fig02["YE Mar 23"].nov2025).toBe(944000);
    expect(text).toContain("906,000 in YE June 2023");
  });

  it("on the May 2025 figures net migration fell from 860,000 to 431,000", () => {
    expect(fig02["YE Dec 23"].may2025).toBe(860000);
    expect(text).toContain("fell from 860,000 in the year ending December 2023 to 431,000");
  });

  it("the November 2023 back series for British nationals, 2012 to 2021", () => {
    const b = src.estimating_2012_to_2021;
    // ONS works on unrounded figures: 1,527,000 less 1,094,000 is 433,000 on the rounded ones,
    // and ONS prints 434,000 in Table 1 and in section 4.
    expect(Math.abs(b.british_emigration_updated - b.british_emigration_previous - b.british_emigration_difference)).toBeLessThanOrEqual(1000);
    expect(text).toContain("from 1,094,000 to 1,527,000, an increase of 434,000");
    expect(text).toContain("from negative 317,000 to negative 787,000");
    expect(text).toContain(b.section_4_quote);
  });

  it("quotes ONS and the Migration Observatory word for word", () => {
    for (const q of src.emigration_explained_may2026.quotes) expect(text).toContain(q);
    expect(text).toContain(src.migration_observatory_21may2026.quote);
  });
});

describe("British emigration finding: editorial rules", () => {
  it("no headline that says people were erased, and no card percentage", () => {
    const headline = frontmatter.match(/^headline: "(.*)"$/m)![1];
    expect(headline).not.toMatch(/erase/i);
    expect(frontmatter).not.toMatch(/stat_value: "\+?234%"/);
  });

  it("names no Home Secretary", () => {
    expect(text).not.toMatch(/Cleverly|Cooper|Braverman|Mahmood/);
  });

  it("no dashes used as dashes", () => {
    for (const line of raw.split("\n")) {
      expect(line.replace(/^\s*>?\s*- /, ""), line).not.toMatch(/[‒–—―−]| - |&mdash;|&ndash;/);
    }
  });
});
