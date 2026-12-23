import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import rawNi from "../src/data/live/ni-pcon-dataset.json";
import rawMps from "../src/data/live/mp-directory.json";
import { parseCsv } from "../scripts/lib/csv-parser.mjs";
import { cellIndex, readJsonStat } from "../scripts/lib/json-stat.mjs";
import { INDEPENDENT, commonsCandidateResults } from "../scripts/lib/pcon-results.mjs";
import { slugifyConstituency } from "../scripts/lib/pcon-slug.mjs";
import { heldPath, loadManifest } from "../scripts/model/lib/inputs.mjs";
import { NORTHERN_IRELAND, getCouncil } from "../src/lib/areas/registry";
import {
  MP_PARTY_TO_COMMONS,
  NI_PARTY_CHANGES,
  getNiPcons,
  niConstituentDistricts,
  niPartyChange,
  niPconCsvRows,
  type NiCellLocator,
  type NiPconEntry,
} from "../src/lib/ni-pcon";
import { getAllPcons, getMpForPcon } from "../src/lib/pcon-data";
import { PARTY_COLOURS } from "../src/lib/party-colours";

// Northern Ireland's 18 Westminster constituencies (23 December 2026), built by
// scripts/build/build-ni-pcon-dataset.mjs into src/data/live/ni-pcon-dataset.json.
const file = rawNi as unknown as { northernIreland: NiPconEntry["population"]; pcons: Record<string, NiPconEntry> };
const seats = Object.values(file.pcons);
const inputs = loadManifest();
const held = (id: string): Buffer | null => {
  const input = inputs.inputs.find((i: { id: string }) => i.id === id);
  if (!input) throw new Error(`INPUTS.json has no ${id}`);
  const p = heldPath(inputs, input);
  if (!existsSync(p)) return null;
  const bytes = readFileSync(p);
  expect(createHash("sha256").update(bytes).digest("hex"), `${id} sha256`).toBe(input.sha256);
  return bytes;
};

describe("Northern Ireland constituencies: coverage", () => {
  it("holds the 18 seats on the 2024 boundaries, N05000001 to N05000018", () => {
    expect(seats.map((s) => s.code).sort()).toEqual(Array.from({ length: 18 }, (_, i) => `N05${String(i + 1).padStart(6, "0")}`));
    expect(getNiPcons()).toHaveLength(18);
    expect(seats.every((s) => s.country === "Northern Ireland")).toBe(true);
  });

  it("shares no code or address with Great Britain's seats", () => {
    const gb = getAllPcons();
    for (const s of seats) {
      expect(gb.some((g) => g.code === s.code || g.slug === s.slug), s.slug).toBe(false);
    }
  });

  it("links every district a seat overlaps to that district's page, and nothing outside Northern Ireland", () => {
    for (const s of seats) {
      const districts = niConstituentDistricts(s);
      expect(districts.length, s.slug).toBeGreaterThan(0);
      for (const d of districts) {
        expect(getCouncil(d.ladCode)?.country, d.ladCode).toBe(NORTHERN_IRELAND);
        expect(d.council.path).toMatch(/^\/places\/[a-z0-9-]+\/$/);
      }
      const total = s.constituentLas.reduce((sum, l) => sum + l.postcodeShare, 0);
      expect(total).toBeCloseTo(1, 9);
    }
  });
});

describe("constituency slugs", () => {
  it("folds accents, drops commas and apostrophes, and reads & as and", () => {
    // Ynys Môn was lost to the slug rule until 27 November 2026.
    expect(slugifyConstituency("Ynys Môn")).toBe("ynys-mon");
    expect(slugifyConstituency("Montgomeryshire and Glyndŵr")).toBe("montgomeryshire-and-glyndwr");
    expect(slugifyConstituency("Oldham West, Chadderton and Royton")).toBe("oldham-west-chadderton-and-royton");
    expect(slugifyConstituency("Na h-Eileanan an Iar")).toBe("na-h-eileanan-an-iar");
    expect(slugifyConstituency("Weston-super-Mare")).toBe("weston-super-mare");
    expect(slugifyConstituency("St Helens & Whiston")).toBe("st-helens-and-whiston");
    expect(slugifyConstituency("Queen's Park.")).toBe("queens-park");
    expect(slugifyConstituency("Belfast South and Mid Down")).toBe("belfast-south-and-mid-down");
    expect(getAllPcons().find((p) => p.code === "W07000112")?.slug).toBe("ynys-mon");
  });

  it("gives each Northern Ireland seat the slug of its name", () => {
    for (const s of seats) expect(s.slug).toBe(slugifyConstituency(s.name));
  });
});

