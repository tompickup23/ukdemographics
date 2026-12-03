import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AGE_BANDS,
  EMIGRANT_ASSUMPTION,
  ONS_BAND_STARTS,
  PROFILE_TEXT,
  profileText,
  renderProfileSvg,
  residentProfile,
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
  BRITISH_PROJECTION_NOTE,
  journeySource,
  REASONS_TABLE,
  ltimSource,
  reasonsLatest,
  renderReasonsSvg,
  UC_LATEST_MONTH,
  UC_YEAR_EARLIER,
  monthLong,
  ucByStatus,
  ucEmployment,
  ucSource,
  GRANT_TYPES,
  PAYE_LATEST_YEAR,
  PAYE_REQUIRED_CAVEATS,
  fmtGbp,
  fmtGbpM,
  payeRows,
  payeSource,
  JOURNEY_GROUPS,
  STAY_COHORT,
  fmtPct,
  pctOf,
  EU_BREAKDOWN_TABLE,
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
const paye = read("visa-holder-paye.json");
const uc = read("uc-immigration-status.json");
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
      // Printed shares are worked out once from the published counts, not from the stored rounded share.
      const once = (c: number) => `${(Math.round((c * 1000) / last.journeys) / 10).toFixed(1)}%`;
      expect(svg).toContain(`${once(last.valid_leave)} still held valid leave`);
      expect(svg).toContain(`${once(last.indefinite_leave)} held indefinite leave to remain`);
      for (const p of raw.by_year) expect(pctOf(p.expired, p.journeys)).toBe(`${(Math.round((p.expired * 1000) / p.journeys) / 10).toFixed(1)}%`);
      expect(svg).not.toMatch(DASHES);
    }
    expect(pctOf(20776, 20870)).toBe("99.5%");
    expect(pctOf(782, 9362)).toBe("8.4%");
  });
});

describe("PAYE by route", () => {
  it("prints every route's figures for the latest year as the file holds them, in the file's order", () => {
    expect(PAYE_LATEST_YEAR).toBe(paye.years[paye.years.length - 1]);
    for (const gt of GRANT_TYPES) {
      const raw = paye.rows.filter((r: any) => r.grant_type === gt.key);
      const rows = payeRows(gt.key);
      expect(rows).toHaveLength(raw.length);
      raw.forEach((r: any, i: number) => {
        const y = r.by_year.find((x: any) => x.year_ending === PAYE_LATEST_YEAR);
        expect(rows[i].liable).toBe(y.count_with_income_tax_liability);
        expect(rows[i].totalTaxM).toBe(y.total_income_tax_liability_gbp_m);
        expect(rows[i].medianTax).toBe(y.median_income_tax_liability_gbp);
        expect(rows[i].medianEarnings).toBe(y.median_annual_earnings_gbp);
        expect(rows[i].eligible).toBe(y.count_eligible_to_earn);
        expect(rows[i].pctWithPaye).toBe(y.percent_with_paye_earnings);
        expect(rows[i].suppressed).toBe(y.suppressed);
        expect(rows[i].route).not.toMatch(DASHES);
      });
    }
  });

  it("matches the Skilled Worker pin in BUILD_CONTROL", () => {
    if (PAYE_LATEST_YEAR !== "March 2026") return;
    const sw = payeRows("entry_clearance").find((r) => r.route === "Skilled Worker" && r.applicant === "Main Applicant")!;
    expect(sw.liable).toBe(117143);
    expect(fmtGbp(sw.medianTax)).toBe("£6,400");
    expect(fmtGbpM(3015.21)).toBe("£3,015.21m");
  });

  it("has every caveat BUILD_CONTROL requires beside the figures, verbatim from the file", () => {
    for (const c of PAYE_REQUIRED_CAVEATS) {
      const raw = paye.caveats.find((x: any) => x.key === c.key);
      expect(raw, c.key).toBeTruthy();
      expect(payeSource.caveats.find((x) => x.key === c.key)!.text).toBe(raw.text);
    }
  });
});

