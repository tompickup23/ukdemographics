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
import educationVisas from "../src/data/live/education-visas.json";
import citizenship from "../src/data/live/citizenship.json";
import visaRoutes from "../src/data/live/visa-routes.json";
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
      expect(m[2], a.areaName).toBe(r(wb2021(a)));
      expect(m[3], a.areaName).toBe(r(a.projections["2051"].white_british));
      expect(m[4], a.areaName).toBe(r(wb2021(a) - a.projections["2051"].white_british));
    }
    const [now, then, fall] = grab(text, /Bolton\. ([\d.]+)% White British today\. Projected ([\d.]+)% by 2051\. That is a (\d+) percentage point decline/, "Bolton");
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

  it("names the six areas whose 2051 is withheld", () => {
    const withheld = Object.values(areas)
      .filter((a) => a.projections?.["2051"]?.white_british != null && !((plausibleThrough(a) ?? 0) >= 2051))
      .map((a) => a.areaName)
      .sort();
    const [list] = grab(text, /still withheld: ([A-Za-z, ]+)\. Those six/, "withheld");
    expect(list.replace(" and ", ", ").split(", ").sort()).toEqual(withheld);
  });

  it("quotes the out-of-sample test and the White British fertility rate from the files", () => {
    const s = (oos as any).summary.white_british;
    for (const [mae, bias, count] of [
      grab(text, /MAE ([\d.]+)pp, bias \+([\d.]+)pp across (\d+) areas/, "source line"),
    ]) {
      expect(mae).toBe(r(s.mae, 2));
      expect(bias).toBe(r(s.bias, 2));
      expect(Number(count)).toBe((oos as any).areasScored);
    }
    const [ceiling] = grab(text, /capped at ([\d.]+) growth per decade/, "ceiling");
    expect(Number(ceiling)).toBe((oos as any).settings.CCR_CEILING);
    const [tfr] = grab(text, /White British TFR ([\d.]+), below replacement/, "TFR");
    expect(Number(tfr)).toBe((fertility as any).empiricalTFR.WBI);
  });
});

describe("Arab finding against the projection file", () => {
  const text = prose(read("arab-population-projections"));
  const current = getPublicPlaceAreas()
    .map((a) => a.areaCode)
    .filter((c) => areas[c].current.groups_detail && areas[c].projections_detail?.["2051"] && areas[c].projections["2061"] != null && (plausibleThrough(areas[c]) ?? 0) >= 2051);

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
    const [detail, held] = grab(text, /covers (\d+) of the (\d+) areas this site holds/, "coverage");
    expect(Number(detail)).toBe(Object.values(areas).filter((a) => a.current.groups_detail).length);
    expect(Number(held)).toBe(Object.keys(areas).length);
  });

  it("quotes the child-woman ratio figures as six times the Census ratio", () => {
    const cwr = (fertility as any).censusCWR;
    const [arab, wbi] = grab(text, /CWR-implied TFR for Arab population: approximately ([\d.]+) \(above White British ([\d.]+)/, "CWR");
    expect(arab).toBe(r(cwr.ARB * 6, 2));
    expect(wbi).toBe(r(cwr.WBI * 6, 2));
  });
});

