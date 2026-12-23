import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// NINo note on place pages (PR 194, 12 December 2026; rewritten 23 December 2026, when
// every total became one Stat-Xplore count): a large city, a small district and a Welsh
// council, which has no #nino section. The note sits inside each section, below its
// figures, says the total is one DWP count, and where a section breaks the total down
// says the parts need not add up to it.
// The same strings as NINO_TOTALS_MARKER and NINO_BREAKDOWN_MARKER in src/lib/nino-caveat.ts,
// written out because Playwright cannot load that module's JSON import
// (tests/nino-caveat.test.ts holds them equal).
const NINO_TOTALS_MARKER = "one DWP Stat-Xplore count for the area";
const NINO_BREAKDOWN_MARKER = "so they need not add up to the total";
const PLACES = [
  { slug: "birmingham", sections: ["nino", "nino-history", "nino-demographic"] },
  { slug: "ribble-valley", sections: ["nino", "nino-history", "nino-demographic"] },
  { slug: "cardiff", sections: ["nino-history", "nino-demographic"] },
] as const;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

for (const p of PLACES) {
  test(`${p.slug}: each NINo section carries the totals note below its figures, within the screen`, async ({ page }) => {
    await stabilizePage(page);
    await page.goto(`/places/${p.slug}/`, { waitUntil: "networkidle" });
    if (!p.sections.includes("nino" as never)) await expect(page.locator("#nino")).toHaveCount(0);
    for (const id of p.sections) {
      const caveat = page.locator(`#${id} .nino-caveat`);
      await expect(caveat, id).toHaveCount(1);
      await expect(caveat, id).toContainText(NINO_TOTALS_MARKER);
      if (id !== "nino-history") await expect(caveat, id).toContainText(NINO_BREAKDOWN_MARKER);
      const desc = (await page.locator(`#${id} .section-desc`).boundingBox())!;
      const box = (await caveat.boundingBox())!;
      expect(box.y, id).toBeGreaterThan(desc.y + desc.height);
    }
    await expect(page.locator("#nino-demographic .nino-caveat")).not.toContainText("from two DWP tables");
    await expect(page.locator("#nino-demographic .nino-caveat")).toContainText("covers different months");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  });

  test(`${p.slug}: NINo sections pass axe in both schemes`, async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("mobile"), "colours are the same tokens at both widths");
    await stabilizePage(page);
    await page.goto(`/places/${p.slug}/`, { waitUntil: "networkidle" });
    await disableMotion(page);
    const found: string[] = [];
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      let axe = new AxeBuilder({ page }).withTags(TAGS);
      for (const id of p.sections) axe = axe.include(`#${id}`);
      const result = await axe.analyze();
      for (const v of result.violations) found.push(`${scheme}: ${v.id} x${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
    }
    expect(found).toEqual([]);
  });
}