describe("Universal Credit by immigration status", () => {
  it("prints each DWP category's count for the latest month and a year earlier, in DWP's order", () => {
    expect(UC_LATEST_MONTH).toBe(uc.tables.by_status.last_month);
    expect(monthLong("2026-08")).toBe("August 2026");
    const rows = ucByStatus();
    expect(rows).toHaveLength(uc.by_status.length);
    uc.by_status.forEach((s: any, i: number) => {
      const at = (m: string) => s.months.find((x: any) => x.month === m);
      expect(rows[i].latest).toBe(at(UC_LATEST_MONTH)?.people ?? null);
      expect(rows[i].yearEarlier).toBe(at(UC_YEAR_EARLIER)?.people ?? null);
      expect(rows[i].status).toBe(display(s.immigration_status));
      expect(rows[i].status).not.toMatch(DASHES);
    });
  });

  it("prints the employment table cells as DWP gives them, with DWP's labels and no dashes", () => {
    const rows = ucEmployment();
    const keys = Object.keys(uc.employment_states);
    uc.by_status_nationality_employment.forEach((s: any, i: number) => {
      const m = s.months.find((x: any) => x.month === uc.tables.by_status_nationality_employment.last_month);
      expect(rows[i].cells).toEqual(keys.map((k) => m[k] ?? null));
      expect(rows[i].nationality).not.toMatch(DASHES);
    });
    for (const n of ucSource.notes) expect(n).not.toMatch(DASHES);
    for (const d of ucSource.statusDefinitions) expect(`${d.label} ${d.text}`).not.toMatch(DASHES);
  });
});

describe("reasons for migration", () => {
  it("prints non-EU+ arrivals, departures and net by reason from Table 4b for the pyramid's latest period", () => {
    const r = reasonsLatest();
    const stem = (p: string) => p.replace(/(\s+[PR])+$/, "");
    const raw = (flow: string) => ltim.non_eu_plus_by_reason.find((x: any) => x.flow === flow && stem(x.period) === LATEST_FLOW_PERIOD);
    if (!raw("immigration") || !raw("emigration")) { expect(r).toBeNull(); return; }
    expect(r).not.toBeNull();
    expect(ltim.source).toMatch(new RegExp(`\\b${REASONS_TABLE}\\b`));
    expect(ltimSource.sameWorkbook).toBe(true);
    expect(ltim.source).toMatch(new RegExp(`\\b${EU_BREAKDOWN_TABLE}\\b`));
    expect(r!.all).toEqual({ arrivals: raw("immigration").all_reasons, departures: raw("emigration").all_reasons, net: raw("net_migration").all_reasons });
    for (const row of r!.rows) {
      expect(row.arrivals).toBe(raw("immigration")[row.key]);
      expect(row.departures).toBe(raw("emigration")[row.key]);
      expect(row.net).toBe(raw("net_migration")[row.key]);
    }
    expect(renderReasonsSvg(r!)).not.toMatch(DASHES);
  });
});

