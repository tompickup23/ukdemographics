import { describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  constituencySisterLinks,
  councilElectionsUrl,
  loadSisterLinks,
  SISTER_HOSTS,
  SISTER_NOTE,
  sisterHeading,
  snapshotAgeDays,
  snapshotUsable,
} from "../src/lib/sister-links";
import { isCouncilAddress, robotsAllows, sitemapLocs, SOURCES, USER_AGENT } from "../scripts/fetch/fetch-sister-snapshots.mjs";
import aliasFile from "../src/data/lookups/ukelections-council-aliases.json";
import { buildCouncilLinks, buildSisterLinks, placeCouncils, SNAPSHOT_MAX_AGE_DAYS } from "../scripts/build/build-sister-links.mjs";
import { checkDist } from "../scripts/check/sister-links.mjs";
import { getAllPcons } from "../src/lib/pcon-data";
// The links cover Great Britain's seats (pcon-dataset.json); Northern Ireland's 18 have none yet.
import { GB_PCON_COUNT, PLACE_COUNT } from "../src/lib/coverage";

const snapshot = JSON.parse(readFileSync("src/data/live/sister-sites-snapshot.json", "utf8"));
const links = loadSisterLinks() as any;
const pcons = getAllPcons().map(({ code, name, slug }) => ({ code, name, slug }));
const known = new Set<string>(Object.values(snapshot.sites).flatMap((s: any) => s.urls));
const allLinkUrls = (): string[] =>
  Object.values(links.constituencies).flatMap((r: any) => [r.ukelections, r.ukplaces]).filter(Boolean);
const DASHES = /[–—]| - /;

describe("sitemap snapshot", () => {
  it(`is no older than ${SNAPSHOT_MAX_AGE_DAYS} days`, () => {
    // When this fails, run scripts/fetch/fetch-sister-snapshots.mjs and then
    // scripts/build/build-sister-links.mjs. The build itself only drops the links.
    expect(links.snapshot_accessed_on).toBe(snapshot.accessed_on);
    expect(links.snapshot_max_age_days).toBe(SNAPSHOT_MAX_AGE_DAYS);
    expect(snapshotAgeDays()).toBeGreaterThanOrEqual(0);
    expect(snapshotAgeDays()).toBeLessThanOrEqual(SNAPSHOT_MAX_AGE_DAYS);
  });

  it("records every file read with URL, access time and sha256, on the two sites only, sitemaps and robots.txt only", () => {
    const allowed = new Set(Object.values(SOURCES).map((s: any) => new URL(s.origin).hostname));
    expect([...allowed].sort()).toEqual(["ukelections.co.uk", "ukplaces.co.uk"]);
    expect(snapshot.files.length).toBeGreaterThanOrEqual(4);
    for (const f of snapshot.files) {
      expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(Number.isNaN(Date.parse(f.accessed_at))).toBe(false);
      expect(f.status).toBe(200);
      expect(allowed.has(new URL(f.url).hostname)).toBe(true);
      expect(new URL(f.url).pathname).toMatch(/^\/(robots\.txt|sitemap[a-z0-9-]*\.xml)$/);
    }
    // robots.txt is read before any sitemap on the same host.
    for (const s of Object.values(SOURCES) as any[]) {
      const order = snapshot.files.filter((f: any) => f.url.startsWith(s.origin)).map((f: any) => new URL(f.url).pathname);
      expect(order[0]).toBe("/robots.txt");
    }
    expect(snapshot.user_agent).toBe(USER_AGENT);
    expect(USER_AGENT).not.toMatch(/@|tom|pickup|http/i);
    expect(Object.keys(snapshot.sites).sort()).toEqual(Object.keys(SOURCES).sort());
  });

  it("keeps only constituency addresses from each sitemap", () => {
    for (const [key, s] of Object.entries<any>(snapshot.sites)) {
      expect(s.keep).toBe((SOURCES as any)[key].keep);
      expect(s.urls.length).toBe(s.url_count);
      for (const u of s.urls) expect(u.startsWith(`${s.origin}${s.keep}`)).toBe(true);
    }
  });
});

