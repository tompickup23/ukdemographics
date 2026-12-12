import { expect, it } from "vitest";
import { changeGroups } from "../src/lib/change-areas";
import { CHANGE_GROUP_TITLE_MAX, changeGroupTitle } from "../src/lib/change-group-title";

// Region, Wales and county population change titles fit a search result whole
// (12 December 2026 audit: they ran to 104 characters).
it("every region and county population change title is 85 characters or fewer", () => {
  const groups = changeGroups();
  expect(groups.length).toBeGreaterThan(20);
  for (const g of groups) {
    const t = changeGroupTitle(g.name);
    expect(t.startsWith(`${g.name} population change`)).toBe(true);
    expect(t.endsWith(" | UK Demographics")).toBe(true);
    expect(t.length, t).toBeLessThanOrEqual(CHANGE_GROUP_TITLE_MAX);
  }
});
