/**
 * The v8.1 publish date is set in one place (src/lib/v81-publish.ts). These checks hold
 * every surface that carries it to that constant, so moving the date is one edit.
 * scripts/check/published-projection-levels.mjs fails if the token reaches a built page.
 */
import { UK_PUBLISH_TOKEN } from "../src/lib/uk-release";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { V81_PUBLISH_DATE, V81_PUBLISH_TOKEN, fillPublishDate, v81PublishDay } from "../src/lib/v81-publish";
import { RELEASES } from "../src/lib/releases";

const FINDINGS = path.resolve("src/content/findings");
const findings = fs.readdirSync(FINDINGS).filter((f) => f.endsWith(".md"));
const read = (f: string) => fs.readFileSync(path.join(FINDINGS, f), "utf8");

describe("model v8.1 publish date", () => {
  it("is an ISO date and reads as the copy writes dates", () => {
    expect(V81_PUBLISH_DATE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(v81PublishDay("2026-12-14")).toBe("14 December 2026");
    expect(v81PublishDay("2027-01-07")).toBe("7 January 2027");
    expect(fillPublishDate(`Correction, ${V81_PUBLISH_TOKEN}.`)).toBe(`Correction, ${v81PublishDay()}.`);
  });

  it("dates every finding that carries a v8.1 correction by the token, in its text and its updated field", () => {
    const dated = findings.filter((f) => read(f).includes(V81_PUBLISH_TOKEN));
    expect(dated.length).toBeGreaterThan(0);
    for (const f of dated) {
      const text = read(f);
      // `updated` is the token, unless the finding was corrected again after the publish day:
      // then it is that later date, and a notice on the page carries the same day.
      const updated = text.match(/^updated: "(.*)"$/m)?.[1] ?? "";
      if (updated === UK_PUBLISH_TOKEN) expect(text, f).toContain(`> **Correction, ${UK_PUBLISH_TOKEN}.**`);
      else if (updated !== V81_PUBLISH_TOKEN) {
        expect(updated > V81_PUBLISH_DATE, `${f} updated ${updated}`).toBe(true);
        expect(text, f).toContain(`> **Correction, ${v81PublishDay(updated)}.**`);
      }
      expect(text, f).toContain(`> **Correction, ${V81_PUBLISH_TOKEN}.**`);
      expect(text, f).toMatch(updated === UK_PUBLISH_TOKEN ? /^model_version: "v8\.2"$/m : /^model_version: "v8\.1"$/m);
    }
  });

  it("gives no finding on model v8.1 a typed date for that correction", () => {
    for (const f of findings) {
      const text = read(f);
      if (!/^model_version: "v8\.1"$/m.test(text)) continue;
      expect(text, f).not.toMatch(/Correction, \d{1,2} \w+ \d{4}\.\*\*[^\n]*model v8\.1/);
    }
  });

  it("dates the model v8.1 release entry by the constant", () => {
    const entry = RELEASES.find((r) => /model v8\.1/i.test(r.title));
    expect(entry, "release entry for model v8.1").toBeTruthy();
    expect(entry!.date).toBe(V81_PUBLISH_DATE);
  });
});
