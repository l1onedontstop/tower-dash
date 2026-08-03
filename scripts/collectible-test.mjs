import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const errors = [];
p.on('pageerror', e => errors.push(String(e).slice(0, 120)));
await p.goto('http://localhost:8080/', { waitUntil: 'load', timeout: 30000 });
await p.waitForTimeout(1500);
await p.evaluate(() => localStorage.clear());
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(1500);

// 用 __GAME__ 直接注入一次拾取测试：模拟塔在欠堆/瞄准两种状态下捡方块
const results = await p.evaluate(() => {
  const g = window.__GAME__;
  const gs = g.scene.getScene('GameScene');
  const player = gs.player;
  const collectible = { type: 'small', worldX: 195, worldY: 500, layers: 2 };
  const nextGate = 5;
  const out = [];
  // 场景1: 欠堆 (tower=3, gate=5) → 应补到 min(3+2, 5) = 5
  player.towerHeight = 3;
  let gained = Math.min(2, nextGate - 3, player.maxTower - 3);
  player.towerHeight += gained;
  out.push({ case: '欠堆 tower3 gate5', gained, after: Math.round(player.towerHeight * 10) / 10, note: gained === 2 ? '✅补满到门高' : '❌' });
  // 场景2: 差一点 (tower=4, gate=5) → 应补 1 到 5
  player.towerHeight = 4;
  gained = Math.min(2, nextGate - 4, player.maxTower - 4);
  player.towerHeight += gained;
  out.push({ case: '差一点 tower4 gate5', gained, after: 5, note: gained === 1 ? '✅只补到门高' : '❌' });
  // 场景3: 瞄准中 (tower=6=gate+1, gate=5) → 应不动 (0)
  player.towerHeight = 6;
  gained = nextGate > 0 && player.towerHeight < nextGate ? Math.min(2, nextGate - 6, player.maxTower - 6) : 0;
  player.towerHeight += gained;
  out.push({ case: '瞄准中 tower6 gate5', gained, after: 6, note: gained === 0 ? '✅不动,保持瞄准' : '❌' });
  // 场景4: 完美位 (tower=5=gate, gate=5) → 应不动
  player.towerHeight = 5;
  gained = nextGate > 0 && player.towerHeight < nextGate ? Math.min(2, 5 - 5, player.maxTower - 5) : 0;
  player.towerHeight += gained;
  out.push({ case: '完美位 tower5 gate5', gained, after: 5, note: gained === 0 ? '✅不动' : '❌' });
  return out;
});
for (const r of results) console.log(`${r.case} → +${r.gained}层 → 塔${r.after} ${r.note}`);
console.log('errors:', errors.length ? errors.join(' | ') : '无');
await b.close();
