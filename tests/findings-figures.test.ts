import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import send from "../src/data/live/send-dashboard.json";
import asc from "../src/data/live/asc-dashboard.json";
import births from "../src/data/live/births-history-national.json";
import rawProjections from "../src/data/live/ethnic-projections.json";
import { plausibleThrough } from "../src/lib/projection-plausibility";
import { getPublicPlaceAreas } from "../src/lib/site";
import { nationalWhiteBritishAggregate } from "../src/lib/national-share";
import { crossingDecade } from "../src/lib/crossing";
import ninoHistory from "../src/data/live/nino-historical.json";

/**
 * Figures quoted in findings prose, checked against the data file each one comes
 * from. No release figure is typed here: each check reads the number out of the
 * sentence and compares it with the file, so a refresh passes if the prose moves
 * with it and fails, naming the sentence, if it does not. Same pattern as
 * tests/majority-counts.test.ts.
 *
 * The SEND and adult social care findings were corrected on 12 October 2026 after
 * their original figures turned out to come from a hand-typed 25-authority file
 * that matched no published table. These checks stop that happening again.
 *
 * Dated correction notices (markdown blockquotes) are left out: they record what
 * was true on their date and must not move with the data.
 */

const read = (slug: string) =>
  fs.readFileSync(path.resolve("src/content/findings", `${slug}.md`), "utf8");

const prose = (text: string) =>
  text
    .split("\n")
    .filter((line) => !line.trimStart().startsWith(">"))
    .join("\n")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ");

const frontmatter = (text: string, field: string) => {
  const m = text.match(new RegExp(`^${field}:\\s*"(.*)"$`, "m"));
  if (!m) throw new Error(`no ${field} in frontmatter`);
  return m[1];
};

const grab = (text: string, re: RegExp, label: string): string[] => {
  const m = text.match(re);
  if (!m) throw new Error(`${label}: sentence not found (${re}). Update this test with the prose.`);
  return m.slice(1);
};

const n = (s: string) => Number(s.replace(/,/g, ""));
const areas = (rawProjections as any).areas as Record<string, any>;

/** Spearman rank correlation with average ranks for ties. */
function spearman(x: number[], y: number[]): number {
  const rank = (v: number[]) => {
    const order = v.map((_, i) => i).sort((a, b) => v[a] - v[b]);
    const r = new Array(v.length).fill(0);
    for (let i = 0; i < order.length; ) {
      let j = i;
      while (j + 1 < order.length && v[order[j + 1]] === v[order[i]]) j++;
      for (let k = i; k <= j; k++) r[order[k]] = (i + j) / 2 + 1;
      i = j + 1;
    }
    return r;
  };
  const rx = rank(x), ry = rank(y);
  const mean = (v: number[]) => v.reduce((s, a) => s + a, 0) / v.length;
  const mx = mean(rx), my = mean(ry);
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < rx.length; i++) {
    num += (rx[i] - mx) * (ry[i] - my);
    dx += (rx[i] - mx) ** 2;
    dy += (ry[i] - my) ** 2;
  }
  return num / Math.sqrt(dx * dy);
}