/**
 * Four seats pinned from the House of Commons Library candidacies.csv
 * (https://electionresults.parliament.uk/general-elections/6/candidacies.csv, sha256
 * ad3b5a0a…88ad); `rows` are the winner's and runner up's rows, counting the header as
 * row 1. North Down was won by an independent; East Londonderry by 179 votes, the
 * narrowest in Northern Ireland; North Antrim by 450; Upper Bann's MP is now listed as
 * Independent.
 */
const PINNED = [
  { code: "N05000006", slug: "east-londonderry", winner: "Democratic Unionist Party", w: 11506, runnerUp: "Sinn Féin", r: 11327, valid: 41277, majorityVotes: 179, majorityPp: 0.4, rows: [1369, 1370] },
  { code: "N05000012", slug: "north-antrim", winner: "Traditional Unionist Voice", w: 11642, runnerUp: "Democratic Unionist Party", r: 11192, valid: 41185, majorityVotes: 450, majorityPp: 1.1, rows: [2839, 2840] },
  { code: "N05000013", slug: "north-down", winner: INDEPENDENT, w: 20913, runnerUp: "Alliance", r: 13608, valid: 43296, majorityVotes: 7305, majorityPp: 16.9, rows: [2886, 2887] },
  { code: "N05000017", slug: "upper-bann", winner: "Democratic Unionist Party", w: 21642, runnerUp: "Sinn Féin", r: 14236, valid: 47358, majorityVotes: 7406, majorityPp: 15.6, rows: [4140, 4141] },
];

describe("Northern Ireland constituencies: 2024 result", () => {
  it.each(PINNED)("$slug: winner, runner up, votes and majority as declared", (p) => {
    const s = file.pcons[p.code];
    expect(s.slug).toBe(p.slug);
    const g = s.ge2024;
    expect([g.winner, g.runnerUp]).toEqual([p.winner, p.runnerUp]);
    expect([g.results[0].votes, g.results[1].votes]).toEqual([p.w, p.r]);
    expect(g.totalVotes).toBe(p.valid);
    expect(g.majorityVotes).toBe(p.majorityVotes);
    expect(g.majorityPp).toBe(p.majorityPp);
    expect(p.w - p.r).toBe(p.majorityVotes);
  });

  it("matches the held Commons file cell for cell, where it is held", () => {
    const bytes = held("commons_ge2024_candidacies");
    if (!bytes) return;
    const rows = parseCsv(bytes.toString("utf8").replace(/^\uFEFF/, ""));
    for (const p of PINNED) {
      const [w, r] = p.rows.map((n) => rows[n - 2]);
      expect(w["Constituency geographic code"]).toBe(p.code);
      expect(r["Constituency geographic code"]).toBe(p.code);
      expect([Number(w["Candidate vote count"]), Number(r["Candidate vote count"])]).toEqual([p.w, p.r]);
      expect(Number(w["Majority"])).toBe(p.majorityVotes);
      expect(Number(w["Election valid vote count"])).toBe(p.valid);
    }
    // Every seat's results rebuilt from the file give the dataset's, party names as printed.
    const byCode = new Map<string, Record<string, string>[]>();
    for (const row of rows) {
      const code = row["Constituency geographic code"];
      if (!code.startsWith("N05")) continue;
      byCode.set(code, [...(byCode.get(code) ?? []), row]);
    }
    for (const s of seats) {
      const rebuilt = commonsCandidateResults(byCode.get(s.code)!, s.slug);
      expect(rebuilt.map((x: { party: string; votes: number }) => [x.party, x.votes])).toEqual(s.ge2024.results.map((x) => [x.party, x.votes]));
    }
  });

  it.each(seats.map((s) => [s.slug, s] as const))("%s: votes add up to the valid vote and the shares to one", (_, s) => {
    const g = s.ge2024;
    expect(g.results.reduce((sum, r) => sum + r.votes, 0)).toBe(g.totalVotes);
    expect(g.results.reduce((sum, r) => sum + r.share, 0)).toBeCloseTo(1, 12);
    for (const r of g.results) expect(r.share).toBeCloseTo(r.votes / g.totalVotes, 12);
    expect(g.results.map((r) => r.votes)).toEqual([...g.results.map((r) => r.votes)].sort((a, b) => b - a));
    expect(g.winner).toBe(g.results[0].party);
    expect(g.runnerUp).toBe(g.results[1].party);
    expect(g.results[0].votes - g.results[1].votes).toBe(g.majorityVotes);
  });

  it("has a colour for every winner and every sitting MP's party, and invents none for the others", () => {
    for (const s of seats) expect(PARTY_COLOURS[s.ge2024.winner], s.ge2024.winner).toBeTruthy();
    for (const s of seats) {
      const mp = getMpForPcon(s.name);
      if (mp) expect(PARTY_COLOURS[mp.party], mp.party).toBeTruthy();
    }
    for (const party of ["Aontú", "People Before Profit Alliance", "Cross-Community Labour Alternative", "Green Party Northern Ireland"]) {
      expect(PARTY_COLOURS[party], party).toBeUndefined();
    }
  });
});

