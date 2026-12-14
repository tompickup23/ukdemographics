import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  MOVES_CSV_COLUMNS,
  MOVES_GROUPS,
  MOVES_LATEST_YEAR,
  MOVES_QUOTES,
  MOVES_SOURCE_LINE,
  NAMED_THRESHOLD,
  councilRows,
  movesGap,
  groupRows,
  homeGroup,
  movesCodes,
  movesCsvRows,
  movesSentences,
  movesTotal,
  namedCouncils
} from "../src/lib/internal-migration";
import { CHANGE_LATEST_YEAR, changeFor } from "../src/lib/population-change";
import { getCouncil, groupsOfType } from "../src/lib/areas/registry";
import { DASHES } from "../src/lib/map";

/**
 * Moves within the UK by origin and destination (ONS, Internal migration in England and
 * Wales, tables T1 and T2 of each year). The spot values are cells read in the held
 * workbooks on 14 December 2026; every other check re-reads the built JSON, so a new
 * edition fails only those pins, which name the sheet and cell to read again.
 */

const read = (p: string) => JSON.parse(fs.readFileSync(path.resolve(p), "utf8"));
const data = read("src/data/live/internal-migration.json");
const change = read("src/data/live/population-change.json");
const inputs = read("data/model/INPUTS.json");
const merged = Object.keys(read("src/data/live/census-2011-successors.json").areas).sort();
const SCOTLAND = "S92000003";
const NORTHERN_IRELAND = "N92000002";
const WALES = "W92000004";
const BURNLEY = "E07000117";
const PENDLE = "E07000122";
const CARDIFF = "W06000015";
const BRISTOL = "E06000023";
const MANCHESTER = "E08000003";
const BARNSLEY = "E08000016";
const SHEFFIELD = "E08000019";
const last = data.years.length - 1;
const pIndex = new Map<string, number>(data.partners.map((c: string, i: number) => [c, i]));
/** Moves from origin to dest in the latest year, from the matrix rows held. */
const cell = (dest: string, origin: string) => data.areas[dest].latestIn[pIndex.get(origin)!];

describe("internal-migration.json", () => {
  it("covers every council of population-change.json and nothing else", () => {
    expect(Object.keys(data.areas).sort()).toEqual(Object.keys(change.areas).sort());
    expect(movesCodes().length).toBe(Object.keys(change.areas).length);
  });

  it("runs every year from mid-2012 to the latest year of the population change file", () => {
    expect(data.years[0]).toBe(2012);
    expect(data.latestYear).toBe(CHANGE_LATEST_YEAR);
    data.years.forEach((y: number, i: number) => expect(y).toBe(2012 + i));
    for (const a of Object.values<any>(data.areas)) {
      for (const k of ["in", "out", "groupsIn", "groupsOut"]) expect(a[k]).toHaveLength(data.years.length);
      expect(a.latestIn).toHaveLength(data.partners.length);
    }
  });

  it("names each workbook by the hash INPUTS.json holds for it", () => {
    const held = new Map(inputs.inputs.filter((i: any) => i.id.startsWith("ons_internal_migration_")).map((i: any) => [path.basename(i.path), i.sha256]));
    expect(data.source.editions.length).toBe(held.size);
    for (const e of data.source.editions) expect(e.sha256).toBe(held.get(e.file));
    expect(data.source.editions.flatMap((e: any) => e.years).sort()).toEqual(data.years);
  });

  it("carries no dash characters", () => {
    expect(fs.readFileSync("src/data/live/internal-migration.json", "utf8")).not.toMatch(DASHES);
  });

  it("quotes ONS in words its notes use", () => {
    expect(MOVES_QUOTES.methods).toBe("The estimates are produced using a range of administrative data sources.");
    expect(MOVES_QUOTES.definition.startsWith("Internal migration is defined as residential moves between different local authorities")).toBe(true);
  });
});

