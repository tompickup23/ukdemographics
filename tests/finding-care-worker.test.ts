import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import src from "./fixtures/care-worker-sources.json";

/**
 * The care worker finding was rewritten on 13 December 2026 after a check found
 * its headline figures mislabelled (minor group 613 across all routes, called
 * SOC 6135), its rule dates wrong and its Skills for Care figures stale. Every
 * figure in it is held in the fixture with the cell or page it came from; this
 * test holds the prose to the fixture. Dated correction blockquotes are left
 * out: they record what the piece used to say.
 */

const raw = fs.readFileSync(path.resolve("src/content/findings/care-worker-collapse-2026.md"), "utf8");
const [, fm, bodyRaw] = raw.split(/^---$/m);
const field = (name: string) => {
  const m = fm.match(new RegExp(`^${name}:\\s*"?(.*?)"?$`, "m"));
  if (!m) throw new Error(`no ${name}`);
  return m[1];
};
const body = bodyRaw
  .split("\n")
  .filter((l) => !l.trimStart().startsWith(">"))
  .join("\n")
  .replace(/\*/g, "")
  .replace(/\s+/g, " ");
const fmt = (n: number) => n.toLocaleString("en-GB");
const occ = src.occ_d02;

describe("care worker finding: Home Office Occ_D02", () => {
  it("the year to June 2026 is the sum of its four quarters", () => {
    const q = occ.quarterly as Record<string, number>;
    expect(q["2025 Q3"] + q["2025 Q4"] + q["2026 Q1"] + q["2026 Q2"]).toBe(occ.year_to_june_2026);
  });

  it("unit groups add up to the minor group", () => {
    const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
    expect(sum(occ.unit_groups["2025"])).toBe(occ.annual["2025"]);
    expect(sum(occ.unit_groups.year_to_june_2026)).toBe(occ.year_to_june_2026);
  });

  it("headline, card and summary carry the right figures and label", () => {
    for (const text of [field("headline"), field("summary")]) {
      expect(text).toContain(fmt(occ.annual["2023"]));
      expect(text).toContain(fmt(occ.year_to_june_2026));
      expect(text).toMatch(/Health and Care Worker visas/);
      expect(text).toMatch(/caring personal services/);
    }
    expect(field("stat_value")).toBe(`${fmt(occ.annual["2023"])} to ${fmt(occ.year_to_june_2026)}`);
    expect(field("stat_label")).toMatch(/Health and Care Worker visas granted for caring personal services roles/);
    expect(field("source_label")).toMatch(/year ending June 2026, table Occ_D02/);
  });

  it("every year in the table matches the workbook", () => {
    for (const [year, value] of Object.entries(occ.annual)) {
      expect(body, year).toContain(`| ${year} | ${fmt(value)} |`);
    }
    expect(body).toContain(`| Year to June 2026 | ${fmt(occ.year_to_june_2026)} |`);
  });

  it("quarters and unit groups quoted in the prose match the workbook", () => {
    const q = occ.quarterly as Record<string, number>;
    expect(body).toContain(`${fmt(q["2023 Q3"])} in the third quarter of 2023, ${fmt(q["2023 Q4"])} in the fourth and ${fmt(q["2024 Q1"])} in the first quarter of 2024`);
    expect(body).toContain(`${q["2025 Q3"]} in the third quarter of 2025, ${q["2025 Q4"]} in the fourth, ${q["2026 Q1"]} in the first quarter of 2026 and ${q["2026 Q2"]} in the second`);
    const u = occ.unit_groups;
    expect(body).toContain(`${u.year_to_june_2026["6135"]} of the ${occ.year_to_june_2026} grants were for care workers and home carers and ${u.year_to_june_2026["6136"]} for senior care workers`);
    expect(body).toContain(`${fmt(u["2025"]["6135"])} and ${u["2025"]["6136"]} of ${fmt(occ.annual["2025"])}`);
    expect(body).toContain(`9,539 for 2024 and 3,172 for 2025`);
    expect(occ.previous_edition.annual["2024"]).toBe(9539);
    expect(occ.previous_edition.annual["2025"]).toBe(3172);
  });

  it("states what the table counts and keeps the modelled and provisional caveats", () => {
    expect(body).toMatch(/grants of entry clearance visas to main applicants who applied from outside the UK/);
    expect(body).toMatch(/not a record of entry/);
    expect(body).toMatch(/"are modelled estimates"/);
    expect(body).toMatch(/provisional/);
  });

  it("quotes the Home Office commentary as published", () => {
    expect(body).toContain("\"107,772 to 344\"");
    expect(src.home_office_commentary.ye_june_2026.quote).toContain("107,772 to 344");
    expect(body).toContain(`at ${src.home_office_commentary.ye_september_2026.value}`);
  });
});

