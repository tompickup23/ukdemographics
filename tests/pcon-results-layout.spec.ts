import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

// The 2024 result on a constituency page with several independents (correction of
// 15 December 2026). Bradford West was shown as an independent win; Labour won it.
// Every figure is compared with the built JSON; runs in both projects.

const data = JSON.parse(fs.readFileSync(path.resolve("src/data/live/pcon-dataset.json"), "utf8"));
const pct = (share: number) => `${(share * 100).toFixed(1)}%`;

test.describe("constituency election result", () => {
  test("Bradford West shows Labour winning and each independent on its own", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto("/constituencies/bradford-west/");
    const ge = data.pcons.E14001120.ge2024;
    const section = page.locator("#ge2024");
    await expect(section.locator(".stat-card").first()).toContainText("Labour");
    await expect(section).toContainText(`${ge.majorityPp.toFixed(1)}pp`);
    await expect(section).toContainText("Majority over Independent");
    const legend = section.locator(".hero-race-legend li");
    const drawn = ge.results.filter((r: { share: number }) => r.share > 0.001);
    await expect(legend).toHaveCount(drawn.length);
    for (const [i, r] of drawn.entries()) {
      await expect(legend.nth(i).locator(".hero-race-legend-party")).toHaveText(r.party);
      await expect(legend.nth(i).locator(".hero-race-legend-pct")).toHaveText(pct(r.share));
    }
    expect(drawn.filter((r: { party: string }) => r.party === "Independent").length).toBe(3);
    await context.close();
  });
});
