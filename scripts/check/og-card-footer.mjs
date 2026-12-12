/**
 * The footer on the route share cards (dist/og/**), checked over the built site. Run
 * after `BUILD_OG=1 npm run build`.
 *
 * Every card from src/pages/og/[...slug].png.ts ends with a footer: a rule in the accent
 * colour, the site address and a tagline. Satori 0.63 and later size boxes content-box by
 * default, which adds the card's padding to its canvas size and puts the footer below the
 * visible edge. Asylum Stats and UK Elections lost their footers that way in November
 * 2026 and nothing failed, because no check looked at the picture.
 *
 * This samples cards, checks each is 1200 by 630, and looks for the rule: a row in the
 * lower 30% of the card where the accent colour runs more than 60% of the width.
 *
 *   node scripts/check/og-card-footer.mjs [--dist dist]
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const i = process.argv.indexOf("--dist");
const OG = path.join(path.resolve(i >= 0 ? process.argv[i + 1] : "dist"), "og");
const ACCENT = [0x7b, 0x74, 0xf2];
const TOLERANCE = 10;
const PER_FOLDER = 3;

if (!existsSync(OG)) {
  console.error(`og-card-footer: ${OG} does not exist. Build with BUILD_OG=1 first.`);
  process.exit(1);
}

/** The first few PNGs in each folder under dist/og, so every card family is sampled. */
function sample(dir) {
  const entries = readdirSync(dir).sort();
  const files = entries.filter((name) => name.endsWith(".png")).slice(0, PER_FOLDER).map((name) => path.join(dir, name));
  for (const name of entries) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) files.push(...sample(full));
  }
  return files;
}

const failures = [];
const files = sample(OG);
for (const file of files) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== 1200 || info.height !== 630) {
    failures.push(`${file}: ${info.width} by ${info.height}, expected 1200 by 630`);
    continue;
  }
  let widest = 0;
  for (let y = Math.floor(info.height * 0.7); y < info.height; y += 1) {
    let count = 0;
    for (let x = 0; x < info.width; x += 1) {
      const p = (y * info.width + x) * info.channels;
      if (ACCENT.every((channel, c) => Math.abs(data[p + c] - channel) <= TOLERANCE)) count += 1;
    }
    widest = Math.max(widest, count);
  }
  if (widest <= info.width * 0.6) failures.push(`${file}: no accent rule across the lower part of the card (widest run ${widest}px)`);
}

if (files.length === 0) failures.push(`no PNG found under ${OG}`);
if (failures.length) {
  console.error(`og-card-footer: ${failures.length} of ${files.length} sampled cards failed`);
  for (const line of failures) console.error(`  ${line}`);
  process.exit(1);
}
console.log(`og-card-footer: footer rule present on all ${files.length} sampled cards`);
