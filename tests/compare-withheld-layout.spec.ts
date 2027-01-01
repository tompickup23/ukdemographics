import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// /compare/ builds its table in the browser. A council whose 2051 the place page withholds
// reads "withheld" with the reason, and the page's own data carries no figure for it. The
// councils are read from the projection file, none typed here.
// To run it on a fixture build, set UKD_UK_FIXTURE to the name the site was built with.
const held = process.env.UKD_UK_FIXTURE ? `.cache/uk-fixtures/${process.env.UKD_UK_FIXTURE}` : "src/data/live";
const areas = Object.values(JSON.parse(readFileSync(`${held}/ethnic-projections.json`, "utf8")).areas) as Array<{ areaName: string; withheldYears: number[] }>;
const withheld = areas.filter((a) => a.withheldYears.includes(2051)).map((a) => a.areaName).sort();
const sound = areas.filter((a) => a.withheldYears.length === 0).map((a) => a.areaName).sort();
// The slug rule of slugifyAreaName (src/lib/site.ts), which Node cannot import here.
const slugifyAreaName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const compare = (a: string, b: string) => `/compare/?a=${slugifyAreaName(a)}&b=${slugifyAreaName(b)}`;
// From the UK release the cell says "no figure" and the page itself names each council with the reason.
const ukRelease = JSON.parse(readFileSync(`${held}/uk-projections.json`, "utf8")).status === "published";
const LABEL = "White British 2051 projected (%)";

test.describe("/compare/ withheld projection years", () => {
  test("carries no 2051 figure for any withheld council", async ({ page }) => {
    await page.goto(compare(withheld[0], sound[0]));
    const held = JSON.parse((await page.locator("#cmp-data").textContent())!).areas;
    for (const name of withheld) expect(held[slugifyAreaName(name)].wbi2051, name).toBeNull();
    expect(held[slugifyAreaName(sound[0])].wbi2051).not.toBeNull();
  });

  test("from the UK release, says no figure and gives each council's reason on the page", async ({ page }) => {
    test.skip(!ukRelease, "the release switch is off");
    for (const name of withheld) {
      await page.goto(compare(name, sound[0]));
      await expect(page.locator("#cmp-results tr", { hasText: LABEL }).locator("td").nth(1)).toHaveText("no figure");
      await expect(page.locator("#projected-2051 li", { hasText: name })).toBeVisible();
    }
  });

  test("says withheld and why, with no difference worked out", async ({ page }) => {
    test.skip(ukRelease, "worded by the page from the UK release");
    for (const name of withheld) {
      await page.goto(compare(name, sound[0]));
      const cells = page.locator("#cmp-results tr", { hasText: LABEL }).locator("td");
      await expect(cells.nth(1)).toHaveText("withheld");
      await expect(cells.nth(2)).toHaveText(/^\d+(\.\d)?%$/);
      await expect(cells.nth(3)).toHaveText("");
      await expect(page.locator("[data-cmp-withheld]")).toContainText(`withheld for ${name}, which is shown to 2041`);
    }
  });

  test("names both where both are withheld, and drops the note where neither is", async ({ page }) => {
    test.skip(ukRelease, "worded by the page from the UK release");
    await page.goto(compare(withheld[0], withheld[1]));
    await expect(page.locator("[data-cmp-withheld]")).toContainText(`${withheld[0]}, which is shown to 2041, and for ${withheld[1]}, which is shown to 2041`);
    await page.goto(compare(sound[0], sound[1]));
    await expect(page.locator("#cmp-results tr", { hasText: LABEL })).toBeVisible();
    await expect(page.locator("[data-cmp-withheld]")).toHaveCount(0);
  });
});
