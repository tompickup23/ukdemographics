import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { changeCounties, changeGroups, changeRegions, regionOfCouncil, REGION_CODES } from "../src/lib/change-areas";
import {
  COMPARE_SHORT,
  flowRows,
  flowSentences,
  flowTotal,
  latestFlow,
  perThousand,
  rateText,
  rateTop,
  renderAreaGridSvg,
  renderFlowsSvg,
  renderRatesSvg,
  spreadLabels
} from "../src/lib/migration-flows";
import {
  CHANGE_BASE_YEAR,
  CHANGE_LATEST_YEAR,
  CHANGE_SOURCE,
  CHANGE_SUM_CSV_COLUMNS,
  CHART_WIDTH,
  ENGLAND_AND_WALES,
  changeCodes,
  changeFor,
  changeSumCsvRows,
  isWhole,
  partsBetween,
  renderYearSvg,
  renderYearsSvg,
  spanSentences,
  textEdges,
  yearParts,
  yearSentences,
  type Change,
  type Drawn
} from "../src/lib/population-change";
import { DASHES, LOADED_WORDS, RANKING_WORDS } from "../src/lib/map";

/**
 * Checks for the arrivals and departures layer and for regions and counties as sums of
 * councils (docs/product/arrivals-departures-by-area-spec-2026-12-02.md).
 *
 * No published figure is pinned: next year's edition must pass without editing this
 * file. The sums are checked against population-estimates.json, which is built from a
 * different ONS workbook by a different script and holds ONS's own county, England and
 * Wales rows.
 */

const read = (p: string) => JSON.parse(fs.readFileSync(path.resolve(p), "utf8"));
const change = read("src/data/live/population-change.json");
const estimates = read("src/data/live/population-estimates.json");
const years: number[] = change.years;
const BURNLEY = "E07000117";
const national = changeFor(ENGLAND_AND_WALES)!;
const councils = changeCodes().map((code) => changeFor(code)!);
const groups = changeGroups();
const everyArea: Change[] = [...councils, ...groups.map((g) => g.change), national];
const compareFor = (c: Change) => (c.code === ENGLAND_AND_WALES ? null : national);

describe("regions and counties as sums of councils", () => {
  it("places every council in exactly one region, and the regions in ONS code order", () => {
    const regions = changeRegions();
    expect(regions.map((r) => r.code)).toEqual(Object.values(REGION_CODES));
    expect([...regions.map((r) => r.code)].sort()).toEqual(regions.map((r) => r.code));
    const placed = regions.flatMap((r) => r.members);
    expect(placed.length).toBe(changeCodes().length);
    expect(new Set(placed).size).toBe(placed.length);
    expect([...placed].sort()).toEqual([...changeCodes()].sort());
  });

  it("gives Wales and England the populations ONS publishes for them, in every year", () => {
    const wales = changeRegions().find((r) => r.code === "W92000004")!.change;
    years.forEach((y, i) => expect(wales.population[i], `Wales ${y}`).toBe(estimates.countries.W92000004.series[y]));
    const english = changeRegions().filter((r) => r.code.startsWith("E12"));
    expect(english.length).toBe(9);
    years.forEach((y, i) => expect(english.reduce((t, r) => t + r.change.population[i], 0), `England ${y}`).toBe(estimates.countries.E92000001.series[y]));
  });

  it("gives Wales and England the latest parts ONS publishes for them (table MYE3)", () => {
    const sums = (rs: Change[]) => {
      const ps = rs.map((r) => partsBetween(r, CHANGE_LATEST_YEAR - 1, CHANGE_LATEST_YEAR));
      const t = (f: (p: (typeof ps)[number]) => number) => ps.reduce((s, p) => s + f(p), 0);
      return [t((p) => p.births), t((p) => p.deaths), t((p) => p.internalNet), t((p) => p.internationalNet), t((p) => p.other)];
    };
    const want = (code: string) => {
      const e = estimates.countries[code].components;
      return [e.births, e.deaths, e.internalMigrationNet, e.internationalMigrationNet, e.other];
    };
    expect(sums([changeRegions().find((r) => r.code === "W92000004")!.change])).toEqual(want("W92000004"));
    expect(sums(changeRegions().filter((r) => r.code.startsWith("E12")).map((r) => r.change))).toEqual(want("E92000001"));
  });

  it("gives every county the population and the latest parts ONS publishes for it", () => {
    const counties = changeCounties();
    expect(counties.length).toBe(Object.keys(estimates.counties).length);
    for (const g of counties) {
      const e = estimates.counties[g.code];
      years.forEach((y, i) => expect(g.change.population[i], `${g.name} ${y}`).toBe(e.series[y]));
      const p = partsBetween(g.change, CHANGE_LATEST_YEAR - 1, CHANGE_LATEST_YEAR);
      expect([p.births, p.deaths, p.internalNet, p.internationalNet, p.other], g.name)
        .toEqual([e.components.births, e.components.deaths, e.components.internalMigrationNet, e.components.internationalMigrationNet, e.components.other]);
    }
  });

  it("adds up in every year, and adds up to England and Wales over all regions", () => {
    for (const g of groups) {
      expect(g.change.sumOf, g.name).toBe(g.members.length);
      expect(isWhole(g.change), g.name).toBe(true);
      for (const p of yearParts(g.change)) {
        expect(p.start + p.natural + p.internalNet + p.internationalNet + p.other, `${g.name} ${p.to}`).toBe(p.end);
      }
    }
    for (const key of ["internationalIn", "internationalOut", "births", "deaths", "other"] as const) {
      national[key].forEach((v, i) => expect(changeRegions().reduce((t, r) => t + r.change[key][i], 0), `${key} ${years[i + 1]}`).toBe(v));
    }
  });

  it("never gives gross UK moves for a summed area, and says where its net flow goes", () => {
    for (const g of groups) {
      const words = yearSentences(g.change).join(" ");
      expect(words, g.name).not.toMatch(/from elsewhere in the UK/);
      expect(words, g.name).toMatch(/Moves to and from the rest of the UK gave/);
      const csv = changeSumCsvRows(g.change);
      expect(Object.keys(csv[0])).toEqual([...CHANGE_SUM_CSV_COLUMNS]);
      expect(Object.keys(csv[0])).not.toContain("internal_in");
      expect(csv.length).toBe(years.length - 1);
    }
    expect(() => changeSumCsvRows(changeFor(BURNLEY)!)).toThrow();
  });

  it("names a region inside a sentence as it is spoken", () => {
    const northWest = changeRegions().find((r) => r.name === "North West")!.change;
    expect(yearSentences(northWest)[0]).toContain("the population of the North West");
    expect(spanSentences(northWest)[0]).toContain("the population of the North West");
    expect(regionOfCouncil(BURNLEY)!.name).toBe("North West");
  });
});

