// Turns the paid-item artwork in assets-source/items into web images under public/items.
// Usage: npm run items
//
// Each picture is scaled down and saved as WebP with transparency. A picture delivered on a flat white
// (or fake checkerboard) background gets that background cut away first: everything near-white that
// touches the edge is made transparent, so white highlights inside the object are kept.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(projectRoot, 'assets-source', 'items');
const outDir = path.join(projectRoot, 'public', 'items');
const WIDTH = 960;
// Square game-style icons for the lobby counter: the object trimmed to its edges, centred, padded.
const ICON_SIZE = 192;
const ICON_PADDING = 10;

const ITEMS = [
  { source: 'Vintage Raven Posse Pass Emblem.png', out: 'posse-pass.webp' },
  { source: 'Antique Raven Pardon Scroll.png', out: 'syndicate-pardon.webp' },
  { source: 'Raven Emblem Whiskey on Leather Coaster.png', out: 'drink.webp' },
  { source: 'Ornate Megaphone and Pinned Plaque.png', out: 'megaphone-pin.webp', cutWhite: true },
];

/** Flood-fills near-white, low-colour pixels from the image edge and makes them transparent. */
async function cutWhiteBackground(input) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const isBackground = (i) => {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    return Math.min(r, g, b) > 222 && Math.max(r, g, b) - Math.min(r, g, b) < 18;
  };
  const seen = new Uint8Array(width * height);
  const stack = [];
  for (let x = 0; x < width; x++) stack.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y++) stack.push(y * width, y * width + width - 1);
  while (stack.length) {
    const p = stack.pop();
    if (seen[p]) continue;
    seen[p] = 1;
    if (!isBackground(p * 4)) continue;
    seen[p] = 2;
    const x = p % width;
    const y = (p / width) | 0;
    if (x > 0) stack.push(p - 1);
    if (x < width - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - width);
    if (y < height - 1) stack.push(p + width);
  }
  for (let p = 0; p < width * height; p++) {
    if (seen[p] === 2) data[p * 4 + 3] = 0;
  }
  // Soften the cut: a light pixel right next to the removed background becomes half transparent.
  for (let p = 0; p < width * height; p++) {
    if (seen[p] === 2) continue;
    const x = p % width;
    const touches =
      (x > 0 && seen[p - 1] === 2) || (x < width - 1 && seen[p + 1] === 2) || seen[p - width] === 2 || seen[p + width] === 2;
    if (touches && Math.min(data[p * 4], data[p * 4 + 1], data[p * 4 + 2]) > 170) data[p * 4 + 3] = 110;
  }
  return sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

await fs.mkdir(path.join(outDir, 'icons'), { recursive: true });
for (const item of ITEMS) {
  const input = path.join(sourceDir, item.source);
  const image = item.cutWhite ? await cutWhiteBackground(input) : await fs.readFile(input);
  await sharp(image).resize(WIDTH).webp({ quality: 86, alphaQuality: 90 }).toFile(path.join(outDir, item.out));

  // Trim the faint glow as well as the empty edge, so the object itself fills the icon.
  const trimmed = await sharp(image).trim({ threshold: 40 }).png().toBuffer();
  const inner = ICON_SIZE - ICON_PADDING * 2;
  await sharp(trimmed)
    .resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extend({ top: ICON_PADDING, bottom: ICON_PADDING, left: ICON_PADDING, right: ICON_PADDING, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 88, alphaQuality: 92 })
    .toFile(path.join(outDir, 'icons', item.out));

  const { size } = await fs.stat(path.join(outDir, item.out));
  const { size: iconSize } = await fs.stat(path.join(outDir, 'icons', item.out));
  console.log(`${item.out}  ${Math.round(size / 1024)} KB, icon ${Math.round(iconSize / 1024)} KB`);
}
