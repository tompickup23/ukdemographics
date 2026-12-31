// Scotland's whole path from the lock to the comparison files, rehearsed on an INVENTED
// nation: invented censuses, invented estimates, Scotland's 32 codes and nothing else of
// Scotland's. No real Scottish input is read. The folder is a small git repository of its
// own, because the runner takes its checklist, inputs and commit from where it is run.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { VARIANTS } from "../scripts/model/lib/growth-variants.mjs";
import { SCOTLAND } from "../scripts/model/lib/nation-config.mjs";
import { AGES, nationPaths, sha256 } from "../scripts/model/lib/nation-inputs.mjs";
import { backTest } from "../scripts/model/lib/nation-run.mjs";
import { nextVersion, reportNextVersion } from "../scripts/model/lib/next-version-rule.mjs";
import { CHECKLIST, checklistGaps } from "../scripts/model/lib/pre-run-checklist.mjs";
import { mulberry32 } from "../scripts/model/lib/error-bands.mjs";
import { COMPARISONS, CRITERIA, PUBLISHED_SETTINGS, SCOTLAND_RESULT } from "../scripts/model/run_nation.mjs";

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

/** The real checklist with every box ticked, marked complete and naming the invented files. */
function completed(dir) {
  const text = readFileSync(CHECKLIST, "utf8").replace(/^\*\*Status: .*$/m, "**Status: complete.** A FIXTURE for a rehearsal on invented counts.").replaceAll("- [ ]", "- [x]");
  return text.replace(/^(\| `(backtest\/[\w.]+)` \|.*\| )[^|]*( \|)$/gm, (_, a, f, b) => `${a}\`${sha256(path.join(dir, "data/model/nations/scotland", f))}\`${b}`);
}

const top = mkdtempSync(path.join(tmpdir(), "scotland-rehearsal-")), first = path.join(top, "first"), second = path.join(top, "second");
const put = (dir, file, doc) => { const f = path.join(dir, file); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, typeof doc === "string" ? doc : JSON.stringify(doc)); };
const git = (dir, ...args) => { const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { cwd: dir, encoding: "utf8" }); if (r.status) throw new Error(r.stderr); };
const run = (dir, ...args) => { const r = spawnSync(process.execPath, [path.resolve("scripts/model/run_v81.mjs"), "--nation", "scotland", ...args], { cwd: dir, encoding: "utf8" }); return { status: r.status, out: r.stdout + r.stderr }; };
const runDir = (dir) => path.join(dir, "data/model/nations/scotland/run"), kept = (dir) => (existsSync(runDir(dir)) ? readdirSync(runDir(dir)).sort() : []);
const read = (dir, f) => readFileSync(path.join(runDir(dir), f), "utf8");
const commitAll = (dir) => { git(dir, "add", "docs", "src"); git(dir, "commit", "-qm", "fixture"); };

beforeAll(() => {
  const p = nationPaths("scotland", "data/model/nations").backtest, codes = groupList.map((g) => g.code);
  put(first, p.groups, { nation: "scotland", source: { publisher: "Nobody", title: "Invented", table: "Invented", edition: "Invented" }, groups: groupList });
  for (const y of [2001, 2011, 2022]) put(first, p[y], {
    nation: "scotland", year: y, censusDay: DAYS[y], coverage: "councils", ethnicGroups: codes, ages: AGES, areas: people[y], ageMethod: "invented", recoded: {},
    ...(y === 2001 ? { geography: "Invented", printedAreas: CODES.map((c) => ({ name: NAMES[c], council: c })) } : {}), sources: [{ id: "x", file: "x", sha256: "0".repeat(64) }],
  });
  put(first, p.estimates2001, { year: 2001, areas: everyone(2001) });
  const by = { 2011: everyone(2011), 2021: everyone(2021) };
  put(first, "src/data/live/age-pyramids-uk.json", { years: [2011, 2021], areas: Object.fromEntries(CODES.map((c) => [c, { name: NAMES[c], ...Object.fromEntries(SEXES.map((s) => [s, [by[2011][c][s], by[2021][c][s]]])) }])) });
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
      expect(Object.keys(doc.scores.capped)).toEqual(["councils", "groups", "figures"]);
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

describe("the rule for the next model version", () => {
  const rows = (miss, children) => Array.from({ length: 32 }, (_, i) => ({ code: `S${String(i).padStart(2, "0")}`, error: Object.fromEntries(GROUPS.map(([, g]) => [g, (i % 2 ? 1 : -1) * (miss[g] ?? miss.rest)])), mixedChildren: { counted2011: 80, projected2021: children, counted2021: 100 } }));
  const ask = (gm, plain = gm) => nextVersion({ corrected: rows({ rest: 1 }, 130), plain: rows({ rest: 1 }, 130) }, { corrected: rows(...gm), plain: rows(...plain) });
  const good = [{ rest: 0.8 }, 95];

  it("recommends GM only when all three hold, against both versions", () => {
    expect(ask(good).recommendGM).toBe(true);
    expect(ask([{ rest: 0.8, asian: 1.3 }, 95])).toMatchObject({ recommendGM: true, versions: { plain: { worse: ["asian"] } } });
    expect(ask([{ rest: 0.5, asian: 1.3, other: 1.3 }, 95])).toMatchObject({ recommendGM: false, versions: { plain: { conditions: { 1: true, 2: false, 3: true } } } });
    expect(ask([{ rest: 1 }, 95]).versions.plain.conditions).toEqual({ 1: false, 2: true, 3: true });
    expect(ask([{ rest: 0.8 }, 130]).versions.plain.conditions).toEqual({ 1: true, 2: true, 3: false });
    expect(ask([{ rest: 0.8 }, 60]).recommendGM).toBe(false); // too few by more than the published rule is too many
    expect(ask(good, [{ rest: 0.8 }, 140])).toMatchObject({ recommendGM: false });
    expect(reportNextVersion(ask(good, [{ rest: 0.8 }, 140]))).toMatch(/The published rule stays\.$/);
  });
  it("does not call a rise under 5 per cent worse, and refuses runs that do not match", () => {
    expect(ask([{ rest: 0.8, asian: 1.04, other: 1.04 }, 95]).recommendGM).toBe(true);
    expect(() => nextVersion({ plain: rows({ rest: 1 }, 1) }, { plain: rows({ rest: 1 }, 1).slice(1) })).toThrow(/same councils/);
    expect(() => nextVersion({ plain: rows({ rest: 1 }, 1) }, { corrected: rows({ rest: 1 }, 1) })).toThrow(/same versions/);
  });
});
