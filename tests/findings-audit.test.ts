import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import rawProjections from "../src/data/live/ethnic-projections.json";
import oos from "../src/data/live/out-of-sample-validation.json";
import fertility from "../src/data/live/fertility-rates.json";
import newethpop from "../src/data/live/newethpop-validation.json";
import passport from "../src/data/live/econ-activity-by-passport.json";
import ethnicityMap from "../src/data/live/nationality-ethnicity-map.json";
import ninoNationality from "../src/data/live/nino-nationality-history.json";
import ninoDashboard from "../src/data/live/nino-dashboard.json";
import migrationEthnicity from "../src/data/live/migration-ethnicity.json";
import countryOfBirth from "../src/data/live/country-of-birth.json";
import ninoHistorical from "../src/data/live/nino-historical.json";
import grantRates from "../src/data/live/asylum-grant-rates.json";
import { getAreasBelowWhiteBritishMajority } from "../src/lib/ethnic-projections";
import { plausibleThrough } from "../src/lib/projection-plausibility";
import { getPublicPlaceAreas } from "../src/lib/site";

/**
 * Figures quoted in the findings, recomputed from the data file each one comes from,
 * after the audit of all 21 findings on 13 December 2026. Companion to
 * tests/findings-figures.test.ts and tests/majority-counts.test.ts, which already pin
 * the figures they cover; nothing here repeats them.
 *
 * Every number is read out of the sentence and compared with the file, so a data
 * refresh that moves a figure fails here, naming the sentence, until the prose moves
 * with it. Dated correction notices (blockquotes) are left out: they record what was
 * true on their date.
 *
 * Not pinned, and why: figures another publisher prints that the site holds no live
 * copy of (the Home Office, Skills for Care, ASHE, OBR, MAC, IPPR and LTIM articles);
 * the 2024 council table in the births piece, because births-by-mother-cob.json now
 * holds the 2025 edition; and the pre-recalibration figures the 86 areas piece
 * describes as history.
 */

const read = (slug: string) => fs.readFileSync(path.resolve("src/content/findings", `${slug}.md`), "utf8");
const prose = (text: string) =>
  text
    .split("\n")
    .filter((line) => !line.trimStart().startsWith(">"))
    .join("\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ");
const grab = (text: string, re: RegExp, label: string): string[] => {
  const m = text.match(re);
  if (!m) throw new Error(`${label}: sentence not found (${re}). Update this test with the prose.`);
  return m.slice(1);
};
const n = (s: string) => Number(s.replace(/,/g, ""));
/** Half-up rounding to d places, as the prose rounds (12.85 prints as 12.9). */
const r = (x: number, d = 1) => (Math.round(x * 10 ** d + 1e-9) / 10 ** d).toFixed(d);
const pct = (num: number, den: number, d = 1) => r((100 * num) / den, d);

const areas = (rawProjections as any).areas as Record<string, any>;
const byName = (name: string) => {
  const hit = Object.entries(areas).find(([, a]) => a.areaName === name);
  if (!hit) throw new Error(`no area ${name}`);
  return hit[1];
};
const wb2021 = (a: any) => (a.current.census_groups ?? a.current.groups).white_british;
/** From the Census counts, so a printed share is rounded once. census_groups is already to 0.01. */
const wb2021FromCounts = (a: any) => {
  const counts = a.current.groups_absolute as Record<string, number>;
  return (100 * counts.white_british) / Object.values(counts).reduce((sum, n) => sum + n, 0);
};