describe("SEND finding against send-dashboard.json", () => {
  const raw = read("send-demand-demographic-areas");
  const text = prose(raw);
  const eng = (send as any).england;
  const byName = (name: string) =>
    Object.values((send as any).areas as Record<string, any>).find((a) => a.areaName === name);

  it("quotes England's five-year growth and counts from the file", () => {
    const [pct, from, to] = grab(
      text,
      /rose by ([\d.]+)% in five years, from ([\d,]+) in 2020\/21 to ([\d,]+) in 2025\/26/,
      "England growth"
    );
    expect(Number(pct)).toBe(eng.fiveYearGrowthPct);
    expect(n(from)).toBe(eng.ehcpPupilsFiveYearsEarlier);
    expect(n(to)).toBe(eng.ehcpPupils);
    expect(frontmatter(raw, "stat_value")).toBe(`+${eng.fiveYearGrowthPct}%`);
    const [share] = grab(text, /they are ([\d.]+)% of pupils/, "England share");
    expect(Number(share)).toBe(eng.ehcpPctOfPupils);
  });

  it("quotes each named council's growth and counts from the file", () => {
    for (const name of ["Blackpool", "Lancashire", "Doncaster"]) {
      const a = byName(name);
      const re = new RegExp(`${name}(?:, which runs SEND for Preston)?: \\+([\\d.]+)%, from ([\\d,]+) to ([\\d,]+)`);
      const [pct, from, to] = grab(text, re, name);
      expect(Number(pct)).toBe(a.fiveYearGrowthPct);
      expect(n(from)).toBe(a.ehcpPupilsFiveYearsEarlier);
      expect(n(to)).toBe(a.ehcpPupils);
    }
    // North Northamptonshire is said to have no five-year figure.
    expect(byName("North Northamptonshire").fiveYearGrowthPct).toBeNull();
  });

  it("quotes the rank correlation with demographic change as the data gives it", () => {
    const x: number[] = [], y: number[] = [];
    for (const [code, a] of Object.entries((send as any).areas as Record<string, any>)) {
      const p = areas[code];
      const g11 = p?.baseline?.groups?.white_british, g21 = p?.current?.groups?.white_british;
      if (a.fiveYearGrowthPct == null || g11 == null || g21 == null) continue;
      x.push(g21 - g11);
      y.push(a.fiveYearGrowthPct);
    }
    const [count, rho] = grab(
      text,
      /Across the (\d+) unitary, metropolitan and London authorities with both figures, the rank correlation between five-year growth and the 2011 to 2021 change in the White British share is (-?[\d.]+)/,
      "correlation"
    );
    expect(Number(count)).toBe(x.length);
    expect(Number(rho)).toBe(Number(spearman(x, y).toFixed(2)));
  });
});

describe("adult social care finding against asc-dashboard.json", () => {
  const raw = read("asc-spend-demographic-change");
  const text = prose(raw);
  const a = (asc as any).areas as Record<string, any>;
  const pounds = (code: string) => `£${a[code].grossSpendPerCapita}`;

  it("quotes spend per adult from the file", () => {
    const [bwd, wn] = grab(text, /Blackburn with Darwen spent (£\d+) per adult in \d{4} to \d{4} and West Northamptonshire (£\d+)/, "two unitaries");
    const [start, end] = asc.measures.grossSpendPerCapita.period.split("-");
    expect(text).toContain(`per adult in ${start} to ${start.slice(0, 2)}${end}`);
    expect(bwd).toBe(pounds("E06000008"));
    expect(wn).toBe(pounds("E06000062"));
    const [lancs] = grab(text, /Lancashire County Council spent (£\d+) per adult/, "Lancashire");
    expect(lancs).toBe(pounds("E10000017"));
    const [bpool, england] = grab(text, /Blackpool spent (£\d+), and England as a whole (£\d+)/, "Blackpool and England");
    expect(bpool).toBe(pounds("E06000009"));
    expect(england).toBe(`£${(asc as any).england.grossSpendPerCapita}`);
    expect(frontmatter(raw, "stat_value")).toBe(pounds("E10000017"));
  });

  it("names as districts only areas with no figure of their own in the file", () => {
    // The original piece gave district councils adult social care figures.
    for (const code of ["E07000122", "E07000123", "E07000117", "E07000128", "E07000124", "E07000119", "E07000127", "E07000125"]) {
      expect(a[code]).toBeUndefined();
    }
  });
});

