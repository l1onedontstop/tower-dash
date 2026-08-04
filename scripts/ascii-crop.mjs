#!/usr/bin/env node
// ascii-crop.mjs <png> <cols> <x0> <y0> <x1> <y1>   (logical 390x844 coords)
import { chromium } from 'playwright';
import * as fs from 'fs';
const file = process.argv[2];
const cols = parseInt(process.argv[3] || '40', 10);
const [x0, y0, x1, y1] = process.argv.slice(4).map(Number);
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const page = await browser.newPage();
await page.goto('about:blank');
const dataUrl = 'data:image/png;base64,' + fs.readFileSync(file).toString('base64');
const grid = await page.evaluate(async ({ dataUrl, cols, x0, y0, x1, y1 }) => {
  const img = new Image(); img.src = dataUrl; await img.decode();
  const sx = x0 * 2, sy = y0 * 2, sw = (x1 - x0) * 2, sh = (y1 - y0) * 2;
  const rows = Math.max(8, Math.round(cols * (sh / sw) * 0.5));
  const cv = document.createElement('canvas'); cv.width = cols; cv.height = rows;
  const ctx = cv.getContext('2d');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);
  const d = ctx.getImageData(0, 0, cols, rows).data;
  const cells = [];
  for (let y = 0; y < rows; y++) { const row = [];
    for (let x = 0; x < cols; x++) { const i = (y * cols + x) * 4; row.push([d[i], d[i+1], d[i+2]]); }
    cells.push(row); }
  return { rows, cols, cells };
}, { dataUrl, cols, x0, y0, x1, y1 });
await browser.close();
function luma(c){return 0.299*c[0]+0.587*c[1]+0.114*c[2];}
function hueLetter(c){const[r,g,b]=c;const mx=Math.max(r,g,b),mn=Math.min(r,g,b);
  if(mx<20)return'K'; if(mx>235&&mn>205)return'W'; if(mx-mn<26)return luma(c)>150?'g':'k';
  let h=0; if(mx===r)h=((g-b)/(mx-mn)+6)%6; else if(mx===g)h=(b-r)/(mx-mn)+2; else h=(r-g)/(mx-mn)+4; h*=60;
  if(h>340||h<18)return'R'; if(h<50)return'O'; if(h<75)return'Y'; if(h<170)return'G'; if(h<200)return'C'; if(h<260)return'B'; return'P';}
const LUM=' .:-=+*#%@';
function lumChar(c){const l=luma(c);return LUM[Math.min(LUM.length-1,Math.floor((l/255)*(LUM.length-1)))];}
console.log(`\n===== ${file} crop(${x0},${y0})-(${x1},${y1}) =====`);
for(const row of grid.cells) console.log(row.map(hueLetter).join(''));
console.log('--- LUM ---');
for(const row of grid.cells) console.log(row.map(lumChar).join(''));
