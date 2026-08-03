import { chromium } from 'playwright';

const browser = await chromium.launch();

// 读取游戏状态的工具
function makeReader(page) {
  return () => page.evaluate(() => {
    const g = window.__GAME__;
    const gs = g?.scene?.getScene('GameScene');
    if (!gs) return null;
    let nextGate = 0;
    for (const gate of gs.gateManager?.gates || []) if (!gate.passed) { nextGate = gate.requiredHeight; break; }
    const player = gs.player;
    return {
      distance: Math.round(gs.distance), gates: gs.gatesPassed,
      tower: Math.round(player.towerHeight * 10) / 10,
      nextGate, gameOver: gs.gameOver,
      perfects: gs.statsPerfectGates ?? 0,
      combo: player.combo ?? 0,
      collectibles: gs.statsCollectiblesCollected ?? 0,
      slotWin: gs.slotIndicator ? 3 : 3,
      score: gs.scoreSystem?.getScore() ?? 0,
      gold: gs.goldSystem?.getGold() ?? 0,
    };
  });
}

async function freshGame(page) {
  await page.goto('http://localhost:8080/', { waitUntil: 'load', timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(1500);
  await page.mouse.move(195, 500);
}

// 策略 1: 高手精准 —— 塔到门高就松手
async function strategySkill(page, read) {
  await freshGame(page);
  let holding = true; await page.mouse.down();
  const log = [];
  for (let t = 0; t < 300; t++) { // 30s
    const s = await read();
    if (s.gameOver) { log.push({ t, event: 'DEATH', ...s }); break; }
    if (s.nextGate > 0 && s.tower >= s.nextGate && holding) { await page.mouse.up(); holding = false; }
    if (!holding && s.tower < s.nextGate) { await page.mouse.down(); holding = true; }
    if (t % 30 === 0) log.push({ t, ...s });
    await page.waitForTimeout(100);
  }
  if (holding) await page.mouse.up();
  return log;
}

// 策略 2: 乱按随机
async function strategyRandom(page, read) {
  await freshGame(page);
  const log = [];
  for (let t = 0; t < 300; t++) {
    const s = await read();
    if (s.gameOver) { log.push({ t, event: 'DEATH', ...s }); break; }
    if (Math.random() < 0.04) { await page.mouse.down(); await page.waitForTimeout(50 + Math.random() * 300); await page.mouse.up(); }
    if (t % 30 === 0) log.push({ t, ...s });
    await page.waitForTimeout(100);
  }
  return log;
}

// 策略 3: 一直按(验证槽位拦截)
async function strategyHold(page, read) {
  await freshGame(page);
  await page.mouse.down();
  const log = [];
  for (let t = 0; t < 300; t++) {
    const s = await read();
    if (s.gameOver) { log.push({ t, event: 'DEATH', ...s }); break; }
    if (t % 30 === 0) log.push({ t, ...s });
    await page.waitForTimeout(100);
  }
  await page.mouse.up();
  return log;
}

// 策略 4: 故意欠堆(塔不够就松手) —— 验证 crash_low 归因
async function strategyUnder(page, read) {
  await freshGame(page);
  await page.mouse.down();
  const log = [];
  for (let t = 0; t < 300; t++) {
    const s = await read();
    if (s.gameOver) { log.push({ t, event: 'DEATH', ...s }); break; }
    if (s.tower >= Math.max(1, s.nextGate - 2) && s.tower < s.nextGate) { await page.mouse.up(); await page.waitForTimeout(200); await page.mouse.down(); }
    if (t % 30 === 0) log.push({ t, ...s });
    await page.waitForTimeout(100);
  }
  await page.mouse.up();
  return log;
}

const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const read = makeReader(page);

const runs = [
  ['S1 高手精准', strategySkill],
  ['S2 乱按随机', strategyRandom],
  ['S3 一直按住', strategyHold],
  ['S4 故意欠堆', strategyUnder],
];

for (const [name, fn] of runs) {
  const log = await fn(page, read);
  const final = log[log.length - 1] || {};
  const deaths = log.filter(l => l.event === 'DEATH');
  const gatesMax = Math.max(...log.map(l => l.gates));
  console.log(`\n=== ${name} ===`);
  console.log(`结果: ${deaths.length ? `死亡(距离${final.distance}, 过门${final.gates}, 分数${final.score})` : `30s存活(过门${final.gates}, 距离${final.distance})`}`);
  console.log(`最高过门: ${gatesMax}`);
  console.log(`轨迹: ${log.map(l => l.t ? `${l.t}s:${l.gates}门/${l.distance}m` : '').filter(Boolean).join(' | ')}`);
}
await browser.close();
console.log('\n自测完成');