describe("births finding against births-history-national.json", () => {
  const text = prose(read("births-non-uk-born-mothers-2024"));
  const b = births as any;
  const at = (year: number) => b.years.indexOf(year);

  it("quotes the 2008 and 2024 counts from Table 1", () => {
    const [uk08, uk24, non08, non24] = grab(
      text,
      /Births to UK-born mothers fell from ([\d,]+) to ([\d,]+) \(down \d+%\)\. Births to non-UK-born mothers rose from ([\d,]+) to ([\d,]+)/,
      "UK and non-UK counts"
    );
    expect(n(uk08)).toBe(b.ukBornMother[at(2008)]);
    expect(n(uk24)).toBe(b.ukBornMother[at(2024)]);
    expect(n(non08)).toBe(b.nonUkBornMother[at(2008)]);
    expect(n(non24)).toBe(b.nonUkBornMother[at(2024)]);
    const [total, non, pct] = grab(text, /([\d,]+) live births in England and Wales last year\. ([\d,]+) of those, ([\d.]+)%/, "2024 total");
    expect(n(total)).toBe(b.totalBirths[at(2024)]);
    expect(n(non)).toBe(b.nonUkBornMother[at(2024)]);
    expect(Number(pct)).toBe(b.nonUkBornMotherPct[at(2024)]);
  });

  it("quotes the time series rows from Table 1", () => {
    for (const year of [2008, 2012, 2016, 2020, 2024]) {
      const [total, pct] = grab(text, new RegExp(`\\| ${year} \\| ([\\d,]+) \\| ([\\d.]+)% \\|`), `row ${year}`);
      expect(n(total)).toBe(b.totalBirths[at(year)]);
      expect(Number(pct)).toBe(b.nonUkBornMotherPct[at(year)]);
    }
  });
});

describe("Blackburn finding against ethnic-projections.json", () => {
  it("quotes the 2011 White British share from the Census baseline", () => {
    const text = prose(read("blackburn-minority-wb-2027"));
    const [share] = grab(text, /Down from ([\d.]+)% in 2011/, "2011 share");
    expect(share).toBe(areas.E06000008.baseline.groups.white_british.toFixed(1));
  });

  // Corrected 23 November 2026: the piece printed single crossing years read off a
  // straight line between projection decades. Each crossing is now the decade
  // crossingDecade() returns, the same rule the place pages use.
  const towns: Record<string, string> = {
    Pendle: "E07000122",
    Preston: "E07000123",
    Burnley: "E07000117",
  };

  it("gives each crossing as the decade crossingDecade returns, never a single year", () => {
    const raw = read("blackburn-minority-wb-2027");
    const text = prose(raw);
    expect(text).not.toMatch(/(approximately|around|about|by) 20(2[2-9]|3[02-9]|4[02-9]|5[02-9]|6[02-9])\b/);
    expect(frontmatter(raw, "summary")).not.toMatch(/approximately|around/);
    const bwd = crossingDecade(areas.E06000008);
    expect(bwd).not.toBeNull();
    expect(bwd).not.toBe("already");
    // Blackburn's decade starts at the Census year, so the piece says "by 2031".
    const [to] = grab(text, /Blackburn\. [\d.]+% White British\. Projected below half by (\d{4})\./, "Blackburn decade");
    expect((bwd as any).from).toBe(2021);
    expect(Number(to)).toBe((bwd as any).to);
    for (const [name, code] of Object.entries(towns)) {
      expect(areas[code].areaName).toBe(name);
      const d = crossingDecade(areas[code]) as any;
      const [f, t] = grab(text, new RegExp(`${name}\\. [\\d.]+% White British \\(2021\\)\\. Projected below 50% between (\\d{4}) and (\\d{4})`), `${name} decade`);
      expect([Number(f), Number(t)]).toEqual([d.from, d.to]);
    }
  });

  it("quotes Burnley's projections, its 2041 range and the cohort-component figure from the file", () => {
    const b = areas[towns.Burnley];
    const text = prose(read("blackburn-minority-wb-2027"));
    const [p51, p61, p41, lo, hi, cc] = grab(
      text,
      /The projection for 2051 is ([\d.]+)%, just above half, and ([\d.]+)% for 2061\. This site gives no range after 2041, because the back-test measured one decade\. For 2041 the projection is ([\d.]+)%, and its range of ([\d.]+)% to ([\d.]+)% assumes the error grows in a straight line with the years projected\. The cohort-component model gives ([\d.]+)%/,
      "Burnley close call",
    );
    expect(p51).toBe(b.projections["2051"].white_british.toFixed(1));
    expect(p61).toBe(b.projections["2061"].white_british.toFixed(1));
    expect(p41).toBe(b.projections["2041"].white_british.toFixed(1));
    const range = b.ranges.years["2041"].white_british;
    expect(lo).toBe(range.low.toFixed(1));
    expect(hi).toBe(range.high.toFixed(1));
    expect(Number(cc)).toBe(b.modelSpread2051.cohortComponent);
  });
});