describe("spot values read in the workbooks", () => {
  it("matches cells of IM2025-T2 (internalmigration2025tables.xlsx)", () => {
    expect(data.latestYear).toBe(2025);
    expect(cell(BURNLEY, PENDLE)).toBe(1391); // IM2025-T2!EN147: Pendle to Burnley
    expect(cell(PENDLE, BURNLEY)).toBe(1284); // IM2025-T2!EI152: Burnley to Pendle
    expect(cell(BURNLEY, SCOTLAND)).toBe(50); // IM2025-T2!LI147: Scotland to Burnley
    expect(cell(MANCHESTER, BURNLEY)).toBe(156); // IM2025-T2!EI240: Burnley to Manchester
    expect(cell(CARDIFF, BRISTOL)).toBe(944); // IM2025-T2!Y320: Bristol to Cardiff
    expect(cell(BRISTOL, CARDIFF)).toBe(1024); // IM2025-T2!KZ33: Cardiff to Bristol
    expect(cell(BARNSLEY, SHEFFIELD)).toBe(1674); // IM2025-T2!IN253: Sheffield to Barnsley, on the earlier codes
  });

  it("matches cells of IM2025-T1 and IM2012-T1a", () => {
    expect(data.areas[BURNLEY].in[last]).toBe(6160); // IM2025-T1!C146
    expect(data.areas[BURNLEY].out[last]).toBe(5254); // IM2025-T1!D146
    expect(data.areas[CARDIFF].in[last]).toBe(25378); // IM2025-T1!C319
    expect(data.areas[CARDIFF].out[last]).toBe(27543); // IM2025-T1!D319
    expect(data.areas[BURNLEY].in[0]).toBe(3816); // internalmigrationbackseries2012to2021.xlsx IM2012-T1a!C142
    expect(data.areas[BURNLEY].out[0]).toBe(4099); // IM2012-T1a!D142
  });
});

describe("reconciliation with table MYEB3", () => {
  const flowIndex = (year: number) => change.years.indexOf(year) - 1;

  it("lists as merged exactly the councils formed since 2011", () => {
    expect(data.reconciliation.mergedCouncils).toEqual(merged);
  });

  it("agrees on the net within 1 move for every council and year", () => {
    for (const [code, a] of Object.entries<any>(data.areas)) {
      const m = change.areas[code];
      data.years.forEach((y: number, i: number) => {
        const j = flowIndex(y);
        expect(Math.abs(a.in[i] - a.out[i] - (m.internalIn[j] - m.internalOut[j])), `${code} ${y}`).toBeLessThanOrEqual(1);
      });
    }
  });

  it("agrees on moves in and out within 1, or for merged councils within the stated limit", () => {
    for (const [code, a] of Object.entries<any>(data.areas)) {
      const m = change.areas[code];
      const limit = merged.includes(code) ? data.reconciliation.mergedGrossLimit : 1;
      data.years.forEach((y: number, i: number) => {
        const j = flowIndex(y);
        expect(Math.abs(a.in[i] - m.internalIn[j]), `${code} ${y} in`).toBeLessThanOrEqual(limit);
        expect(Math.abs(a.out[i] - m.internalOut[j]), `${code} ${y} out`).toBeLessThanOrEqual(limit);
      });
    }
  });

  it("gives the page the gap between the two tables for every council", () => {
    for (const code of Object.keys(data.areas)) {
      const g = movesGap(code);
      expect(g.merged).toBe(merged.includes(code));
      if (!g.merged) expect(Math.max(Math.abs(g.movesIn), Math.abs(g.movesOut)), code).toBeLessThanOrEqual(1);
      expect(Math.abs(g.movesIn - g.movesOut), code).toBeLessThanOrEqual(1);
    }
    expect(merged.some((c) => movesGap(c).movesIn !== 0)).toBe(true);
  });

  it("has area sums within the rounding of each cell of ONS's totals", () => {
    const cells = data.partners.length - 1;
    for (const [code, a] of Object.entries<any>(data.areas)) {
      data.years.forEach((y: number, i: number) => {
        const sumIn = a.groupsIn[i].reduce((s: number, v: number) => s + v, 0);
        const sumOut = a.groupsOut[i].reduce((s: number, v: number) => s + v, 0);
        expect(Math.abs(sumIn - a.in[i]), `${code} ${y}`).toBeLessThanOrEqual(Math.min(cells / 2, data.reconciliation.largestGaps.rowRounding));
        expect(Math.abs(sumOut - a.out[i]), `${code} ${y}`).toBeLessThanOrEqual(Math.min(cells / 2, data.reconciliation.largestGaps.rowRounding));
      });
    }
  });

  it("builds the latest year's areas from the matrix rows it holds", () => {
    const groupOf = (code: string) => {
      if (code === SCOTLAND || code === NORTHERN_IRELAND) return code;
      const c = getCouncil(code)!;
      return c.country === WALES ? WALES : c.region!;
    };
    for (const code of Object.keys(data.areas)) {
      const gin = MOVES_GROUPS.map(() => 0);
      const gout = MOVES_GROUPS.map(() => 0);
      data.partners.forEach((p: string) => {
        if (p === code) return;
        const k = MOVES_GROUPS.findIndex((g) => g.code === groupOf(p));
        gin[k] += cell(code, p);
        if (p !== SCOTLAND && p !== NORTHERN_IRELAND) gout[k] += cell(p, code);
      });
      expect(gin, code).toEqual(data.areas[code].groupsIn[last]);
      // Moves to Scotland and Northern Ireland are their own rows of the matrix, which the file does not hold.
      expect(gout.slice(0, -2), code).toEqual(data.areas[code].groupsOut[last].slice(0, -2));
    }
  });
});

