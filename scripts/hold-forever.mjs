import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const errors = [];
p.on('pageerror', e => errors.push(String(e).slice(0, 100)));

await p.goto('http://localhost:8080/', { waitUntil: 'load', timeout: 30000 });
await p.waitForTimeout(2000);
await p.evaluate(() => localStorage.clear());
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(2000);

const read = () => p.evaluate(() => {
  const g = window.__GAME__;
  const gs = g.scene.getScene('GameScene');
  return gs ? {
    distance: Math.round(gs.distance), score: gs.scoreSystem.getScore(),
    gates: gs.gatesPassed, tower: Math.round(gs.player.towerHeight),
    maxTower: Math.round(gs.player.maxTower), gameOver: gs.gameOver
  } : null;
});

// 「按住不松手」策略：一直堆，永不松手（除了策略性暂停观察）
await p.mouse.move(195, 500);
await p.mouse.down();
console.log('按住开始...');
for (let s = 10; s <= 60; s += 10) {
  await p.waitForTimeout(10000);
  const st = await read();
  console.log(`持续按住 ${s}s: ${JSON.stringify(st)}`);
  if (st.gameOver) { console.log('→ 竟然死了?'); break; }
}
await p.mouse.up();
console.log('errors:', errors.length ? errors.join(' | ') : '无');
await b.close();
