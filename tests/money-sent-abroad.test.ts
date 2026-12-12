/**
 * Money sent abroad: src/data/live/money-sent-abroad.json and the page that reads it.
 *
 * Where the raw files are held (data/raw is gitignored, so not in CI), every ONS and
 * Eurostat value is read again from its file after the hash is checked. Everywhere: the
 * State Bank of Pakistan values equal their stored cells, the series are complete and in
 * order, the break and its notes are carried, the DWP values match the observed lines
 * file, the page types no figure, and nothing people read carries a dash.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import data from "../src/data/live/money-sent-abroad.json";
import observed from "../src/data/live/fiscal-observed-lines.json";
import {
  MAC_REMITTANCES,
  NOT_CHARTED,
  esCountriesLatest,
  renderEurostatSvg,
  renderOnsSvg,
  renderPakistanSvg,
  renderPensionSvg
} from "../src/lib/money-sent-abroad";

const DASHES = /[–—]|\s-\s|&mdash;|&ndash;/;
const manifest = JSON.parse(readFileSync("data/raw/manifests/money_sent_abroad.json", "utf8"));
const rawPath = (key: string) => `data/raw/money_sent_abroad/${manifest.current[key].fileName}`;
const held = (key: string) => existsSync(rawPath(key));
const rawJson = (key: string) => {
  const buf = readFileSync(rawPath(key));
  expect(createHash("sha256").update(buf).digest("hex")).toBe(manifest.current[key].fileSha256);
  return JSON.parse(buf.toString("utf8"));
};

describe("ONS transfers paid and received", () => {
  for (const [side, key] of [["payments", "ons_fkiq"], ["receipts", "ons_fkil"]] as const) {
    const series = data.ons[side];
    it(`${series.cdid} runs year by year with whole £ million values`, () => {
      const years = series.values.map((v) => v.year);
      expect(years[0]).toBeLessThanOrEqual(1987);
      years.forEach((y, i) => i && expect(y).toBe(years[i - 1] + 1));
      series.values.forEach((v) => expect(Number.isInteger(v.value)).toBe(true));
    });
    it.skipIf(!held(key))(`${series.cdid} equals the held ONS file`, () => {
      const raw = rawJson(key);
      expect(raw.description.cdid).toBe(series.cdid);
      expect(series.values).toEqual(raw.years.map((y: { date: string; value: string }) => ({ year: Number(y.date), value: Number(y.value) })));
    });
  }
  it("carries ONS's note 5 and checked the series against Table 5.1", () => {
    expect(data.ons.pink_book.note5.text).toBe("Includes estimates for workers' remittances and for non-profit institutions serving households.");
    expect(data.ons.pink_book.table_5_1_headings.FKIQ).toMatch(/note 5/);
    expect(data.ons.pink_book.years_checked_against_table_5_1.FKIQ).toBeGreaterThanOrEqual(20);
  });
});

describe("State Bank of Pakistan, U.K. row", () => {
  const sbp = JSON.parse(readFileSync("data/manual/sbp-workers-remittances-uk.json", "utf8"));
  it("each value is its stored cell to two decimals, and the build carries it unchanged", () => {
    sbp.values.forEach((v: { stored_value: string; value: number }, i: number) => {
      expect(Math.abs(Number(v.stored_value) - v.value)).toBeLessThanOrEqual(0.005 + 1e-9);
      expect(data.pakistan.values[i].value).toBe(v.value);
    });
  });
  it("runs one fiscal year after another from 1972/73, each from a column headed FY", () => {
    const fys = data.pakistan.values.map((v) => Number(v.fiscal_year.slice(0, 4)));
    expect(data.pakistan.values[0].fiscal_year).toBe("1972/73");
    fys.forEach((y, i) => i && expect(y).toBe(fys[i - 1] + 1));
    sbp.values.forEach((v: { fy_label: string; fiscal_year: string }) => {
      expect(v.fy_label).toMatch(/^FY ?\d\d$/);
      expect(v.fy_label.replace(/\D/g, "")).toBe(v.fiscal_year.slice(-2));
    });
  });
  it("marks the July 2019 change of basis from the State Bank's own note", () => {
    expect(data.pakistan.breaks[0].from).toBe("2019/20");
    expect(Object.values(data.pakistan.notes_verbatim).join(" ")).toMatch(/original country of remitter from July,2019/);
  });
  it("records the file read, its hash and that it is not held", () => {
    expect(data.pakistan.file.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(data.pakistan.read.held).toBe(false);
  });
});

describe("Eurostat personal transfers from the UK", () => {
  it.skipIf(!held("eurostat_bop_rem6_d752_uk"))("every country value equals the held Eurostat file", () => {
    const raw = rawJson("eurostat_bop_rem6_d752_uk");
    const gi = raw.dimension.geo.category.index;
    const ti = raw.dimension.time.category.index;
    const n = Object.keys(ti).length;
    for (const c of data.eurostat.countries) {
      for (const v of c.values) {
        const k = String(gi[c.geo] * n + ti[String(v.year)]);
        expect(v.value).toBe(raw.value[k] ?? null);
      }
    }
  });
  it("orders the latest year's countries largest first, above zero only", () => {
    esCountriesLatest.forEach((c, i) => {
      expect(c.value).toBeGreaterThan(0);
      if (i) expect(c.value).toBeLessThanOrEqual(esCountriesLatest[i - 1].value);
    });
  });
});

describe("DWP State Pension paid abroad", () => {
  it("is the overseas and unknown row of the observed lines file, year for year", () => {
    const src = observed.series.find((s) => s.id === "dwp_state_pension_abroad")!;
    const rows = src.values.filter((v) => /^overseas_and_unknown\.\d{4}\/\d{2}$/.test(v.id));
    expect(data.pension.values.map((v) => [v.period, v.value])).toEqual(rows.map((v) => [v.period, v.value]));
  });
});

describe("The page", () => {
  const page = readFileSync("src/pages/migration/money-sent-abroad.astro", "utf8");
  it("types no figure into the page template", () => {
    const template = page.split(/^---$/m)[2].split("<style")[0];
    const text = template.replace(/\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, " ").replace(/<[^>]+>/g, " ");
    expect(text.match(/\d[\d,.]*/g) ?? []).toEqual([]);
    expect(text).not.toMatch(DASHES);
  });
  it("draws four charts with a title and description each, and no dash", () => {
    for (const svg of [renderOnsSvg("a"), renderPakistanSvg("b"), renderEurostatSvg("c"), renderPensionSvg("d")]) {
      expect(svg).toMatch(/<title id="\w-t">/);
      expect(svg).toMatch(/<desc id="\w-d">/);
      expect(svg).toMatch(/viewBox="0 0 480 \d+"/);
      expect(svg).not.toMatch(DASHES);
    }
  });
  it("marks the Pakistan break in the chart", () => {
    expect(renderPakistanSvg("b")).toMatch(/class="ms-break"/);
  });
  it("quotes the MAC as it reads, and carries no dash in anything people read", () => {
    expect(MAC_REMITTANCES.quote).toContain("1.5%");
    const strings = JSON.stringify([data, MAC_REMITTANCES, NOT_CHARTED]);
    expect(strings).not.toMatch(DASHES);
  });
  it("names no nationality as a sender", () => {
    expect(page).not.toMatch(/diaspora|siphon/i);
  });
});
