import { describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkDist, isRedirectStub, missingParts, SHELL_PARTS } from "../scripts/check/site-shell.mjs";

// The shell as BaseLayout renders it, cut to the parts the check looks for.
const SHELL = [
  '<header class="site-header shell" data-astro-cid-x>',
  '<nav class="site-nav-mega desktop-nav" aria-label="Primary"></nav>',
  '<button class="mobile-menu-btn" type="button" data-mobile-menu-toggle aria-label="Open menu" aria-expanded="false"></button>',
  "</header>",
  '<nav class="mobile-drawer-panel" aria-label="Mobile navigation"></nav>',
  '<main id="main-content"></main>',
  '<footer class="shell footer"></footer>'
].join("\n");

const page = (body: string) => `<!DOCTYPE html><html><head><title>t</title></head><body>${body}</body></html>`;

describe("site shell check", () => {
  it("finds every part of the shell in a page built from BaseLayout", () => {
    expect(missingParts(page(SHELL))).toEqual([]);
  });

  it("names each missing part", () => {
    expect(missingParts(page('<main id="main-content"></main>'))).toEqual(SHELL_PARTS.map(([name]) => name));
    expect(missingParts(page(SHELL.replace('aria-label="Primary"', "")))).toEqual(["primary navigation"]);
  });

  it("skips a meta refresh redirect stub but not a page that merely has one", () => {
    const stub = '<!DOCTYPE html><html><head><meta http-equiv="refresh" content="0;url=/places/"></head><body><a href="/places/">/places/</a></body></html>';
    expect(isRedirectStub(stub)).toBe(true);
    expect(isRedirectStub(page(SHELL))).toBe(false);
    expect(isRedirectStub(page(`<meta http-equiv="refresh" content="60">${SHELL}`))).toBe(false);
  });

  it("checks every index.html and 404.html under a dist folder", () => {
    const dist = mkdtempSync(join(tmpdir(), "site-shell-"));
    mkdirSync(join(dist, "maps"), { recursive: true });
    mkdirSync(join(dist, "old"), { recursive: true });
    writeFileSync(join(dist, "index.html"), page(SHELL));
    writeFileSync(join(dist, "404.html"), page(SHELL));
    writeFileSync(join(dist, "maps", "index.html"), page('<main id="main-content"></main><footer class="shell footer"></footer>'));
    writeFileSync(join(dist, "old", "index.html"), '<html><head><meta http-equiv="refresh" content="0;url=/"></head><body></body></html>');
    const { problems, pages, redirects } = checkDist(dist);
    expect(pages).toBe(3);
    expect(redirects).toBe(1);
    expect(problems).toEqual(["/maps/: no site header, no primary navigation, no mobile menu button, no mobile navigation"]);
  });

  it("is run on the built site in both workflows, in the same place", () => {
    for (const wf of [".github/workflows/site-checks.yml", ".github/workflows/deploy.yml"]) {
      const text = readFileSync(wf, "utf8");
      expect(text).toMatch(/run: node scripts\/check\/site-shell\.mjs\n\s+- run: node scripts\/check\/place-map-weight\.mjs/);
    }
  });
});