describe("86 areas: the table, the named areas and the model test", () => {
  const raw = read("86-areas-minority-wbi-2051");
  const text = prose(raw);
  const below = getAreasBelowWhiteBritishMajority(2051).areaCodes;

  it("lists the ten largest falls among the areas below half by 2051 that are majority White British today", () => {
    const ranked = below
      .filter((c) => wb2021(areas[c]) >= 50)
      .map((c) => areas[c])
      .sort((a, b) => (a.projections["2051"].white_british - wb2021(a)) - (b.projections["2051"].white_british - wb2021(b)))
      .slice(0, 10);
    const rows = [...text.matchAll(/\| ([A-Z][A-Za-z -]+) \| ([\d.]+)% \| ([\d.]+)% \| -([\d.]+)pp \|/g)];
    expect(rows.map((m) => m[1])).toEqual(ranked.map((a) => a.areaName));
    for (const [m, a] of rows.map((m, i) => [m, ranked[i]] as const)) {
      expect(m[2], a.areaName).toBe(r(wb2021FromCounts(a)));
      expect(m[3], a.areaName).toBe(r(a.projections["2051"].white_british));
      expect(m[4], a.areaName).toBe(r(wb2021FromCounts(a) - a.projections["2051"].white_british));
    }
    const [now, then, fall] = grab(text, /Bolton, the largest fall outside London\. ([\d.]+)% White British at the 2021 Census\. Projected ([\d.]+)% by 2051\. That is a (\d+) percentage point decline/, "Bolton");
    const bolton = byName("Bolton");
    expect(now).toBe(r(wb2021(bolton)));
    expect(then).toBe(r(bolton.projections["2051"].white_british));
    expect(fall).toBe(r(wb2021(bolton) - bolton.projections["2051"].white_british, 0));
  });

  it("names only areas that are in the count and majority White British today", () => {
    const [names] = grab(text, /This is not a London story\. ([A-Za-z ,]+)\. Towns across England/, "towns");
    for (const name of names.split(", ")) {
      const code = Object.keys(areas).find((c) => areas[c].areaName === name)!;
      expect(below, name).toContain(code);
      expect(wb2021(areas[code]), name).toBeGreaterThanOrEqual(50);
    }
  });

  it("gives the 2021 share of each area named as already below half", () => {
    for (const m of text.matchAll(/(Birmingham|Leicester|Luton|Slough|Newham|Brent) \(([\d.]+)%\)/g)) {
      expect(m[2], m[1]).toBe(r(wb2021(byName(m[1]))));
      expect(wb2021(byName(m[1]))).toBeLessThan(50);
    }
  });

  it("names the four areas whose 2051 is withheld", () => {
    const withheld = Object.values(areas)
      .filter((a) => a.projections?.["2051"]?.white_british != null && !((plausibleThrough(a) ?? 0) >= 2051))
      .map((a) => a.areaName)
      .sort();
    const [list] = grab(text, /still withheld: ([A-Za-z, ]+)\. Those four/, "withheld");
    expect(list.replace(" and ", ", ").split(", ").sort()).toEqual(withheld);
  });

  it("quotes the out-of-sample test from the file", () => {
    const s = (oos as any).summary.white_british;
    for (const [count, mae, bias] of [
      grab(text, /Model v8\.1's own back-test, across all (\d+) councils: MAE ([\d.]+)pp, bias \+([\d.]+)pp/, "source line"),
    ]) {
      expect(mae).toBe(r(s.mae, 2));
      expect(bias).toBe(r(s.bias, 2));
      expect(Number(count)).toBe((oos as any).areasScored);
    }
    const [ceiling] = grab(text, /capped at ([\d.]+) growth per decade/, "ceiling");
    expect(Number(ceiling)).toBe((oos as any).settings.CCR_CEILING);
  });
});

describe("Arab finding against the projection file", () => {
  const text = prose(read("arab-population-projections"));
  const current = getPublicPlaceAreas()
    .map((a) => a.areaCode)
    .filter((c) => typeof areas[c].current.groups_detail?.ARB === "number" && typeof areas[c].projections_detail?.["2051"]?.ARB === "number" && areas[c].projections["2061"] != null && (plausibleThrough(areas[c]) ?? 0) >= 2051);

  it("gives each area's 2021 and 2051 Arab share", () => {
    const bullets = [...text.matchAll(/- ([A-Z][A-Za-z ]+): ([\d.]+)% to ([\d.]+)%/g)];
    expect(bullets.length).toBe(8);
    for (const m of bullets) {
      const a = byName(m[1]);
      expect(m[2], m[1]).toBe(r(a.current.groups_detail.ARB));
      expect(m[3], m[1]).toBe(r(a.projections_detail["2051"].ARB));
    }
    for (const name of ["Halton", "Darlington"]) {
      const a = byName(name);
      const [from, to] = grab(text, new RegExp(`${name}(?: runs)? ([\\d.]+)% to ([\\d.]+)%`), name);
      expect(from).toBe(r(a.current.groups_detail.ARB, 2));
      expect(to).toBe(r(a.projections_detail["2051"].ARB, 2));
    }
  });

  it("weights the 2021 and 2051 shares over the areas the current model produces", () => {
    let w21 = 0, w51 = 0, pop = 0;
    for (const c of current) {
      const p = areas[c].current.total_population;
      w21 += areas[c].current.groups_detail.ARB * p;
      w51 += areas[c].projections_detail["2051"].ARB * p;
      pop += p;
    }
    const [from, to, count] = grab(text, /takes the Arab share from ([\d.]+)% to ([\d.]+)%, population-weighted across the (\d+) areas/, "weighted");
    expect(from).toBe(r(w21 / pop));
    expect(to).toBe(r(w51 / pop));
    expect(Number(count)).toBe(current.length);
    const [held] = grab(text, /covers all (\d+) areas this site holds/, "coverage");
    expect(Object.values(areas).filter((a) => a.current.groups_detail).length).toBe(Object.keys(areas).length);
    expect(Number(held)).toBe(Object.keys(areas).length);
  });

  it("quotes the child-woman ratios from the Census file, as ratios", () => {
    const cwr = (fertility as any).censusCWR;
    const [arab, wbi] = grab(text, /For children aged 0 to 4 the ratio is ([\d.]+) in the Arab group and ([\d.]+) in the White British group/, "ratios");
    expect(arab).toBe(r(cwr.ARB, 2));
    expect(wbi).toBe(r(cwr.WBI, 2));
  });
});

describe("Roma and Gypsy or Irish Traveller finding", () => {
  const text = prose(read("roma-gypsy-tracking"));
  // The lists rank observed Census shares only: the 16 fitted bases are estimates, and
  // the methodology string names them by code.
  const fitted = new Set([...String((rawProjections as any).methodology).matchAll(/\(([EW]\d{8})\)/g)].map((m) => m[1]));
  const detail = Object.entries(areas).filter(([c, a]) => a.current.groups_detail && !fitted.has(c)).map(([, a]) => a);
  const top = (key: string, k: number) => detail.slice().sort((a, b) => b.current.groups_detail[key] - a.current.groups_detail[key]).slice(0, k);

  it("lists the most concentrated areas in order with their shares", () => {
    const section = (from: string, to: string) => text.slice(text.indexOf(from), text.indexOf(to));
    const roma = [...section("Roma are concentrated", "Gypsy/Irish Travellers are").matchAll(/- ([A-Z][A-Za-z ]+): ([\d.]+)%/g)];
    const gt = [...section("Gypsy/Irish Travellers are", "The policy gap").matchAll(/- ([A-Z][A-Za-z ]+): ([\d.]+)%/g)];
    for (const [rows, key] of [[roma, "WRO"], [gt, "WGT"]] as const) {
      const expected = top(key, rows.length);
      rows.forEach((m, i) => {
        expect(m[2], m[1]).toBe(r(byName(m[1]).current.groups_detail[key], 2));
        expect(m[2], `rank ${i + 1}`).toBe(r(expected[i].current.groups_detail[key], 2));
      });
    }
  });

  it("gives the child-woman ratios, and Gypsy or Irish Traveller as highest only among White groups", () => {
    const cwr = (fertility as any).censusCWR;
    const [gt, roma, wbi] = grab(text, /there were ([\d.]+) children aged 0 to 4 for every woman aged 15 to 44 in the Gypsy or Irish Traveller group, the highest of any White group, ([\d.]+) in the Roma group and ([\d.]+) in the White British group/, "ratios");
    expect([gt, roma, wbi]).toEqual([r(cwr.WGT, 2), r(cwr.WRO, 2), r(cwr.WBI, 2)]);
    const white = ["WBI", "WIR", "WGT", "WRO", "WHO"];
    expect(white.every((g) => cwr[g] <= cwr.WGT)).toBe(true);
    expect(Object.keys(cwr).some((g) => cwr[g] > cwr.WGT)).toBe(true);
    expect(text).not.toMatch(/highest (CWR-implied TFR|fertility rate) of any group/);
  });
});

describe("Birmingham finding against the projection and Census files", () => {
  const text = prose(read("birmingham-demographic-transformation"));
  const b = byName("Birmingham");

  it("gives the table and the decade of change", () => {
    expect(grab(text, /\| 2011 \| ([\d.]+)% \|/, "2011")[0]).toBe(r(b.baseline.groups.white_british));
    expect(grab(text, /\| 2021 \| ([\d.]+)% \|/, "2021")[0]).toBe(r(wb2021(b)));
    for (const y of [2031, 2041, 2051, 2061]) {
      expect(grab(text, new RegExp(`\\| ${y} \\| ([\\d.]+)% \\|`), String(y))[0]).toBe(r(b.projections[String(y)].white_british));
    }
  });

  it("names only Manchester as falling faster among councils over 500,000", () => {
    const fall = (a: any) => a.baseline.groups.white_british - wb2021(a);
    const faster = Object.values(areas)
      .filter((a) => a.current.total_population > 500000 && fall(a) > fall(b))
      .map((a) => a.areaName);
    expect(faster).toEqual(["Manchester"]);
    const [m] = grab(text, /only Manchester fell faster, by ([\d.]+) points/, "Manchester");
    expect(m).toBe(r(fall(byName("Manchester"))));
  });

  it("gives the population and White British counts, and every other group growing", () => {
    const [gain, lost, from, to] = grab(text, /gained ([\d,]+) residents between the two Censuses and lost ([\d,]+) White British ones, from ([\d,]+) to ([\d,]+)/, "counts");
    expect(n(gain)).toBe(b.current.total_population - b.baseline.total_population);
    expect(n(from)).toBe(b.baseline.groups_absolute.white_british);
    expect(n(to)).toBe(b.current.groups_absolute.white_british);
    expect(n(lost)).toBe(n(from) - n(to));
    for (const g of Object.keys(b.baseline.groups_absolute).filter((g) => g !== "white_british")) {
      expect(b.current.groups_absolute[g], g).toBeGreaterThan(b.baseline.groups_absolute[g]);
    }
  });

  it("quotes the Pakistani share, the school roll, arrivals, NINo shares and religion from the files", () => {
    expect(grab(text, /Birmingham's Pakistani population is ([\d.]+)%/, "Pakistani")[0]).toBe(r(b.current.groups_detail.PAK));
    const [pupils, year] = grab(text, /White British pupils are ([\d.]+)% of the city's pupils whose ethnicity is recorded in (\d{4}\/\d{2})/, "school");
    expect(text).toContain(`DfE School Census ${year}`);
    expect(Number(pupils)).toBe(b.schoolEthnicity.groups["White British"]);
    expect(year).toBe(b.schoolEthnicity.year);
    const [arrived] = grab(text, /([\d.]+)% of the population had moved to it from outside the UK/, "arrivals");
    expect(Number(arrived)).toBe((migrationEthnicity as any).areas.E08000025.internationalMigrantsPct);
    // Calendar 2025 (corrected 23 December 2026): the nationality counts over DWP's one-cell
    // total for the year, from nino-nationality-history.json.
    const hist = (ninoNationality as any).areas.E08000025;
    const top2025 = hist.topNationalitiesByYear["2025"];
    const total2025 = hist.totalByYear[(ninoNationality as any).years.indexOf(2025)];
    const [share] = grab(text, /Pakistan and India together account for ([\d.]+)% of National Insurance registrations to overseas nationals in Birmingham in 2025/, "NINo");
    const byNat = Object.fromEntries(top2025.map((x: any) => [x.nationality, x.count]));
    expect(share).toBe(pct(byNat.Pakistan + byNat.India, total2025));
    expect(top2025.slice(0, 6).map((x: any) => x.nationality)).toEqual(["Pakistan", "India", "Nigeria", "Bangladesh", "China", "Eritrea"]);
    const [mus, chr] = grab(text, /Muslim population: ([\d.]+)% in 2021\. Christian: ([\d.]+)%/, "religion");
    expect(mus).toBe(r(b.religion["2021"].Muslim));
    expect(chr).toBe(r(b.religion["2021"].Christian));
  });
});

describe("Blackburn finding: the table and the 2021 shares", () => {
  const text = prose(read("blackburn-minority-wb-2027"));
  const bwd = byName("Blackburn with Darwen");

  it("gives Blackburn's projections and each town's 2021 and 2051 share", () => {
    for (const y of [2021, 2031, 2041, 2051]) {
      const v = y === 2021 ? wb2021(bwd) : bwd.projections[String(y)].white_british;
      expect(grab(text, new RegExp(`\\| ${y} \\| ([\\d.]+)% \\|`), String(y))[0]).toBe(r(v));
    }
    for (const name of ["Pendle", "Preston", "Burnley"]) {
      const a = byName(name);
      expect(grab(text, new RegExp(`${name}\\. ([\\d.]+)% White British \\(2021\\)`), name)[0]).toBe(r(wb2021(a)));
    }
    for (const name of ["Pendle", "Preston"]) {
      const a = byName(name);
      const re = new RegExp(`${name}\\.[^]*?White British projected ([\\d.]+)% by 2051`);
      expect(grab(text, re, `${name} 2051`)[0]).toBe(r(a.projections["2051"].white_british));
    }
  });
});

describe("births finding: the national arithmetic", () => {
  const text = prose(read("births-non-uk-born-mothers-2024"));
  it("gives the falls and the rise as percentages of the 2008 counts", () => {
    const b = JSON.parse(fs.readFileSync(path.resolve("src/data/live/births-history-national.json"), "utf8"));
    const at = (y: number) => b.years.indexOf(y);
    const [total] = grab(text, /Total births fell (\d+)% over the period/, "total");
    expect(total).toBe(r(100 * (1 - b.totalBirths[at(2024)] / b.totalBirths[at(2008)]), 0));
    const [uk] = grab(text, /\(down (\d+)%\)/, "UK-born");
    expect(uk).toBe(r(100 * (1 - b.ukBornMother[at(2024)] / b.ukBornMother[at(2008)]), 0));
    const [non] = grab(text, /\(up (\d+)%\)/, "non-UK-born");
    expect(non).toBe(r(100 * (b.nonUkBornMother[at(2024)] / b.nonUkBornMother[at(2008)] - 1), 0));
  });
});

describe("fertility findings against fertility-rates.json", () => {
  const f = fertility as any;
  const imd = Object.values(f.fertilityByIMD) as Array<{ births: number; decile: number }>;
  const births = (d: number) => imd.find((x) => x.decile === d)!.births;
  const imdTotal = imd.reduce((s, x) => s + x.births, 0);

  it("deprivation: totals, quintiles, shares and the ratio", () => {
    const text = prose(read("fertility-deprivation-gradient"));
    expect(n(grab(text, /ONS Linked Births 2024\. ([\d,]+) births in England broken down/, "total")[0])).toBe(imdTotal);
    const [most, mostPct] = grab(text, /Most deprived quintile \(Deciles 1-2\): ([\d,]+) births\. ([\d.]+)%/, "most");
    const [least, leastPct] = grab(text, /Least deprived quintile \(Deciles 9-10\): ([\d,]+) births\. ([\d.]+)%/, "least");
    expect(n(most)).toBe(births(1) + births(2));
    expect(n(least)).toBe(births(9) + births(10));
    expect(mostPct).toBe(pct(n(most), imdTotal));
    expect(leastPct).toBe(pct(n(least), imdTotal));
    expect(grab(text, /Ratio: ([\d.]+)x/, "ratio")[0]).toBe(r(n(most) / n(least), 2));
    expect(n(grab(text, /Decile 1: ([\d,]+)\./, "d1")[0])).toBe(births(1));
    expect(n(grab(text, /Decile 10: ([\d,]+)\./, "d10")[0])).toBe(births(10));
    for (let d = 1; d < 10; d++) expect(births(d), `decile ${d}`).toBeGreaterThan(births(d + 1));
    // Rates are ONS's own, not the site's (corrected 13 December 2026): ONS, Births in
    // England and Wales: 2024 (refreshed populations), birth registrations workbook,
    // 27 August 2025, Table_10 (England, mothers, 2024: 30 to 34 93.9, under 20 7.3, every
    // other age lower than 93.9) and Table_1 (England TFR 1.42). The site's own
    // calculation (98.0, 8.1, 1.50) must not come back as ONS's.
    const [peak, teen, tfr] = grab(text, /ONS's own rates for England in 2024: ([\d.]+) live births per 1,000 women aged 30 to 34, the highest of any age group; ([\d.]+) per 1,000 women under 20; a total fertility rate of ([\d.]+) \(ONS, Births in England and Wales: 2024 \(refreshed populations\), birth registrations workbook, Tables 1 and 10, 27 August 2025\)/, "ONS rates");
    expect([peak, teen, tfr]).toEqual(["93.9", "7.3", "1.42"]);
    expect(text).not.toMatch(/National TFR|98\.0 per 1000|8\.1 per 1000/);
  });
});

describe("NEWETHPOP finding against newethpop-validation.json", () => {
  const raw = read("newethpop-validation-2021");
  const text = prose(raw);
  const units = Object.values((newethpop as any).units) as any[];
  const errs = units.map((a) => a.errorWBI as number);
  const within = (k: number) => errs.filter((e) => Math.abs(e) <= k).length;

  it("gives the summary measures and the accuracy distribution", () => {
    const [over, of, share] = grab(text, /over-predicted the White British and Irish share in (\d+) of (\d+) areas \((\d+)%\)/, "over");
    expect(Number(over)).toBe(errs.filter((e) => e > 0).length);
    expect(Number(of)).toBe(errs.length);
    expect(share).toBe(pct(Number(over), errs.length, 0));
    expect(raw).toContain(`in ${share}% of areas"`);
    expect(raw).toContain(`in ${over} of the ${of} areas it covers`);
    const [mae, rmse] = grab(text, /Mean absolute error: ([\d.]+) percentage points\. RMSE: ([\d.]+)pp/, "MAE");
    expect(mae).toBe(r(errs.reduce((s, e) => s + Math.abs(e), 0) / errs.length, 2));
    expect(raw).toContain(`stat_value: "${mae}pp"`);
    expect(raw).toContain(`Census 2021 (${errs.length} areas)"`);
    expect(rmse).toBe(r(Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / errs.length), 2));
    const [w1] = grab(text, /(\d+)% of areas were accurate to within 1 percentage point/, "within 1 lead");
    expect(w1).toBe(pct(within(1), errs.length, 0));
    for (const [k, re] of [[1, /Within 1pp: (\d+) areas \((\d+)%\)/], [2, /Within 2pp: (\d+) areas \((\d+)%\)/], [5, /Within 5pp: (\d+) areas \((\d+)%\)/]] as const) {
      const [count, p] = grab(text, re, `within ${k}`);
      expect(Number(count)).toBe(within(k));
      expect(p).toBe(pct(within(k), errs.length, 0));
    }
    const [o10, p10] = grab(text, /Over 10pp error: (\d+) areas \((\d+)%\)/, "over 10");
    expect(Number(o10)).toBe(errs.filter((e) => Math.abs(e) > 10).length);
    expect(p10).toBe(pct(Number(o10), errs.length, 0));
    const [avg] = grab(text, /White British and Irish share by an average of ([\d.]+) percentage points/, "bias");
    expect(avg).toBe(r(errs.reduce((s, e) => s + e, 0) / errs.length, 1));
    // Every council with a profile is in exactly one unit.
    const members = units.flatMap((u) => u.members);
    expect(new Set(members).size).toBe(members.length);
    expect(members.sort()).toEqual(Object.keys(areas).sort());
    expect(grab(text, /That makes (\d+) areas covering all (\d+) councils/, "units").map(Number)).toEqual([units.length, members.length]);
  });

  it("lists the five largest over-predictions in order, and the largest the other way", () => {
    const sorted = [...units].sort((a, b) => b.errorWBI - a.errorWBI);
    const rows = [...text.matchAll(/- ([A-Z][A-Za-z& ]+): predicted ([\d.]+)%(?: White British and Irish)?, actual ([\d.]+)%\. Error \+([\d.]+)pp/g)];
    expect(rows.length).toBe(5);
    rows.forEach((m, i) => {
      expect(m[1].replace("&", "and")).toBe(sorted[i].areaName);
      expect(m[2]).toBe(r(sorted[i].predictedWBI));
      expect(m[3]).toBe(r(sorted[i].actualWBI));
      expect(m[4]).toBe(r(sorted[i].errorWBI));
    });
    const last = sorted[sorted.length - 1];
    const [name, p, a] = grab(text, /The largest miss the other way was ([A-Za-z ]+): predicted ([\d.]+)%, actual ([\d.]+)%/, "under");
    expect([name, p, a]).toEqual([last.areaName, r(last.predictedWBI), r(last.actualWBI)]);
    const s = (oos as any).summary.white_british;
    const [mae, count, bias] = grab(text, /the same test misses by ([\d.]+)pp across all (\d+) councils, with a bias of \+([\d.]+)pp/, "own model");
    expect(mae).toBe(r(s.mae, 2));
    expect(Number(count)).toBe((oos as any).areasScored);
    expect(bias).toBe(r(s.bias, 2));
    // The comparison runs the same method with no cap, on NEWETHPOP's areas, on a different measure.
    const c = (oos as any).newethpopComparison;
    expect(c.measures.same).toBe(false);
    const [um, un, uo] = grab(text, /miss the White British share by ([\d.]+) percentage points on average across the same (\d+) areas, and over-predict it in (\d+) of them/, "uncapped");
    expect(um).toBe(r(c.model.mae, 2));
    expect(Number(un)).toBe(c.areas);
    expect(Number(uo)).toBe(c.model.overPredict);
    expect(r(c.newethpop.mae, 2)).toBe(r((newethpop as any).summary.meanAbsoluteErrorWBI, 2));
    expect(text).toContain("That is not the same measure as NEWETHPOP's");
  });

  it("names the group definition and says the error is this site's own", () => {
    expect((newethpop as any).groupDefinition.definition).toBe("White: British, Irish, Gypsy, Irish Traveller");
    expect(text).toContain(`"${(newethpop as any).groupDefinition.definition}"`);
    expect(text).toContain("this site's own computation");
    expect(text).not.toMatch(/NOMIS API/i);
  });
});

describe("shift-share finding against the Census counts in the projection file", () => {
  const text = prose(read("shift-share-what-drives-change"));
  let w11 = 0, w21 = 0, t11 = 0, t21 = 0;
  for (const a of Object.values(areas)) {
    w11 += a.baseline.groups_absolute.white_british; w21 += a.current.groups_absolute.white_british;
    t11 += a.baseline.total_population; t21 += a.current.total_population;
  }
  const p11 = (100 * w11) / t11, p21 = (100 * w21) / t21, nat = p21 - p11;
  // From the counts: the shares in the file are rounded to two decimals, which tips Peterborough.
  const share = (c: any) => (100 * c.groups_absolute.white_british) / c.total_population;
  const parts = (a: any) => {
    const total = share(a.current) - share(a.baseline);
    const comp = (share(a.baseline) - p11) * (nat / p11);
    return { total, nat, comp, res: total - nat - comp };
  };

  it("splits Burnley's change as the method describes", () => {
    const bu = byName("Burnley");
    const s = parts(bu);
    const [from, to] = grab(text, /Burnley's White British share fell from ([\d.]+)% to ([\d.]+)%/, "Burnley shares");
    expect(from).toBe(r(bu.baseline.groups.white_british));
    expect(to).toBe(r(wb2021(bu)));
    const [natPp, natPct] = grab(text, /National trend: -([\d.]+) percentage points, or (\d+)%/, "national");
    const [compPp, compPct] = grab(text, /Composition adjustment: -([\d.]+) percentage points, or (\d+)%/, "composition");
    const [resPp, resPct] = grab(text, /Local residual: -([\d.]+) percentage points, or (\d+)%/, "residual");
    expect(natPp).toBe(r(-s.nat)); expect(natPct).toBe(pct(s.nat, s.total, 0));
    expect(compPp).toBe(r(-s.comp)); expect(compPct).toBe(pct(s.comp, s.total, 0));
    expect(resPp).toBe(r(-s.res)); expect(resPct).toBe(pct(s.res, s.total, 0));
    expect(grab(text, /Burnley's total change is -([\d.]+) percentage points/, "total")[0]).toBe(r(-s.total));
  });

  it("counts the areas each component leads, and the summed national rows", () => {
    let natLead = 0, resLead = 0, neg = 0, pos = 0;
    const level: string[] = [];
    for (const a of Object.values(areas)) {
      const s = parts(a);
      const m = Math.max(Math.abs(s.nat), Math.abs(s.comp), Math.abs(s.res));
      if (r(Math.abs(s.nat), 2) === r(Math.abs(s.res), 2)) level.push(a.areaName);
      else if (m === Math.abs(s.nat)) natLead++;
      else if (m === Math.abs(s.res)) { resLead++; if (s.res < 0) neg++; else pos++; }
    }
    const [nl, of, rl, ng, ps] = grab(text, /largest in absolute size in (\d+) of the (\d+) areas\. The residual is largest in (\d+)\. It is negative in (\d+) of those and positive in (\d+)/, "counts");
    expect([nl, of, rl, ng, ps].map(Number)).toEqual([natLead, Object.keys(areas).length, resLead, neg, pos]);
    expect(natLead + resLead + level.length).toBe(Object.keys(areas).length);
    expect([grab(text, /In ([A-Z][a-z]+) the two are equal to two decimal places/, "level")[0]]).toEqual(level);
    const [tot, wb] = grab(text, /These give ([\d,]+) residents and ([\d,]+) White British residents in 2021/, "sums");
    expect(n(tot)).toBe(t21);
    expect(n(wb)).toBe(w21);
    expect(text).toContain(`-${r(-nat)} percentage points, or`);
  });
});

describe("passport finding against econ-activity-by-passport.json (corrected 13 December 2026)", () => {
  const raw = read("working-and-not-working-by-passport");
  const text = prose(raw);
  const g = (passport as any).areas.E07000117.byPassportGroup;
  const inWork = (x: any) => pct(x.inEmployment_total, x.totalPopulation16plus);

  it("gives each row of the table from the Census counts", () => {
    const rows: Array<[string, string]> = [["UK passport", "UK"], ["EU passport", "EU_member"], ["Middle East / Asian passport", "Middle_East_and_Asia"], ["No passport held", "No_passport_held"]];
    for (const [label, key] of rows) {
      const x = g[key];
      const [w, u, i, laf] = grab(text, new RegExp(`\\| ${label.replace("/", "\\/")} \\| ([\\d.]+)% \\| ([\\d.]+)% \\| ([\\d.]+)% \\| ([\\d.]+)% \\|`), label);
      expect(w, label).toBe(inWork(x));
      expect(u, label).toBe(pct(x.unemployed_total, x.totalPopulation16plus));
      expect(i, label).toBe(pct(x.economicallyInactive, x.totalPopulation16plus));
      expect(laf, label).toBe(pct(x.inactiveBreakdown.LookingAfterFamily, x.economicallyInactive));
    }
    expect(raw).toMatch(new RegExp(`stat_value: "${r(100 * g.UK.inEmployment_total / g.UK.totalPopulation16plus, 0)}% vs ${r(100 * g.Middle_East_and_Asia.inEmployment_total / g.Middle_East_and_Asia.totalPopulation16plus, 0)}%"`));
  });

  it("gives the retired, inactive and family-care counts in the prose", () => {
    const [ukRetired, ukShare] = grab(text, /Burnley has ([\d,]+) UK-passport retired residents, ([\d.]+)% of the inactive UK-passport population/, "UK retired");
    expect(n(ukRetired)).toBe(g.UK.inactiveBreakdown.Retired);
    expect(ukShare).toBe(pct(g.UK.inactiveBreakdown.Retired, g.UK.economicallyInactive));
    const [npRet, npInact, npShare] = grab(text, /largest reason for inactivity, ([\d,]+) of ([\d,]+) people or ([\d.]+)%/, "no passport");
    expect(n(npRet)).toBe(g.No_passport_held.inactiveBreakdown.Retired);
    expect(n(npInact)).toBe(g.No_passport_held.economicallyInactive);
    expect(npShare).toBe(pct(n(npRet), n(npInact)));
    const mea = g.Middle_East_and_Asia;
    const [inact, laf] = grab(text, /Of the ([\d,]+) Middle East \/ Asian-passport adults in Burnley who are economically inactive, ([\d,]+) are recorded/, "MEA");
    expect(n(inact)).toBe(mea.economicallyInactive);
    expect(n(laf)).toBe(mea.inactiveBreakdown.LookingAfterFamily);
    const [ofInact, ofAll] = grab(text, /That is ([\d.]+)% of the inactive total, and ([\d.]+)% of the entire/, "MEA shares");
    expect(ofInact).toBe(pct(n(laf), n(inact)));
    expect(ofAll).toBe(pct(n(laf), mea.totalPopulation16plus));
    const t = g.Total;
    const [all, retired, ukOf, sick, family] = grab(text, /aged 16 and over is ([\d,]+) people\. The biggest single group is the ([\d,]+) retired residents, ([\d,]+) of them UK-passport holders[^.]*\. Long-term sick or disabled residents are next, at ([\d,]+), then the ([\d,]+)/, "inactive groups");
    expect(n(all)).toBe(t.economicallyInactive);
    expect(n(retired)).toBe(t.inactiveBreakdown.Retired);
    expect(n(ukOf)).toBe(g.UK.inactiveBreakdown.Retired);
    expect(n(sick)).toBe(t.inactiveBreakdown.LongTermSick);
    expect(n(family)).toBe(t.inactiveBreakdown.LookingAfterFamily);
    const order = Object.entries(t.inactiveBreakdown).sort((a: any, b: any) => b[1] - a[1]).map(([k]) => k);
    expect(order.slice(0, 3)).toEqual(["Retired", "LongTermSick", "LookingAfterFamily"]);
    const [gap] = grab(text, /hides a (\d+)-percentage-point gap/, "gap");
    expect(gap).toBe(r(100 * (g.EU_member.inEmployment_total / g.EU_member.totalPopulation16plus - mea.inEmployment_total / mea.totalPopulation16plus), 0));
    expect(n(grab(text, /Total residents aged 16\+: ([\d,]+)/, "total")[0])).toBe(t.totalPopulation16plus);
    expect(Number(grab(text, /RM021 \("Economic activity by passport group"\)\. (\d+) LAs have data/, "LAs")[0])).toBe((passport as any).totalLAs);
  });
});

describe("Albanian finding: Census ethnicity shares from nationality-ethnicity-map.json", () => {
  const raw = read("albanian-white-other-finding");
  const text = prose(raw);
  const m = (nat: string) => (ethnicityMap as any).mapping.find((x: any) => x.nationality === nat);

  it("gives the Albanian share and each other mapping", () => {
    const alb = m("Albania");
    expect(raw).toContain(`stat_value: "${alb.ethnicDistribution.white_other}%"`);
    expect(text).toContain(`${alb.ethnicDistribution.white_other}% of people who gave Albanian as their ethnic group were counted as White Other`);
    expect(text).toContain(`The other ${alb.ethnicDistribution.other}% were counted under Other ethnic group`);
    const lines: Array<[string, string]> = [["Afghan", "Afghanistan"], ["Somali", "Somalia"], ["Iranian", "Iran"], ["Polish", "Poland"], ["Pakistani", "Pakistan"]];
    for (const [adj, nat] of lines) {
      const x = m(nat);
      const [count] = grab(text, new RegExp(`${adj}\\*?\\*? \\(([\\d,]+)`), adj);
      expect(n(count), adj).toBe(x.censusPopulation);
      expect(text, adj).toContain(`${x.primaryGroupPct}%`);
    }
    // Iraq and Syria are in the file as this site's own estimates. They are not counted or printed.
    const mapped = (ethnicityMap as any).mapping.filter((x: any) => !x.isManual);
    expect(Number(grab(text, /We mapped (\d+) asylum-relevant nationalities/, "count")[0])).toBe(mapped.length);
    expect(text).not.toMatch(/manual estimate|55% Other|40% Asian/);
  });
});

describe("NINo finding: the year table and the nationality table", () => {
  const text = prose(read("nino-24-year-arc"));
  const H = ninoNationality as any;
  const total = (y: number) => H.national.totalByYear[H.years.indexOf(y)];

  it("gives each year in the table, and the notes on peaks and troughs", () => {
    for (const m of text.matchAll(/\| (\d{4}) \| ([\d,]+) \|/g)) expect(n(m[2]), m[1]).toBe(total(Number(m[1])));
    const years: number[] = H.years;
    expect(Math.max(...years.filter((y) => y < 2008).map(total))).toBe(total(2007));
    expect(Math.min(...years.filter((y) => y >= 2008 && y <= 2019).map(total))).toBe(total(2012));
    expect(years.filter((y) => total(y) >= 1e6)[0]).toBe(2022);
    expect(Math.max(...years.map(total))).toBe(total(2023));
  });

  it("gives each 2025 nationality count and its share of the total", () => {
    const top = H.national.topNationalitiesByYear["2025"];
    const rows = [...text.matchAll(/\| (India|Pakistan|Nigeria|China|Nepal) \| ([\d,]+) \| ([\d.]+)% \|/g)];
    expect(rows.map((x) => x[1])).toEqual(top.slice(0, 5).map((x: any) => x.nationality));
    rows.forEach((x, i) => {
      expect(n(x[2])).toBe(top[i].count);
      expect(x[3]).toBe(pct(top[i].count, total(2025)));
    });
  });

  it("names Romania first in 2014 to 2019 and Poland second in 2014 to 2018", () => {
    expect(text).toContain("Romanian registrations were the largest in every year from 2014 to 2019, and Polish the second largest in every year from 2014 to 2018");
    for (let y = 2014; y <= 2019; y++) expect(H.national.topNationalitiesByYear[y][0].nationality, String(y)).toBe("Romania");
    for (let y = 2014; y <= 2018; y++) expect(H.national.topNationalitiesByYear[y][1].nationality, String(y)).toBe("Poland");
    expect(text).not.toMatch(/Three-quarters of that|~2029|~2034/);
  });
});

// The India finding was rewritten from the Home Office workbooks on 13 December 2026.
// Its figures are pinned in tests/finding-india.test.ts.

describe("births finding: Burnley's Census share", () => {
  it("gives Burnley's 2021 non-UK-born share from the Census country of birth file", () => {
    const text = prose(read("births-non-uk-born-mothers-2024"));
    const [share] = grab(text, /Resident non-UK-born share at Census 2021: ([\d.]+)%/, "Burnley");
    expect(Number(share)).toBe((countryOfBirth as any).areas.E07000117.nonUkBornPct);
  });
});

/**
 * Headlines, card figures and sentences corrected on 13 December 2026 (items 6 to 17 of
 * the audit's list for the owner), each recomputed from the file it comes from, plus
 * guards so the removed claims cannot return outside a dated correction.
 */
const front = (slug: string, key: string): string => {
  const m = read(slug).match(new RegExp(`^${key}: "(.*)"$`, "m"));
  if (!m) throw new Error(`${slug}: no ${key}`);
  return m[1];
};
const findingSlugs = fs.readdirSync(path.resolve("src/content/findings")).filter((f) => f.endsWith(".md")).map((f) => f.replace(/\.md$/, ""));
/** The five findings being rewritten in other branches; the novelty sweep leaves them to those rewrites. */
const rewrittenElsewhere = ["family-visa-29k-lockout", "british-emigration-180k-undercount", "care-worker-collapse-2026", "india-tops-every-table-2025", "euss-7-3-million"];

describe("headlines and cards corrected on 13 December 2026", () => {
  it("NINo: more than a fifth of the 24 years in 2022 to 2025, and no run after 2019 holds a third", () => {
    const h = ninoHistorical as any;
    const t = (y: number) => h.national.totalByYear[h.years.indexOf(y)];
    const total = h.national.totalByYear.reduce((s: number, x: number) => s + x, 0);
    // Since 23 December 2026 each total is one Stat-Xplore cell, so the councils (with
    // Abroad and Unknown) add up to the UK only within DWP's random error.
    const byCouncil = Object.values(h.areas).reduce((s: number, a: any) => s + a.totalByYear.reduce((u: number, x: number) => u + (x ?? 0), 0), 0);
    expect(Math.abs(byCouncil - total)).toBeLessThanOrEqual(100 * h.years.length);
    const window = [2022, 2023, 2024, 2025].reduce((s, y) => s + t(y), 0);
    const headline = front("nino-24-year-arc", "headline");
    expect(headline).toBe(`24 years of NINo registrations to overseas nationals: ${r(total / 1e6)} million, ${r((100 * window) / total, 0)}% of them in 2022 to 2025`);
    expect(window / total).toBeGreaterThan(0.2);
    expect(window / total).toBeLessThan(0.25);
    for (let from = 2020; from <= 2025; from++) {
      const run = h.years.filter((y: number) => y >= from).reduce((s: number, y: number) => s + t(y), 0);
      expect(run / total, `from ${from}`).toBeLessThan(1 / 3);
    }
    expect(headline).not.toMatch(/one third/);
  });

  it("Arab: areas at least tripling and more than tripling, on the two-decimal shares", () => {
    const current = getPublicPlaceAreas()
      .map((a) => a.areaCode)
      .filter((c) => typeof areas[c].current.groups_detail?.ARB === "number" && typeof areas[c].projections_detail?.["2051"]?.ARB === "number" && areas[c].projections["2061"] != null && (plausibleThrough(areas[c]) ?? 0) >= 2051);
    // Shares are held to two decimals; compare in hundredths so 0.07 x 3 is exactly 0.21.
    const h = (x: number) => Math.round(x * 100);
    const pairs = current.map((c) => [areas[c].areaName, h(areas[c].current.groups_detail.ARB), h(areas[c].projections_detail["2051"].ARB)] as const);
    const atLeast = pairs.filter(([, a, b]) => b >= 3 * a);
    const exact = pairs.filter(([, a, b]) => b === 3 * a).map(([n]) => n);
    const text = prose(read("arab-population-projections"));
    expect(front("arab-population-projections", "headline")).toBe(`Arab share of the population projected to at least triple by 2051 in ${atLeast.length} of ${current.length} council areas`);
    const [n64, n263, nExact, n60] = grab(text, /at least three times the 2021 share in (\d+) of those (\d+) areas, on the shares the projection file holds to two decimal places\. In (\w+) of them it is exactly three times; in the other (\d+) it is more/, "triple");
    const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
    expect([Number(n64), Number(n263), words.indexOf(nExact), Number(n60)]).toEqual([atLeast.length, current.length, exact.length, atLeast.length - exact.length]);
  });

  it("Arab: each grant rate from the grant rate file, none called 80% or more", () => {
    const g = grantRates as any;
    expect(g.methodology).toContain("Recent period = 2020-2025");
    expect(g.source).toContain("year ending March 2026");
    const rate = (n: string) => r(g.leagueTable.find((x: any) => x.nationality === n).grantRatePct);
    const text = prose(read("arab-population-projections"));
    const [ye, li, sy, iq] = grab(text, /from January 2020 to March 2026 granted protection or other leave to ([\d.]+)% of the Yemeni nationals decided, ([\d.]+)% of Libyans, ([\d.]+)% of Syrians and ([\d.]+)% of Iraqis/, "grant rates");
    expect([ye, li, sy, iq]).toEqual([rate("Yemen"), rate("Libya"), rate("Syria"), rate("Iraq")]);
    expect(text).not.toMatch(/80%\+|first model to make that link/);
  });

  it("deprivation: the headline is a ratio of births, from Table 8 counts", () => {
    const imd = Object.values((fertility as any).fertilityByIMD) as Array<{ births: number; decile: number }>;
    const b = (d: number) => imd.find((x) => x.decile === d)!.births;
    const ratio = (b(1) + b(2)) / (b(9) + b(10));
    const headline = front("fertility-deprivation-gradient", "headline");
    expect(headline).toBe(`England's most deprived fifth of areas recorded ${r(100 * (ratio - 1), 0)}% more births in 2024 than the least deprived fifth`);
    expect(front("fertility-deprivation-gradient", "stat_value")).toBe(`${r(ratio, 2)}x`);
    expect(prose(read("fertility-deprivation-gradient"))).not.toMatch(/Women in the (most deprived|poorest) areas have|Poverty drives fertility|concentrated in deprived areas/);
  });

  /**
   * Withdrawn on 25 December 2026. ONS counts births by "the baby's ethnic group as defined by
   * the mother" (linked births 2024, cover sheet), so dividing them by women of the same group
   * matches two different populations. The child-woman ratio times six has the same fault. No
   * fertility rate by ethnic group may come back, in the file, the copy or the pages.
   */
  it("fertility: no rate by ethnic group in the file, and the finding says its rates are withdrawn", () => {
    const f = fertility as any;
    for (const key of ["empiricalTFR", "empiricalTFRDetail", "nationalASFR"]) expect(Object.keys(f), key).not.toContain(key);
    expect(f.totalBirths2024).toBe(Object.values(f.onsBirths2024ByEthnicity as Record<string, number>).reduce((s, x) => s + x, 0));
    const slug = "fertility-rate-reality-check";
    expect(front(slug, "headline")).toMatch(/is withdrawn$/);
    expect(front(slug, "stat_value")).toBe("Withdrawn");
    expect(front(slug, "summary")).toMatch(/withdrawn and should not be cited/);
  });

  it("fertility: no finding or page gives a fertility rate by ethnic group outside a correction notice", () => {
    const banned = /CWR-implied|implied TFR|(crude|total) fertility rate(s)?( nationally)?:? (of )?(1\.31|2\.52)|TFR:? (1\.31|2\.52)|(1\.55|2\.45)[^.]{0,40}(White British|Pakistani)/;
    const dir = path.resolve("src/content/findings");
    for (const file of fs.readdirSync(dir).filter((x) => x.endsWith(".md"))) {
      expect(prose(fs.readFileSync(path.join(dir, file), "utf8")), file).not.toMatch(banned);
    }
    for (const page of ["src/pages/glossary.astro", "src/pages/sources.astro", "src/lib/site.ts"]) {
      expect(fs.readFileSync(path.resolve(page), "utf8"), page).not.toMatch(banned);
    }
  });

  it("Albanian: sixth by claims, and grants and refusals kept apart from withdrawals", () => {
    const text = prose(read("albanian-white-other-finding"));
    expect(text).toContain("Albania is the sixth largest nationality by asylum claims in Home Office records since 2001");
    // Asy_D02, year ending December 2025, 2001 to 2025: the 57,360 outcomes are not all decisions.
    // The Home Office uses "initial decisions" for grants and refusals only.
    const [decided, withdrawn, admin] = grab(text, /granted or refused ([\d,]+) Albanians at initial decision, and recorded another ([\d,]+) withdrawals and ([\d,]+) administrative outcomes/, "outcomes");
    expect(n(decided) + n(withdrawn) + n(admin)).toBe(57_360);
    expect(text).not.toMatch(/57,360|sixth largest number of (initial )?decisions/);
    expect(text).toContain("Of the 16,385 granted or refused from 2020 to 2025, 17.4% were grants (year ending December 2025, table Asy_D02, published 26 February 2026)");
    expect(text).not.toMatch(/second-largest|Albanian asylum seekers don't|Albanian asylum seekers, whether granted/);
    const share = (ethnicityMap as any).mapping.find((m: any) => m.nationality === "Albania").ethnicDistribution.white_other;
    expect(front("albanian-white-other-finding", "headline")).toBe(`${r(share, 0)}% of people who gave Albanian as their ethnic group in Census 2021 were counted as White Other`);
  });

  it("Birmingham: three areas pass half Muslim a decade earlier, and two named towns were already lower", () => {
    const firstOver = (a: any) => ["2021", "2031", "2041", "2051"].find((y) => (a.religion?.[y]?.Muslim ?? 0) > 50);
    const earlier = Object.values(areas).filter((a: any) => firstOver(a) && Number(firstOver(a)) < 2051).map((a: any) => a.areaName).sort();
    expect(earlier).toEqual(["Barking and Dagenham", "Luton", "Redbridge"]);
    expect(earlier.every((n) => firstOver(byName(n)) === "2041")).toBe(true);
    expect(firstOver(byName("Birmingham"))).toBe("2051");
    const text = prose(read("birmingham-demographic-transformation"));
    expect(text).toContain("Barking and Dagenham, Luton and Redbridge pass half a decade earlier, between 2031 and 2041.");
    expect(text).not.toMatch(/First major English city|gets there first/);
    for (const n of ["Leicester", "Luton", "Slough"]) expect(wb2021(byName(n)), n).toBeLessThan(wb2021(byName("Birmingham")));
  });

  it("passport: the EU to Middle East and Asia gap is not similar across Lancashire, and the label is ONS's", () => {
    const lancs = ["Burnley", "Pendle", "Blackburn with Darwen", "Blackpool", "Hyndburn", "Rossendale", "Preston", "Lancaster", "Chorley", "South Ribble", "West Lancashire", "Wyre", "Fylde", "Ribble Valley"];
    const all = Object.values((passport as any).areas) as any[];
    const rate = (a: any, k: string) => (100 * a.byPassportGroup[k].inEmployment_total) / a.byPassportGroup[k].totalPopulation16plus;
    const gaps = lancs.map((n) => { const a = all.find((x) => x.areaName === n); return rate(a, "EU_member") - rate(a, "Middle_East_and_Asia"); });
    expect(r(Math.min(...gaps))).toBe("1.4");
    expect(r(Math.max(...gaps))).toBe("40.6");
    const text = prose(read("working-and-not-working-by-passport"));
    expect(text).not.toMatch(/similar magnitudes|female partner/);
    expect(text).toContain('The Census category is "Looking after home or family"');
  });

  it("NEWETHPOP, Blackburn and births: removed claims stay out, the back-test caveat stays in", () => {
    const ne = read("newethpop-validation-2021");
    expect(prose(ne)).not.toMatch(/post-2021 visa surge|Nobody else has published|the first\./);
    // Withdrawn 25 December 2026. The 2025 report takes its rates from the Census and ONS, not
    // from NEWETHPOP; the cause and the superlatives had no source.
    expect(prose(ne)).not.toMatch(/inherits? (its|this|the) (assumptions|problem)|2025 report for CHSS|pre-2016|smaller in magnitude|most cited|leading academic/);
    expect(front("newethpop-validation-2021", "headline")).not.toMatch(/leading/i);
    const bl = prose(read("blackburn-minority-wb-2027"));
    expect(bl).not.toMatch(/Daneshouse|Stoneyholme/);
    // Model v8.1 withdraws the simulation bands; the 2041 range is labelled an assumption.
    expect(bl).not.toMatch(/95% band for that year/);
    expect(bl).toContain("assumes the error grows in a straight line with the years projected");
    const births = prose(read("births-non-uk-born-mothers-2024"));
    expect(births).not.toMatch(/mean-reverting|rising fastest/);
    const b = JSON.parse(fs.readFileSync(path.resolve("src/data/live/births-history-national.json"), "utf8"));
    const at = (y: number) => b.years.indexOf(y);
    const [fell, rose] = grab(births, /Births to UK-born mothers fell by ([\d,]+) and births to non-UK-born mothers rose by ([\d,]+) over the period/, "births change");
    expect(n(fell)).toBe(b.ukBornMother[at(2008)] - b.ukBornMother[at(2024)]);
    expect(n(rose)).toBe(b.nonUkBornMother[at(2024)] - b.nonUkBornMother[at(2008)]);
  });

  it("no novelty claim outside a dated correction", () => {
    const novelty = /for the first time|no (demographic )?model has|Until now|Nobody else|never been separately|the first to project|first model|first projected|previously invisible/i;
    for (const slug of findingSlugs.filter((s) => !rewrittenElsewhere.includes(s))) {
      expect(prose(read(slug)), slug).not.toMatch(novelty);
    }
  });
});

describe("no personal name in any finding's headline, summary or card", () => {
  // Built on 13 December 2026 from every name in the 21 findings: authors cited in the
  // body, office holders, and the people named beside card figures before the audit.
  // Body citations (author and year) are allowed; the asset's headline fields are not.
  const names = ["Goodwin", "Rees", "Norman", "Wohland", "Lomax", "Clark", "Coleman", "Dubuc", "Boden", "Jasinska", "Cleverly", "Cooper", "Mahmood", "Starmer", "Sunak", "Braverman", "Jenrick", "Kaufmann"];
  it.each(findingSlugs)("%s", (slug) => {
    for (const key of ["headline", "summary", "stat_label", "stat_value"]) {
      const value = front(slug, key);
      for (const name of names) expect(value, `${slug} ${key}`).not.toMatch(new RegExp(`\\b${name}\\b`));
    }
  });
});