describe("robots.txt reading", () => {
  it("follows the agent's own group, else *, longest rule first", () => {
    const txt = "User-agent: *\nAllow: /\n\nUser-agent: ClaudeBot\nDisallow: /\n";
    expect(robotsAllows(txt, "/sitemap.xml")).toBe(true);
    expect(robotsAllows(txt, "/sitemap.xml", "ClaudeBot")).toBe(false);
    expect(robotsAllows("User-agent: *\nDisallow: /\nAllow: /sitemap", "/sitemap.xml")).toBe(true);
    expect(robotsAllows("User-agent: *\nDisallow: /", "/sitemap.xml")).toBe(false);
    expect(robotsAllows("User-agent: *\nDisallow: /*.xml$", "/sitemap.xml")).toBe(false);
    expect(robotsAllows("User-agent: *\nDisallow:", "/sitemap.xml")).toBe(true);
    expect(robotsAllows("", "/sitemap.xml")).toBe(true);
  });

  it("reads <loc> values from a sitemap and decodes &amp;", () => {
    expect(sitemapLocs("<urlset><url><loc> https://a.example/x?a=1&amp;b=2 </loc></url></urlset>")).toEqual(["https://a.example/x?a=1&b=2"]);
  });
});

describe("generated links", () => {
  it("is what the join gives from the committed snapshot and dataset", () => {
    const rebuilt = buildSisterLinks(snapshot, pcons);
    expect(rebuilt.constituencies).toEqual(links.constituencies);
    expect(rebuilt.unmatched).toEqual(links.unmatched);
    expect(rebuilt.counts).toEqual(links.counts);
  });

  it("gives every constituency a link or a recorded reason, on each site", () => {
    expect(Object.keys(links.constituencies)).toHaveLength(GB_PCON_COUNT);
    for (const p of pcons) {
      const row = links.constituencies[p.slug];
      expect(row?.code).toBe(p.code);
      for (const site of ["ukelections", "ukplaces"]) {
        const reason = links.unmatched.find((u: any) => u.slug === p.slug && u.site === site);
        expect(Boolean(row[site]) !== Boolean(reason)).toBe(true);
        if (reason) expect(reason.reason.length).toBeGreaterThan(10);
      }
    }
  });

  it("writes only addresses that are in the snapshot, on the two hosts", () => {
    const urls = allLinkUrls();
    expect(urls.filter((u) => !known.has(u))).toEqual([]);
    const hosts = new Set(Object.values(SISTER_HOSTS));
    for (const u of urls) expect(hosts.has(new URL(u).hostname)).toBe(true);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("matches the counts the file states", () => {
    const n = (site: string) => Object.values(links.constituencies).filter((r: any) => r[site]).length;
    expect(links.counts.ukelections).toBe(n("ukelections"));
    expect(links.counts.ukplaces).toBe(n("ukplaces"));
    expect(links.counts.constituency_pages).toBe(GB_PCON_COUNT);
  });

  it("joins by exact slug when the snapshot carries no codes, and the slug is this site's", () => {
    for (const [slug, row] of Object.entries<any>(links.constituencies)) {
      if (row.ukelections) expect(row.ukelections).toBe(`https://ukelections.co.uk/seats/parliament/${slug}/`);
      if (row.ukplaces) expect(row.ukplaces).toBe(`https://ukplaces.co.uk/constituencies/${slug}/`);
    }
    expect(links.constituencies["ynys-mon"].ukelections).toBe("https://ukelections.co.uk/seats/parliament/ynys-mon/");
  });

  it("does no fuzzy matching: an accented or near slug is not joined", () => {
    const fake = {
      accessed_on: "2026-12-10",
      files: [],
      sites: {
        ukelections: { origin: "https://ukelections.co.uk", keep: "/seats/parliament/", urls: ["https://ukelections.co.uk/seats/parliament/ynys-m%C3%B4n/"] },
        ukplaces: { origin: "https://ukplaces.co.uk", keep: "/constituencies/", urls: ["https://ukplaces.co.uk/constituencies/ynys-mon-2024/"] },
      },
    };
    const out: any = buildSisterLinks(fake, [{ code: "W07000112", name: "Ynys Môn", slug: "ynys-mon" }]);
    expect(out.constituencies["ynys-mon"].ukelections).toBeNull();
    expect(out.constituencies["ynys-mon"].ukplaces).toBeNull();
    expect(out.unmatched).toHaveLength(2);
  });

  it("joins on code first when a snapshot carries codes", () => {
    const fake = {
      accessed_on: "2026-12-10",
      files: [],
      sites: {
        ukelections: { origin: "https://ukelections.co.uk", keep: "/seats/parliament/", urls: ["https://ukelections.co.uk/seats/parliament/other-name/"], codes: { W07000112: "https://ukelections.co.uk/seats/parliament/other-name/" } },
        ukplaces: { origin: "https://ukplaces.co.uk", keep: "/constituencies/", urls: [] },
      },
    };
    const out: any = buildSisterLinks(fake, [{ code: "W07000112", name: "Ynys Môn", slug: "ynys-mon" }]);
    expect(out.constituencies["ynys-mon"].ukelections).toBe("https://ukelections.co.uk/seats/parliament/other-name/");
    expect(out.constituencies["ynys-mon"].ukelections_join).toBe("code");
  });

  it("refuses two different addresses for one constituency", () => {
    const fake = {
      accessed_on: "2026-12-10",
      files: [],
      sites: {
        ukelections: { origin: "https://ukelections.co.uk", keep: "/seats/parliament/", urls: ["https://ukelections.co.uk/seats/parliament/bath/", "https://ukelections.co.uk/seats/parliament/bath"] },
        ukplaces: { origin: "https://ukplaces.co.uk", keep: "/constituencies/", urls: [] },
      },
    };
    expect(() => buildSisterLinks(fake, [{ code: "E14001073", name: "Bath", slug: "bath" }])).toThrow(/conflicting/);
  });
});

describe("page wording and stale snapshot", () => {
  it("keeps the label wording fixed", () => {
    expect(constituencySisterLinks("ynys-mon", "Ynys Môn")).toEqual([
      { site: "ukelections", siteName: "UK Elections", url: "https://ukelections.co.uk/seats/parliament/ynys-mon/", label: "The Ynys Môn seat on UK Elections" },
      { site: "ukplaces", siteName: "UK Places", url: "https://ukplaces.co.uk/constituencies/ynys-mon/", label: "The Ynys Môn constituency on UK Places" },
    ]);
    expect(sisterHeading("Burnley")).toBe("Burnley on other UK data sites");
    expect(SISTER_NOTE).toBe("Separate sites, each with its own sources and update dates.");
    for (const text of [sisterHeading("Bath"), SISTER_NOTE, ...constituencySisterLinks("bath", "Bath").map((l) => l.label)]) {
      expect(text).not.toMatch(DASHES);
    }
  });

  it("drops every link, without failing, once the snapshot is past the limit", () => {
    const later = new Date(Date.parse(links.snapshot_accessed_on) + (SNAPSHOT_MAX_AGE_DAYS + 1) * 86_400_000).toISOString().slice(0, 10);
    expect(snapshotUsable(later)).toBe(false);
    expect(constituencySisterLinks("bath", "Bath", later)).toEqual([]);
  });

  it("never links Asylum Stats or AI DOGE from the generated file", () => {
    const raw = readFileSync("src/data/live/sister-links.json", "utf8") + readFileSync("src/data/live/sister-sites-snapshot.json", "utf8");
    for (const host of ["asylumstats.co.uk", "aidoge.co.uk", "ukpubliccontracts.co.uk"]) expect(raw).not.toContain(host);
  });
});

describe("rendered link check", () => {
  function fakeDist(pages: Record<string, string>) {
    const dir = mkdtempSync(join(tmpdir(), "ukd-sister-"));
    for (const [route, html] of Object.entries(pages)) {
      mkdirSync(join(dir, route), { recursive: true });
      writeFileSync(join(dir, route, "index.html"), html);
    }
    return dir;
  }

  it("passes snapshot links and the footer's home page links", () => {
    const dist = fakeDist({ "constituencies/bath": `<a href="${links.constituencies.bath.ukelections}">a</a><a href="https://ukelections.co.uk" rel="noopener">b</a>` });
    expect(checkDist(dist).problems).toEqual([]);
  });

  it("fails a constituency address outside the snapshot", () => {
    const dist = fakeDist({ "constituencies/bath": `<a href="https://ukplaces.co.uk/constituencies/not-a-seat/">a</a><a href="https://ukelections.co.uk/seats/parliament/not-a-seat/">b</a>` });
    expect(checkDist(dist).problems).toHaveLength(2);
  });
});

describe("UK Elections council pages", () => {
  const elections = snapshot.sites.ukelections;

  it("keeps council pages only: one segment under /seats/, never the parliament index or a ward", () => {
    const prefix = "https://ukelections.co.uk/seats/";
    for (const u of elections.council_urls) expect(isCouncilAddress(u, prefix)).toBe(true);
    expect(isCouncilAddress(`${prefix}parliament/`, prefix)).toBe(false);
    expect(isCouncilAddress(`${prefix}birmingham/shard-end/`, prefix)).toBe(false);
    expect(isCouncilAddress(prefix, prefix)).toBe(false);
  });

  it("is what the join gives, and every address is in the snapshot", () => {
    expect(links.councils).toEqual(buildCouncilLinks(snapshot, placeCouncils(), aliasFile.aliases));
    const known = new Set(elections.council_urls);
    for (const url of Object.values<string>(links.councils)) expect(known.has(url)).toBe(true);
    expect(links.council_counts).toEqual({ council_pages: PLACE_COUNT, ukelections: Object.keys(links.councils).length });
  });

  it("builds no address: a council whose slug the sitemap does not hold gets no link", () => {
    const fake = { sites: { ukelections: { origin: "https://ukelections.co.uk", council_prefix: "/seats/", council_urls: ["https://ukelections.co.uk/seats/city-of-somewhere/"] } } };
    expect(buildCouncilLinks(fake, [{ code: "E1", slug: "somewhere", plainSlug: null }])).toEqual({});
    expect(councilElectionsUrl("E07000117")).toBe("https://ukelections.co.uk/seats/burnley/");
    expect(councilElectionsUrl("E00000000")).toBeNull();
  });

  it("uses a hand-held alias only after the exact match, and only for an address in the snapshot", () => {
    expect(links.councils.E07000138).toBe("https://ukelections.co.uk/seats/city-of-lincoln/");
    const fake = { sites: { ukelections: { origin: "https://ukelections.co.uk", council_prefix: "/seats/", council_urls: ["https://ukelections.co.uk/seats/city-of-somewhere/", "https://ukelections.co.uk/seats/somewhere/"] } } };
    const c = [{ code: "E1", slug: "somewhere", plainSlug: null }];
    expect(buildCouncilLinks(fake, c, { E1: { slug: "city-of-somewhere" } })).toEqual({ E1: "https://ukelections.co.uk/seats/somewhere/" });
    const only = { sites: { ukelections: { ...fake.sites.ukelections, council_urls: ["https://ukelections.co.uk/seats/city-of-somewhere/"] } } };
    expect(buildCouncilLinks(only, c, { E1: { slug: "city-of-somewhere" } })).toEqual({ E1: "https://ukelections.co.uk/seats/city-of-somewhere/" });
    expect(() => buildCouncilLinks(only, c, { E1: { slug: "nowhere" } })).toThrow(/not in the UK Elections snapshot/);
    expect(() => buildCouncilLinks(only, c, { E9: { slug: "city-of-somewhere" } })).toThrow(/no council page/);
    for (const a of Object.values<any>(aliasFile.aliases)) expect(JSON.stringify(a)).not.toMatch(/[\u2013\u2014]/);
  });

  it("withholds the link once the snapshot is past the limit, and checks it in the built site", () => {
    const later = new Date(Date.parse(links.snapshot_accessed_on) + (SNAPSHOT_MAX_AGE_DAYS + 1) * 86_400_000).toISOString().slice(0, 10);
    expect(councilElectionsUrl("E07000117", later)).toBeNull();
    const dir = mkdtempSync(join(tmpdir(), "ukd-elections-"));
    writeFileSync(join(dir, "index.html"), `<a href="https://ukelections.co.uk/seats/burnley/">a</a><a href="https://ukelections.co.uk/seats/not-a-council/">b</a>`);
    expect(checkDist(dir).problems).toHaveLength(1);
  });
});
