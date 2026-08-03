const { chromium } = require('playwright');

async function getGS(page) {
  return page.evaluate(() => {
    const g = window.__GAME__;
    if (!g) return {};
    const s = g.scene.getScene('GameScene');
    if (!s) return {};
    return {
      dist: Math.round(s.distance * 10) / 10,
      tower: Math.round(s.player.towerHeight * 100) / 100,
      speed: Math.round(s.player.speed * 10) / 10,
      state: s.player.state,
      combo: s.player.combo,
      score: s.scoreSystem.getScore(),
      gates: s.gatesPassed,
      gateCnt: s.gateManager.gates.length,
      collCnt: s.collectibleManager.collectibles.length,
      inView: s.collectibleManager.collectibles
        .filter(c => !c.collected && c.worldX > 0 && c.worldX < 400)
        .map(c => c.type + '@' + Math.round(c.worldX)),
      anyCombo: s.collectibleManager.collectibles.filter(c => c.type === 'combo').length,
      anyComboUncol: s.collectibleManager.collectibles.filter(c => c.type === 'combo' && !c.collected).length,
    };
  });
}

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  const c = await page.$('canvas');
  const b = await c.boundingBox();
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2;

  // --- Round 1: try for PERFECT on first gate (tower height 3, perfect window = 3-5) ---
  // Stack for ~0.36s → ~4 layers (3 stacked + 1 initial)
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.waitForTimeout(360);
  await page.mouse.up();

  // Dash and wait for first gate
  await page.waitForTimeout(3000);
  let gs = await getGS(page);
  console.log('Round 1 — After first gate:', JSON.stringify(gs));

  // --- Round 2: stack normally, try to catch a perfect later ---
  for (let i = 0; i < 4; i++) {
    // If game over, click retry
    if (gs.state === undefined) {
      await page.mouse.click(cx, cy);
      await page.waitForTimeout(1000);
    }
    await page.mouse.down();
    await page.waitForTimeout(500 + Math.random() * 200);
    await page.mouse.up();
    await page.waitForTimeout(2500);
    gs = await getGS(page);
  }
  console.log('Round 2 — Multi-cycle:', JSON.stringify(gs));

  // --- If still alive, keep going to trigger combo ---
  if (gs.state && gs.combo === 0) {
    for (let i = 0; i < 6; i++) {
      await page.mouse.down();
      await page.waitForTimeout(300 + Math.random() * 150);
      await page.mouse.up();
      await page.waitForTimeout(2000);
      gs = await getGS(page);
      if (gs.anyComboUncol > 0 || gs.combo > 0) break;
    }
  }
  console.log('Final state:', JSON.stringify(gs));

  // Screens
  await page.screenshot({ path: '/Users/luzhiyang/dev/hypercasual-game/screenshots/07-final-check.png' });
  console.log('Screenshot saved');

  if (errors.length) console.log('Errors:', errors);
  else console.log('No errors');

  await browser.close();
})();
