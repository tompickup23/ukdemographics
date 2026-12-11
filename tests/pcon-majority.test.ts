import { describe, expect, it } from "vitest";
import rawPcon from "../src/data/live/pcon-dataset.json";
import { HELD_MAJORITY, majorityFromShares } from "../scripts/lib/pcon-majority.mjs";

// The majority is computed from unrounded shares and rounded once (correction of
// 10 December 2026). Before then it was stored to two places and the page rounded
// it again, so Ynys Môn's 1.952 points showed as 1.9.
type Ge = { shares: Record<string, number>; totalVotes: number | null; majorityPp: number | null };
const file = rawPcon as unknown as { pcons: Record<string, { slug: string; ge2024: Ge }>; corrections?: Array<{ date: string }> };
const pcons = Object.values(file.pcons);
const topTwo = (ge: Ge) => Object.values(ge.shares).sort((a, b) => b - a);

describe("majority rounding", () => {
  it("rounds the unrounded difference once", () => {
    // Ynys Môn as held: 10,590 and 9,953 of 32,628 valid votes (House of Commons
    // Library candidacies.csv, general election 2024, read 10 December 2026).
    expect(majorityFromShares(10590 / 32628, 9953 / 32628)).toBe(2);
    expect(majorityFromShares(0.32456785582934905, 0.30504474684320215)).toBe(2);
    // Rounding 1.952 to 1.95 and then to one place gives 1.9; that is the old defect.
    expect(Number((1.95).toFixed(1))).not.toBe(majorityFromShares(10590 / 32628, 9953 / 32628));
  });

  it("stores every majority at the one place shown, from the unrounded shares, except the held seats", () => {
    for (const [code, p] of Object.entries(file.pcons)) {
      const [w, r] = topTwo(p.ge2024);
      if (HELD_MAJORITY[code as keyof typeof HELD_MAJORITY]) {
        expect(p.ge2024.majorityPp, p.slug).toBe(Number(((w - r) * 100).toFixed(2)));
        continue;
      }
      expect(p.ge2024.majorityPp, p.slug).toBe(majorityFromShares(w, r));
      expect(Number(p.ge2024.majorityPp!.toFixed(1)), p.slug).toBe(p.ge2024.majorityPp);
    }
  });

  it("shows Ynys Môn's majority as 2.0", () => {
    const ynys = pcons.find((p) => p.slug === "ynys-mon")!;
    expect(ynys.ge2024.totalVotes).toBe(32628);
    expect(ynys.ge2024.majorityPp!.toFixed(1)).toBe("2.0");
  });

  it("holds exactly the 13 seats whose shares combine independent candidates, and records the correction", () => {
    expect(Object.keys(HELD_MAJORITY)).toHaveLength(13);
    for (const [code, slug] of Object.entries(HELD_MAJORITY)) expect(file.pcons[code]?.slug).toBe(slug);
    expect(file.corrections?.map((c) => c.date)).toContain("2026-12-10");
  });
});