describe("copy rules", () => {
  it("maps publisher labels with spaced dashes to labels without", () => {
    expect(display("Dependant - Global Business Mobility")).toBe("Global Business Mobility dependant");
    expect(display("CTA - UK, Ireland, Right of Abode")).toBe("CTA (UK, Ireland, Right of Abode)");
    expect(display("Tier 2 - General")).toBe("Tier 2: General");
    expect(display("self-employment")).toBe("self-employment");
  });

  it("prints no dash in any publisher text the page shows", () => {
    const texts = [
      ...flowSource.notes,
      ...flowSource.tables.map((t) => t.title),
      ...FLOW_GROUPS.map((g) => g.what),
      BRITISH_PROJECTION_NOTE ?? "",
      ...payeSource.caveats.map((c) => `${c.text} ${c.source}`),
      ...payeSource.tables.map((t) => t.title),
      payeSource.title,
      payeSource.nextReleaseNote ?? "",
      ...ucSource.notes,
      ucSource.status,
      ucSource.referenceDay,
      ucSource.title,
      ucSource.table1.title,
      ucSource.table2.title,
      ...Object.values(ucSource.employmentStates),
      ...journeySource.notes.map((n) => n.text),
      ...journeySource.definitions.map((d) => d.text),
      journeySource.tableTitle,
      journeySource.shareNote,
      journeySource.title
    ];
    for (const t of texts) expect(t).not.toMatch(DASHES);
  });

  it("types no figure into the page template", () => {
    const template = page.split(/^---$/m)[2].split("<style")[0];
    // Text between tags, with every {expression} taken out.
    const text = template
      .replace(/<script\b[^>]*\/>/g, "")
      .replace(/<script\b[\s\S]*?<\/script>/g, "")
      .replace(/\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, " ")
      .replace(/<[^>]+>/g, " ");
    expect(text.match(/\d[\d,.]*/g) ?? []).toEqual([]);
    expect(text).not.toMatch(DASHES);
  });
});

describe("OBR age profile of the average resident", () => {
  // Read the stored cells directly, not through the library, and difference them here.
  const stored = JSON.parse(readFileSync("src/data/live/obr-fiscal-profiles.json", "utf8")).frs2024.chart413;
  const cumulative: number[] = stored.series["Representative UK resident"];

  it("is the stored running total at each age less the one before, for ages 0 to 100", () => {
    const p = residentProfile();
    expect(p.map((r) => r.age)).toEqual(stored.ages);
    expect(p).toHaveLength(101);
    p.forEach((r, i) => expect(r.value).toBeCloseTo(i === 0 ? cumulative[0] : cumulative[i] - cumulative[i - 1], 9));
  });

  it("prints to the nearest £100 with the sign in words", () => {
    expect(profileText(-22.527)).toBe("minus £22,500");
    expect(profileText(5.77)).toBe("plus £5,800");
    expect(profileText(0.04)).toBe("£0");
  });

  it("the chart description gives the ages where the line crosses zero, read from the cells", () => {
    const yearly = cumulative.map((v, i) => (i === 0 ? v : v - cumulative[i - 1]));
    const crossings = yearly.flatMap((v, i) => (i > 0 && Math.sign(v) !== Math.sign(yearly[i - 1]) ? [i] : []));
    expect(crossings).toEqual([22, 67]);
    const svg = renderProfileSvg("t");
    expect(svg).toContain(`turns from minus to plus at age ${crossings[0]} and back to minus at age ${crossings[1]}`);
    expect(svg).toContain(`At age 0 the value is ${profileText(yearly[0])}`);
    expect(svg.match(/class="pf-bar"/g)).toHaveLength(101);
  });

  it("marks the ONS band edges the flow tables use", () => {
    const fromBands = AGE_BANDS.map((b) => (b.key === "under_16" ? 0 : Number(b.key.split("_")[0])));
    expect(ONS_BAND_STARTS).toEqual(fromBands);
  });

  it("is never multiplied by the flows: the page library imports no ledger totals", () => {
    const lib = readFileSync("src/lib/arrivals-departures.ts", "utf8");
    expect(lib).not.toMatch(/scenarioTotal|lineTotal|presentValueTo|cumulativeTo|stayerWeight/);
  });

  it("quotes the OBR emigrant assumption word for word as held in the ledger source text", () => {
    expect(EMIGRANT_ASSUMPTION.quote).toBe(
      "concentrated among younger adults with slightly higher employment rates but lower earnings than the average for the UK adult population"
    );
    for (const t of [EMIGRANT_ASSUMPTION.quote, EMIGRANT_ASSUMPTION.title, ...Object.values(PROFILE_TEXT)]) expect(t).not.toMatch(DASHES);
  });
});
