import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { CALIBRATION_GROUPS } from "../scripts/model/lib/hp-core.mjs";
import { NATIONS } from "../scripts/model/lib/nation-config.mjs";
import {
  AWAITING_SOURCE, ENGLAND_AND_WALES_SCHEME, SCHEMES, UK_GROUPS, UK_NATIONS,
  defineScheme, requireScheme, rollUp, sumUk, ukGroupCoverage, withScheme,
} from "../scripts/model/lib/group-schemes.mjs";

/**
 * The England and Wales list is held to the code that runs today. Scotland and
 * Northern Ireland are empty in the module, so the UK rules are tested on
 * invented lists: "Category A" and the like stand for no census category.
 */

const SOURCE = { publisher: "Test office", title: "Invented table", table: "T1", edition: "First" };
const list = (groups) => groups.map((uk, i) => ({
  code: `C${i + 1}`, label: `Category ${String.fromCharCode(65 + i)}`, broad: uk, uk,
}));
const invented = (nation, groups) => ({ nation, source: SOURCE, categories: list(groups) });
const filled = (scotland = UK_GROUPS, ni = UK_GROUPS) =>
  withScheme(withScheme(SCHEMES, invented("scotland", scotland)), invented("northern-ireland", ni));

const everyone = (scheme, n) => Object.fromEntries(scheme.categories.map((c) => [c.code, n]));
const partsFor = (schemes, n = 1, year = 2031) =>
  Object.fromEntries(UK_NATIONS.map((id) => [id, { year, counts: everyone(schemes[id], n) }]));

describe("England and Wales, as coded today", () => {
  const codes = ENGLAND_AND_WALES_SCHEME.categories.map((c) => c.code);

  it("is the list in build_single_year_base.mjs, in its order", () => {
    const src = readFileSync("scripts/model/build_single_year_base.mjs", "utf8");
    const body = src.match(/const ETHNIC_GROUPS_20 = \[([\s\S]*?)\];/)[1].replace(/\/\/.*$/gm, "");
    expect(codes).toEqual([...body.matchAll(/"([A-Z]{3})"/g)].map((m) => m[1]));
  });

  it("has 19 codes, though the code calls it 20 groups", () => {
    expect(codes).toHaveLength(19);
    expect(new Set(codes).size).toBe(19);
  });

  it("uses the labels RM032 is read by", () => {
    const src = readFileSync("scripts/model/lib/rm032-fallback.mjs", "utf8");
    const body = src.match(/const GROUPS = \{([\s\S]*?)\};/)[1];
    const labels = Object.fromEntries([...body.matchAll(/(?:"([^"]+)"|(\w+)): "([A-Z]{3})"/g)].map((m) => [m[3], m[1] ?? m[2]]));
    expect(Object.fromEntries(ENGLAND_AND_WALES_SCHEME.categories.map((c) => [c.code, c.label]))).toEqual(labels);
  });

  it("puts each code in the broad group the model and the back-test use", () => {
    const broad = {};
    for (const c of ENGLAND_AND_WALES_SCHEME.categories) (broad[c.broad] ??= []).push(c.code);
    const sorted = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...v].sort()]));
    expect(sorted(broad)).toEqual(sorted(CALIBRATION_GROUPS));

    const src = readFileSync("scripts/model/validate_out_of_sample.mjs", "utf8");
    const body = src.match(/const BROAD_OF_20 = \{([\s\S]*?)\};/)[1];
    const backTest = Object.fromEntries([...body.matchAll(/([A-Z]{3}): "(\w+)"/g)].map((m) => [m[1], m[2]]));
    expect(Object.fromEntries(ENGLAND_AND_WALES_SCHEME.categories.map((c) => [c.code, c.broad]))).toEqual(backTest);
  });

  it("rolls up to six groups for its own pages and five for the UK, losing nobody", () => {
    const counts = Object.fromEntries(codes.map((c, i) => [c, i + 1]));
    const total = codes.reduce((t, _c, i) => t + i + 1, 0);
    const own = rollUp("england-wales", counts, "broad");
    const uk = rollUp("england-wales", counts, "uk");
    expect(Object.keys(own)).toEqual(["white_british", "white_other", "mixed", "asian", "black", "other"]);
    expect(Object.keys(uk)).toEqual([...UK_GROUPS]);
    expect(uk.white).toBe(own.white_british + own.white_other);
    for (const groups of [own, uk]) expect(Object.values(groups).reduce((a, b) => a + b, 0)).toBe(total);
  });
});