describe("Northern Ireland constituencies: sitting MP", () => {
  const mps = (rawMps as unknown as { members: { memberId: number; constituencyName: string; party: string }[] }).members;

  it("finds an MP or a recorded vacancy for every seat", () => {
    for (const s of seats) expect(getMpForPcon(s.name), s.name).not.toBeNull();
  });

  it("lists each seat's MP under the party that won it, unless a change is recorded from Parliament's own party record", () => {
    for (const s of seats) {
      const mp = getMpForPcon(s.name)!;
      expect(MP_PARTY_TO_COMMONS[mp.party], `${s.name}: no Commons name for ${mp.party}`).toBeTruthy();
      const same = MP_PARTY_TO_COMMONS[mp.party] === s.ge2024.winner;
      const recorded = NI_PARTY_CHANGES.find((c) => c.code === s.code);
      if (same) {
        expect(recorded, `${s.name}: a change is recorded but the parties agree`).toBeUndefined();
      } else {
        expect(recorded, `${s.name}: ${mp.party} MP, ${s.ge2024.winner} win, no change recorded`).toBeTruthy();
        expect(recorded!.memberId).toBe(mp.memberId);
        expect(recorded!.wonFor).toBe(s.ge2024.winner);
        expect(niPartyChange(s, mp)).toEqual(recorded);
      }
    }
    expect(NI_PARTY_CHANGES.map((c) => c.constituency)).toEqual(["Upper Bann"]);
    expect(mps.filter((m) => seats.some((s) => s.name === m.constituencyName))).toHaveLength(18);
  });

  it("records the 2024 winner as the sitting MP in every seat (no by-election since)", () => {
    for (const s of seats) expect(getMpForPcon(s.name)!.memberId, s.name).toBe(s.ge2024.winnerMemberId);
  });
});

/** NISRA cells pinned by hand from the held tables, read 23 December 2026. */
const NISRA_PINNED = [
  { area: "N92000002", population: 1927855, rounded: 1927900, medianAge: 40.3 },
  { area: "N05000001", population: 103393, medianAge: 39.7 },
  { area: "N05000013", population: 98549, rounded: 98500, medianAge: 45.5 },
  { area: "N05000017", population: 125032, rounded: 125000, medianAge: 39 },
];

