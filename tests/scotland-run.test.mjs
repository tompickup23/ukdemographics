// Scotland's whole path from the lock to the comparison files, rehearsed on an INVENTED
// nation: invented censuses, invented estimates, Scotland's 32 codes and nothing else of
// Scotland's. No real Scottish input is read. The folder is a small git repository of its
// own, because the runner takes its checklist, inputs and commit from where it is run.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { VARIANTS } from "../scripts/model/lib/growth-variants.mjs";
import { SCOTLAND } from "../scripts/model/lib/nation-config.mjs";
import { AGES, nationPaths, sha256 } from "../scripts/model/lib/nation-inputs.mjs";
import { assertSound, backTest, controlReader, forecast, forecastBase, scotlandBackTestBase } from "../scripts/model/lib/nation-run.mjs";
import { nextVersion, reportNextVersion } from "../scripts/model/lib/next-version-rule.mjs";
import { CHECKLIST, checklistGaps } from "../scripts/model/lib/pre-run-checklist.mjs";
import { SCOTLAND_TREATMENT } from "../scripts/model/lib/scotland-treatment.mjs";
import { mulberry32 } from "../scripts/model/lib/error-bands.mjs";
import { COMPARISONS, CRITERIA, PUBLISHED_SETTINGS, SCOTLAND_FORECAST_PROPOSAL, SCOTLAND_RESULT, forecastApproved } from "../scripts/model/run_nation.mjs";

const SEXES = ["M", "F"], YEARS = [2001, 2011, 2021, 2022], DAYS = { 2001: "2001-04-29", 2011: "2011-03-27", 2022: "2022-03-20" };
const real = JSON.parse(readFileSync("src/data/live/age-pyramids-uk.json", "utf8"));
const CODES = Object.keys(real.areas).filter((c) => c.startsWith("S")).sort(), NAMES = Object.fromEntries(CODES.map((c) => [c, real.areas[c].name]));
/** Group, broad group, share of the first year, growth a year. All invented. */
const GROUPS = [["AAA", "white_british", "white", 0.9, 0], ["BBB", "white_other", "white", 0.03, 0.05], ["CCC", "asian", "asian", 0.03, 0.04], ["DDD", "black", "black", 0.01, 0.06], ["EEE", "mixed", "mixed", 0.015, 0.05], ["FFF", "other", "other", 0.015, 0.02]];
const groupList = GROUPS.map(([code, broad, uk]) => ({ code, label: `Invented ${code}`, broad, uk, from: Object.fromEntries([2001, 2011, 2022].map((y) => [y, [`Invented ${code}`]])) }));

function invent() {
  const rand = mulberry32(7), out = Object.fromEntries(YEARS.map((y) => [y, {}]));
  for (const c of CODES) {
    const size = 200 + 1500 * rand(), tilt = GROUPS.map(() => 0.6 + 0.8 * rand());
    for (const y of YEARS) out[y][c] = Object.fromEntries(GROUPS.map(([g, , , share, growth], k) => [g, Object.fromEntries(SEXES.map((s) => {
      const row = Object.fromEntries(AGES.map((a) => [a, size * share * tilt[k] * Math.exp(growth * tilt[k] * (y - 2001)) * (a < 60 ? 1 : (92 - a) / 32) * (a < 10 && share < 0.1 ? 1.4 : 1)]));
      return [s, { ...row, total: AGES.reduce((t, a) => t + row[a], 0) }];
    }))]));
  }
  return out;
}
const people = invent();
const everyone = (y) => Object.fromEntries(CODES.map((c) => [c, Object.fromEntries(SEXES.map((s) => [s, AGES.map((a) => Math.round(GROUPS.reduce((t, [g]) => t + people[y][c][g][s][a], 0)))]))]));

const estimated = [2011, 2021, 2022].map(everyone);

