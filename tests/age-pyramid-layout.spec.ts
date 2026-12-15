import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The age pyramid pages (docs/product/age-pyramid-spec-2026-11-09.md). Runs in both the
// mobile and desktop projects through test:mobile and test:desktop. No figure is typed
// here: each check reads what the page itself states and compares two views of it.

const BURNLEY = "/places/burnley/population-pyramid/";
const HUB = "/population-pyramids/";
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("age pyramid", () => {
  test("the year slider, the measure and the outline redraw the chart and the figures", async ({ page }) => {
    await stabilizePage(page);
    await page.goto(BURNLEY, { waitUntil: "networkidle" });
    await disableMotion(page);
    const root = page.locator("[data-age-pyramid]");
    await expect(root).toHaveClass(/ap-js/);
    const svg = root.locator("svg.ap-svg");
    const year = root.locator("#ap-year");
    const latest = await year.getAttribute("max");
    const first = await year.getAttribute("min");
    await expect(year).toHaveAttribute("aria-valuetext", `Mid-${latest}, ONS estimate`);
    await expect(svg.locator("title")).toHaveText(new RegExp(`mid-${latest} against mid-${first}$`));

    const population = root.locator('[data-ap="r-pop"]');
    const latestPopulation = await population.textContent();
    const youngest = svg.locator('[data-ap-bar="M"][data-age="0"]');
    const latestWidth = await youngest.getAttribute("width");
    const ticks = () => svg.locator(".ap-tick").allTextContents();
    const peopleTicks = await ticks();

    // First year, from the keyboard: the figures, the bars, the table and the spoken value all move.
    await year.focus();
    await page.keyboard.press("Home");
    await expect(year).toHaveAttribute("aria-valuetext", `Mid-${first}, ONS estimate`);
    await expect(root.locator('[data-ap="r-heading"]')).toHaveText(`Mid-${first} in figures`);
    await expect(population).not.toHaveText(latestPopulation!);
    expect(await youngest.getAttribute("width")).not.toBe(latestWidth);
    await expect(root.locator('[data-ap="t-year"]')).toHaveText(`mid-${first}`);
    // Bars and outline now show the same year, so the outline is dropped, and the scale has not moved.
    await expect(svg.locator('[data-ap="outline-M"]')).toHaveAttribute("d", "");
    expect(await ticks()).toEqual(peopleTicks);
    // The figures in the picture and beside it agree.
    await expect(svg.locator('[data-ap="sub-now"]')).toHaveText(`Bars: mid-${first}, ${await population.textContent()} residents`);

    // Share of population: a percentage axis. England and Wales is one of the suggested areas.
    await root.getByLabel("Share of population").check();
    expect((await ticks()).every((t) => t.endsWith("%"))).toBe(true);
    await root.getByRole("button", { name: "England and Wales" }).click();
    await expect(svg.locator('[data-ap="ew-M"]')).not.toHaveAttribute("d", "");
    await expect(svg.locator('[data-ap="sub-ew"]')).toHaveText(new RegExp(`^Dashed: England and Wales, mid-${first}`));

    // Reading one age gives both sexes for the chosen year.
    await root.locator("#ap-age").focus();
    await page.keyboard.press("End");
    await expect(root.locator('[data-ap="age-out"]')).toHaveText(new RegExp(`^Aged 90 and over at mid-${first}: [\\d,]+ males, [\\d,]+ females`));

    expect(await overflow(page)).toBeLessThanOrEqual(2);
  });

  test("compares with another area, as shares, and keeps the choice in the address", async ({ page }) => {
    await stabilizePage(page);
    await page.goto(`${BURNLEY}?compare=england-and-wales`, { waitUntil: "networkidle" });
    await disableMotion(page);
    const root = page.locator("[data-age-pyramid]");
    const svg = root.locator("svg.ap-svg");
    const area = root.locator("#ap-area");
    const out = root.locator('[data-ap="area-out"]');
    const year = root.locator("#ap-year");
    const latest = await year.getAttribute("max");
    const first = await year.getAttribute("min");

    // The address names the area: it is chosen, drawn as a share, and stated in words.
    await expect(area).toHaveValue("england-and-wales");
    await expect(root.getByLabel("Share of population")).toBeChecked();
    await expect(root.getByRole("button", { name: "England and Wales" })).toHaveAttribute("aria-pressed", "true");
    await expect(svg.locator('[data-ap="ew-M"]')).not.toHaveAttribute("d", "");
    await expect(out).toHaveText(new RegExp(`^Bars: Burnley at mid-${latest}, each age as a share of its ${await root.locator('[data-ap="r-pop"]').textContent()} residents, median age [\\d.]+\\. Dashed outline: England and Wales at mid-${latest}`));
    await expect(root.getByRole("link", { name: "Open the pyramid for England and Wales" })).toHaveAttribute("href", "/population-pyramids/");

    // The table of both areas follows the slider.
    const details = root.locator('[data-ap="area-details"]');
    await expect(details).toBeVisible();
    await details.locator("summary").click();
    await expect(details.locator("tbody tr")).toHaveCount(91);
    await expect(details.locator("thead th")).toHaveText(["Age", "Burnley males", "Burnley females", "England and Wales males", "England and Wales females"]);
    await year.focus();
    await page.keyboard.press("Home");
    await expect(out).toContainText(`England and Wales at mid-${first}`);
    await expect(details.locator("summary")).toContainText(`mid-${first}`);

    // The picker lists every area A to Z, never by a value, and not Burnley itself.
    const names = (await area.locator("option").allTextContents()).slice(1);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(names).not.toContain("Burnley");
    expect(names).toContain("Scotland");

    // A council with a larger single cell widens the share scale, which then covers its outline.
    const ticks = () => svg.locator(".ap-tick").allTextContents();
    const before = await ticks();
    await area.selectOption({ label: "Exeter" });
    await expect(page).toHaveURL(/\?compare=exeter$/);
    await expect(svg.locator('[data-ap="sub-ew"]')).toHaveText(`Dashed: Exeter, mid-${first}`);
    await expect.poll(ticks).not.toEqual(before);
    const xs = (await svg.locator('[data-ap="ew-M"]').getAttribute("d"))!.match(/[ML](-?[\d.]+) /g)!.map((m) => Number(m.slice(1)));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(25);

    // People mode hides the outline and says why; the choice stays.
    await root.getByLabel("People", { exact: true }).check();
    await expect(svg.locator('[data-ap="ew-M"]')).toHaveAttribute("d", "");
    await expect(out).toContainText("drawn only as a share of population");

    // Round trip: a reload restores the choice, and "No other area" clears the address.
    await page.reload({ waitUntil: "networkidle" });
    await expect(area).toHaveValue("exeter");
    await area.selectOption("");
    await expect(page).not.toHaveURL(/compare=/);
    await expect(out).toHaveText("");
    await expect(details).toBeHidden();

    // A name that is not an area is ignored.
    await page.goto(`${BURNLEY}?compare=nowhere`, { waitUntil: "networkidle" });
    await expect(area).toHaveValue("");
    await expect(svg.locator('[data-ap="ew-M"]')).toHaveAttribute("d", "");
    expect(await overflow(page)).toBeLessThanOrEqual(2);
  });

  test("names both tables when the other area comes from a different one, and says what is drawn", async ({ page }) => {
    await stabilizePage(page);
    const how = page.locator("[data-pyramid-how]");
    // Scotland (UK edition, table MYEB4) with Burnley (England and Wales edition, table MYEB1).
    await page.goto("/places/scotland/population-pyramid/?compare=burnley", { waitUntil: "networkidle" });
    await disableMotion(page);
    const root = page.locator("[data-age-pyramid]");
    const svg = root.locator("svg.ap-svg");
    const latest = await root.locator("#ap-year").getAttribute("max");
    const first = await root.locator("#ap-year").getAttribute("min");
    await expect(svg.locator('[data-ap="ew-M"]')).not.toHaveAttribute("d", "");
    await expect(svg.locator('[data-ap="source-1"]')).toHaveText(/^Bars: ONS, United Kingdom, table MYEB4, published \d{1,2} [A-Z][a-z]+ \d{4}\.$/);
    await expect(svg.locator('[data-ap="source-2"]')).toHaveText(/^Dashed: ONS, table MYEB1, published \d{1,2} [A-Z][a-z]+ \d{4}\.$/);
    const desc = await svg.locator('[data-ap="svg-desc"]').textContent();
    expect(desc).toMatch(/Sources: bars, ONS, .*United Kingdom, table MYEB4, published .*; dashed outline, ONS, .*table MYEB1, published /);
    const below = root.locator('[data-ap="source-other"]');
    await expect(below).toBeVisible();
    await expect(below).toHaveText(/^Source of the dashed outline for Burnley: ONS, .*table MYEB1, published \d{1,2} [A-Z][a-z]+ \d{4}\.$/);
    await expect(root.locator(".chart-source")).toContainText("table MYEB4");
    await expect(how.locator('[data-how="bars"]')).toHaveText(/^Each bar shows the residents of one sex at one year of age as a share of all residents/);
    await expect(how.locator('[data-how="outline"]')).toHaveText(`The bars show mid-${latest}, the solid outline shows mid-${first} and the dashed outline shows Burnley at mid-${latest}, each age as a share of its own residents.`);
    // Every source line stays inside the chart.
    const box = await svg.boundingBox();
    for (const n of ["source-1", "source-2"]) {
      const line = await svg.locator(`[data-ap="${n}"]`).boundingBox();
      expect(line!.x + line!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
    }
    expect(await overflow(page)).toBeLessThanOrEqual(2);

    // No other area: the shipped source lines come back and the line under the chart goes.
    await root.locator("#ap-area").selectOption("");
    await expect(svg.locator('[data-ap="source-1"]')).toHaveText("Source: ONS population estimates, detailed time series,");
    await expect(svg.locator('[data-ap="source-2"]')).toHaveText(/^United Kingdom, table MYEB4, published /);
    await expect(below).toBeHidden();
    await expect(svg.locator('[data-ap="svg-desc"]')).toHaveText(/ Source: ONS, .*table MYEB4, published [^;]*\.$/);
    // People with no outline: the sentence says so.
    await root.getByLabel("People", { exact: true }).check();
    await root.locator("#ap-compare").selectOption("");
    await expect(how.locator('[data-how="bars"]')).toHaveText("Each bar is the number of residents at one year of age, males on the left and females on the right.");
    await expect(how.locator('[data-how="outline"]')).toHaveText(`The bars show mid-${latest}, with no outline.`);

    // The reverse: Burnley with Glasgow City, a Scottish council from the UK edition's MYEB1.
    await page.goto(`${BURNLEY}?compare=glasgow-city`, { waitUntil: "networkidle" });
    await expect(svg.locator('[data-ap="source-1"]')).toHaveText(/^Bars: ONS, table MYEB1, published /);
    await expect(svg.locator('[data-ap="source-2"]')).toHaveText(/^Dashed: ONS, United Kingdom, table MYEB1, published /);
    await expect(root.locator('[data-ap="source-other"]')).toContainText("United Kingdom, table MYEB1");

    // Two councils from the same table: one source, as shipped.
    await page.goto(`${BURNLEY}?compare=exeter`, { waitUntil: "networkidle" });
    await expect(svg.locator('[data-ap="ew-M"]')).not.toHaveAttribute("d", "");
    await expect(svg.locator('[data-ap="source-1"]')).toHaveText("Source: ONS population estimates, detailed time series,");
    await expect(root.locator('[data-ap="source-other"]')).toBeHidden();
  });

  test("follows a cohort through the years and cannot follow it into 90 and over", async ({ page }) => {
    await stabilizePage(page);
    await page.goto(BURNLEY, { waitUntil: "networkidle" });
    await disableMotion(page);
    const root = page.locator("[data-age-pyramid]");
    const svg = root.locator("svg.ap-svg");
    const year = root.locator("#ap-year");
    const latest = Number(await year.getAttribute("max"));
    const first = Number(await year.getAttribute("min"));
    const out = root.locator('[data-ap="cohort-out"]');
    const marked = svg.locator("[data-ap-bar]:not(.ap-dim)");

    await expect(root.locator('[data-ap="cohort-text"]')).toBeHidden();
    await root.getByLabel("Mark people born in a span of years").check();
    // Default: a ten-year band, aged 20 to 29 in the latest year.
    await expect(out).toHaveText(new RegExp(`^People born between mid-${latest - 30} and mid-${latest - 20} were aged 20 to 29 at mid-${latest}: [\\d,]+ residents\\. At mid-${first}, the first year shown, they were aged ${20 - (latest - first)} to ${29 - (latest - first)}: [\\d,]+ residents\\.$`));
    await expect(marked).toHaveCount(20);
    await expect(svg.locator('[data-age="25"][data-ap-bar="M"]')).not.toHaveClass(/ap-dim/);
    await expect(root.locator('[data-ap="cohort-text"] .ap-note')).toContainText("mostly but not all the same people");

    // The mark moves with the slider: one year back, one year younger.
    await year.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(out).toContainText(`aged 19 to 28 at mid-${latest - 1}`);
    await expect(svg.locator('[data-age="29"][data-ap-bar="M"]')).toHaveClass(/ap-dim/);
    await expect(svg.locator('[data-age="19"][data-ap-bar="F"]')).not.toHaveClass(/ap-dim/);

    // The size in the text is the sum of the table rows for those ages.
    await page.keyboard.press("End");
    const table = await root.locator('[data-ap="t-body"] tr').evaluateAll((rows) => rows.map((r) => Number(r.lastElementChild!.textContent!.replace(/,/g, ""))));
    const size = table.slice(20, 30).reduce((a, b) => a + b, 0);
    await expect(out).toContainText(`: ${size.toLocaleString("en-GB")} residents.`);

    // Moving the band to the oldest span: in the latest year all are 90 or over.
    const band = root.locator("#ap-cohort-to");
    await band.focus();
    await page.keyboard.press("Home");
    await expect(out).toContainText(`were all 90 or over at mid-${latest}, so they cannot be followed.`);
    await expect(marked).toHaveCount(0);
    await expect(out).toContainText(`At mid-${first}, the first year shown, they were aged 89:`);

    // One bar, from the age reader.
    await root.locator("#ap-age").fill("40");
    await root.getByRole("button", { name: "Follow the people of this age" }).click();
    await expect(root.locator("#ap-cohort-width")).toHaveValue("1");
    await expect(out).toContainText(`were aged 40 at mid-${latest}`);
    await expect(marked).toHaveCount(2);
    await root.locator("#ap-age").fill("90");
    await root.getByRole("button", { name: "Follow the people of this age" }).click();
    await expect(root.locator('[data-ap="age-out"]')).toHaveText("The 90 and over bar counts every age from 90 up together, so it cannot be followed.");
    expect(await overflow(page)).toBeLessThanOrEqual(2);
  });

  test("play steps to the latest year and stops", async ({ page }) => {
    await stabilizePage(page);
    await page.goto(BURNLEY, { waitUntil: "networkidle" });
    await disableMotion(page);
    const root = page.locator("[data-age-pyramid]");
    const year = root.locator("#ap-year");
    const latest = Number(await year.getAttribute("max"));
    await year.fill(String(latest - 2));
    await expect(year).toHaveAttribute("aria-valuetext", `Mid-${latest - 2}, ONS estimate`);
    const play = root.getByRole("button", { name: "Play" });
    await play.click();
    await expect(root.getByRole("button", { name: "Pause" })).toHaveAttribute("aria-pressed", "true");
    await expect(year).toHaveAttribute("aria-valuetext", `Mid-${latest}, ONS estimate`, { timeout: 8000 });
    await expect(root.getByRole("button", { name: "Play" })).toHaveAttribute("aria-pressed", "false");
  });

  test("shows the latest year, the outline, the figures and the table with no script", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto(BURNLEY);
    const root = page.locator("[data-age-pyramid]");
    await expect(root.locator(".ap-controls")).toBeHidden();
    await expect(root.locator(".ap-reader")).toBeHidden();
    await expect(root.locator("svg.ap-svg [data-ap-bar]")).toHaveCount(182);
    await expect(root.locator('svg.ap-svg [data-ap="outline-M"]')).not.toHaveAttribute("d", "");
    await expect(root.locator('[data-ap="r-pop"]')).toHaveText(/^[\d,]+$/);
    await root.locator('.ap-details:not([data-ap="area-details"]) summary').click();
    await expect(root.locator('[data-ap="t-body"] tr')).toHaveCount(91);
    await expect(root.locator('[data-ap="area-details"]')).toBeHidden();
    await expect(page.locator("[data-pyramid-answer]")).toContainText(await root.locator('[data-ap="r-pop"]').innerText());
    // The comparison and cohort controls need script; a plain sentence links to other pyramids instead.
    await expect(root.locator('[data-ap="live"]')).toBeHidden();
    const plain = root.locator('[data-ap="compare-static"]');
    await expect(plain).toBeVisible();
    await expect(plain.getByRole("link", { name: "England and Wales" })).toHaveAttribute("href", "/population-pyramids/");
    await expect(plain.getByRole("link", { name: "the United Kingdom" })).toHaveAttribute("href", "/places/united-kingdom/population-pyramid/");
    // An address naming another area changes nothing with no script.
    await page.goto(`${BURNLEY}?compare=england-and-wales`);
    await expect(root.locator('svg.ap-svg [data-ap="ew-M"]')).toHaveAttribute("d", "");
    await context.close();
  });

  // The download used to be a button that drew the page's SVG onto a canvas: with no script
  // it did nothing, and the image carried no title, credit or page address. It is now a link
  // to a PNG built with the site (src/lib/pyramid-image.ts).
  test("the image download is a plain link to the built PNG, with or without script", async ({ browser, baseURL }) => {
    for (const javaScriptEnabled of [true, false]) {
      const context = await browser.newContext({ javaScriptEnabled, baseURL, acceptDownloads: true });
      const page = await context.newPage();
      await page.goto(BURNLEY);
      const root = page.locator("[data-age-pyramid]");
      await expect(root.locator("[data-chart-download], [data-chart-embed]")).toHaveCount(0);
      const link = root.getByRole("link", { name: "Download PNG" });
      await expect(link).toHaveAttribute("href", /^\/media\/pyramids\/burnley-population-pyramid-\d{4}\.png$/);
      const href = (await link.getAttribute("href"))!;
      await expect(link).toHaveAttribute("download", href.split("/").pop()!);
      const box = await link.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(24);
      const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
      expect(download.suggestedFilename()).toBe(href.split("/").pop());
      const res = await page.request.get(href);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("image/png");
      const png = await res.body();
      // Width and height from the PNG header: 1,200 wide, taller than wide.
      expect(png.readUInt32BE(16)).toBe(1200);
      expect(png.readUInt32BE(20)).toBeGreaterThan(1200);
      await context.close();
    }
  });

  for (const [path, colorScheme] of [
    [BURNLEY, "light"], ["/places/cardiff/population-pyramid/", "light"], [HUB, "light"],
    [`${BURNLEY}?compare=united-kingdom`, "light"], [`${BURNLEY}?compare=united-kingdom`, "dark"], [`${HUB}?compare=scotland`, "dark"]
  ] as const) {
    test(`has no axe violations and no sideways scroll on ${path} (${colorScheme})`, async ({ page }) => {
      await stabilizePage(page);
      await page.emulateMedia({ colorScheme });
      await page.goto(path, { waitUntil: "networkidle" });
      await disableMotion(page);
      const root = page.locator("[data-age-pyramid]").first();
      await expect(root).toHaveClass(/ap-js/);
      if (path.includes("compare=")) {
        await expect(root.locator('[data-ap="area-out"]')).toContainText("Dashed outline");
        await root.getByLabel("Mark people born in a span of years").check();
        await expect(root.locator('[data-ap="cohort-out"]')).not.toBeEmpty();
        await root.locator('[data-ap="area-details"] summary').click();
        // Opening the table scrolls the page; put it back so no control sits under the sticky header.
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      // Every piece of text the new controls add is at least 12 px.
      const small = await root.evaluate((el) => [...el.querySelectorAll(".ap-controls *, .ap-live *, .ap-reader *, .ap-details *")]
        .filter((n) => n.childNodes.length && [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent!.trim()) && (n as HTMLElement).offsetParent !== null)
        .filter((n) => parseFloat(getComputedStyle(n).fontSize) < 12)
        .map((n) => `${n.tagName} ${n.textContent!.trim().slice(0, 30)}`));
      expect(small).toEqual([]);
      const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
      expect(await overflow(page)).toBeLessThanOrEqual(2);
    });
  }

  test("the hub finds a council and lists every one", async ({ page }) => {
    await stabilizePage(page);
    await page.goto(HUB, { waitUntil: "networkidle" });
    // The finder holds every council with a pyramid: England and Wales A to Z, then Scotland's and Northern Ireland's.
    const links = page.locator(".pyramid-list a, [data-pyramid-country] a");
    expect(await links.count()).toBe(await page.locator("#pyramid-councils option").count());
    await page.getByLabel("Find a council").fill("Burnley");
    await page.getByRole("button", { name: "Open its pyramid" }).click();
    await expect(page).toHaveURL(/\/places\/burnley\/population-pyramid\/$/);
  });

  test("the download holds every year, sex and age the page draws", async ({ page, request }) => {
    await page.goto(BURNLEY);
    const years = await page.locator("#ap-compare option").count() - 1;
    const csv = await (await request.get("/data/pyramids/burnley.csv")).text();
    const rows = csv.trim().split("\n");
    expect(rows[0]).toBe("area_code,area_name,year,sex,age,population,source_id");
    expect(rows.length - 1).toBe(years * 2 * 91);
  });
});
