import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
const html = readFileSync('dist/maps/index.html','utf8');
const scripts = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map(m=>m[1]).filter(s=>s.startsWith('/'));
const styles = [...html.matchAll(/<link[^>]*href="([^"]+\.css)"/g)].map(m=>m[1]).filter(s=>s.startsWith('/'));
// Since R851 (December 2026) /maps/ is on BaseLayout, so it loads the site CSS and header
// script every hub page loads and caches. Those are reported, not budgeted here: the budget
// is for what this page adds. It rose from 30 to 34 KB for the header, menu and footer markup
// the layout puts in the page and the range column on projected years.
const shared = new Set();
for (const page of ['places/index.html', 'population-change/index.html']) {
  const other = readFileSync(join('dist', page), 'utf8');
  for (const m of other.matchAll(/(?:src|href)="\/(_astro\/[^"]+\.(?:js|css))"/g)) shared.add(m[1]);
}
const files = ['maps/index.html',...new Set([...scripts,...styles].map(s=>s.slice(1)))];
const gz = (f) => gzipSync(readFileSync(join('dist',f))).length;
const own = files.filter((f) => !shared.has(f));
const size = own.reduce((n,f)=>n+gz(f),0);
const sharedSize = files.filter((f) => shared.has(f)).reduce((n,f)=>n+gz(f),0);
console.log(`National map first load HTML, scripts and CSS of its own: ${size} gzipped bytes; site layout assets shared with other pages: ${sharedSize}`);
if (size > 34*1024) throw new Error('National map exceeds 34 KB');
for(const f of readdirSync('dist/maps/data')) {
  const bytes=gzipSync(readFileSync(join('dist/maps/data',f))).length;
  console.log(`${f}: ${bytes} gzipped bytes`);
  if(bytes>60*1024) throw new Error(`${f} exceeds 60 KB`);
}
