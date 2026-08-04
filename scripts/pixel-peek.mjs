import { chromium } from 'playwright';
import * as fs from 'fs';
const file = process.argv[2];
const pts = JSON.parse(process.argv[3]);
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const page = await browser.newPage();
await page.goto('about:blank');
const dataUrl = 'data:image/png;base64,' + fs.readFileSync(file).toString('base64');
const out = await page.evaluate(async ({ dataUrl, pts }) => {
  const img = new Image(); img.src = dataUrl; await img.decode();
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0);
  const res = {};
  for (const [k, [x, y]] of Object.entries(pts)) {
    const d = ctx.getImageData(x * 2, y * 2, 1, 1).data;
    res[k] = `#${[d[0],d[1],d[2]].map(v=>v.toString(16).padStart(2,'0')).join('')}`;
  }
  return res;
}, { dataUrl, pts });
await browser.close();
console.log(file, JSON.stringify(out));
