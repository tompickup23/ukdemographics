// The sitemap dates the council population pyramid pages by
// src/data/lookups/council-pyramid-pages.json, not by the last commit to the shared
// pyramid code, so that a change to that code which leaves these pages as they were
// (the UK observed layer, PR 214) does not move 318 lastmod dates and resubmit them
// to IndexNow. This check holds the date to the output: it fingerprints what each
// built page says (title, description, JSON-LD and <main>, leaving out the header,
// footer and image tags that site-wide changes or BUILD_OG alter) and fails when the
// fingerprint differs from the one recorded with the date.
//
//   node scripts/check/council-pyramid-revision.mjs           check, after a build
//   node scripts/check/council-pyramid-revision.mjs --update  record today's date and the new fingerprint, where it changed
import fs from "node:fs";
import { createHash } from "node:crypto";

const RECORD = "src/data/lookups/council-pyramid-pages.json";
const councils = Object.keys(JSON.parse(fs.readFileSync("src/data/live/age-pyramids.json", "utf8")).areas).length;

// A council pyramid page sits below its council's profile; the UK, Great Britain, Scotland
// and Northern Ireland pyramids have no page above them, so they are not counted here.
// The 43 councils of Scotland and Northern Ireland (age-pyramids-uk.json) have pages of
// their own, in a second set below, so they are left out of this one: its fingerprint
// covers the councils of England and Wales only. Their slugs follow
// slugifyAreaName() in src/lib/site.ts.
const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const ukCouncils = JSON.parse(fs.readFileSync("src/data/live/age-pyramids-uk.json", "utf8")).areas;
const ukCouncilSlugs = new Set(Object.values(ukCouncils).map((a) => slugify(a.name)));
const pages = fs.readdirSync("dist/places", { withFileTypes: true })
  .filter((e) => e.isDirectory() && !ukCouncilSlugs.has(e.name) && fs.existsSync(`dist/places/${e.name}/population-pyramid/index.html`) && fs.existsSync(`dist/places/${e.name}/index.html`))
  .map((e) => e.name)
  .sort();
if (pages.length !== councils) throw new Error(`found ${pages.length} council pyramid pages, expected ${councils} (one per council in age-pyramids.json)`);

const pick = (html, re, what, page) => {
  const found = html.match(re);
  if (!found) throw new Error(`${page}: no ${what}`);
  return found.join("\n");
};
/** One sha256 over what each page says. `paths` are site paths with both slashes. */
function fingerprint(paths) {
  const hash = createHash("sha256");
  for (const path of paths) {
    const html = fs.readFileSync(`dist${path}index.html`, "utf8");
    hash.update(`${path}\n`);
    hash.update(pick(html, /<title>[\s\S]*?<\/title>/g, "title", path));
    hash.update(pick(html, /<meta name="description"[^>]*>/g, "description", path));
    hash.update(pick(html, /<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "JSON-LD", path));
    hash.update(pick(html, /<main[\s\S]*?<\/main>/g, "main", path));
  }
  return hash.digest("hex");
}

// The second set: the 32 Scottish council pages and the 43 pyramids of the Scottish and
// Northern Irish councils. They share their code with the 11 Northern Irish district
// pages, which carry NISRA's census count, so a change to those does not re-date these.
const scottish = Object.entries(ukCouncils).filter(([code]) => code.startsWith("S12")).map(([, a]) => slugify(a.name)).sort();
if (scottish.length !== 32 || ukCouncilSlugs.size !== 43) throw new Error(`found ${scottish.length} Scottish councils of ${ukCouncilSlugs.size}, expected 32 of 43`);
const SETS = [
  { record: RECORD, what: "council pyramid pages", paths: pages.map((slug) => `/places/${slug}/population-pyramid/`) },
  {
    record: "src/data/lookups/uk-council-pages.json",
    what: "Scottish council pages and Scottish and Northern Irish pyramids",
    paths: [...scottish.map((slug) => `/places/${slug}/`), ...[...ukCouncilSlugs].sort().map((slug) => `/places/${slug}/population-pyramid/`)],
  },
];

const update = process.argv.includes("--update");
const failures = [];
for (const set of SETS) {
  const record = JSON.parse(fs.readFileSync(set.record, "utf8"));
  const sha256 = fingerprint(set.paths);
  if (sha256 === record.sha256) {
    console.log(`${set.what}: ${set.paths.length} pages unchanged since ${record.revised}.`);
  } else if (update) {
    const today = new Date().toISOString().slice(0, 10);
    fs.writeFileSync(set.record, JSON.stringify({ ...record, revised: today, sha256 }, null, 2) + "\n");
    console.log(`${set.record}: revised ${today}, ${set.paths.length} pages, sha256 ${sha256}`);
  } else {
    failures.push(
      `The ${set.paths.length} ${set.what} changed, but ${set.record} still dates them ${record.revised}.\n` +
      `If the change is meant, run: node scripts/check/council-pyramid-revision.mjs --update\n` +
      `(recorded ${record.sha256}, built ${sha256})`
    );
  }
}
if (failures.length) throw new Error(failures.join("\n"));
