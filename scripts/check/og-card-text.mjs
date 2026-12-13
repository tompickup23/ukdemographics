/**
 * Text on the route share cards (dist/og/**) stays inside the card's padding, checked over
 * every card of the built site. Run after `BUILD_OG=1 npm run build`.
 *
 * src/pages/og/[...slug].png.ts lays every card out in a 1200 by 630 box with 70 px of
 * padding left and right and 60 px top and bottom. Satori decides where lines break from
 * its own measure of the text, so a change in how it shapes text (satori 0.33 moved to
 * HarfBuzz; 0.49.1 changed letter-spacing) can move a line past the margin with no error.
 * This reads each card's pixels and fails when anything other than the background is
 * drawn outside x 66 to 1130 or y 60 to 570: the rightmost ink of the eyebrow, the
 * headline and the footer tagline must all end by x 1130. The left edge allows 4 px for
 * glyphs that hang into the margin, as the serif J of "Jarrow" does by 2 px.
 *
 *   node scripts/check/og-card-text.mjs [--dist dist]
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const i = process.argv.indexOf("--dist");
const OG = path.join(path.resolve(i >= 0 ? process.argv[i + 1] : "dist"), "og");
const BG = [0x0f, 0x13, 0x17];
const INK = 40; // largest channel difference from the background that still counts as background
const BOX = { left: 66, right: 1130, top: 60, bottom: 570 };

if (!existsSync(OG)) {
  console.error(`og-card-text: ${OG} does not exist. Build with BUILD_OG=1 first.`);
  process.exit(1);
}

function walk(dir) {
  return readdirSync(dir).sort().flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return walk(full);
    return name.endsWith(".png") ? [full] : [];
  });
}

const failures = [];
const files = walk(OG);
const extent = { left: Infinity, right: -1, top: Infinity, bottom: -1 };
for (const file of files) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels: C } = info;
  let left = W, right = -1, top = H, bottom = -1;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const p = (y * W + x) * C;
      if (Math.max(Math.abs(data[p] - BG[0]), Math.abs(data[p + 1] - BG[1]), Math.abs(data[p + 2] - BG[2])) > INK) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  const rel = path.relative(OG, file);
  if (right < 0) { failures.push(`${rel}: nothing drawn`); continue; }
  if (left < BOX.left || right > BOX.right || top < BOX.top || bottom > BOX.bottom) {
    failures.push(`${rel}: drawn from x ${left} to ${right}, y ${top} to ${bottom}; the box is x ${BOX.left} to ${BOX.right}, y ${BOX.top} to ${BOX.bottom}`);
  }
  extent.left = Math.min(extent.left, left); extent.right = Math.max(extent.right, right);
  extent.top = Math.min(extent.top, top); extent.bottom = Math.max(extent.bottom, bottom);
}

if (files.length === 0) failures.push(`no PNG found under ${OG}`);
if (failures.length) {
  console.error(`og-card-text: ${failures.length} of ${files.length} cards draw outside the padding`);
  for (const line of failures) console.error(`  ${line}`);
  process.exit(1);
}
console.log(`og-card-text: all ${files.length} cards drawn inside x ${extent.left} to ${extent.right}, y ${extent.top} to ${extent.bottom}`);
