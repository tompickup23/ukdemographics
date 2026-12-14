import { expect, it } from "vitest";
import { changeGroups } from "../src/lib/change-areas";
import { areaHeadline } from "../src/lib/area-headline";
import { CHANGE_GROUP_TITLE_MAX, changeGroupTitle } from "../src/lib/change-group-title";

// Region, Wales and county population change titles fit a search result whole
// (12 December 2026 audit: they ran to 104 characters), and lead with the plain name and
// the mid-year figure the page opens with (December 2026).
it("every region and county population change title is 85 characters or fewer and leads with the figure", () => {
  const groups = changeGroups();
  expect(groups.length).toBeGreaterThan(20);
  for (const g of groups) {
    const h = areaHeadline(g.code, g.members, g.name);
    const t = changeGroupTitle(g.name, h);
    expect(t.startsWith(`${g.name} population change: ${h.population.toLocaleString("en-GB")} at mid-${h.year}`), t).toBe(true);
    expect(t.endsWith(" | UK Demographics")).toBe(true);
    expect(t.length, t).toBeLessThanOrEqual(CHANGE_GROUP_TITLE_MAX);
  }
});