/** The real checklist with every box ticked, marked complete and naming the invented files. */
function completed(dir) {
  const text = readFileSync(CHECKLIST, "utf8").replace(/^\*\*Status: .*$/m, "**Status: complete.** A FIXTURE for a rehearsal on invented counts.").replaceAll("- [ ]", "- [x]");
  return text.replace(/^(\| `((?:backtest|src\/data\/live)\/[\w.-]+)` \|.*\| )[^|]*( \|)$/gm, (_, a, f, b) => `${a}\`${sha256(path.join(dir, f.startsWith("src/") ? "" : "data/model/nations/scotland", f))}\`${b}`);
}

const top = mkdtempSync(path.join(tmpdir(), "scotland-rehearsal-")), first = path.join(top, "first"), second = path.join(top, "second");
const put = (dir, file, doc) => { const f = path.join(dir, file); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, typeof doc === "string" ? doc : JSON.stringify(doc)); };
const git = (dir, ...args) => { const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { cwd: dir, encoding: "utf8" }); if (r.status) throw new Error(r.stderr); };
const run = (dir, ...args) => { const r = spawnSync(process.execPath, ["scripts/model/run_v81.mjs", "--nation", "scotland", ...args], { cwd: dir, encoding: "utf8" }); return { status: r.status, out: r.stdout + r.stderr }; };
const runDir = (dir) => path.join(dir, "data/model/nations/scotland/run"), kept = (dir) => (existsSync(runDir(dir)) ? readdirSync(runDir(dir)).sort() : []);
const read = (dir, f) => readFileSync(path.join(runDir(dir), f), "utf8");
const commitAll = (dir) => { git(dir, "add", "docs", "src", "scripts"); git(dir, "commit", "-qm", "fixture"); };

beforeAll(() => {
  const p = nationPaths("scotland", "data/model/nations").backtest, codes = groupList.map((g) => g.code);
  put(first, p.groups, { nation: "scotland", source: { publisher: "Nobody", title: "Invented", table: "Invented", edition: "Invented" }, groups: groupList });
  for (const y of [2001, 2011, 2022]) put(first, p[y], {
    nation: "scotland", year: y, censusDay: DAYS[y], coverage: "councils", ethnicGroups: codes, ages: AGES, areas: people[y], ageMethod: "invented", recoded: {},
    ...(y === 2001 ? { geography: "Invented", printedAreas: CODES.map((c) => ({ name: NAMES[c], council: c })) } : {}), sources: [{ id: "x", file: "x", sha256: "0".repeat(64) }],
  });
  put(first, p.estimates2001, { year: 2001, areas: everyone(2001) });
  for (const d of ["scripts/model", "scripts/lib"]) cpSync(d, path.join(first, d), { recursive: true });
  put(first, "data/model/INPUTS.json", readFileSync("data/model/INPUTS.json", "utf8"));
  symlinkSync(path.resolve("node_modules"), path.join(first, "node_modules"));
  put(first, "src/data/live/age-pyramids-uk.json", { years: [2011, 2021, 2022], areas: Object.fromEntries(CODES.map((c) => [c, { name: NAMES[c], ...Object.fromEntries(SEXES.map((s) => [s, estimated.map((e) => e[c][s])])) }])) });
  put(first, CRITERIA, readFileSync(CRITERIA, "utf8"));
  put(first, CHECKLIST, `**Status: open.**\n\n- [ ] one\n`);
  git(first, "init", "-q");
  commitAll(first);
});
afterAll(() => rmSync(top, { recursive: true, force: true }));