describe("Scotland and Northern Ireland are awaiting source", () => {
  it.each([["scotland", "Scotland"], ["northern-ireland", "Northern Ireland"]])("%s holds no categories and refuses use", (id, name) => {
    expect(SCHEMES[id]).toMatchObject({ name, status: AWAITING_SOURCE, source: null, categories: null });
    expect(() => requireScheme(id)).toThrow(`${name}: its census category list is awaiting source`);
    expect(() => rollUp(id, {}, "uk")).toThrow(name);
  });

  it("gives no UK figure while either is empty, naming the nation and the group", () => {
    const parts = { "england-wales": { year: 2031, counts: everyone(ENGLAND_AND_WALES_SCHEME, 1) } };
    expect(() => sumUk("asian", parts)).toThrow("Scotland: its census category list is awaiting source, so no UK figure can be given for asian");
    const scotlandOnly = withScheme(SCHEMES, invented("scotland", UK_GROUPS));
    expect(() => sumUk("asian", parts, scotlandOnly)).toThrow(/Scotland: no figures were given.*asian/);
    expect(() => ukGroupCoverage(scotlandOnly)).toThrow("Northern Ireland: its census category list is awaiting source");
  });

  it("uses the ids and names of nation-config.mjs", () => {
    expect(Object.keys(NATIONS)).toEqual([...UK_NATIONS]);
    for (const id of UK_NATIONS) expect(SCHEMES[id].name).toBe(NATIONS[id].name);
  });
});

describe("a UK figure", () => {
  it("adds persons in every nation, group by group, to the UK total", () => {
    const schemes = filled();
    const parts = partsFor(schemes, 10);
    expect(ukGroupCoverage(schemes)).toEqual({ given: [...UK_GROUPS], withheld: [], notes: [] });
    expect(sumUk("white", parts, schemes)).toBe(5 * 10 + 10 + 10);
    expect(sumUk("other", parts, schemes)).toBe(2 * 10 + 10 + 10);
    const all = UK_GROUPS.reduce((t, g) => t + sumUk(g, parts, schemes), 0);
    expect(all).toBe((19 + 5 + 5) * 10);
  });

  it("is refused for a group a nation lacks, naming the nation and the group", () => {
    const schemes = filled(UK_GROUPS, ["white", "asian", "black", "other"]);
    const parts = partsFor(schemes);
    expect(() => sumUk("mixed", parts, schemes)).toThrow("Northern Ireland has no mixed group in its census categories, so no UK figure can be given for mixed");
    expect(ukGroupCoverage(schemes)).toEqual({ given: ["white", "asian", "black", "other"], withheld: [{ group: "mixed", lackedBy: ["Northern Ireland"] }], notes: [] });
    expect(sumUk("asian", parts, schemes)).toBe(5 + 1 + 1);

    const noBlack = filled(["white", "mixed", "asian", "other"]);
    expect(() => sumUk("black", partsFor(noBlack), noBlack)).toThrow(/^Scotland has no black group/);
  });

  it.each(["white_british", "White British", "WBI", "white-british"])("is never given for White British (%s)", (group) => {
    const schemes = filled();
    expect(() => sumUk(group, partsFor(schemes), schemes)).toThrow("White British is never given for the UK");
    expect(() => sumUk(group, {})).toThrow("White British is never given for the UK");
  });

  it("is refused for White British even where every nation supplies such a group", () => {
    const own = (nation) => ({
      nation, source: SOURCE,
      categories: [{ code: "X1", label: "Category A", broad: "white_british", uk: "white" }, { code: "X2", label: "Category B", broad: "white_other", uk: "white" }],
    });
    const schemes = withScheme(withScheme(SCHEMES, own("scotland")), own("northern-ireland"));
    expect(ukGroupCoverage(schemes).given).toEqual(["white"]);
    expect(() => sumUk("white_british", partsFor(schemes), schemes)).toThrow("never given for the UK");
    expect(() => sumUk("white_other", partsFor(schemes), schemes)).toThrow('"white_other" is not a group the UK can be given in');
  });

  it("is refused when a nation's figures are missing, incomplete or for another year", () => {
    const schemes = filled();
    const parts = partsFor(schemes);
    const without = (id, change) => ({ ...parts, [id]: change });
    expect(() => sumUk("black", without("scotland", undefined), schemes)).toThrow(/Scotland: no figures were given.*black/);
    expect(() => sumUk("black", without("scotland", { ...parts.scotland, year: 2032 }), schemes)).toThrow("Scotland: its figures for black are for 2032 and those for England and Wales are for 2031");
    expect(() => sumUk("black", without("scotland", { counts: parts.scotland.counts }), schemes)).toThrow("Scotland: its figures for black do not say which year");
    for (const bad of [undefined, null, NaN, -1, "7"]) {
      const counts = { ...parts["northern-ireland"].counts, C4: bad };
      expect(() => sumUk("black", without("northern-ireland", { year: 2031, counts }), schemes)).toThrow(/Northern Ireland: no usable count of persons for C4 .*black/);
    }
    const extra = { ...parts["northern-ireland"].counts, C9: 5 };
    expect(() => sumUk("black", without("northern-ireland", { year: 2031, counts: extra }), schemes)).toThrow('Northern Ireland: "C9" is not one of its census categories');
    expect(() => sumUk("black", { ...parts, wales: parts.scotland }, schemes)).toThrow('unknown nation "wales"');
  });
});

