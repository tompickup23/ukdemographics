/**
 * The files whose last change dates a hub or static page in the sitemap.
 *
 * Rule: a page is dated by the last commit to its own source file, to the data files
 * under src/data/ it reads (imported by the page itself, or by a module under src/lib/
 * that the page imports), and to the few modules named in PAGE_CONTENT below that hold
 * the page's own words. Shared code (the layout, site.ts, components used on many pages)
 * does not count, so one template edit does not re-date every hub. Nothing here is the
 * build date: the sitemap reads git history (src/pages/sitemap.xml.ts, lastCommitDate),
 * and with no history the page goes without a lastmod.
 */
import fs from "node:fs";
import path from "node:path";

/** Modules that hold a page's own content rather than shared code. */
const PAGE_CONTENT: Record<string, string[]> = {
  "/methodology/": ["src/components/methodology"],
  "/releases/": ["src/lib/releases.ts", "src/lib/release-entries"],
  "/maps/": ["src/lib/map/indicators.ts"],
};

/** The source file of a static page, from its address. */
export function pageSourceFile(urlPath: string, root = process.cwd()): string | null {
  const bare = urlPath.replace(/^\/|\/$/g, "");
  const candidates = bare === "" ? ["src/pages/index.astro"] : [`src/pages/${bare}.astro`, `src/pages/${bare}/index.astro`];
  return candidates.find((f) => fs.existsSync(path.join(root, f))) ?? null;
}

const IMPORT = /^\s*import\s[^;]*?from\s+["']([^"']+)["']/gm;

function importsOf(file: string, root: string): string[] {
  const src = fs.readFileSync(path.join(root, file), "utf8");
  const out: string[] = [];
  for (const m of src.matchAll(IMPORT)) {
    const spec = m[1];
    if (!spec.startsWith(".")) continue;
    let resolved = path.normalize(path.join(path.dirname(file), spec));
    if (!/\.(json|ts|mjs|js|astro)$/.test(resolved)) {
      const withTs = ["ts", "mjs", "js"].map((e) => `${resolved}.${e}`).find((f) => fs.existsSync(path.join(root, f)));
      if (!withTs) continue;
      resolved = withTs;
    }
    out.push(resolved.split(path.sep).join("/"));
  }
  return out;
}

/** Data files under src/data/ the page reads, directly or through a src/lib module it imports. */
export function pageDataFiles(file: string, root = process.cwd()): string[] {
  const data = new Set<string>();
  for (const dep of importsOf(file, root)) {
    if (dep.startsWith("src/data/")) data.add(dep);
    else if (dep.startsWith("src/lib/") && /\.(ts|mjs|js)$/.test(dep) && fs.existsSync(path.join(root, dep))) {
      for (const inner of importsOf(dep, root)) if (inner.startsWith("src/data/")) data.add(inner);
    }
  }
  return [...data].sort();
}

/** Every file that dates the page: its source, the data it reads and its own content modules. */
export function staticPageSources(urlPath: string, root = process.cwd()): string[] | null {
  const file = pageSourceFile(urlPath, root);
  if (!file) return null;
  return [file, ...pageDataFiles(file, root), ...(PAGE_CONTENT[urlPath] ?? [])];
}