describe("Scotland's run, rehearsed on invented counts", () => {
  it("is refused while the list is open, with nothing worked out or written", () => {
    for (const flags of [["--back-test"], ["--comparisons"], ["--back-test", "--comparisons"]]) {
      const r = run(first, ...flags);
      expect(r).toMatchObject({ status: 2, out: expect.stringMatching(/Scotland's back-test is locked/) });
      expect(r.out).not.toMatch(/files read/);
    }
    expect(kept(first)).toEqual([]);
  });

  it("opens on a complete list, but only for committed code, the one folder, the named files and the published rules", () => {
    const text = completed(first);
    expect(checklistGaps(text)).toEqual([]);
    put(first, CHECKLIST, text);
    expect(run(first, "--back-test").out).toMatch(/uncommitted changes/);
    commitAll(first);
    expect(run(first, "--back-test", "--out-dir", "elsewhere").out).toMatch(/kept in one place/);
    expect(run(first, "--comparisons").out).toMatch(/The scored run comes first/);
    for (const v of [["--movement", "gain", "--births", "shared"], ["--movement", "gain"], ["--births", "shared"], ["--movement", "half"]]) for (const f of ["--back-test", "--comparisons"]) expect(run(first, f, ...v)).toMatchObject({ status: 2, out: expect.stringMatching(/scored once/) });
    expect(run(first, "--comparisons", "gm")).toMatchObject({ status: 2, out: expect.stringMatching(/unknown argument/) });
    const file = "data/model/nations/scotland/backtest/estimates_2001.json", was = readFileSync(path.join(first, file), "utf8");
    put(first, file, `${was}\n`);
    expect(run(first, "--back-test").out).toMatch(/estimates_2001\.json is not the file/);
    put(first, file, was);
    // The committed estimates are in the lock too: changed and committed, they are still refused.
    const est = "src/data/live/age-pyramids-uk.json", seen = readFileSync(path.join(first, est), "utf8");
    put(first, est, `${seen}\n`);
    commitAll(first);
    expect(run(first, "--back-test").out).toMatch(/age-pyramids-uk\.json is not the file/);
    put(first, est, seen);
    commitAll(first);
    put(first, "scripts/model/lib/stray.mjs", "export {};\n");
    expect(run(first, "--back-test").out).toMatch(/stray\.mjs not committed/);
    rmSync(path.join(first, "scripts/model/lib/stray.mjs"));
    const other = spawnSync(process.execPath, [path.resolve("scripts/model/run_v81.mjs"), "--nation", "scotland", "--back-test"], { cwd: first, encoding: "utf8" });
    expect(other.stderr).toMatch(/top of the checkout its code is in/);
    expect(run(first).out).toMatch(/No forecast of Scotland/);
    expect(kept(first)).toEqual([]);
    cpSync(first, second, { recursive: true });
  });

  it("writes the scored record once, and the same record with and without the comparisons", () => {
    const alone = run(first, "--back-test");
    expect(alone.status, alone.out).toBe(0);
    expect(kept(first)).toEqual(["back-test.json", "back-test.txt"]);
    const both = run(second, "--back-test", "--comparisons");
    expect(both.status, both.out).toBe(0);
    expect(kept(second)).toEqual(["back-test.json", "back-test.txt", ...Object.keys(COMPARISONS).flatMap((k) => [`comparison-${k}.json`, `comparison-${k}.txt`])].sort());
    // Every byte but the clock.
    const still = (s) => { expect(s.match(/"startedAt":"[^"]+"/g)).toHaveLength(1); return s.replace(/"startedAt":"[^"]+"/, ""); };
    expect(still(read(second, "back-test.json")) === still(read(first, "back-test.json"))).toBe(true);
    expect(read(second, "back-test.txt")).toBe(read(first, "back-test.txt"));
    expect(read(first, "back-test.txt")).toMatch(/^Empty cells .*: 0$/m);
    expect(read(first, "back-test.txt").match(/^Result:/gm)).toHaveLength(1); // the uncapped run has none
    const doc = JSON.parse(read(first, "back-test.json"));
    expect(doc.scores.capped.scoredOn).toBe("corrected");
    expect(Object.keys(doc.intervalNotes)).toEqual(["2001 and 2011", "2011 and 2022, corrected", "2022, plain"]);
    expect(doc.intervalNotes["2011 and 2022, corrected"]).toMatchObject({ followAge: expect.any(Array), borrowed: expect.any(Array) });
    expect(read(first, "back-test.txt")).toMatch(/^Result: (pass|fail|pass 1 to 3, fail 4)$/m);
    expect(run(first, "--back-test")).toMatchObject({ status: 2, out: expect.stringMatching(/One scored run is kept/) });
  }, 60_000);

  it("adds the comparisons afterwards without touching a byte of the scored files", () => {
    const before = ["back-test.json", "back-test.txt"].map((f) => read(first, f));
    const r = run(first, "--comparisons");
    expect(r.status, r.out).toBe(0);
    expect(["back-test.json", "back-test.txt"].map((f) => read(first, f))).toEqual(before);
    expect(run(first, "--comparisons").out).toMatch(/Each comparison is run once and kept/);
    for (const k of Object.keys(COMPARISONS)) expect(read(first, `comparison-${k}.txt`)).toBe(read(second, `comparison-${k}.txt`));
  }, 60_000);

  it("labels them, gives them no result, and prints the miss in people", () => {
    for (const k of Object.keys(COMPARISONS)) {
      const doc = JSON.parse(read(first, `comparison-${k}.json`)), text = read(first, `comparison-${k}.txt`);
      expect(doc.scoredRun.sha256).toBe(sha256(path.join(runDir(first), "back-test.json")));
      expect(Object.keys(doc.scores.capped)).toEqual(["councils", "scoredOn", "groups", "figures"]);
      expect(doc.scores.capped.groups.mixed.versions.plain.people.actual).toBeGreaterThan(0);
      expect(text.match(/^COMPARISON, NOT A TEST\./gm)).toHaveLength(2);
      expect(text).not.toMatch(/^Result:|What it allows|\bpass\b|\bFAIL\b/m);
      expect(text.match(/in people /g)).toHaveLength(6 * 2 * 2);
    }
    const gm = JSON.parse(read(first, "comparison-gm.json")), un = JSON.parse(read(first, "comparison-unfitted.json")), scored = JSON.parse(read(first, "back-test.json"));
    expect(gm.runs.capped.plain.areas[0].predicted).not.toEqual(scored.runs.capped.plain.areas[0].predicted);
    expect(gm.nextVersion.recommendGM).toBe(nextVersion(...[scored, gm].map((d) => Object.fromEntries(Object.entries(d.runs.capped).map(([v, x]) => [v, x.areas])))).recommendGM);
    expect(read(first, "comparison-gm.txt")).toContain(reportNextVersion(gm.nextVersion));
    expect(un.nextVersion).toBeUndefined();
    expect(un.scores.capped.groups.mixed).toMatchObject({ pooledDefaults: 162, pooledCells: 162 });
  });

  it("refuses a second scored run once the result is written up, even in a fresh checkout", () => {
    rmSync(runDir(second), { recursive: true });
    put(second, SCOTLAND_RESULT, "Written.");
    commitAll(second);
    expect(run(second, "--back-test")).toMatchObject({ status: 2, out: expect.stringMatching(/has had its one scored run/) });
    expect(kept(second)).toEqual([]);
  });

  it("refuses a forecast once the result is written up, until the note on Mixed and Other is approved", () => {
    const locked = { status: 2, out: expect.stringMatching(/No forecast of Scotland is made until .*SCOTLAND_FORECAST_PROPOSAL\.md is there and marked as approved/) };
    expect(run(second)).toMatchObject(locked);
    put(second, SCOTLAND_FORECAST_PROPOSAL, "# A note\n\n**Status: Proposal, not approved.** Written for the owner.\n");
    expect(run(second)).toMatchObject(locked);
    expect(run(second, "--national-control", "after-2047")).toMatchObject(locked);
    expect(kept(second)).toEqual([]);
  });

  // The whole command on invented counts: Scotland's own codes for the two held groups, and Arab.
  const CODE = { AAA: "WSC", BBB: "WOT", CCC: "PAK", DDD: "BLA", EEE: "MIX", FFF: "OTH" };
  const list = [...groupList.map((g) => ({ ...g, code: CODE[g.code] })), { code: "ARB", label: "Invented Arab", broad: "other", uk: "other", from: { 2011: ["Invented Arab"], 2022: ["Invented Arab"] } }];
  const withArab = (area, y) => {
    const out = Object.fromEntries(Object.entries(area).map(([g, v]) => [CODE[g], v])), part = (row, k) => Object.fromEntries(Object.entries(row).map(([a, n]) => [a, n * k]));
    const k = y === 2011 ? 0.4 : 0.5; // Arab is taken out of Other
    return { ...out, OTH: { M: part(area.FFF.M, 1 - k), F: part(area.FFF.F, 1 - k) }, ARB: { M: part(area.FFF.M, k), F: part(area.FFF.F, k) } };
  };
  const GM = ["--movement", "gain", "--births", "shared"], FOLDERS = ["--inputs", "data/model/nations", "--out-dir", "data/model/nations"], doc = (f) => JSON.parse(read(second, f));
  const approve = (t) => put(second, SCOTLAND_FORECAST_PROPOSAL, `# A note\n\n**Status: approved, in a test.**\n\n**Treatment: ${t}**\n`);

  it("then makes it only by the treatment the note settles, from committed code, and as a step of the UK run", () => {
    const p = nationPaths("scotland", "data/model/nations"), codes = list.map((g) => g.code), codesSorted = Object.keys(withArab(people[2011][CODES[0]], 2011));
    expect(codesSorted.sort()).toEqual([...codes].sort());
    put(second, p.forecast.groups, { nation: "scotland", source: { publisher: "Nobody", title: "Invented", table: "Invented", edition: "Invented" }, groups: list });
    for (const y of [2011, 2022]) put(second, p.forecast[y], {
      nation: "scotland", year: y, censusDay: DAYS[y], coverage: "councils", ethnicGroups: codes, ages: AGES, areas: Object.fromEntries(CODES.map((c) => [c, withArab(people[y][c], y)])), ageMethod: "invented", recoded: {}, sources: [{ id: "x", file: "x", sha256: "0".repeat(64) }],
    });
    const years = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i), flat = (k) => Object.fromEntries(years(2022, 2047).map((y) => [y, AGES.map((a) => 20 * k + a)]));
    put(second, p.projections, { nation: "scotland", publisher: "Nobody", title: "Invented", edition: "Invented", variant: "principal", years: years(2022, 2047), ages: AGES, sources: [], areas: Object.fromEntries(CODES.map((c, k) => [c, { name: NAMES[c], M: flat(k + 1), F: flat(k + 2) }])) });
    put(second, "data/model/uk_national_totals.json", { nations: { Scotland: Object.fromEntries(SEXES.map((s) => [s, Object.fromEntries(years(2024, 2061).map((y) => [y, AGES.map((a) => 30000 - 300 * a)]))])) } });
    const est = JSON.parse(readFileSync(path.join(second, "src/data/live/age-pyramids-uk.json"), "utf8"));
    est.years.push(2025);
    for (const c of CODES) for (const s of SEXES) est.areas[c][s].push(est.areas[c][s].at(-1));
    put(second, "src/data/live/age-pyramids-uk.json", est);

    approve("another");
    commitAll(second);
    expect(run(second, ...FOLDERS)).toMatchObject({ status: 2, out: expect.stringMatching(/settles the treatment "another", and the one in the runner is "hold-mixed-other"/) });
    approve(SCOTLAND_TREATMENT.id);
    expect(run(second, ...FOLDERS)).toMatchObject({ status: 2, out: expect.stringMatching(/made from committed code/) });
    commitAll(second);
    expect(run(second)).toMatchObject({ status: 2, out: expect.stringMatching(/only as a step of the UK run/) });
    for (const v of [["--movement", "gain"], ["--births", "shared"], ["--movement", "half"]]) expect(run(second, ...FOLDERS, ...v)).toMatchObject({ status: 2, out: expect.stringMatching(/only other rule is the second figure's/) });
    expect(run(second, "--back-test", ...GM)).toMatchObject({ status: 2, out: expect.stringMatching(/scored once/) });
    expect(kept(second)).toEqual([]);
  });

  it("writes both figures with the treatment in them, and the figures are the ones the treatment gives", () => {
    for (const v of [[], GM]) { const r = run(second, ...FOLDERS, ...v); expect(r.status, r.out).toBe(0); }
    expect(kept(second)).toEqual(["forecast-gain-shared.json", "forecast.json"]);
    const moved = forecastBase(SCOTLAND, { prior: { areas: Object.fromEntries(CODES.map((c) => [c, withArab(people[2011][c], 2011)])), censusDay: DAYS[2011] }, latest: { areas: Object.fromEntries(CODES.map((c) => [c, withArab(people[2022][c], 2022)])), censusDay: DAYS[2022] }, groups: list.map((g) => g.code), estimates2011: estimated[0], estimates2021: estimated[1] });
    const control = controlReader(JSON.parse(readFileSync(path.join(second, "data/model/nations/scotland/control_totals.json"), "utf8")).areas);
    for (const [f, variant] of [["forecast.json", VARIANTS.RO], ["forecast-gain-shared.json", VARIANTS.GM]]) {
      const made = doc(f), make = (hold) => forecast({ ...moved, groups: list.map((g) => g.code), groupList: list, variant, control, settings: PUBLISHED_SETTINGS, hold });
      expect(made.treatment).toEqual(SCOTLAND_TREATMENT);
      expect(made.proposal.sha256).toBe(sha256(path.join(second, SCOTLAND_FORECAST_PROPOSAL)));
      expect(made.held).toMatchObject({ groups: ["MIX", "OTH"], ratios: 32 * 2 * 81, nobodyBefore: 0 });
      const c = CODES[5], want = make(["MIX", "OTH"]).areas[c][2061].eth, without = make([]).areas[c][2061].eth;
      for (const g of Object.keys(want)) expect(made.workings.areas[c][2061].eth[g], `${f} ${g}`).toBeCloseTo(want[g], 6);
      expect(Math.abs(want.MIX - without.MIX)).toBeGreaterThan(1);
    }
  }, 60_000);

  it("reads approval from one status line that starts with the word", () => {
    expect(forecastApproved("")).toBe(false);
    expect(forecastApproved("**Status: Proposal, not approved.** Words.")).toBe(false);
    expect(forecastApproved("**Status: not approved.**")).toBe(false);
    expect(forecastApproved("Status: approved.")).toBe(false);
    expect(forecastApproved("**Status: approved.**\n\n**Status: Proposal, not approved.**")).toBe(false);
    expect(forecastApproved("# A note\n\n**Status: Approved by the owner on 2 January 2027.** Words.")).toBe(true);
  });
});

describe("the two comparison models", () => {
  const p = { nation: SCOTLAND, start: people[2001], base: people[2011], actual: people[2021], groupList, settings: PUBLISHED_SETTINGS, capMode: "none" };
  // Worked out here from the words: everyone ten years older and nobody gained or lost, three in ten
  // of the over 90s kept, and children per woman as in the base.
  const c = CODES[3], step = (g) => {
    const b = people[2011][c][g], sum = (s, lo, hi) => { let t = 0; for (let a = lo; a <= hi; a++) t += b[s][a]; return t; };
    const older = sum("M", 0, 80) + sum("F", 0, 80) + 0.3 * (b.M[90] + b.F[90]), children = ((sum("M", 0, 9) + sum("F", 0, 9)) / sum("F", 15, 44)) * sum("F", 5, 34);
    return { all: older + children, children };
  };

  it("fit nothing where nothing is to be fitted", () => {
    const r = backTest({ ...p, unfitted: true }).areas.find((x) => x.code === c), all = GROUPS.map(([g]) => step(g).all), total = all.reduce((a, b) => a + b, 0);
    GROUPS.forEach(([, broad], i) => expect(r.predicted[broad]).toBeCloseTo((100 * all[i]) / total, 1));
    expect(r.mixedChildren.projected2021).toBeCloseTo(step("EEE").children, 6);
    expect(() => backTest({ ...p, unfitted: true, variant: VARIANTS.GM })).toThrow(/no growth variant/);
  });

  it("count Mixed children against the version scored", () => {
    const r = backTest({ ...p, capMode: "age-sex", variant: VARIANTS.GM }).areas.find((x) => x.code === c), count = (y) => SEXES.reduce((t, s) => t + AGES.slice(0, 10).reduce((u, a) => u + people[y][c].EEE[s][a], 0), 0);
    expect(r.mixedChildren.counted2021).toBeCloseTo(count(2021), 6);
    expect(r.mixedChildren.counted2011).toBeCloseTo(count(2011), 6);
    expect(Object.keys(COMPARISONS)).toEqual(["gm", "unfitted"]);
    expect(COMPARISONS.gm.how.variant).toBe(VARIANTS.GM);
  });
});

/**
 * The scored run worked out again without the engine: ratios, shrinkage, births and the cap
 * written here from the notes. The populations moved to mid-year are the runner's own, so
 * this does not check that move; census-interval.test.mjs does.
 */
it("gives the scored shares of a second, separately written engine", () => {
  const codes = groupList.map((g) => g.code), doc = (y) => ({ areas: people[y], censusDay: DAYS[y] });
  const [e11, e21] = estimated;
  const b = scotlandBackTestBase({ c2001: doc(2001), c2011: doc(2011), c2022: doc(2022), estimates2001: everyone(2001), estimates2011: e11, estimates2021: e21, groups: codes });
  const got = JSON.parse(read(first, "back-test.json")).runs.capped.corrected.areas, hold = (r) => Math.min(1.65, Math.max(0.05, r));
  const all = (f) => CODES.reduce((t, c) => t + f(c), 0);
  for (const c of CODES) {
    const next = {};
    for (const g of codes) {
      next[g] = { M: [], F: [] };
      for (const s of SEXES) {
        for (let a = 10; a <= 90; a++) {
          const was = b.start[c][g][s][a - 10], pool = all((k) => b.start[k][g][s][a - 10]), nation = pool > 5 ? hold(all((k) => b.base[k][g][s][a]) / pool) : 1;
          next[g][s][a] = b.base[c][g][s][a - 10] * hold((b.base[c][g][s][a] + 25 * nation) / (was + 25));
        }
        next[g][s][90] += 0.3 * b.base[c][g][s][90];
      }
      const span = (row, lo, hi) => { let t = 0; for (let a = lo; a <= hi; a++) t += row[a]; return t; };
      const rate = (span(b.base[c][g].M, 0, 9) + span(b.base[c][g].F, 0, 9)) / span(b.base[c][g].F, 15, 44), born = (rate * span(next[g].F, 15, 44)) / 10;
      for (let a = 0; a < 10; a++) { next[g].M[a] = born * 0.512; next[g].F[a] = born * 0.488; }
    }
    const held = Object.fromEntries(codes.map((g) => [g, 0]));
    for (const s of SEXES) for (const a of AGES) { const t = codes.reduce((x, g) => x + next[g][s][a], 0); for (const g of codes) held[g] += (next[g][s][a] / t) * e21[c][s][a]; }
    const total = codes.reduce((t, g) => t + held[g], 0), row = got.find((r) => r.code === c);
    for (const [g, broad] of GROUPS) expect(Math.abs(row.predicted[broad] - (100 * held[g]) / total), `${c} ${g}`).toBeLessThan(0.0051);
  }
});

describe("the last check before the record is written", () => {
  const make = () => ({ capped: { corrected: backTest({ nation: SCOTLAND, start: people[2001], base: people[2011], actual: people[2021], groupList, settings: PUBLISHED_SETTINGS, capMode: "age-sex" }) } });
  const after = (change) => () => { const r = make(); change(r.capped.corrected); assertSound(r, 32); };
  it("passes a sound run and stops on one that cannot be right, without giving a share", () => {
    expect(after(() => {})).not.toThrow();
    expect(after((r) => { r.areas[3].error.asian = NaN; })).toThrow(/stopped, nothing written: .*error asian is not a number/);
    expect(after((r) => { r.areas[3].people.predicted.asian = Infinity; })).toThrow(/not a number/);
    expect(after((r) => { r.areas[3].start.share2011.black = undefined; })).toThrow(/not a number/);
    expect(after((r) => { r.capStats.emptyCells = 2; })).toThrow(/2 empty cells/);
    expect(after((r) => { r.areas[0].total.projected *= 1.001; })).toThrow(/not held to its population/);
    expect(after((r) => { r.areas[0].predicted.asian += 1; })).toThrow(/do not add to 100/);
    expect(after((r) => { r.areas.pop(); })).toThrow(/not 32 councils/);
  });
  it("finds a cell nobody is modelled in", () => {
    const base = structuredClone(people[2011]);
    for (const [g] of GROUPS) base[CODES[0]][g].M[40] = 0;
    const r = backTest({ nation: SCOTLAND, start: people[2001], base, actual: people[2021], groupList, settings: PUBLISHED_SETTINGS, capMode: "age-sex" });
    expect(r.capStats.emptyCells).toBe(1);
    expect(() => assertSound({ capped: { corrected: r } }, 32)).toThrow(/1 empty cells/);
  });
});

describe("the rule for the next model version", () => {
  const rows = (miss, children) => Array.from({ length: 32 }, (_, i) => ({ code: `S${String(i).padStart(2, "0")}`, error: Object.fromEntries(GROUPS.map(([, g]) => [g, (i % 2 ? 1 : -1) * (miss[g] ?? miss.rest)])), mixedChildren: { counted2011: 80, projected2021: children, counted2021: 100 } }));
  const ask = (gm, plain = gm) => nextVersion({ corrected: rows({ rest: 1 }, 130), plain: rows({ rest: 1 }, 130) }, { corrected: rows(...gm), plain: rows(...plain) });
  const good = [{ rest: 0.8 }, 95];

  it("recommends GM only when all three hold on the corrected version, whatever the plain one shows", () => {
    expect(ask(good).recommendGM).toBe(true);
    expect(ask([{ rest: 0.8, asian: 1.3 }, 95])).toMatchObject({ recommendGM: true, versions: { plain: { worse: ["asian"] } } });
    expect(ask([{ rest: 0.5, asian: 1.3, other: 1.3 }, 95])).toMatchObject({ recommendGM: false, versions: { plain: { conditions: { 1: true, 2: false, 3: true } } } });
    expect(ask([{ rest: 1 }, 95]).versions.plain.conditions).toEqual({ 1: false, 2: true, 3: true });
    expect(ask([{ rest: 0.8 }, 130]).versions.plain.conditions).toEqual({ 1: true, 2: true, 3: false });
    expect(ask([{ rest: 0.8 }, 60]).recommendGM).toBe(false); // too few by more than the published rule is too many
    expect(ask(good, [{ rest: 1.5 }, 140])).toMatchObject({ judgedOn: "corrected", recommendGM: true });
    expect(ask([{ rest: 1.5 }, 140], good).recommendGM).toBe(false);
    expect(reportNextVersion(ask(good, [{ rest: 1.5 }, 140]))).toMatch(/plain 2021 mix \(reported, not judged\)[\s\S]*GM is recommended/);
    expect(reportNextVersion(ask([{ rest: 0.8 }, 140]))).toMatch(/The published rule stays\.$/);
  });
  it("does not call a rise under 5 per cent worse, and refuses runs that do not match", () => {
    expect(ask([{ rest: 0.8, asian: 1.04, other: 1.04 }, 95]).recommendGM).toBe(true);
    expect(() => nextVersion({ plain: rows({ rest: 1 }, 1) }, { plain: rows({ rest: 1 }, 1).slice(1) })).toThrow(/same councils/);
    expect(() => nextVersion({ plain: rows({ rest: 1 }, 1) }, { corrected: rows({ rest: 1 }, 1) })).toThrow(/same versions/);
    expect(() => nextVersion({ plain: rows({ rest: 1 }, 1) }, { plain: rows({ rest: 1 }, 1) })).toThrow(/no corrected version/);
  });
});
