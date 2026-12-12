import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findRunOns, visibleText } from "../scripts/check/published-spacing.mjs";

const hits = (html: string): string[] => findRunOns(visibleText(html));

describe("published spacing check", () => {
  it("catches the run-ons Astro's jsx whitespace mode published", () => {
    expect(hits("<p>from 77.9% at the 2021 Census to49.2% in 2051.</p>")).toHaveLength(1);
    expect(hits("<p>and 2061 the255 it reaches at all</p>")).toHaveLength(1);
    expect(hits("<p>the share runs56.0% in 2051</p>")).toHaveLength(1);
    expect(hits("<p>model, currentlyv8.0, which</p>")).toHaveLength(1);
    expect(hits("<p>across 255areas</p>")).toHaveLength(1);
  });

  it("catches a run-on across an inline tag on one side", () => {
    expect(hits("<p>from<strong>77.9%</strong> in 2021</p>")).toHaveLength(1);
    expect(hits("<span>2031<span class=\"badge\">proj</span></span>")).toHaveLength(1);
  });

  it("lets codes, labels, units and separate elements through", () => {
    const fine = [
      "<p>Burnley (E07000117) from Census table TS021 and KS201EW.</p>",
      "<p>The LAD24 to CTY24 lookup, mid-2025, model v8.0.</p>",
      "<p>The 2nd, 21st and 3rd largest; the 1990s; 11.7pp; 4.2bn; 12m.</p>",
      "<span>Labour</span><span>40.7%</span>",
      "<td>Bristol, City of</td><td>47.1%</td>",
      "<p>See https://example.org/occ77migrant.pdf and ~uctpb21/paper.</p>",
      "<p>A Brexit variant (Leeds1) and an ONS-aligned variant (Leeds2).</p>",
      "<script>const a='to49';</script><style>.x2{}</style>",
    ];
    for (const html of fine) expect(hits(html), html).toEqual([]);
  });

  it("runs in both workflows, straight after the dash check", () => {
    for (const workflow of ["site-checks.yml", "deploy.yml"]) {
      const text = readFileSync(`.github/workflows/${workflow}`, "utf8");
      expect(text, workflow).toContain(
        "- run: node scripts/check/published-dashes.mjs\n      - run: node scripts/check/published-spacing.mjs",
      );
    }
  });
});
