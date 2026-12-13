import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// NINo caveat on place pages (PR 194, 12 December 2026): a large city, a small
// district and a Welsh council, which has no #nino section and carries the caveat in
// #nino-history. The caveat sits inside each section, below its figures, and the age
// and sex section says why its 2025 count differs from the nationality count.
const PLACES = [
  { slug: "birmingham", sections: ["nino", "nino-history", "nino-demographic"] },
  { slug: "ribble-valley", sections: ["nino", "nino-history", "nino-demographic"] },
  { slug: "cardiff", sections: ["nino-history", "nino-demographic"] },
] as const;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

for (const p of PLACES) {
  test(`${p.slug}: each NINo section carries the caveat below its figures, within the screen`, async ({ page }) => {
    await stabilizePage(page);
    await page.goto(`/places/${p.slug}/`, { waitUntil: "networkidle" });
    if (!p.sections.includes("nino" as never)) await expect(page.locator("#nino")).toHaveCount(0);
    for (const id of p.sections) {
      const caveat = page.locator(`#${id} .nino-caveat`);
      await expect(caveat, id).toHaveCount(1);
      await expect(caveat, id).toContainText("so it is not DWP's own total");
      const desc = (await page.locator(`#${id} .section-desc`).boundingBox())!;
      const box = (await caveat.boundingBox())!;
      expect(box.y, id).toBeGreaterThan(desc.y + desc.height);
    }
    await expect(page.locator("#nino-demographic .nino-caveat")).toContainText("from two DWP tables");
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