describe("cohort-component figures against modelSpread2051", () => {
  // The cohort-component run was corrected on 12 October 2026 (it had doubled the
  // ONS projection envelope). These checks make the prose move with any re-run.
  const codes = getPublicPlaceAreas().map((a) => a.areaCode);

  it("quotes the weighted 2051 share on the Hamilton-Perry publishable areas", () => {
    let wsum = 0, pop = 0, count = 0;
    for (const code of codes) {
      const a = areas[code];
      const through = plausibleThrough(a);
      const cc = a?.modelSpread2051?.cohortComponent;
      const p = a?.current?.total_population ?? 0;
      if (through == null || through < 2051 || a?.projections?.["2051"]?.white_british == null || cc == null || !p) continue;
      wsum += cc * p; pop += p; count++;
    }
    const cc = wsum / pop;
    const hp = nationalWhiteBritishAggregate(codes).wb2051;
    const text = prose(read("86-areas-minority-wbi-2051"));
    const [quoted, n312] = grab(text, /gives ([\d.]+)% on the same weighting and the same (\d+) areas/, "cohort-component share");
    expect(quoted).toBe(cc.toFixed(1));
    expect(Number(n312)).toBe(count);
    const [gap, hpQ, ccQ] = grab(text, /The two models are ([\d.]+) points apart on this weighting, ([\d.]+)% against ([\d.]+)%/, "gap");
    expect(hpQ).toBe(hp.toFixed(1));
    expect(ccQ).toBe(cc.toFixed(1));
    expect(gap).toBe((Number(hpQ) - Number(ccQ)).toFixed(1));
  });

  it("quotes Birmingham's 2051 cohort-component figure from the file", () => {
    const text = prose(read("birmingham-demographic-transformation"));
    const [quoted] = grab(text, /projects ([\d.]+)% on the same year/, "Birmingham cohort-component");
    expect(Number(quoted)).toBe(areas.E08000025.modelSpread2051.cohortComponent);
  });
});