describe("moves in and out of the UK", () => {
  it("reads every count from the data and works the rate out from the two published figures", () => {
    for (const code of changeCodes()) {
      const raw = change.areas[code];
      const rows = flowRows(changeFor(code)!);
      expect(rows.length, code).toBe(years.length - 1);
      rows.forEach((r, i) => {
        expect([r.from, r.to, r.start, r.arrivals, r.departures], `${code} ${r.to}`)
          .toEqual([years[i], years[i + 1], raw.population[i], raw.internationalIn[i], raw.internationalOut[i]]);
        expect(r.net).toBe(r.arrivals - r.departures);
        expect(Math.abs(r.arrivalRate - (raw.internationalIn[i] / raw.population[i]) * 1000)).toBeLessThanOrEqual(0.05 + 1e-9);
        expect(Math.abs(r.departureRate - (raw.internationalOut[i] / raw.population[i]) * 1000)).toBeLessThanOrEqual(0.05 + 1e-9);
      });
    }
    expect(perThousand(1234, 100000)).toBe(12.3);
    expect(rateText(12)).toBe("12.0");
  });

  it("totals the same net figure the population change page gives", () => {
    for (const c of everyArea) {
      const t = flowTotal(c);
      expect(t.net, c.code).toBe(partsBetween(c, CHANGE_BASE_YEAR, CHANGE_LATEST_YEAR).internationalNet);
      expect(latestFlow(c).net, c.code).toBe(partsBetween(c, CHANGE_LATEST_YEAR - 1, CHANGE_LATEST_YEAR).internationalNet);
    }
  });

  it("writes sentences whose every number is in the data or is a rate worked out from it", () => {
    for (const code of changeCodes()) {
      const c = changeFor(code)!;
      const region = regionOfCouncil(code)!.change;
      const allowed = new Set<string>(["1,000", ...years.map(String)]);
      for (const a of [c, region, national]) {
        const l = latestFlow(a);
        allowed.add(rateText(l.arrivalRate));
        allowed.add(rateText(l.departureRate));
      }
      const t = flowTotal(c);
      for (const v of [t.arrivals, t.departures, Math.abs(t.net)]) allowed.add(v.toLocaleString("en-GB"));
      const sentences = flowSentences(c, [region, national]);
      expect(sentences.length).toBe(3);
      for (const s of sentences) {
        for (const m of s.matchAll(/\d+(?:,\d{3})*(?:\.\d+)?/g)) expect(allowed.has(m[0]), `${code}: ${m[0]} in "${s}"`).toBe(true);
      }
    }
    expect(flowSentences(national).length).toBe(2);
    expect(flowSentences(national, [national]).length).toBe(2);
  });

  it("puts no dash, ranking word or loaded verb in anything people read", () => {
    const faults: string[] = [];
    for (const c of everyArea) {
      const a = renderFlowsSvg(c);
      const b = renderRatesSvg(c, compareFor(c));
      for (const t of [...flowSentences(c, [national]), a.alt, b.alt, ...a.texts.map((x) => x.text), ...b.texts.map((x) => x.text)]) {
        if (DASHES.test(t) || RANKING_WORDS.test(t) || LOADED_WORDS.test(t)) faults.push(`${c.code}: ${t}`);
      }
    }
    expect(faults).toEqual([]);
  }, 60_000);
});

