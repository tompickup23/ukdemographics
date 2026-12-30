import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { CALIBRATION_GROUPS } from "../scripts/model/lib/hp-core.mjs";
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

  it("uses the ids and names of nation-config.mjs, where that file is present", async () => {
    if (!existsSync("scripts/model/lib/nation-config.mjs")) return;
    const { NATIONS } = await import("../scripts/model/lib/nation-config.mjs");
    expect(Object.keys(NATIONS)).toEqual([...UK_NATIONS]);
    for (const id of UK_NATIONS) expect(SCHEMES[id].name).toBe(NATIONS[id].name);
  });
});

describe("a UK figure", () => {
  it("adds persons in every nation, group by group, to the UK total", () => {
    const schemes = filled();
    const parts = partsFor(schemes, 10);
    expect(ukGroupCoverage(schemes)).toEqual({ given: [...UK_GROUPS], withheld: [] });
    expect(sumUk("white", parts, schemes)).toBe(5 * 10 + 10 + 10);
    expect(sumUk("other", parts, schemes)).toBe(2 * 10 + 10 + 10);
    const all = UK_GROUPS.reduce((t, g) => t + sumUk(g, parts, schemes), 0);
    expect(all).toBe((19 + 5 + 5) * 10);
  });

  it("is refused for a group a nation lacks, naming the nation and the group", () => {
    const schemes = filled(UK_GROUPS, ["white", "asian", "black", "other"]);
    const parts = partsFor(schemes);
    expect(() => sumUk("mixed", parts, schemes)).toThrow("Northern Ireland has no mixed group in its census categories, so no UK figure can be given for mixed");
    expect(ukGroupCoverage(schemes)).toEqual({ given: ["white", "asian", "black", "other"], withheld: [{ group: "mixed", lackedBy: ["Northern Ireland"] }] });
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

  it("is refused for a nation the UK does not have", () => {
    expect(() => defineScheme({ ...good, nation: "wales" })).toThrow('unknown nation "wales"');
  });
});
