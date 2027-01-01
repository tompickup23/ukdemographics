/**
 * R851: /maps/ on the site layout, and projected years on the county and region maps.
 */
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

const ethnicity = JSON.parse(fs.readFileSync('dist/maps/data/ethnicity.json', 'utf8'));

const noOverflow = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);

/** The smallest computed font size of any visible text in a region, in CSS px. */
const smallestText = (page: Page, selector: string) => page.evaluate((sel) => {
  let min = Infinity;
  for (const el of document.querySelectorAll(`${sel} *`)) {
    const h = el as HTMLElement;
    if (!h.offsetParent && h.tagName !== 'svg' && !(h instanceof SVGElement)) continue;
    if (el instanceof SVGElement) continue; // map text is held to its own minimum by the renderer
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
    min = Math.min(min, parseFloat(getComputedStyle(el).fontSize));
  }
  return min;
}, selector);

for (const scheme of ['light', 'dark'] as const) {
  test(`/maps/ sits in the site layout and shows ranges on a projected year (${scheme})`, async ({ page }) => {
    test.setTimeout(90000);
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/maps/');
    await expect(page.locator('header .brand, header a[href="/"]').first()).toBeVisible();
    await expect(page.locator('nav[aria-label="Breadcrumb"]')).toContainText('Maps');
    await expect(page.locator('footer')).toContainText('An independent demographic research project');
    await page.getByRole('tab', { name: 'Ethnic groups', exact: true }).click();
    await page.locator('[data-census="2041"]').click();
    await expect(page.locator('#timeline')).not.toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#map-heading')).toContainText('2041 projection');
    await expect(page.locator('#range-heading')).toBeVisible();
    await expect(page.locator('#range-notes')).toBeVisible();
    const frame = ethnicity.frames.white_british.years.find((f: any) => f.year === 2041);
    expect(await page.locator('#map-table td[data-range]').allTextContents()).toEqual(frame.rows.map((r: string[]) => r[2]));
    await noOverflow(page);
    expect(await smallestText(page, 'main')).toBeGreaterThanOrEqual(12);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.locator('[data-census="2021"]').click();
    await expect(page.locator('#range-heading')).toBeHidden();
    await page.screenshot({ path: `test-results/maps-2041-${scheme}-${test.info().project.name}.png`, fullPage: false });
  });
}

for (const path of ['/places/counties/lancashire/', '/places/regions/london/', '/places/regions/south-east/']) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`projected years on the group map ${path} (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(path);
      const block = page.locator('[data-group-projection]');
      await expect(block).toBeVisible();
      await expect(block.locator('svg')).toContainText(/PROJECTION · MODEL 8\.\d+/);
      await expect(block.locator('svg')).toContainText('2031 projection');
      await block.getByRole('button', { name: '2041 projection' }).click();
      await expect(block.getByRole('button', { name: '2041 projection' })).toHaveAttribute('aria-pressed', 'true');
      await expect(block.locator('svg')).toContainText('2041 projection');
      await expect(block.locator('tbody tr').first().locator('td')).toHaveCount(5);
      if (path.includes('london')) await expect(block).not.toContainText('per cent');
      await noOverflow(page);
      expect(await smallestText(page, '[data-group-projection]')).toBeGreaterThanOrEqual(12);
      expect((await new AxeBuilder({ page }).include('[data-group-maps]').analyze()).violations).toEqual([]);
      await block.screenshot({ path: `test-results/group-projection-${path.split('/').filter(Boolean).at(-1)}-${scheme}-${test.info().project.name}.png` });
    });
  }
}

test('the projected group map and its table work without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto('/places/counties/lancashire/');
  const block = page.locator('[data-group-projection]');
  await expect(block.locator('svg')).toContainText('2031 projection');
  await expect(block.locator('.gm-years')).toBeHidden();
  await expect(block.locator('tbody tr')).toHaveCount(14);
  await noOverflow(page);
  await context.close();
});
