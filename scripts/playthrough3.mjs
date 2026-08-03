import { chromium } from 'playwright';
import { mkdirSync } from 'fs';

const OUT = '/Users/luzhiyang/dev/hypercasual-game/docs/playthrough';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await page.goto('http://localhost:8080/', { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(2500);

// 读取游戏状态的通用函数（防御式：试常见字段名）
async function readState() {
  return await page.evaluate(() => {
    const g = window.__GAME__;
    if (!g) return { err: 'no __GAME__' };
    const sc = g.scene.getScene('GameScene');
    if (!sc) return { err: 'no GameScene' };
    const score = typeof sc.scoreSystem?.getScore === 'function' ? sc.scoreSystem.getScore() : '?';
    const keys = Object.keys(sc);
    const candidates = keys.filter(k => /distance|score|gameOver|state|tower|over|dead|restart/i.test(k)).slice(0, 25);
    return { score, candidates, playerState: sc.player?.state, distance: sc.distance };
  });
}

console.log('初始状态:', JSON.stringify(await readState()));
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

let ended = false;
for (let i = 0; i < cycles.length; i++) {
  const { hold, wait } = cycles[i];
  const n = String(i + 2).padStart(2, '0');
  await page.mouse.move(195, 500);
  await page.mouse.down();
  await page.waitForTimeout(hold);
  await page.mouse.up();
  await page.waitForTimeout(wait);
  const st = await readState();
  const over = await page.evaluate(() => window.__GAME__.scene.getScene('GameScene')?.gameOver === true);
  console.log(`第${i + 1}轮: 分数=${st.score} 距离=${st.distance} 状态=${st.playerState} gameOver=${over} candidates=${(st.candidates || []).join(',')}`);
  await page.screenshot({ path: `${OUT}/${n}_第${i + 1}轮.png` });
  if (over) { ended = true; console.log('→ 撞碎游戏结束'); break; }
}

if (!ended) console.log('8 轮全部存活');
await browser.close();
