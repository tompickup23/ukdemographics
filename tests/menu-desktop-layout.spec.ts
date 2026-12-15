import { expect, test } from "@playwright/test";

// The Places line in the desktop menu (SiteHeader.astro, formatPlacesMenuLine()) keeps
// to one line at 1280 px, the narrowest common laptop width, as at 1440.
for (const width of [1280, 1440]) {
  test(`the Places menu line fits on one line at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const group = page.locator(".site-nav-mega .mega-group").first();
    await group.locator("summary").click();
    const desc = group.locator(".mega-item", { hasText: "Places" }).locator(".mega-item-desc");
    // The wording is pinned in tests/coverage.test.ts.
    await expect(desc).toContainText("Scotland and NI");
    const lines = await desc.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
    expect(lines).toBe(1);
  });
}