describe("a supplied category list", () => {
  const good = invented("scotland", ["white", "asian"]);
  const change = (fn) => { const c = structuredClone(good); fn(c); return c; };

  it("is taken once, and never replaces one already held", () => {
    const schemes = withScheme(SCHEMES, good);
    expect(schemes.scotland.categories.map((c) => c.label)).toEqual(["Category A", "Category B"]);
    expect(SCHEMES.scotland.status).toBe(AWAITING_SOURCE);
    expect(() => withScheme(schemes, good)).toThrow("Scotland: a category list is already held");
    expect(() => withScheme(SCHEMES, invented("england-wales", ["white"]))).toThrow("England and Wales: a category list is already held");
  });

  it.each([
    ["no source table", (c) => { delete c.source.table; }, "source.table is missing"],
    ["a placeholder source", (c) => { c.source.table = "TBC"; }, "source.table is missing or a placeholder"],
    ["no categories", (c) => { c.categories = []; }, "the category list is empty"],
    ["a placeholder label", (c) => { c.categories[1].label = "Asian?"; }, "is not a printed category label"],
    ["a code used twice", (c) => { c.categories[1].code = "C1"; }, "code C1 is used twice"],
    ["a label used twice", (c) => { c.categories[1].label = "Category A"; }, 'label "Category A" is used twice'],
    ["a category in no UK group", (c) => { delete c.categories[1].uk; }, "has no uk"],
    ["a category in an unknown UK group", (c) => { c.categories[1].uk = "south_asian"; }, "is not a UK group"],
    ["White British as a UK group", (c) => { c.categories[0].uk = "white_british"; }, "which is never given; its UK group is white"],
    ["a group split between two UK groups", (c) => { c.categories[1].broad = "white"; }, 'its group "white" is split between the UK groups white and asian'],
  ])("is refused with %s", (_name, fn, message) => {
    expect(() => defineScheme(change(fn))).toThrow(message);
    expect(() => defineScheme(change(fn))).toThrow(/^Scotland: /);
  });

  it("keeps Traveller and Roma categories with White for the UK, unless it says why not", () => {
    const ni = (extra) => ({
      nation: "northern-ireland", source: SOURCE,
      categories: [{ code: "WHI", label: "White", broad: "white", uk: "white" }, { code: "X", broad: "x", ...extra }],
    });
    for (const label of ["Irish Traveller", "Roma", "Gypsy/Traveller", "Showperson"]) {
      expect(() => defineScheme(ni({ label, uk: "other" })), label).toThrow(/counts towards white in England and Wales.*needs a reason/);
      expect(() => defineScheme(ni({ label, uk: "other", ukNote: "TBC" })), label).toThrow(/needs a reason/);
      expect(defineScheme(ni({ label, uk: "white" })).categories[1].uk).toBe("white");
    }
    // "Roma" is a word, not a run of letters.
    expect(defineScheme(ni({ label: "Romanian", uk: "other" })).categories).toHaveLength(2);
    const noted = withScheme(withScheme(SCHEMES, invented("scotland", UK_GROUPS)), ni({ label: "Roma", uk: "other", ukNote: "no such category in 2011" }));
    expect(ukGroupCoverage(noted).notes).toEqual([{ nation: "Northern Ireland", label: "Roma", uk: "other", note: "no such category in 2011" }]);
  });

  it("is refused for a nation the UK does not have", () => {
    expect(() => defineScheme({ ...good, nation: "wales" })).toThrow('unknown nation "wales"');
  });
});

