import { chromium } from 'playwright';
import { mkdirSync } from 'fs';

const OUT = '/Users/luzhiyang/dev/hypercasual-game/docs/playthrough';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await page.goto('https://l1onedontstop.github.io/tower-dash/', { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(2000);

// 采样天空区亮度，检测失败暗色遮罩
async function skyBrightness() {
  return await page.evaluate(() => {
    const c = document.querySelector('canvas');
    if (!c) return -1;
    const tmp = document.createElement('canvas');
    tmp.width = c.width; tmp.height = c.height;
    const ctx = tmp.getContext('2d');
    ctx.drawImage(c, 0, 0);
    const d = ctx.getImageData(120, 40, 20, 10).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3;
    return Math.round(s / (d.length / 4));
  });
}

const base = await skyBrightness();
console.log(`初始天空亮度: ${base}`);
await page.screenshot({ path: `${OUT}/01_开局.png` });

const cycles = [
  { hold: 3000, wait: 2500 },
  { hold: 1300, wait: 2200 },
  { hold: 1000, wait: 2000 },
  { hold: 1200, wait: 2000 },
  { hold: 1400, wait: 2000 },
  { hold: 1600, wait: 2000 },
  { hold: 1700, wait: 2000 },
  { hold: 1800, wait: 2200 },
];

let gameOverAt = -1;
for (let i = 0; i < cycles.length; i++) {
  const { hold, wait } = cycles[i];
  const n = String(i + 2).padStart(2, '0');
  await page.mouse.move(195, 500);
  await page.mouse.down();
  await page.waitForTimeout(hold);
  await page.mouse.up();
  await page.waitForTimeout(wait);
  const br = await skyBrightness();
  console.log(`第${i + 1}轮(堆${hold}ms): 天空亮度 ${br}${br < 110 ? ' ← 撞碎!' : ''}`);
  await page.screenshot({ path: `${OUT}/${n}_第${i + 1}轮.png` });
  if (br < 110) { gameOverAt = i + 1; break; }
}

const final = await skyBrightness();
if (gameOverAt < 0) { console.log('8 轮全部存活'); await page.screenshot({ path: `${OUT}/99_存活中.png` }); }
else { console.log(`游戏结束，撞碎发生在第 ${gameOverAt} 轮`); await page.screenshot({ path: `${OUT}/99_游戏结束.png` }); }
await browser.close();
console.log(`最终天空亮度: ${final}`);
