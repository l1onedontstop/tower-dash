#!/usr/bin/env node
// scripts/ascii-view.mjs — ASCII-mosaic "view" of a screenshot for a vision-free reviewer.
// Downscales a PNG to a coarse grid, prints (a) luminance mosaic and (b) hue-class mosaic.
// Usage: node scripts/ascii-view.mjs <png> [cols]
import { chromium } from 'playwright';
import * as fs from 'fs';

const file = process.argv[2];
const cols = parseInt(process.argv[3] || '30', 10);
if (!file || !fs.existsSync(file)) { console.error('usage: ascii-view <png> [cols]'); process.exit(1); }

const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const page = await browser.newPage();
await page.goto('about:blank');
const dataUrl = 'data:image/png;base64,' + fs.readFileSync(file).toString('base64');
const grid = await page.evaluate(async ({ dataUrl, cols }) => {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const rows = Math.max(10, Math.round(cols * (img.height / img.width) * 0.5));
  const cv = document.createElement('canvas');
  cv.width = cols; cv.height = rows;
  const ctx = cv.getContext('2d');
  ctx.drawImage(img, 0, 0, cols, rows);
  const d = ctx.getImageData(0, 0, cols, rows).data;
  const cells = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      row.push([d[i], d[i + 1], d[i + 2]]);
    }
    cells.push(row);
  }
  return { rows, cols, cells };
}, { dataUrl, cols });
await browser.close();

function luma(c) { return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]; }
function hueLetter(c) {
  const [r, g, b] = c;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (mx < 20) return 'K'; // near-black
  if (mx > 235 && mn > 205) return 'W'; // white
  if (mx - mn < 26) return luma(c) > 150 ? 'g' : 'k'; // grey
  let h = 0;
  if (mx === r) h = ((g - b) / (mx - mn) + 6) % 6;
  else if (mx === g) h = (b - r) / (mx - mn) + 2;
  else h = (r - g) / (mx - mn) + 4;
  h *= 60;
  if (h > 340 || h < 18) return 'R';           // red / orange-red
  if (h < 50) return 'O';                        // orange
  if (h < 75) return 'Y';                        // yellow/gold
  if (h < 170) return 'G';                       // green/cyan
  if (h < 200) return 'C';                       // cyan
  if (h < 260) return 'B';                       // blue
  return 'P';                                    // purple/magenta
}
const LUM_CHARS = ' .:-=+*#%@';
function lumChar(c) {
  const l = luma(c);
  const idx = Math.min(LUM_CHARS.length - 1, Math.floor((l / 255) * (LUM_CHARS.length - 1)));
  return LUM_CHARS[idx];
}

console.log(`\n===== ${file} (${grid.cols}x${grid.rows}) =====`);
console.log('--- LUMINANCE ---');
for (const row of grid.cells) {
  console.log(row.map(lumChar).join(''));
}
console.log('--- HUE (K=black k=grey W=white R=red O=orange Y=gold G=green C=cyan B=blue P=purple) ---');
for (const row of grid.cells) {
  console.log(row.map(hueLetter).join(''));
}
