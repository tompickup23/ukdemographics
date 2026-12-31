import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import { satteri } from "@astrojs/markdown-satteri";
import { publishDatePlugin } from "./src/lib/markdown-publish-date.ts";

// Natural place URLs that returned 404 (roadmap R360): /places/bristol/ for the
// page built at /places/bristol-city-of/, and so on. The list and its source
// are in src/data/lookups/place-identities.json; the target is the slug the
// place page is built at, from the same rule as slugifyAreaName in
// src/lib/site.ts. tests/place-names.test.ts checks every stub lands on a
// built page and shadows none.
const placeIdentities = JSON.parse(fs.readFileSync(new URL("./src/data/lookups/place-identities.json", import.meta.url), "utf8"));
const placeAreas = JSON.parse(fs.readFileSync(new URL("./src/data/live/ethnic-projections.json", import.meta.url), "utf8")).areas;
const placeSlug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const placeRedirects = Object.fromEntries(
  Object.entries(placeIdentities.redirects).map(([from, code]) => [from, `/places/${placeSlug(placeAreas[code].areaName)}/`])
);

// UKD_UK_FIXTURE=<name> builds the site on one of the invented UK projection fixtures
// (tests/fixtures/uk-projections/make.mjs), to work on the pages of the UK release before
// its figures exist. The three projection files are swapped wherever they are imported, and
// the marker goes into every built page, where scripts/check/ and a reader both find it.
// CI and deploy never set it, and with it unset nothing below adds anything to the build.
async function ukFixture(name) {
  const { FIXTURE_FILES, MARKER, writeFixture } = await import("./tests/fixtures/uk-projections/make.mjs");
  const written = writeFixture(name);
  const swap = Object.entries(FIXTURE_FILES).map(([part, file]) => ({
    find: new RegExp(`^(?:.*/)?data/live/${file.replace(".", "\\.")}$`),
    replacement: written[part],
  }));
  const banner = `<aside aria-label="Test build"><p>${MARKER}</p></aside>`;
  return {
    vite: { resolve: { alias: swap } },
    integrations: [{
      name: "uk-fixture-marker",
      hooks: {
        "astro:build:done": ({ dir }) => {
          const root = fileURLToPath(dir);
          for (const file of fs.readdirSync(root, { recursive: true })) {
            if (!file.endsWith(".html")) continue;
            const page = path.join(root, file), html = fs.readFileSync(page, "utf8");
            const end = html.lastIndexOf("</body>");
            fs.writeFileSync(page, end < 0 ? html + banner : html.slice(0, end) + banner + html.slice(end));
          }
        },
      },
    }],
  };
}
const fixture = process.env.UKD_UK_FIXTURE ? await ukFixture(process.env.UKD_UK_FIXTURE) : {};

export default defineConfig({
  ...fixture,
  site: "https://ukdemographics.co.uk",

  // Astro 7 changed the default to "jsx", which applies JSX whitespace rules:
  // a line break between text and a `{expression}` or a tag is removed, so
  // "runs\n{share}" published as "runs56.0%" on 320 pages. `true` is the
  // Astro 6 behaviour: whitespace is collapsed, never removed between words.
  // scripts/check/published-spacing.mjs fails the build checks if it returns.
  compressHTML: true,

  // Fills the model v8.1 publish date (src/lib/v81-publish.ts) and the UK release date
  // (src/lib/uk-release.ts) into the findings' text.
  markdown: { processor: satteri({ mdastPlugins: [publishDatePlugin] }) },

  redirects: {
    // Parent paths that hold nothing but one council list. A stub, not a thin index page.
    "/population/": "/population/by-council/",
    "/median-age/": "/median-age/by-council/",
    "/population-density/": "/population-density/by-council/",
    "/life-expectancy/": "/life-expectancy/by-council/",

    // The body of this finding was corrected to 86 on 13 August 2026, but the
    // slug still said 109 and the slug is what gets shared, linked and indexed.
    // A reader arriving from a search result or a pasted link saw a URL making
    // a claim the page itself retracts. Renamed, with the old URL preserved
    // here: GitHub Pages serves no server-side redirects, so Astro emits a
    // meta-refresh page with a canonical tag at the old path, which is what
    // search engines treat as a permanent move on a static host.
    "/findings/109-areas-minority-wbi-2051/":
      "/findings/86-areas-minority-wbi-2051/",

    // Same again: the Blackburn slug said 2028 while the headline, the stat, the
    // summary and the threshold in the model all said 2027.
    "/findings/blackburn-minority-wb-2028/":
      "/findings/blackburn-minority-wb-2027/",

    // Shepway District Council was renamed Folkestone and Hythe on 1 April
    // 2018. E07000112 is unchanged, but ethnic-projections.json still carried
    // the pre-2018 name, so the place slug (derived from areaName) built as
    // /places/shepway/ eight years after the rename. Old URL preserved here:
    // GitHub Pages serves no server-side redirects, so Astro emits a
    // meta-refresh page with a canonical tag at the old path, which is what
    // search engines treat as a permanent move on a static host.
    "/places/shepway/":
      "/places/folkestone-and-hythe/",

    ...placeRedirects,
  },
});