describe("order", () => {
  it("lists the areas as ONS's region table does: regions in code order, then Wales, Scotland, Northern Ireland", () => {
    const regions = groupsOfType("region").map((g) => g.code).sort();
    expect(MOVES_GROUPS.map((g) => g.code)).toEqual([...regions, WALES, SCOTLAND, NORTHERN_IRELAND]);
    for (const code of [BURNLEY, CARDIFF]) expect(groupRows(code).map((r) => r.code)).toEqual(MOVES_GROUPS.map((g) => g.code));
  });

  it("lists the named councils A to Z by the name the page shows", () => {
    for (const code of movesCodes()) {
      const labels = councilRows(code).map((r) => r.label);
      expect(labels, code).toEqual([...labels].sort((a, b) => a.localeCompare(b, "en-GB")));
    }
  });
});

describe("page figures", () => {
  it("re-reads every area row and total from the JSON", () => {
    for (const code of movesCodes()) {
      const a = data.areas[code];
      groupRows(code).forEach((r, k) => {
        expect(r.movesIn).toBe(a.groupsIn[last][k]);
        expect(r.movesOut).toBe(a.groupsOut[last][k]);
        expect(r.net).toBe(r.movesIn - r.movesOut);
      });
      expect(groupRows(code).filter((r) => r.own).map((r) => r.code)).toEqual([homeGroup(code).code]);
      const t = movesTotal(code);
      expect([t.movesIn, t.movesOut]).toEqual([a.in[last], a.out[last]]);
    }
  });

  it("lists named councils at or above the threshold and adds up the rest", () => {
    for (const code of [BURNLEY, CARDIFF, MANCHESTER, BARNSLEY]) {
      const all = councilRows(code);
      const { named, rest, restCount } = namedCouncils(code);
      expect(named.every((r) => r.movesIn + r.movesOut >= NAMED_THRESHOLD)).toBe(true);
      expect(named.length + restCount).toBe(all.length);
      expect(rest.movesIn + named.reduce((s, r) => s + r.movesIn, 0)).toBe(all.reduce((s, r) => s + r.movesIn, 0));
      for (const r of all) {
        expect(r.movesIn).toBe(cell(code, r.code));
        expect(r.movesOut).toBe(cell(r.code, code));
      }
    }
    expect(namedCouncils(BURNLEY).named.find((r) => r.code === PENDLE)).toMatchObject({ movesIn: 1391, movesOut: 1284, net: 107 });
  });

  it("puts only figures from the data in the sentences", () => {
    for (const code of [BURNLEY, CARDIFF]) {
      const text = movesSentences(code).join(" ");
      const t = movesTotal(code);
      const own = groupRows(code).find((r) => r.own)!;
      const sn = groupRows(code).filter((r) => r.code === SCOTLAND || r.code === NORTHERN_IRELAND);
      const allowed = new Set(
        [t.movesIn, t.movesOut, own.movesIn, own.movesOut, sn[0].movesIn + sn[1].movesIn, sn[0].movesOut + sn[1].movesOut, MOVES_LATEST_YEAR].map((v) => v.toLocaleString("en-GB"))
      );
      allowed.add(String(MOVES_LATEST_YEAR));
      for (const m of text.matchAll(/\d[\d,]*/g)) expect(allowed.has(m[0]), `${code}: ${m[0]}`).toBe(true);
      expect(text).toContain(changeFor(code)!.name);
      expect(text).not.toMatch(DASHES);
    }
  });

  it("gives the page only whole numbers, for every council", () => {
    // InternalMoves.astro prints groupRows, movesTotal, namedCouncils and the sums of
    // groupRows for the latest year, and the gap note reads movesGap. None may carry a
    // decimal, whatever the data holds for earlier years.
    expect(Number.isInteger(MOVES_LATEST_YEAR)).toBe(true);
    const bad: string[] = [];
    for (const code of movesCodes()) {
      const groups = groupRows(code);
      const { named, rest, restCount } = namedCouncils(code);
      const figures = [
        ...[...groups, movesTotal(code), ...named, rest].flatMap((r) => [r.movesIn, r.movesOut, r.net]),
        groups.reduce((t, r) => t + r.movesIn, 0),
        groups.reduce((t, r) => t + r.movesOut, 0),
        restCount,
        named.length,
        movesGap(code).movesIn,
        movesGap(code).movesOut
      ];
      for (const v of figures) if (!Number.isInteger(v)) bad.push(`${code}: ${v}`);
      const text = movesSentences(code).join(" ");
      if (/\d\.\d/.test(text)) bad.push(`${code}: ${text}`);
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it("names the publisher, dataset, tables and date", () => {
    expect(MOVES_SOURCE_LINE).toBe("ONS, Internal migration in England and Wales, year ending June 2025, tables IM2025-T1 and IM2025-T2, published 29 July 2026");
  });
});

describe("CSV", () => {
  it("gives every year's areas and total, then the latest year's councils, all from the JSON", () => {
    const rows = movesCsvRows(BURNLEY);
    const totals = rows.filter((r) => r.partner_kind === "total");
    expect(totals.map((r) => r.to_mid_year)).toEqual(data.years);
    totals.forEach((r, i) => {
      expect(r.moves_in).toBe(data.areas[BURNLEY].in[i]);
      expect(r.moves_out).toBe(data.areas[BURNLEY].out[i]);
    });
    expect(rows.filter((r) => r.partner_kind === "region" || r.partner_kind === "country")).toHaveLength(data.years.length * MOVES_GROUPS.length);
    const councils = rows.filter((r) => r.partner_kind === "council");
    expect(councils).toHaveLength(councilRows(BURNLEY).length);
    expect(councils.find((r) => r.partner_code === PENDLE)).toMatchObject({ moves_in: 1391, moves_out: 1284, net: 107, source_table: "IM2025-T2" });
    expect(totals[0].source_table).toBe("IM2012-T1a");
    // The year to mid-2015 keeps ONS's unrounded T1a figures (cells C and D of IM2015-T1a);
    // the net is in minus out to four places, with no floating point noise.
    expect(totals.find((r) => r.to_mid_year === 2015)).toMatchObject({ moves_in: 3711.0016, moves_out: 4005.0021, net: -294.0005, source_table: "IM2015-T1a" });
    for (const r of rows) expect(Object.keys(r)).toEqual([...MOVES_CSV_COLUMNS]);
  });

  it("writes whole numbers everywhere but the mid-2015 total row, which has at most four decimal places", () => {
    const bad: string[] = [];
    for (const code of movesCodes()) {
      for (const r of movesCsvRows(code)) {
        const unrounded = r.to_mid_year === 2015 && r.partner_kind === "total";
        for (const v of [r.moves_in, r.moves_out, r.net] as number[]) {
          if (unrounded ? !/^-?\d+(\.\d{1,4})?$/.test(String(v)) : !Number.isInteger(v)) bad.push(`${code} ${r.to_mid_year} ${r.partner_kind}: ${v}`);
        }
      }
    }
    expect(bad).toEqual([]);
  }, 60_000);
});