const boxOf = (t: Drawn["texts"][number]) => {
  const [x0, x1] = textEdges(t);
  return { x0, x1, y0: t.y - t.size * 0.78, y1: t.y + t.size * 0.22 };
};
type Box = { x0: number; x1: number; y0: number; y1: number };
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

function layoutFaults(d: Drawn, where: string): string[] {
  const faults: string[] = [];
  const boxes = d.texts.map(boxOf);
  boxes.forEach((b, i) => {
    const t = d.texts[i];
    if (b.x0 < 2 || b.x1 > CHART_WIDTH - 2 || b.y0 < 0 || b.y1 > d.height) faults.push(`${where}: "${t.text}" leaves the picture`);
    if (t.size < 9.5) faults.push(`${where}: "${t.text}" is set at ${t.size}`);
    for (let j = i + 1; j < boxes.length; j++) if (overlaps(b, boxes[j])) faults.push(`${where}: "${t.text}" overlaps "${d.texts[j].text}"`);
    for (const m of d.marks) {
      if (overlaps(b, { x0: m.x, x1: m.x + m.width, y0: m.y, y1: m.y + m.height })) faults.push(`${where}: "${t.text}" sits on a mark`);
    }
  });
  return faults;
}

describe("the charts", () => {
  it("keep every label inside the picture, readable, clear of every other label and off every bar, for every area", () => {
    const faults: string[] = [];
    for (const c of everyArea) {
      faults.push(...layoutFaults(renderFlowsSvg(c), `${c.code} flows`), ...layoutFaults(renderRatesSvg(c, compareFor(c)), `${c.code} rates`));
    }
    // The summed areas also draw the two population change charts.
    for (const g of groups) faults.push(...layoutFaults(renderYearSvg(g.change), `${g.code} year`), ...layoutFaults(renderYearsSvg(g.change), `${g.code} years`));
    faults.push(...layoutFaults(renderAreaGridSvg(changeRegions().map((r) => r.change), "Regions of England, and Wales"), "grid"));
    expect(faults.slice(0, 20)).toEqual([]);
  }, 120_000);

  it("keep every column and every line inside its panel", () => {
    for (const c of everyArea) {
      const rows = flowRows(c);
      const top = rateTop(Math.max(...rows.flatMap((r) => [r.arrivalRate, r.departureRate])));
      expect(top, c.code).toBeGreaterThanOrEqual(1);
      for (const r of rows) expect(r.arrivalRate <= top && r.departureRate <= top, `${c.code} ${r.to}`).toBe(true);
      const d = renderFlowsSvg(c);
      for (const m of d.marks) expect(m.y >= 0 && m.y + m.height <= d.height && m.x >= 0 && m.x + m.width <= CHART_WIDTH, c.code).toBe(true);
    }
  });

  it("print the latest rates exactly as the sentences give them, and label the comparison line", () => {
    for (const c of councils) {
      const texts = renderRatesSvg(c, national).texts.map((t) => t.text);
      const l = latestFlow(c);
      const n = latestFlow(national);
      expect(texts, c.code).toContain(rateText(l.arrivalRate));
      expect(texts, c.code).toContain(rateText(l.departureRate));
      expect(texts, c.code).toContain(`${COMPARE_SHORT} ${rateText(n.arrivalRate)}`);
      expect(texts, c.code).toContain(`${COMPARE_SHORT} ${rateText(n.departureRate)}`);
      expect(texts, c.code).toContain(`England and Wales (${COMPARE_SHORT})`);
    }
    expect(renderRatesSvg(national, null).svg).not.toContain("stroke-dasharray");
  });

  it("tell the two lines apart by line style as well as by colour", () => {
    const d = renderRatesSvg(changeFor(BURNLEY)!, national);
    expect((d.svg.match(/class="if-compare"[^>]*stroke-dasharray/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(d.svg).not.toMatch(/class="if-line"[^>]*stroke-dasharray/);
  });

  it("are named, with a title and a description that give the source", () => {
    const burnley = changeFor(BURNLEY)!;
    for (const d of [renderFlowsSvg(burnley), renderRatesSvg(burnley, national), renderAreaGridSvg(changeRegions().map((r) => r.change), "Regions of England, and Wales")]) {
      expect(d.svg).toMatch(/^<svg [^>]*role="img"[^>]*aria-labelledby="[^"]+-title [^"]+-desc"/);
      expect(d.svg).toContain(`table ${CHANGE_SOURCE.table}`);
      expect(d.alt).toContain("Source: ONS");
    }
  });

  it("keeps two line-end labels apart, in order and inside the panel", () => {
    expect(spreadLabels(10, 40, 12, 0, 100)).toEqual([10, 40]);
    const [a, b] = spreadLabels(50, 52, 12, 0, 100);
    expect(b - a).toBe(12);
    const [c, d] = spreadLabels(52, 50, 12, 0, 100);
    expect(c - d).toBe(12);
    const [e, f] = spreadLabels(99, 100, 12, 0, 100);
    expect(f).toBeLessThanOrEqual(100);
    expect(f - e).toBe(12);
  });
});