describe("Northern Ireland constituencies: NISRA population", () => {
  const all = [...seats.map((s) => [s.code, s.population] as const), ["N92000002", file.northernIreland] as const];

  it.each(NISRA_PINNED)("$area: pinned figures", (p) => {
    const pop = p.area === "N92000002" ? file.northernIreland : file.pcons[p.area].population;
    expect(pop.population).toBe(p.population);
    expect(pop.medianAge).toBe(p.medianAge);
    if (p.rounded) expect(pop.populationRounded).toBe(p.rounded);
    expect(pop.year).toBe(2024);
    expect(pop.referenceDate).toBe("2024-06-30");
  });

  it("adds the 18 seats up to NISRA's Northern Ireland figure, and the bands and sexes to each total", () => {
    expect(seats.reduce((s, x) => s + x.population.population, 0)).toBe(file.northernIreland.population);
    for (const [code, pop] of all) {
      expect(pop.females + pop.males, code).toBe(pop.population);
      expect(pop.bands["0-17"] + pop.bands["18-64"] + pop.bands["65+"], code).toBe(pop.population);
      expect(Math.abs(pop.populationRounded - pop.population), code).toBeLessThanOrEqual(50);
    }
  });

  it("re-reads every figure from the held NISRA tables by its cell, where they are held", () => {
    const tables = Object.fromEntries(
      ["nisra_mye_pc2024_single_year", "nisra_mye_pc2024_median_age", "nisra_mye_pc2024_totals"].map((id) => {
        const bytes = held(id);
        return [id, bytes ? readJsonStat(bytes) : null];
      })
    );
    if (Object.values(tables).some((t) => t === null)) return;
    const byMatrix = Object.fromEntries(Object.values(tables).map((t) => [t!.matrix, t!]));
    const read = (loc: NiCellLocator) => {
      const { table, index, ...coords } = loc;
      const t = byMatrix[table];
      expect(cellIndex(t, coords)).toBe(index);
      return t.values[index];
    };
    const t023 = byMatrix.MYE01T023;
    const age = (area: string, a: string) => t023.values[cellIndex(t023, { STATISTIC: "MYE", "TLIST(A1)": "2024", AA2024: area, Age: a, Sex: "All" })];
    const ages = t023.categories("Age").filter((a: string) => a !== "All");
    for (const [code, pop] of all) {
      expect(read(pop.locators.population), `${code} population`).toBe(pop.population);
      expect(read(pop.locators.populationRounded), `${code} rounded`).toBe(pop.populationRounded);
      expect(read(pop.locators.females), `${code} females`).toBe(pop.females);
      expect(read(pop.locators.males), `${code} males`).toBe(pop.males);
      expect(read(pop.locators.medianAge), `${code} median age`).toBe(pop.medianAge);
      expect(pop.locators.population.AA2024).toBe(code);
      const sum = (lo: number, hi: number) => ages.slice(lo, hi + 1).reduce((s: number, a: string) => s + age(code, a), 0);
      expect([sum(0, 17), sum(18, 64), sum(65, 90)], `${code} bands`).toEqual([pop.bands["0-17"], pop.bands["18-64"], pop.bands["65+"]]);
    }
    // NISRA's own name for each seat is the Commons file's.
    for (const s of seats) expect(t023.label("AA2024", s.code)).toBe(s.name);
  });
});

describe("Northern Ireland constituencies: CSV", () => {
  it.each(seats.map((s) => [s.slug, s] as const))("%s: holds the page's figures at its precision, each with a source and date", (_, s) => {
    const rows = niPconCsvRows(s);
    const get = (measure: string, category?: string) => rows.filter((r) => r.measure === measure && (category === undefined || r.category === category));
    expect(get("general_election_winner")[0].value).toBe(s.ge2024.winner);
    expect(get("general_election_valid_votes")[0].value).toBe(s.ge2024.totalVotes);
    expect(get("population")[0].value).toBe(s.population.population);
    expect(get("median_age")[0].value).toBe(s.population.medianAge);
    expect(get("population")[0].source).toMatch(/^Northern Ireland Statistics and Research Agency \(NISRA\), 2024 Mid-Year Population Estimates for Small Geographical Areas within Northern Ireland, table MYE01T023, published 11 December 2025$/);
    expect(get("median_age")[0].source).toContain("table MYE01T019");
    expect(get("postcode_share_by_local_authority")).toHaveLength(s.constituentLas.length);
    expect(rows.some((r) => /pip/i.test(String(r.measure)))).toBe(false);
    for (const r of rows) {
      expect(r.source, r.measure as string).toBeTruthy();
      expect(String(r.source_date)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(String(r.source)).not.toMatch(/[\u2013\u2014]/);
    }
  });
});
