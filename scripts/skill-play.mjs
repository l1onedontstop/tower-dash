import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const errors = [];
p.on('pageerror', e => errors.push(String(e).slice(0, 120)));

await p.goto('http://localhost:8080/', { waitUntil: 'load', timeout: 30000 });
await p.waitForTimeout(2000);
await p.evaluate(() => localStorage.clear());
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(2000);

const read = () => p.evaluate(() => {
  const g = window.__GAME__;
  const gs = g.scene.getScene('GameScene');
  let nextGate = 0;
  for (const gate of gs.gateManager?.gates || []) if (!gate.passed) { nextGate = gate.requiredHeight; break; }
  return {
    distance: Math.round(gs.distance), gates: gs.gatesPassed,
    tower: Math.round(gs.player.towerHeight), nextGate,
    gameOver: gs.gameOver, slotIndicator: !!gs.slotIndicator,
  };
});

// 高手策略：按住堆塔，塔达到[门高]就松手 → 冲刺穿门 → 过了再按
await p.mouse.move(195, 500);
let holding = false;
const hold = async () => { if (!holding) { await p.mouse.down(); holding = true; } };
const release = async () => { if (holding) { await p.mouse.up(); holding = false; } };

let lastPassed = 0;
for (let t = 0; t < 240; t++) { // ~24 秒
  const st = await read();
  if (st.gameOver) { console.log(`高手玩法在第${t*100}ms 死亡 (距离${st.distance}，过门${st.gates})`); break; }
  if (st.gates > lastPassed) { lastPassed = st.gates; }
  if (st.nextGate > 0 && st.tower >= st.nextGate && holding) {
    await release(); // 塔刚好到门高 → 松手穿门
  }
  if (!holding && st.tower < st.nextGate) {
    await hold(); // 塔不够 → 继续堆
  }
  await p.waitForTimeout(100);
}
const final = await read();
console.log(`结束: 距离${final.distance} 过门${final.gates} 塔${final.tower} 槽位指示器=${final.slotIndicator}`);
console.log('errors:', errors.length ? errors.join(' | ') : '无');
await p.screenshot({ path: '/Users/luzhiyang/dev/hypercasual-game/docs/screenshots/slot_indicator.png' });
await b.close();