describe("Roma and Gypsy or Irish Traveller finding", () => {
  const text = prose(read("roma-gypsy-tracking"));
  const detail = Object.values(areas).filter((a) => a.current.groups_detail);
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

  it("gives the child-woman ratio figures, and Gypsy or Irish Traveller as highest only among White groups", () => {
    const cwr = (fertility as any).censusCWR;
    const [gt] = grab(text, /CWR-implied TFR of approximately ([\d.]+), the highest of any White group/, "GT");
    const [roma] = grab(text, /Roma CWR-implied TFR: approximately (\d+\.\d+)/, "Roma");
    expect(gt).toBe(r(cwr.WGT * 6, 2));
    expect(roma).toBe(r(cwr.WRO * 6, 2));
    const white = ["WBI", "WIR", "WGT", "WRO", "WHO"];
    expect(white.every((g) => cwr[g] <= cwr.WGT)).toBe(true);
    expect(Object.keys(cwr).some((g) => cwr[g] > cwr.WGT)).toBe(true);
    expect(text).not.toMatch(/highest CWR-implied TFR of any group/);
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
    const [tfrW, tfrP] = [grab(text, /fertility rate nationally: ([\d.]+) children/, "WBI TFR")[0], grab(text, /Pakistani: ([\d.]+)\. Birmingham/, "PAK TFR")[0]];
    expect(Number(tfrW)).toBe((fertility as any).empiricalTFR.WBI);
    expect(Number(tfrP)).toBe((fertility as any).empiricalTFR.PAK);
    const [pupils, year] = grab(text, /White British pupils are ([\d.]+)% of the city's school roll in (\d{4}\/\d{2})/, "school");
    expect(Number(pupils)).toBe(b.schoolEthnicity.groups["White British"]);
    expect(year).toBe(b.schoolEthnicity.year);
    const [arrived] = grab(text, /([\d.]+)% of the population had moved to it from outside the UK/, "arrivals");
    expect(Number(arrived)).toBe((migrationEthnicity as any).areas.E08000025.internationalMigrantsPct);
    const nino = (ninoDashboard as any).areas.E08000025;
    const [share] = grab(text, /Pakistan and India together account for ([\d.]+)%/, "NINo");
    const byNat = Object.fromEntries(nino.byNationality.map((x: any) => [x.nationality, x.count]));
    expect(share).toBe(pct(byNat.Pakistan + byNat.India, nino.totalRollingYear));
    expect(nino.byNationality.slice(0, 6).map((x: any) => x.nationality)).toEqual(["Pakistan", "India", "Nigeria", "Bangladesh", "China", "Eritrea"]);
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
    const [peak] = grab(text, /Peak fertility age: 30-34 \(([\d.]+) per 1000 women\)/, "peak");
    expect(peak).toBe(r(f.nationalASFR["30-34"] * 1000));
    expect(Math.max(...(Object.values(f.nationalASFR) as number[]))).toBe(f.nationalASFR["30-34"]);
    expect(grab(text, /Under-20 fertility: ([\d.]+) per 1000/, "under 20")[0]).toBe(r(f.nationalASFR["15-19"] * 1000));
    expect(Number(grab(text, /National TFR: ([\d.]+)\./, "TFR")[0])).toBe(f.nationalTFR);
  });

  it("reality check: counts, rates and ratios", () => {
    const text = prose(read("fertility-rate-reality-check"));
    const eth = f.onsBirths2024ByEthnicity as Record<string, number>;
    const all = Object.values(eth).reduce((s, x) => s + x, 0);
    const [total, stated] = grab(text, /ONS Linked Births 2024\. ([\d,]+) live births in England, ([\d,]+) of them with the mother's ethnicity stated/, "counts");
    expect(n(total)).toBe(all);
    expect(n(stated)).toBe(all - eth["Not stated"]);
    const d = f.empiricalTFRDetail;
    const [wbiBirths, women] = grab(text, /([\d,]+) births to White British mothers from a female population aged 15-44 of approximately ([\d.]+) million/, "WBI");
    expect(n(wbiBirths)).toBe(d.WBI.births);
    expect(women).toBe(r(d.WBI.women / 1e6, 2));
    expect(r((d.WBI.births / d.WBI.women) * 30, 2)).toBe(String(d.WBI.tfr));
    expect(grab(text, /Census 2021 child-woman ratios imply ([\d.]+)\./, "CWR WBI")[0]).toBe(r(f.censusCWR.WBI * 6, 2));
    expect(grab(text, /higher than the Census CWR-implied ([\d.]+)/, "CWR PAK")[0]).toBe(r(f.censusCWR.PAK * 6, 2));
    const ratios: Array<[RegExp, string]> = [
      [/Pakistani to White British ratio: ([\d.]+)×/, "PAK"],
      [/Black African to White British: ([\d.]+)×/, "BAF"],
      [/Other Asian to White British: ([\d.]+)×/, "OAS"],
      [/Indian to White British: ([\d.]+)×/, "IND"],
      [/Black Caribbean to White British: ([\d.]+)×/, "BCA"],
    ];
    for (const [re, g] of ratios) expect(grab(text, re, g)[0], g).toBe(r(f.empiricalTFR[g] / f.empiricalTFR.WBI, 2));
  });
});

describe("NEWETHPOP finding against newethpop-validation.json", () => {
  const raw = read("newethpop-validation-2021");
  const text = prose(raw);
  const errs = Object.values((newethpop as any).areas).map((a: any) => a.errorWB as number);
  const within = (k: number) => errs.filter((e) => Math.abs(e) <= k).length;

  it("gives the summary measures and the accuracy distribution", () => {
    const [over, of, share] = grab(text, /over-predicted White British population share in (\d+) of (\d+) areas \((\d+)%\)/, "over");
    expect(Number(over)).toBe(errs.filter((e) => e > 0).length);
    expect(Number(of)).toBe(errs.length);
    expect(share).toBe(pct(Number(over), errs.length, 0));
    const [mae, rmse] = grab(text, /Mean absolute error: ([\d.]+) percentage points\. RMSE: ([\d.]+)pp/, "MAE");
    expect(mae).toBe(r(errs.reduce((s, e) => s + Math.abs(e), 0) / errs.length, 2));
    expect(rmse).toBe(r(Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / errs.length), 2));
    for (const [k, re] of [[1, /Within 1pp: (\d+) areas \((\d+)%\)/], [2, /Within 2pp: (\d+) areas \((\d+)%\)/], [5, /Within 5pp: (\d+) areas \((\d+)%\)/]] as const) {
      const [count, p] = grab(text, re, `within ${k}`);
      expect(Number(count)).toBe(within(k));
      expect(p).toBe(pct(within(k), errs.length, 0));
    }
    const [o10, p10] = grab(text, /Over 10pp error: (\d+) areas \((\d+)%\)/, "over 10");
    expect(Number(o10)).toBe(errs.filter((e) => Math.abs(e) > 10).length);
    expect(p10).toBe(pct(Number(o10), errs.length, 0));
    const [avg] = grab(text, /by an average of (\d+) percentage points/, "bias");
    expect(avg).toBe(r(errs.reduce((s, e) => s + e, 0) / errs.length, 0));
  });

  it("lists the five worst misses in order", () => {
    const worst = Object.values((newethpop as any).areas).sort((a: any, b: any) => b.errorWB - a.errorWB).slice(0, 5) as any[];
    const rows = [...text.matchAll(/- ([A-Z][A-Za-z& ]+): predicted ([\d.]+)%(?: WBI)?, actual ([\d.]+)%\. Error \+([\d.]+)pp/g)];
    expect(rows.length).toBe(5);
    rows.forEach((m, i) => {
      expect(m[1].replace("&", "and")).toBe(worst[i].areaName);
      expect(m[2]).toBe(r(worst[i].predictedWB));
      expect(m[3]).toBe(r(worst[i].actualWB));
      expect(m[4]).toBe(r(worst[i].errorWB));
    });
    const s = (oos as any).summary.white_british;
    const [mae, count, bias] = grab(text, /score MAE ([\d.]+)pp on the White British share across (\d+) areas, with a bias of \+([\d.]+)pp/, "own model");
    expect(mae).toBe(r(s.mae, 2));
    expect(Number(count)).toBe((oos as any).areasScored);
    expect(bias).toBe(r(s.bias, 2));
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
  const parts = (a: any) => {
    const total = wb2021(a) - a.baseline.groups.white_british;
    const comp = (a.baseline.groups.white_british - p11) * (nat / p11);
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
    for (const a of Object.values(areas)) {
      const s = parts(a);
      const m = Math.max(Math.abs(s.nat), Math.abs(s.comp), Math.abs(s.res));
      if (m === Math.abs(s.nat)) natLead++;
      else if (m === Math.abs(s.res)) { resLead++; if (s.res < 0) neg++; else pos++; }
    }
    const [nl, of, rl, ng, ps] = grab(text, /largest in absolute size in (\d+) of the (\d+) areas\. The residual is largest in the other (\d+)\. It is negative in (\d+) of those and positive in (\d+)/, "counts");
    expect([nl, of, rl, ng, ps].map(Number)).toEqual([natLead, Object.keys(areas).length, resLead, neg, pos]);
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
    expect(text).toContain(`${alb.ethnicDistribution.white_other}% of people with Albanian heritage identify as White Other`);
    expect(text).toContain(`Only ${alb.ethnicDistribution.other}% identify under any other category`);
    const lines: Array<[string, string]> = [["Afghan", "Afghanistan"], ["Somali", "Somalia"], ["Iranian", "Iran"], ["Polish", "Poland"], ["Pakistani", "Pakistan"]];
    for (const [adj, nat] of lines) {
      const x = m(nat);
      const [count] = grab(text, new RegExp(`${adj}\\*?\\*? \\(([\\d,]+)`), adj);
      expect(n(count), adj).toBe(x.censusPopulation);
      expect(text, adj).toContain(`${x.primaryGroupPct}%`);
    }
    expect(Number(grab(text, /We mapped (\d+) asylum-relevant nationalities/, "count")[0])).toBe((ethnicityMap as any).nationalityCount);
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

  it("gives each 2025 nationality count and its share of the summed total", () => {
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

describe("India finding: the figures the site holds", () => {
  const text = prose(read("india-tops-every-table-2025"));
  it("gives the student, citizenship and NINo figures from the files", () => {
    const study = (educationVisas as any).top_nationalities_2025;
    expect(study[0].nationality).toBe("India");
    expect(text).toContain(`Indian nationals (${study[0].grants.toLocaleString("en-GB")}) and Chinese nationals (${study[1].grants.toLocaleString("en-GB")})`);
    const cit = (citizenship as any).top_nationalities_recent_2y[0];
    expect(cit.nationality).toBe("India");
    expect(text).toContain(`| Citizenship grants 2024 to 2025 combined | ${cit.grants_2024_2025_combined.toLocaleString("en-GB")} | 1st |`);
    const nino = (visaRoutes as any).bridge.find((b: any) => b.country === "India").ninoFlowRollingYear_UK;
    expect(text).toContain(`| NINo registrations rolling year | ${nino.toLocaleString("en-GB")} | 1st |`);
    const cob = (countryOfBirth as any).areas.E07000117;
    expect(cob).toBeDefined();
  });
});

describe("births finding: Burnley's Census share", () => {
  it("gives Burnley's 2021 non-UK-born share from the Census country of birth file", () => {
    const text = prose(read("births-non-uk-born-mothers-2024"));
    const [share] = grab(text, /Resident non-UK-born share at Census 2021: ([\d.]+)%/, "Burnley");
    expect(Number(share)).toBe((countryOfBirth as any).areas.E07000117.nonUkBornPct);
  });
});
