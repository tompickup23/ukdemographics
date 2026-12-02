import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AGE_BANDS,
  BRITISH_METHOD_FROM,
  FLOW_GROUPS,
  FLOW_PERIODS,
  FLOW_SCALE,
  LATEST_FLOW_PERIOD,
  display,
  flowBar,
  flowClientData,
  flowHeadline,
  flowSource,
  flowValue,
  irishInLatest,
  JOURNEY_GROUPS,
  STAY_COHORT,
  fmtPct,
  renderStaySvg,
  stayCurve,
  periodLong,
  renderFlowPyramidSvg,
  tableTitle
} from "../src/lib/arrivals-departures";

// Every headline figure the arrivals and departures page prints is re-read here
// straight from the data files, without going through the lib, and compared.
const read = (p: string) => JSON.parse(readFileSync(new URL(`../src/data/live/${p}`, import.meta.url), "utf8"));
const flows = read("migration-flows.json");
const ltim = read("ons-ltim.json");
const journey = read("migrant-journey.json");
const page = readFileSync(new URL("../src/pages/migration/arrivals-and-departures.astro", import.meta.url), "utf8");

const DASHES = /[–—]|\s-\s|&mdash;|&ndash;/;

describe("flow pyramid figures", () => {
  it("takes the latest period from the file and labels it in words", () => {
    const periods = flows.by_age_sex.british.map((r: any) => r.period);
    expect(LATEST_FLOW_PERIOD).toBe(periods[periods.length - 1]);
    expect(FLOW_PERIODS).toEqual(Array.from(new Set(periods)));
    expect(periodLong("YE Jun 26")).toBe("year ending June 2026");
    expect(periodLong("YE Dec 25 R")).toBe("year ending December 2025");
  });

  it("prints each group's arrivals, departures and net, all ages, as the file gives them", () => {
    const head = flowHeadline();
    expect(head.map((h) => h.key)).toEqual(["british", "eu_plus_visa", "eu_settled", "non_eu_plus"]);
    for (const h of head) {
      const row = (flow: string) =>
        flows.by_age_sex[h.key].find((r: any) => r.period === LATEST_FLOW_PERIOD && r.flow === flow && r.sex === "all");
      expect(h.arrivals).toBe(row("immigration").ages.all);
      expect(h.departures).toBe(row("emigration").ages.all);
      expect(h.net).toBe(row("net_migration").ages.all);
      expect(h.provisional).toBe(row("immigration").provisional);
    }
  });

  it("matches the two figures BUILD_CONTROL pins for the year ending June 2026", () => {
    if (LATEST_FLOW_PERIOD !== "YE Jun 26") return;
    expect(flowValue("british", "YE Jun 26", "emigration", "all", "all")).toBe(245000);
    expect(flowValue("non_eu_plus", "YE Jun 26", "immigration", "all", "all")).toBe(550000);
  });

  it("puts every cell of every table in the period control's data, unchanged", () => {
    const client = flowClientData();
    for (const g of FLOW_GROUPS)
      for (const r of flows.by_age_sex[g.key])
        for (const band of ["all", ...AGE_BANDS.map((b) => b.key)])
          expect(client.groups[g.key][r.period][`${r.flow}|${r.sex}|${band}`]).toBe(r.ages[band] ?? null);
  });

  it("draws every bar on one scale that holds the largest value", () => {
    let max = 0;
    for (const g of FLOW_GROUPS)
      for (const r of flows.by_age_sex[g.key])
        if (r.sex !== "all" && r.flow !== "net_migration") for (const b of AGE_BANDS) max = Math.max(max, r.ages[b.key] ?? 0);
    expect(FLOW_SCALE.max).toBeGreaterThanOrEqual(max);
    expect(FLOW_SCALE.max).toBeLessThan(max * 2);
    expect(flowBar("immigration", 0).width).toBe(0);
    expect(flowBar("emigration", null).width).toBe(0);
    for (const g of FLOW_GROUPS) {
      const svg = renderFlowPyramidSvg(g.key, LATEST_FLOW_PERIOD, `t-${g.key}`);
      expect(svg.match(/data-fp-bar=/g)).toHaveLength(AGE_BANDS.length * 4);
      const v = flowValue(g.key, LATEST_FLOW_PERIOD, "immigration", "male", "25_34");
      expect(svg).toContain(`width="${flowBar("immigration", v).width}" height="11" data-fp-bar="immigration|male|25_34"`);
      expect(svg).not.toMatch(DASHES);
    }
  });

  it("reads the Irish figure and the British method date from ONS's own records", () => {
    const irish = ltim.eu_plus_breakdown.find(
      (r: any) => r.flow === "immigration" && r.period.replace(/(\s+[PR])+$/, "") === LATEST_FLOW_PERIOD
    );
    expect(irishInLatest()).toBe(irish ? irish.irish_nationals : null);
    expect(ltim.methodology).toContain(`from YE ${BRITISH_METHOD_FROM} onwards`);
  });

  it("names the four ONS tables from the file and reads them from the same workbook as ons-ltim.json", () => {
    expect(flowSource.tables.map((t) => t.code)).toEqual(["7a", "7b", "7c", "7d"]);
    expect(flowSource.tables[0].title).toBe(tableTitle(flows.tables.british.title));
    expect(flowSource.tables[0].title).not.toMatch(/\[/);
    expect(flows.source_file.sha256).toBe(ltim.source_file.sha256);
  });
});

describe("stay curves", () => {
  it("keeps the route groups in the table's order and picks the latest cohort followed for ten years after grant", () => {
    const groups = journey.series.filter((s: any) => s.level === "group").map((s: any) => s.initial_leave_type_group);
    expect(JOURNEY_GROUPS).toEqual(Array.from(new Set(groups)));
    const full = journey.series.filter((s: any) => s.level === "all" && s.by_year.length >= 11).map((s: any) => s.cohort);
    expect(STAY_COHORT).toBe(Math.max(...full));
    expect(journey.series.find((s: any) => s.level === "all" && s.cohort === STAY_COHORT + 1).by_year.length).toBeLessThan(11);
  });

  it("prints each share as the file holds it", () => {
    for (const g of JOURNEY_GROUPS) {
      const raw = journey.series.find((s: any) => s.level === "group" && s.initial_leave_type_group === g && s.cohort === STAY_COHORT);
      const pts = stayCurve(g);
      if (!raw) { expect(pts).toBeNull(); continue; }
      expect(pts).toEqual(raw.by_year);
      const last = raw.by_year[raw.by_year.length - 1];
      const svg = renderStaySvg(g, pts!, "t");
      expect(svg).toContain(`${fmtPct(last.share_valid_leave)} still held valid leave`);
      expect(svg).toContain(`${fmtPct(last.share_indefinite_leave)} held indefinite leave to remain`);
      expect(svg).not.toMatch(DASHES);
    }
    expect(fmtPct(0.4516)).toBe("45.2%");
  });
});

describe("copy rules", () => {
  it("maps publisher labels with spaced dashes to labels without", () => {
    expect(display("Dependant - Global Business Mobility")).toBe("Global Business Mobility dependant");
    expect(display("CTA - UK, Ireland, Right of Abode")).toBe("CTA (UK, Ireland, Right of Abode)");
    expect(display("Tier 2 - General")).toBe("Tier 2: General");
    expect(display("self-employment")).toBe("self-employment");
  });

  it("types no figure into the page template", () => {
    const template = page.split(/^---$/m)[2].split("<style")[0];
    // Text between tags, with every {expression} taken out.
    const text = template
      .replace(/<script[\s\S]*?<\/script>/g, "")
      .replace(/\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, " ")
      .replace(/<[^>]+>/g, " ");
    expect(text.match(/\d[\d,.]*/g) ?? []).toEqual([]);
    expect(text).not.toMatch(DASHES);
  });
});
