import { expect, test } from "@playwright/test";

// The central 2051 share in /data/places/<slug>.csv (src/lib/place-downloads.ts) against
// what the place page shows: the "2051 modelled" row of the ethnic composition table and
// the White British (2051) stat card. Five councils across the strata, and Barnet, whose
// page withholds 2051 (src/lib/projection-plausibility.ts), so its CSV has no 2051 row.
const SHOWN = ["burnley", "cardiff", "birmingham", "tower-hamlets", "cornwall"];
const WITHHELD = "barnet";

function parseCsv(text: string): Array<Record<string, string>> {
  const [head, ...lines] = text.trim().split("\n");
  const cols = head.split(",");
  return lines.map((line) => {
    const cells = line.match(/("[^"]*"|[^,]*)(,|$)/g)!.map((c) => c.replace(/,$/, "").replace(/^"|"$/g, ""));
    return Object.fromEntries(cols.map((c, i) => [c, cells[i] ?? ""]));
  });
}

const rows2051 = async (request: import("@playwright/test").APIRequestContext, slug: string) => {
  const res = await request.get(`/data/places/${slug}.csv`);
  expect(res.ok()).toBe(true);
  return parseCsv(await res.text()).filter((r) => r.measure === "projected_ethnic_group_share" && r.period === "2051 projection");
};

test.describe("place CSV 2051 central share", () => {
  test.beforeEach(({}, testInfo) => test.skip(!testInfo.project.name.startsWith("mobile"), "one sweep is enough"));

  for (const slug of SHOWN) {
    test(`${slug}: the CSV's 2051 rows equal the page`, async ({ page, request }) => {
      const csv = await rows2051(request, slug);
      expect(csv.length).toBe(6);
      for (const r of csv) {
        expect(r.low).toBe("");
        expect(r.high).toBe("");
        expect(r.source_locator).toMatch(/;level=none;range=none$/);
      }
      await page.goto(`/places/${slug}/`);
      const table = page.locator("#ethnic-composition .projection-chart").first().locator("table");
      const groups = (await table.locator("thead th").allTextContents()).slice(1).map((t) => t.trim());
      const row = table.locator("tbody tr").filter({ has: page.locator("th", { hasText: /^\s*2051 modelled(?:, same rate)?\s*$/ }) });
      await expect(row).toHaveCount(1);
      const shown = (await row.locator("td").allTextContents()).map((t) => t.trim());
      expect(groups.length).toBeGreaterThan(3);
      groups.forEach((g, i) => {
        const r = csv.find((c) => c.category === g);
        expect(r, g).toBeTruthy();
        expect(`${Number(r!.value).toFixed(1)}%`, g).toBe(shown[i]);
      });
      const card = page.locator(".stat-card").filter({ hasText: /White British \(2051(?:, illustration)?\)/ }).locator(".stat-card-value");
      const wb = csv.find((c) => c.category === "White British")!;
      await expect(card).toHaveText(`${Number(wb.value).toFixed(1)}%`);
    });
  }

  test(`${WITHHELD}: the page withholds 2051 and the CSV has no 2051 row`, async ({ page, request }) => {
    expect(await rows2051(request, WITHHELD)).toEqual([]);
    await page.goto(`/places/${WITHHELD}/`);
    await expect(page.locator(".stat-card").filter({ hasText: /White British \(2051(?:, illustration)?\)/ })).toHaveCount(0);
    await expect(page.locator("#ethnic-composition tbody th", { hasText: /^\s*2051(?!.*same number)/ })).toHaveCount(0);
  });
});
