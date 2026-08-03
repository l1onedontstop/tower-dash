import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
page.on('pageerror', e => errors.push('pageerror: ' + String(e).slice(0, 250)));

await page.goto('http://localhost:8080/', { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(2000);

async function readState() {
  return await page.evaluate(() => {
    const g = window.__GAME__;
    const active = g.scene.getScenes(true).map(s => s.scene.key);
    const gs = g.scene.getScene('GameScene');
    return {
      active, distance: gs ? Math.round(gs.distance * 10) / 10 : -1,
      gameOver: gs ? gs.gameOver : '?', timeScale: gs ? gs.time.timeScale : '?',
      tower: gs?.player ? Math.round(gs.player.towerHeight * 10) / 10 : '?',
      gold: gs?.goldSystem ? gs.goldSystem.getGold() : '?'
    };
  });
}

// 打印当前场景所有文本对象坐标（找按钮真实位置）
async function dumpTexts(label) {
  const t = await page.evaluate(() => {
    const g = window.__GAME__;
    const sc = g.scene.getScenes(true)[0];
    const out = [];
    for (const o of sc.children.list) {
      if (o && typeof o.text === 'string' && typeof o.x === 'number') out.push({ x: Math.round(o.x), y: Math.round(o.y), t: o.text.slice(0, 16) });
    }
    return out;
  });
  console.log(`[${label}] 文本对象:`, JSON.stringify(t.slice(0, 15)));
}

// 1. 第一局：轻按一下堆一点（塔≈2<门高3），松手→撞第一道门→Game Over
await page.mouse.move(195, 500);
await page.mouse.down();
await page.waitForTimeout(120);
await page.mouse.up();
await page.waitForTimeout(3500);
console.log('第一局后:', JSON.stringify(await readState()));
await dumpTexts('GameOver面板');

// 2. 通过 __GAME__ 直接进商店（等价于点[升级商店]，避免坐标误差干扰 bug 复现）
await page.evaluate(() => {
  const g = window.__GAME__;
  const gs = g.scene.getScene('GameScene');
  gs.scene.start('UpgradeScene', { goldSystem: gs.goldSystem, progressSystem: gs.progressSystem });
});
await page.waitForTimeout(800);
console.log('进商店后:', JSON.stringify(await readState()));
await dumpTexts('商店');

// 3. 商店里点一次升级（点第一张卡的升级按钮区域）
const upgraded = await page.evaluate(() => {
  const g = window.__GAME__;
  const us = g.scene.getScenes(true)[0];
  // 找升级按钮：含"升级"文本或成本💰，点它下方一点
  for (const o of us.children.list) {
    if (o && typeof o.text === 'string' && o.text.includes('升级') && typeof o.x === 'number') {
      return { x: o.x, y: o.y };
    }
  }
  return null;
});
if (upgraded) { await page.mouse.click(upgraded.x, upgraded.y); await page.waitForTimeout(600); }
console.log('点升级后:', JSON.stringify(await readState()));

// 4. 点真实 [开始游戏]（已知位置 195,804）
await page.mouse.click(195, 804);
await page.waitForTimeout(1800);
console.log('回游戏后:', JSON.stringify(await readState()));
console.log('errors:', errors.length ? '\n' + errors.join('\n') : '无');

// 5. 检测第二局是否在动
const s1 = await readState();
await page.waitForTimeout(2500);
const s2 = await readState();
console.log('第二局 2.5s 后 distance:', s1.distance, '→', s2.distance, '| 卡死判定:', s1.distance === s2.distance && s1.distance >= 0);
await page.screenshot({ path: '/Users/luzhiyang/dev/hypercasual-game/docs/screenshots/repro_stuck.png' });
await browser.close();