// Corrected 12 December 2026: the Birmingham piece still said Blackburn with Darwen
// would be minority White British "by 2027" and placed the Muslim majority crossing
// in "the middle of the 2040s", both read off a straight line between projection
// decades. Every finding now gives a projected crossing as the decade between two
// projection years.
describe("NINo 24-year finding against nino-historical.json", () => {
  // Since 23 December 2026 every yearly figure is one Stat-Xplore cell (nino-totals.json;
  // the finding's correction of that date), so the UK row is checked as given and the
  // councils add up to it only within DWP's random error (tests/nino-totals.test.ts).
  // Corrected 12 December 2026: the 2002 to 2019 row, point 2 and point 3.
  const text = prose(read("nino-24-year-arc"));
  const H = ninoHistory as any;
  const years: number[] = H.years;
  const byYear = new Map<number, number>(years.map((y, i) => [y, H.national.totalByYear[i]]));
  const sum = (from: number, to: number) => years.filter((y) => y >= from && y <= to).reduce((s, y) => s + byYear.get(y)!, 0);
  const total = sum(2002, 2025);
  const pct = (x: number) => Math.round((1000 * x) / total) / 10;

  it("sums the councils to the UK series it quotes, within DWP's random error", () => {
    for (const [i, y] of years.entries()) {
      const councils = Object.values(H.areas).reduce((s: number, a: any) => s + a.totalByYear[i], 0);
      expect(Math.abs(councils - byYear.get(y)!), String(y)).toBeLessThanOrEqual(100);
    }
  });

  it("quotes every window row as the sum of its years and its share of the 24-year sum", () => {
    expect(text).toContain(`Cumulative 2002 to 2025: ${total.toLocaleString("en-GB")} registrations`);
    const rows: Array<[RegExp, number, number]> = [
      [/\| 2002 to 2019 \(18 years\) \| ([\d,]+) \| ([\d.]+)% \|/, 2002, 2019],
      [/\| 2020 alone \(pandemic\) \| ([\d,]+) \| ([\d.]+)% \|/, 2020, 2020],
      [/\| 2021 to 2022 [^|]*\| ([\d,]+) \| ([\d.]+)% \|/, 2021, 2022],
      [/\| 2023 to 2025 [^|]*\| ([\d,]+) \| ([\d.]+)% \|/, 2023, 2025],
      [/\| 2022 to 2025 [^|]*\| ([\d,]+) \| ([\d.]+)% \|/, 2022, 2025],
    ];
    for (const [re, from, to] of rows) {
      const [count, share] = grab(text, re, `window ${from} to ${to}`);
      expect(n(count), `${from} to ${to}`).toBe(sum(from, to));
      expect(Number(share), `${from} to ${to}`).toBe(pct(sum(from, to)));
    }
  });

  it("names the years below 2025 and the 24-year mean exactly, with no percentile or 17-year mean", () => {
    const [count, list, mean] = grab(
      text,
      /(\d+) of the 24 years are lower: ([^.]+?)\. It is below the 24-year mean of ([\d,]+)/,
      "point 2",
    );
    const lower = years.filter((y) => byYear.get(y)! < byYear.get(2025)!);
    expect(Number(count)).toBe(lower.length);
    expect(list.match(/\d{4}/g)!.map(Number)).toEqual(lower);
    expect(n(mean)).toBe(Math.round(total / 24));
    expect(byYear.get(2025)!).toBeLessThan(total / 24);
    expect(text).not.toMatch(/percentile|17-year mean|580,000|roughly average/i);
  });

  it("gives the 20 largest councils' share of 2024 with its numerator and denominator", () => {
    const i = years.indexOf(2024);
    const rows = Object.entries(H.areas).map(([code, a]: [string, any]) => [code, a.totalByYear[i]] as [string, number]);
    const notCouncil = (c: string) => c === "XXZZZZZZZ" || c === "ZZXXXXXXX";
    const councils = rows.filter(([c]) => !notCouncil(c)).map(([, v]) => v).sort((a, b) => b - a);
    // The UK cell for 2024, not the sum of the rows (they differ by DWP's random error).
    const all = byYear.get(2024)!;
    const [top, denom, share, toHalf, abroad, unknown] = grab(
      text,
      /The 20 councils with the most registrations in 2024 took ([\d,]+) of the ([\d,]+) registrations, ([\d.]+)%\. It takes (\d+) councils to reach half\. A further ([\d,]+) registrations were recorded as abroad and ([\d,]+) with no known area/,
      "point 3",
    );
    const top20 = councils.slice(0, 20).reduce((s, v) => s + v, 0);
    expect(n(top)).toBe(top20);
    expect(n(denom)).toBe(all);
    expect(Number(share)).toBe(Math.round((1000 * top20) / all) / 10);
    let k = 0;
    for (let acc = 0; acc < all / 2; k++) acc += councils[k];
    expect(Number(toHalf)).toBe(k);
    expect(n(abroad)).toBe(H.areas.XXZZZZZZZ.totalByYear[i]);
    expect(n(unknown)).toBe(H.areas.ZZXXXXXXX.totalByYear[i]);
    expect(text).not.toMatch(/Half of the summed 2024/);
  });
});

