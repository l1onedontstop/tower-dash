import { chromium } from 'playwright';
import { mkdirSync } from 'fs';

const OUT = '/Users/luzhiyang/dev/hypercasual-game/docs/playthrough';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
await page.goto('https://l1onedontstop.github.io/tower-dash/', { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/01_开局.png` });

// 策略：先狂堆大塔 → 松手冲过低门 → 塔快尽再补堆
const cycles = [
  { hold: 2500, wait: 2500 }, // 堆 ~21 层，冲过前几道低门
  { hold: 1200, wait: 2000 }, // 补 ~10 层再冲
  { hold: 900,  wait: 1800 },
  { hold: 1000, wait: 1800 },
  { hold: 1200, wait: 1800 },
  { hold: 1400, wait: 1800 },
  { hold: 1500, wait: 1800 },
  { hold: 1600, wait: 2000 },
];

for (let i = 0; i < cycles.length; i++) {
  const { hold, wait } = cycles[i];
  const n = String(i + 2).padStart(2, '0');
  await page.mouse.move(195, 500);
  await page.mouse.down();
  await page.waitForTimeout(hold);
  await page.mouse.up();
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${OUT}/${n}_第${i + 1}轮后.png` });
}

await page.screenshot({ path: `${OUT}/99_最终.png` });
await browser.close();
console.log('playthrough done — 10 张截图已保存');
