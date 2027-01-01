// The nine rules the built site is held to (docs/model/UK_RELEASE_CONTRACT.md, section 6.2),
// each set off on a small page made here from the invented United Kingdom.
import { beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { APPROVED, csvProblems, leftovers, pageProblems, slugOf, tableCells, ukContext } from "../scripts/check/uk-projection-rules.mjs";
import { clone, inventedUk, registry } from "./fixtures/uk-run/invented.mjs";

const u = inventedUk({ noFigure: [] });
const noRange = new Set(Object.values(registry.councils).filter((c) => /^[SN]/.test(c.code)).map((c) => slugOf(c.name)));
const LABELS = "2041 is carried on from a tested year. 2051 and 2061 are an illustration.";
let files, ctx, scot, scotNote, stoppedCouncil;
beforeAll(() => {
  files = u.build().files;
  ctx = ukContext({ site: files["ethnic-projections.json"], second: files["projections-second.json"], uk: files["uk-projections.json"] });
  scot = files["uk-projections.json"].areas[u.scottish[4]];
  scotNote = scot.notes[0].text;
  stoppedCouncil = Object.values(files["ethnic-projections.json"].areas).find((a) => a.withheldYears.length);
});
const page = (rel, inner, c = ctx) => pageProblems(rel, `<html><body><main>${inner}</main></body></html>`, c, noRange).map(([r, t]) => `${r}: ${t}`).join("\n");
const table = (caption, year, rows) => `<table><caption>${caption}</caption><tr><th>Group</th><th>${year}</th></tr>${rows.map(([g, v]) => `<tr><th>${g}</th><td>${v}</td></tr>`).join("")}</table>`;
const scottish = () => `places/${slugOf(scot.areaName)}/index.html`;
const UK_PAGE = "places/united-kingdom/population-projection/index.html";

describe("the switch", () => {
  it("is off while the UK file is absent or awaiting", () => {
    expect(ukContext({ site: files["ethnic-projections.json"], second: null, uk: null })).toBeNull();
    expect(ukContext({ site: files["ethnic-projections.json"], second: null, uk: { status: "awaiting" } })).toBeNull();
    expect(page(scottish(), "<p>The range for the 2031 projection is 1 to 2.</p>", null)).toBe("");
  });
});

describe("the nine rules", () => {
  it("1: no range or level in Scotland, Northern Ireland or beside a total", () => {
    expect(page(scottish(), "<p>The range for the 2031 figure is 1.0% to 2.0%.</p>")).toMatch(/range or level where there is none/);
    expect(page(UK_PAGE, "<p>The 80 per cent range runs from 1 to 2.</p>")).toMatch(/range or level where there is none/);
    expect(page(scottish(), "<table><tr><th>Group</th><th>Range</th></tr><tr><th>Asian</th><td>1.0 to 2.0</td></tr></table>")).toMatch(/range column where there is none/);
    expect(page("national/index.html", "<p>The range on the England and Wales total for 2031 is 1 to 2.</p>")).toMatch(/beside a total/);
  });
  it("1 and 2: reads the range labels inside a chart drawing", () => {
    expect(page(scottish(), "<svg><title>Asian, 2031: 5.1% to 16.6%</title></svg>")).toMatch(/range label where there is none/);
    expect(page("places/burnley/index.html", "<svg><title>Asian, 2061: 5.1% to 16.6%</title></svg>")).toMatch(/range for 2051 or later/);
    expect(page("places/burnley/index.html", "<svg><title>Asian, 2031: 5.1% to 16.6%</title></svg>")).toBe("");
  });
  it("1: a sentence that says there is none, and the back-test table, are allowed", () => {
    expect(page(scottish(), "<p>No range is given for the 2031 projection.</p>")).toBe("");
    expect(page(scottish(), '<section id="back-test"><p>The ranges held 28 councils for these projections.</p></section>')).toBe("");
    expect(page(scottish(), '<section id="life-expectancy"><p>The 95% interval on this figure.</p></section>')).toBe("");
  });
  it("2: no range for 2051 or later", () => {
    const rel = "places/burnley/index.html";
    expect(page(rel, `<p>The 2051 range is 10 to 20. ${LABELS}</p>`)).toMatch(/range for 2051 or later/);
    expect(page(rel, `<table><tr><th>Year</th><th>Range</th></tr><tr><th>2061</th><td>10 to 20</td></tr></table>`)).toMatch(/range for 2051 or later/);
    expect(page(rel, "<p>The 2031 range is 10 to 20.</p>")).toBe("");
  });
  it("3: the two figures are not a range or an estimate, and the approved sentences pass", () => {
    for (const s of ["The two figures are the highest and lowest", "The two figures give a likely range", "Of the two figures, the first is the best estimate", "The second figure is the cautious one"]) expect(page("methodology/index.html", `<p>${s}.</p>`), s).toMatch(/two figures described as/);
    expect(page("methodology/index.html", `<p>Two figures are given. ${APPROVED.join(" ")}</p>`)).toBe("");
  });
  it("4: no White British for the UK, Great Britain or Northern Ireland", () => {
    expect(page("findings/x/index.html", "<p>White British people are projected to be 60% of the UK in 2031.</p>")).toMatch(/White British for the UK/);
    expect(page("national/index.html", table("United Kingdom", "2031", [["White British", "70.1%"]]))).toMatch(/White British for the UK/);
    expect(page("national/index.html", table("England and Wales", "2031", [["White British", "70.1%"]]))).toBe("");
    expect(csvProblems("data/projections/united-kingdom.csv", "measure,category,year,value\nprojected_share,White British,2031,70", ctx, noRange).join()).toMatch(/White British/);
  });
  it("5: a total with an area missing is not the nation's", () => {
    const f = inventedUk({ noFigure: null }).build().files, partial = ukContext({ site: f["ethnic-projections.json"], second: f["projections-second.json"], uk: f["uk-projections.json"] });
    expect(page(UK_PAGE, "<p>In 2031, 78.1% of the United Kingdom is White.</p>", partial)).toMatch(/carries the nation's name/);
    expect(page(UK_PAGE, "<p>Nothing said.</p>", partial)).toMatch(/does not say "the areas shown"/);
    const asian = f["uk-projections.json"].totals.K02000001.published.years[2031].groups.asian;
    expect(page("national/index.html", table("United Kingdom", "2031", [["Asian", `${asian}%`]]), partial)).toMatch(/carries the nation's name/);
  });
  it("6: a stopped figure anywhere", () => {
    const rel = `places/${slugOf(stoppedCouncil.areaName)}/index.html`, y = stoppedCouncil.withheldYears.at(-1), g = stoppedCouncil.withheldBecause.groups[0], v = stoppedCouncil.projections[y][g], label = g[0].toUpperCase() + g.slice(1);
    expect(page(rel, table("Shares", y, [[label, `${v}%`]]) + LABELS)).toMatch(/stopped figure/);
    expect(page("maps/index.html", `<table><caption>${label} share</caption><tr><th>Council</th><th>${y}</th></tr><tr><th>${stoppedCouncil.areaName}</th><td>${v}%</td></tr></table>${LABELS}`)).toMatch(/stopped figure/);
    expect(page(rel, `<p>The ${label} share in ${y} is ${v} per cent. ${LABELS}</p>`)).toMatch(/stopped figure/);
    const card = (year, x) => `<article class="stat-card"><span class="stat-card-value"> ${x}% </span><span class="stat-card-label">${label}, ${year} projection</span></article>${LABELS}`;
    for (const places of [0, 1, 2]) expect(page(rel, card(y, v.toFixed(places))), `card, ${places} places`).toMatch(/stopped figure/);
    expect(page(rel, card(2031, stoppedCouncil.projections[2031][g].toFixed(1)))).toBe("");
    const csv = (year) => csvProblems(`data/places/${slugOf(stoppedCouncil.areaName)}.csv`, `area_code,area_name,measure,category,period,value\nx,y,projected_ethnic_group_share,${label},${year},${v}`, ctx, noRange).join();
    expect(csv(y)).toMatch(/stopped figure/);
    expect(csv(2031)).toBe("");
  });
  it("6: a range left in the file for a stopped year is never shown", () => {
    const rel = `places/${slugOf(stoppedCouncil.areaName)}/index.html`, y = stoppedCouncil.withheldYears[0];
    expect(page(rel, `<table><tr><th>Group</th><th>${y}</th></tr><tr><th>Asian</th><td>1.0% to 3.2%</td></tr></table>${LABELS}`)).toMatch(/range in a stopped year/);
    for (const t of ["5.1% to 16.6%", "up to 32.2% (low end at the 0% floor)"]) expect(page(rel, `<svg><title>Asian, ${y}: ${t}</title></svg>`), t).toMatch(/range in a stopped year/);
  });
  it("reads the projected years from the file, so a later year is held to the same rules", () => {
    const f = inventedUk({ to: 2071 }).build().files, longer = ukContext({ site: f["ethnic-projections.json"], second: f["projections-second.json"], uk: f["uk-projections.json"] });
    expect(longer.years.at(-1)).toBe("2071");
    expect(page("national/index.html", table("England and Wales", "2071", [["Asian", "12.8%"]]), longer)).toMatch(/2071 figure on a page with no year label/);
    expect(page("places/burnley/index.html", `<p>The 2071 range is 10 to 20. ${LABELS}</p>`, longer)).toMatch(/range for 2051 or later/);
  });
  it("7: every year from 2041 says what it rests on", () => {
    expect(page("national/index.html", table("England and Wales", "2051", [["Asian", "12.8%"]]))).toMatch(/2051 figure on a page with no year label/);
    expect(page("findings/x/index.html", "<p>The Asian share is projected to reach 12% in 2041.</p>")).toMatch(/2041 figure on a page with no year label/);
    expect(page("national/index.html", table("England and Wales", "2051", [["Asian", "12.8%"]]) + LABELS)).toBe("");
  });
  it("8: Mixed and Other in Scotland, Great Britain and the UK go with their note", () => {
    const t = table("Shares", "2031", [["Mixed Not tested in Scotland", `${scot.published.projections[2031].mixed}%`]]);
    expect(page(scottish(), t)).toMatch(/without its note/);
    expect(page(scottish(), `${t}<p>${scotNote}</p>`)).toBe("");
    expect(page(UK_PAGE, t)).toMatch(/without its note/);
    expect(page("national/index.html", table("United Kingdom", "2031", [["Mixed Not tested in Scotland", "4.0%"]]))).toMatch(/figure for United Kingdom without its note/);
    expect(page("national/index.html", table("United Kingdom", "2031", [["Asian", "4.0%"]]))).toBe("");
  });
  it("9: no unfilled date or fixture marker, whatever the switch says", () => {
    expect(leftovers("a {{uk-publish-date}} b")).toHaveLength(1);
    expect(leftovers("INVENTED VALUES, NOT A PROJECTION")).toHaveLength(1);
    expect(leftovers("plain")).toEqual([]);
  });
});

describe("12: where the growth of Scotland's Other group comes from", () => {
  const no = /Other without where its growth comes from/, words = "<p>In Scotland, nearly all the growth projected for the Other group by 2061 is the Arab group.</p>";
  const t = (group) => table("Shares", "2031", [[`${group} Not tested in Scotland`, "4.0%"]]);
  it("is said on every Scottish page that projects Other, or the line that holds it", () => {
    for (const rel of [scottish(), "places/scotland/population-projection/index.html"]) for (const g of ["Other", "All other groups"]) {
      expect(page(rel, t(g)), `${rel} ${g}`).toMatch(no);
      expect(page(rel, t(g) + words), `${rel} ${g}`).not.toMatch(no);
    }
  });
  it("is not asked of another group or another nation", () => {
    expect(page(scottish(), t("Asian"))).not.toMatch(no);
    for (const rel of [UK_PAGE, "places/burnley/index.html", "places/northern-ireland/population-projection/index.html"]) expect(page(rel, t("Other")), rel).not.toMatch(no);
  });
});

describe("11: Mixed and Other where Scotland is part of the figure", () => {
  const no = /Mixed or Other without "Not tested in Scotland"/, t = (group, caption = "Shares") => table(caption, "2031", [[group, "4.0%"]]);
  it("carry the label on every page that gives them", () => {
    for (const rel of [scottish(), UK_PAGE, "places/great-britain/population-projection/index.html", "places/scotland/population-projection/index.html"]) for (const g of ["Mixed", "Other"]) {
      expect(page(rel, t(g)), `${rel} ${g}`).toMatch(no);
      expect(page(rel, t(`${g} Not tested in Scotland`)), `${rel} ${g}`).not.toMatch(no);
      expect(page(rel, t(`${g} Tested step`)), `${rel} ${g}`).toMatch(no);
    }
    expect(page("national/index.html", t("Mixed", "United Kingdom"))).toMatch(no);
  });
  it("is not asked of another group, or of England, Wales or Northern Ireland", () => {
    expect(page(scottish(), t("Asian"))).toBe("");
    for (const rel of ["places/burnley/index.html", "places/northern-ireland/population-projection/index.html"]) expect(page(rel, t("Mixed")), rel).not.toMatch(no);
    expect(page("national/index.html", t("Mixed", "England and Wales"))).toBe("");
  });
  it("covers the line that holds them, and the downloads", () => {
    const f = clone(files), a = f["uk-projections.json"].areas[scot === undefined ? "" : u.scottish[4]];
    a.noFigure = ["mixed", "other"];
    const folded = ukContext({ site: f["ethnic-projections.json"], second: f["projections-second.json"], uk: f["uk-projections.json"] });
    expect(page(scottish(), t("All other groups"), folded)).toMatch(no);
    const csv = (label) => csvProblems("data/projections/united-kingdom.csv", `measure,category,year,value,year_label\nprojected_share,Mixed,2031,4,${label}`, ctx, noRange).join();
    expect(csv("Tested step")).toMatch(no);
    expect(csv("Not tested in Scotland")).toBe("");
  });
});

describe("10: the further year", () => {
  const H = `${LABELS} 2071 is an illustration, fifty years on.`, both = "On the same number of people added, White British people are still more than half of England and Wales in 2071.";
  const cross = (s, rest = both) => page("national/index.html", `<p>${s}</p><p>${rest}</p><p>${H}</p>`);
  it("is read from the file", () => expect([ctx.further, ctx.years.at(-1)]).toEqual(["2071", "2061"]));
  it("is given for England and Wales, England, and Wales, with its label", () => {
    for (const a of ["England and Wales", "England", "Wales"]) expect(page("national/index.html", table(a, "2071", [["White British", "46.2%"]]) + H), a).toBe("");
    expect(page("national/index.html", table("England and Wales", "2071", [["Asian", "12.8%"]]) + LABELS)).toMatch(/2071 figure on a page with no year label/);
  });
  it("is refused anywhere else", () => {
    const t = (c) => table(c, "2071", [["Asian", "12.8%"]]) + H, no = /2071 figure for an area that ends before it/;
    expect(page("places/burnley/index.html", t("Shares"))).toMatch(no);
    expect(page("places/burnley/index.html", `<p>The Asian share is projected to be 12 per cent in 2071. ${H}</p>`)).toMatch(no);
    expect(page("maps/index.html", t("England and Wales"))).toMatch(no);
    for (const rel of ["regional/index.html", "schools/index.html", "places/england/population-projection/index.html"]) expect(page(rel, t("England and Wales")), rel).toMatch(no);
    expect(page("places/burnley/index.html", table("Shares", "2071", [["All White groups", "60.0%"]]) + H)).toMatch(no);
    expect(page("national/index.html", t("Great Britain"))).toMatch(no);
    expect(page("places/scotland/population-projection/index.html", t("Scotland"))).toMatch(no);
    expect(page("findings/x/index.html", `<table><caption>Asian share, England</caption><tr><th>Council</th><th>2071</th></tr><tr><th>Burnley</th><td>12.8%</td></tr></table>${H}`)).toMatch(no);
    expect(csvProblems("data/places.csv", "area,measure,year,value\nBurnley,projected_share,2071,12", ctx, noRange).join()).toMatch(/2071 figure in a download/);
  });
  it("has no range", () => expect(page("national/index.html", `<p>The projected range for 2071 is 40 to 50 per cent. ${H}</p>`)).toMatch(/range for 2071/));
  it("lets the crossing be stated as a decade on both figures only", () => {
    expect(page("findings/index.html", "<p>87 local authorities in England and Wales are below 50% White British by 2051.</p>" + H)).not.toMatch(/crossing/);
    const words = "White British people become fewer than half of the population of England and Wales between 2061 and 2071.";
    expect(cross(words)).toBe("");
    expect(cross("White British people become fewer than half of the population of England and Wales in 2063.")).toMatch(/crossing not given as the decade/);
    expect(cross("White British people become fewer than half of England and Wales between 2061 and 2081.")).toMatch(/crossing not given as the decade/);
    expect(cross(words, "Plain.")).toMatch(/crossing given on one figure/);
  });
});

describe("the reading of a page", () => {
  it("does not run a legend into the years beside it, or take the site's name for the UK", () => {
    expect(page("places/burnley/index.html", `<div>2051</div><div>2061</div><ul><li>Range, 2031 and 2041</li></ul><p>${LABELS}</p>`)).toBe("");
    expect(page("places/counties/devon/index.html", table("White British share, projected. Source: UK Demographics model 8.2", "2031", [["White British", "90.1%"]]))).toBe("");
  });
  it("opens column spans and joins two rows of headings", () => {
    const cells = tableCells('<table><tr><th>G</th><th colspan="2">2031</th></tr><tr><th></th><th>Share</th><th>Range</th></tr><tr><th>Asian</th><td>1</td><td>2</td></tr></table>');
    expect(cells.map((c) => c.column)).toEqual([expect.stringMatching(/2031 \| Share/), expect.stringMatching(/2031 \| Range/)]);
  });
  it("leaves the menu and footer out", () => expect(pageProblems(scottish(), "<header>The range of 2031 projections</header><footer>The range of 2031 figures</footer>", ctx, noRange)).toEqual([]));
});

describe("the check run on a built folder", () => {
  it("fails on a page and passes a clean one", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "ukd-gate-"));
    try {
      const live = path.join(dir, "live"), dist = path.join(dir, "dist");
      mkdirSync(live); mkdirSync(path.join(dist, path.dirname(scottish())), { recursive: true });
      const f = clone(files);
      for (const [n, d] of Object.entries(f)) writeFileSync(path.join(live, n), JSON.stringify(d));
      const run = (html) => { writeFileSync(path.join(dist, scottish()), html); return spawnSync(process.execPath, ["scripts/check/published-projection-levels.mjs", dist, live], { encoding: "utf8" }); };
      const good = run("<main><p>Plain.</p></main>");
      expect(good.stderr).toBe("");
      expect(good.stdout).toContain("UK release rules applied");
      const bad = run("<main><p>The range for the 2031 projection is 1 to 2.</p></main>");
      expect(bad.status).toBe(1);
      expect(bad.stderr).toContain("range or level where there is none");
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
