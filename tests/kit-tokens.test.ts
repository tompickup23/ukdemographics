import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALIASES_PATH, CSS_PATH, TOKENS_PATH, names, splice } from "../scripts/build/splice-kit-tokens.mjs";

const css = readFileSync(CSS_PATH, "utf8");
const tokens = readFileSync(TOKENS_PATH, "utf8");
const aliases = readFileSync(ALIASES_PATH, "utf8");

describe("Estate Kit token block", () => {
  it("global.css holds the vendored kit's token and alias blocks, spliced", () => {
    expect(splice(css, tokens, aliases)).toBe(css);
    expect(css).toContain(tokens.trim());
    expect(css).toContain(aliases.trim());
  });

  it("keeps the font imports above the token block and nothing from the clawd template", () => {
    const start = css.indexOf("/* estate-tokens:start");
    expect(css.slice(0, start).match(/@import/g)).toHaveLength(3);
    expect(css.slice(start)).not.toContain("@import");
    expect(css).not.toContain("tokens.css.tmpl");
  });

  it("refuses a splice that would lose a name, or an import below the block", () => {
    const extra = css.replace("/* estate-tokens:end */", "  --only-here: 1px;\n/* estate-tokens:end */");
    expect(() => splice(extra, tokens, aliases)).toThrow(/--only-here/);
    const late = `${css}\n@import "x.css";\n`;
    expect(() => splice(late, tokens, aliases)).toThrow(/@import/);
  });

  it("defines every name the kit block defines", () => {
    const defined = names(css);
    for (const n of names(tokens)) expect(defined.has(n), n).toBe(true);
  });
});