/**
 * docs/model/UK_BACKTEST_CRITERIA.md proposes limits for a nation from the
 * England and Wales back-test. Every number in it is read again or worked out
 * again here. The limits are frozen at edition v8.1, so once another edition is
 * published there is nothing to compare and the block is skipped, not updated.
 */
const live = (file) => JSON.parse(readFileSync(`src/data/live/${file}`, "utf8"));
const backTest = live("out-of-sample-validation.json");

describe.skipIf(backTest.edition !== "v8.1")("the proposed back-test limits", () => {
  const doc = readFileSync("docs/model/UK_BACKTEST_CRITERIA.md", "utf8");
  const site = live("ethnic-projections.json");
  const merged = live("census-2011-successors.json").areas;
  const LABEL = { white: "White", white_british: "White British", white_other: "White Other", asian: "Asian", black: "Black", mixed: "Mixed", other: "Other" };
  const ALL = Object.keys(LABEL), SIX = ALL.slice(1), FIVE = ALL.filter((g) => !["white_british", "white_other"].includes(g));

  const withWhite = (o) => ({ ...o, white: o.white_british + o.white_other });
  const rows = backTest.areas.map((r) => {
    const b = merged[r.code] ?? site.areas[r.code].baseline;
    expect(b.year).toBe(2011);
    const was = Object.fromEntries(SIX.map((g) => [g, b.groups_absolute[g] / b.total_population * 100]));
    return { type: r.type, error: withWhite(r.error), actual: withWhite(r.actual), was: withWhite(was), people: site.areas[r.code].current.total_population };
  });
  const rest = rows.filter((r) => r.type !== "London borough");
  const london = rows.filter((r) => r.type === "London borough");
  const wales = rows.filter((r) => r.type === "Welsh authority");

  const mean = (rs, f) => rs.reduce((t, r) => t + f(r), 0) / rs.length;
  const miss = (rs, g) => mean(rs, (r) => Math.abs(r.error[g]));
  const lean = (rs, g) => Math.abs(mean(rs, (r) => r.error[g]));
  const noChange = (rs, g) => mean(rs, (r) => Math.abs(r.was[g] - r.actual[g]));

  function mulberry32(a) {
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /** Random sets of n councils, no council twice in a set, the same every run. */
  function randomSets(pool, n, times) {
    const rand = mulberry32(1), order = pool.map((_r, i) => i), sets = [];
    for (let d = 0; d < times; d++) {
      for (let i = 0; i < n; i++) {
        const j = i + Math.floor(rand() * (order.length - i));
        [order[i], order[j]] = [order[j], order[i]];
      }
      sets.push(order.slice(0, n).map((i) => pool[i]));
    }
    return sets;
  }
  const within99 = (xs) => +[...xs].sort((a, b) => a - b)[Math.floor(0.99 * xs.length)].toFixed(2);
  const limits = Object.fromEntries([32, 11, 22].map((n) => {
    const sets = randomSets(rest, n, 20000);
    return [n, {
      sets,
      miss: Object.fromEntries(ALL.map((g) => [g, within99(sets.map((s) => miss(s, g)))])),
      lean: Object.fromEntries(ALL.map((g) => [g, within99(sets.map((s) => lean(s, g)))])),
    }];
  }));
  const passes = (set, n, groups) => groups.every((g) =>
    miss(set, g) <= limits[n].miss[g] && lean(set, g) <= limits[n].lean[g] && miss(set, g) < noChange(set, g));
  const rate = (sets, f) => `${(100 * sets.filter(f).length / sets.length).toFixed(1)}%`;

  it("quotes the file it names", () => {
    expect(doc).toContain(createHash("sha256").update(readFileSync("src/data/live/out-of-sample-validation.json")).digest("hex"));
    expect([rest.length, london.length, wales.length]).toEqual([285, 33, 22]);
  });

  it("gives every published error as its JSON field holds it", () => {
    const at = (path) => path.replace(/\["([^"]+)"\]/g, "|$1").split(/[.|]/).reduce((o, k) => o?.[k], backTest);
    const quoted = [
      ...[...doc.matchAll(/\| (-?[\d.]+) \| `(outsideLondon\.[\w.]+)`/g)],
      ...[...doc.matchAll(/(-?\d+\.\d+) in [^(]*\(`([^`]+)`\)/g)],
    ];
    expect(quoted).toHaveLength(12 + 3);
    for (const [, value, path] of quoted) expect(Number(value), path).toBe(at(path));
    expect(doc).toContain(`average miss is ${miss(rest, "white").toFixed(3)} and its average lean is ${mean(rest, (r) => r.error.white).toFixed(3)}`);
  });

  it("gives the limits for 32 and 11 councils that the rule makes", () => {
    for (const g of ALL) {
      const cells = [limits[32].miss[g], limits[11].miss[g], limits[32].lean[g], limits[11].lean[g]].map((v) => v.toFixed(2));
      expect(doc).toContain(`| ${LABEL[g]} | ${cells.join(" | ")} |`);
    }
  });

  it("gives the comparison with no change", () => {
    const ratio = (rs, g) => (miss(rs, g) / noChange(rs, g)).toFixed(2);
    expect(doc).toContain(`no-change miss: ${ALL.map((g) => `${LABEL[g]} ${ratio(rest, g)}`).join(", ")}.`);
    expect(doc).toContain(`White Other (${ratio(london, "white_other")}), Black (${ratio(london, "black")}) and Mixed (${ratio(london, "mixed")}), and was level for Asian (${ratio(london, "asian")})`);
  });

  it("turns London away and lets Wales through, at the rates stated", () => {
    for (const n of [32, 11]) {
      expect(doc).toContain(`| Random sets of ${n} councils outside London that pass | ${rate(limits[n].sets, (s) => passes(s, n, SIX))} | ${rate(limits[n].sets, (s) => passes(s, n, FIVE))} |`);
      const boroughs = randomSets(london, n, 2000);
      for (const groups of [SIX, FIVE]) expect(rate(boroughs, (s) => passes(s, n, groups))).toBe("0.0%");
    }
    expect(passes(wales, 22, SIX) && passes(wales, 22, FIVE)).toBe(true);
    const luck = 100 * limits[11].sets.filter((s) => SIX.some((g) => miss(s, g) >= noChange(s, g))).length / limits[11].sets.length;
    expect(luck).toBeGreaterThan(100 / 7);
    expect(luck).toBeLessThan(100 / 5);
  });

  it("gives the range counts for 32 and 11 councils", () => {
    const choose = (n, k) => { let c = 1; for (let i = 0; i < k; i++) c = c * (n - i) / (i + 1); return c; };
    const atMost = (k, n) => { let t = 0; for (let i = 0; i <= k; i++) t += choose(n, i) * 0.8 ** i * 0.2 ** (n - i); return t; };
    expect(doc).toContain("**22 of 32** councils, or **7 of 11**");
    expect(Math.round(100 * atMost(21, 32))).toBe(4);
    expect(Math.round(100 * atMost(6, 11))).toBe(5);
    expect((100 * 0.025 ** (1 / 11)).toFixed(1)).toBe("71.5");
    expect(site.rangesMeta.strata.london.level).toBeNull();
    const held = SIX.map((g) => site.rangesMeta.evidence.rest[g].leaveOneRegionOut.pct);
    expect(doc).toContain(`${Math.min(...held)} to ${Math.max(...held)}`);
  });

  it("gives the typical miss by the size of the group", () => {
    const middle = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
    for (const g of SIX.slice(1)) {
      const cells = [[0, 500], [500, 1000], [1000, 5000], [5000, Infinity]].map(([lo, hi]) => {
        const band = rest.filter((r) => { const k = r.actual[g] / 100 * r.people; return k >= lo && k < hi; });
        return band.length ? `${middle(band.map((r) => Math.abs(r.error[g]) / r.actual[g] * 100)).toFixed(0)}% (${band.length})` : "none";
      });
      expect(doc).toContain(`| ${LABEL[g]} | ${cells.join(" | ")} |`);
    }
    // The floor of 1,000: the average miss in the councils that would have a figure.
    const people = (r, g) => r.actual[g] / 100 * r.people, few = (r) => SIX.filter((g) => people(r, g) < 1000);
    for (const g of SIX) {
      const with1000 = rest.filter((r) => people(r, g) >= 1000);
      expect(doc).toContain(`| ${LABEL[g]} | ${with1000.length} | ${miss(with1000, g).toFixed(3)} | ${miss(rest, g).toFixed(3)} |`);
    }
    expect(doc).toContain(`in ${rest.filter((r) => few(r).length === 1).length} of the 285 councils`);
    const total = (g) => 100 * rest.reduce((t, r) => t + r.error[g] * r.people, 0) / rest.reduce((t, r) => t + r.actual[g] * r.people, 0);
    expect(doc).toContain(`${(-total("other")).toFixed(1)} per cent too low for Other and ${total("mixed").toFixed(1)} per cent too high for Mixed`);
  });
});