describe("care worker finding: Immigration Rules", () => {
  it("dates each change from its own document", () => {
    expect(body).toMatch(/HC 1019, laid on 24 January 2022/);
    expect(body).toMatch(/took effect on 15 February 2022/);
    expect(body).toMatch(/HC 556, laid on 19 February 2024/);
    expect(body).toMatch(/into force on 11 March 2024/);
    expect(body).toMatch(/HC 997, laid on 1 July 2025/);
    expect(body).toMatch(/from 22 July 2025/);
    expect(body).toMatch(/until 22 July 2028/);
  });

  it("quotes the memoranda verbatim", () => {
    expect(body).toContain(src.rules["HC 556"].quote);
    for (const q of src.rules["HC 997"].quotes) expect(body).toContain(q);
  });

  it("no longer says the route was closed outright or dependants banned in February", () => {
    expect(raw).not.toMatch(/No phase-down|kill shot|banned all international recruitment/);
    expect(body).not.toMatch(/February 2024[^.]*dependants/);
  });
});

describe("care worker finding: Skills for Care", () => {
  const s = src.skills_for_care.size_and_structure_2026;
  const st = src.skills_for_care.state_of_2026;
  it("international recruits by year", () => {
    const r = s.international_recruits;
    expect(body).toContain(`${fmt(r["2023/24"])} such recruits in 2023/24, ${fmt(r["2024/25"])} in 2024/25 and ${fmt(r["2025/26"])} in 2025/26 (Chart 7, page ${r.page})`);
    expect(body).toContain(`${fmt(s.health_and_care_visa_recruits_2025_26.value)} came on the Health and Care Worker visa`);
    expect(body).toContain(`${s.health_and_care_visa_recruits_2025_26.other_routes_pct}% came by other routes "${s.health_and_care_visa_recruits_2025_26.quote}"`);
    expect(body).not.toMatch(/44,000/);
  });

  it("workforce, vacancy and projection figures", () => {
    expect(body).toContain(`${s.posts_2025_26.total} posts in adult social care, of which ${s.posts_2025_26.filled} were filled and ${fmt(s.posts_2025_26.vacant)} vacant`);
    expect(body).toContain(`vacancy rate of ${s.vacancy_rate["2025/26"]}, the lowest since ${s.vacancy_rate.lowest_since}, down from ${s.vacancy_rate["2024/25"]} in 2024/25 and a peak of ${s.vacancy_rate["2021/22"]} in 2021/22`);
    expect(body).toContain(`${fmt(s.british_nationality_posts_fall["2025/26"])} fewer posts filled by people of British nationality`);
    expect(body).toContain(`${fmt(s.projection_2040.extra_posts)} extra posts by 2040, ${s.projection_2040.pct} more`);
    expect(body).toContain(s.projection_2040.quote);
    expect(body).not.toMatch(/470,000|target/);
  });

  it("pay", () => {
    const p = st.median_care_worker_hourly_pay_march_2026;
    expect(body).toContain(`${p.value} in March 2026, ${p.gap} above the National Living Wage of ${p.nlw}`);
    expect(body).toContain(`rose to ${st.nlw_april_2026.value} on 1 April 2026`);
    expect(body).toContain(`${st.below_new_nlw.pct} of independent sector workers were paid less than that rate, around ${fmt(st.below_new_nlw.posts)} filled posts`);
    expect(body).toContain(`${fmt(st.posts_filled_on_visa_march_2026.value)} posts were filled`);
    expect(body).not.toMatch(/£11\.50|£4 to £6|30 to 50 percent/);
  });
});

describe("care worker finding: house rules", () => {
  it("names offices, not people", () => {
    expect(raw).not.toMatch(/Cleverly|Cooper|Mahmood|Braverman/);
  });
  it("is dated", () => {
    expect(field("updated")).toBe("2026-12-13");
    expect(raw).toMatch(/^> \*\*Correction, 13 December 2026\.\*\*/m);
    expect(raw).not.toMatch(/Under review/);
  });
});