describe("projected crossings in every finding", () => {
  const files = fs.readdirSync(path.resolve("src/content/findings")).filter((f) => f.endsWith(".md"));
  const notDecade = "20(2[2-9]|3[02-9]|4[02-9]|5[02-9]|6[02-9])";
  const crossing = new RegExp(
    `(minority|majority|below (half|50%)|crossing|crosses|threshold)[^.]{0,60}\\b(by|around|approximately|about|in) ${notDecade}\\b`,
    "i",
  );

  // Years another publisher gives for its own projection are quoted as theirs.
  const otherPublishers = [/a 2025 report for CHSS that projects a White British minority by 2063 \(Goodwin, 2025\)/];

  it("names no single year between projection decades", () => {
    for (const f of files) {
      let raw = fs.readFileSync(path.resolve("src/content/findings", f), "utf8");
      for (const q of otherPublishers) raw = raw.replace(q, "");
      const text = prose(raw.replace(/^---[\s\S]*?\n---/, (fm) => fm.replace(/^(?!(headline|summary|stat_value):).*$/gm, "")));
      expect(text, f).not.toMatch(crossing);
      expect(text, f).not.toMatch(/(middle|mid|early|late)[- ](of )?the 20[3-6]0s/i);
      expect(text, f).not.toMatch(new RegExp(`(approximately|around) ${notDecade}\\b`, "i"));
    }
  });

  // Correction notices are a record, so they may name a withdrawn year, but only in a
  // sentence that plainly reports what the piece or an earlier correction used to say:
  // the reporting verb has to come before the year. "Is dated to the middle of the
  // 2040s, later than this piece previously placed it" asserts the year as current,
  // and was on the live page until 12 December 2026.
  const reportsThePast = /\b(said|gave|then dated|used to say)\b/i;
  const yearPatterns = [
    crossing,
    /(middle|mid|early|late)[- ](of )?the 20[3-6]0s/i,
    new RegExp(`(approximately|around) ${notDecade}\\b`, "i"),
  ];
  const correctionSentences = (raw: string) =>
    raw
      .split("\n")
      .filter((line) => line.trimStart().startsWith(">"))
      .map((line) => line.replace(/^\s*>\s?/, ""))
      .join(" ")
      .replace(/\*\*/g, "")
      .replace(/\s+/g, " ")
      .split(/(?<=\.)\s+(?=[A-Z])/);

  it("names a single year between projection decades in a correction only when reporting what was said", () => {
    const offending: string[] = [];
    for (const f of files) {
      let raw = fs.readFileSync(path.resolve("src/content/findings", f), "utf8");
      for (const q of otherPublishers) raw = raw.replace(q, "");
      for (const sentence of correctionSentences(raw)) {
        const at = yearPatterns.map((re) => sentence.search(re)).filter((i) => i >= 0);
        if (at.length === 0) continue;
        if (!reportsThePast.test(sentence.slice(0, Math.min(...at)))) offending.push(`${f}: ${sentence}`);
      }
    }
    expect(offending).toEqual([]);
  });

  it("gives Birmingham's Muslim crossing and Blackburn's White British crossing as the file's decades", () => {
    const text = prose(read("birmingham-demographic-transformation"));
    const rel = areas.E08000025.religion;
    const [m41, m51, f, t] = grab(
      text,
      /Muslim at ([\d.]+)% in 2041 and ([\d.]+)% in 2051, so the Muslim share passes half between (\d{4}) and (\d{4})/,
      "Birmingham Muslim crossing",
    );
    expect(Number(m41)).toBeCloseTo(rel["2041"].Muslim, 1);
    expect(Number(m51)).toBeCloseTo(rel["2051"].Muslim, 1);
    expect(rel["2041"].Muslim).toBeLessThan(50);
    expect(rel["2051"].Muslim).toBeGreaterThanOrEqual(50);
    expect([Number(f), Number(t)]).toEqual([2041, 2051]);
    const bwd = crossingDecade(areas.E06000008) as any;
    const [bf, bt] = grab(text, /Blackburn with Darwen: White British projected below half between (\d{4}) and (\d{4})/, "Blackburn decade");
    expect([Number(bf), Number(bt)]).toEqual([bwd.from, bwd.to]);
  });
});
