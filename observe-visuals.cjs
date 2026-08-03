const { chromium } = require('playwright');
const path = require('path');

const SCREENSHOT_DIR = '/Users/luzhiyang/dev/hypercasual-game/screenshots/review';

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  // Helper to screenshot
  let shotIdx = 0;
  async function shot(label) {
    const p = path.join(SCREENSHOT_DIR, `${String(shotIdx).padStart(2, '0')}_${label}.png`);
    await page.screenshot({ path: p });
    console.log(`  [SCREENSHOT] ${label}`);
    shotIdx++;
    return p;
  }

  // Helper to get game state
  async function getGS() {
    return page.evaluate(() => {
      const g = window.__GAME__;
      if (!g) return null;
      const s = g.scene.getScene('GameScene');
      if (!s) return null;
      return {
        dist: Math.round(s.distance * 10) / 10,
        tower: Math.round(s.player.towerHeight * 100) / 100,
        speed: Math.round(s.player.speed * 10) / 10,
        state: s.player.state,
        combo: s.player.combo,
        score: s.scoreSystem.getScore(),
        gates: s.gatesPassed,
        gateCnt: s.gateManager.gates ? s.gateManager.gates.length : 0,
        gameOver: s.gameOver,
        towerLayerCount: s.towerSprites ? s.towerSprites.length : 0,
        collectibleSprites: s.collectibleSprites ? s.collectibleSprites.size : 0,
        playerScaleX: s.playerSprite ? s.playerSprite.scaleX : 0,
        playerScaleY: s.playerSprite ? s.playerSprite.scaleY : 0,
        timeScale: s.time.timeScale,
      };
    });
  }

  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  const c = await page.$('canvas');
  if (!c) { console.log('ERROR: No canvas found'); await browser.close(); return; }
  const b = await c.boundingBox();
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;

  console.log('=== OBSERVATION 0: Initial state ===');
  await shot('00_initial');
  let gs = await getGS();
  console.log('GS:', JSON.stringify(gs));

  // --- OBSERVE 1: Stacking animation ---
  console.log('\n=== OBSERVATION 1: Stacking ===');
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  // Take shots during stacking at different heights
  await page.waitForTimeout(150);
  await shot('01_stacking_early');
  await page.waitForTimeout(200);
  await shot('02_stacking_mid');
  await page.waitForTimeout(300);
  await shot('03_stacking_high');
  await page.mouse.up();
  gs = await getGS();
  console.log('After stacking release:', JSON.stringify(gs));

  // --- OBSERVE 2: Dash + trail ---
  console.log('\n=== OBSERVATION 2: Dashing ===');
  await page.waitForTimeout(200);
  await shot('04_dash_start');
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(150);
    gs = await getGS();
    console.log(`  Dash frame ${i}: state=${gs.state}, speed=${gs.speed}, dashTrail=${!!gs.state}`);
  }
  await shot('05_dash_mid');

  // Wait for first gate passage
  await page.waitForTimeout(2500);
  gs = await getGS();
  console.log('After gate passage:', JSON.stringify(gs));
  await shot('06_after_gate');

  // --- OBSERVE 3: Multiple cycles to see perfect pass + combo ---
  console.log('\n=== OBSERVATION 3: Multiple cycles ===');
  for (let cycle = 0; cycle < 5; cycle++) {
    if (!gs || gs.gameOver) break;

    // Stack
    await page.mouse.down();
    await page.waitForTimeout(400 + Math.random() * 200);
    await page.mouse.up();
    await page.waitForTimeout(1500);

    gs = await getGS();
    console.log(`  Cycle ${cycle}: tower=${gs.tower}, gates=${gs.gates}, state=${gs.state}, combo=${gs.combo}`);
  }
  await shot('07_midgame');

  // --- OBSERVE 4: Deliberate perfect attempt ---
  console.log('\n=== OBSERVATION 4: Perfect pass attempt ===');
  if (gs && !gs.gameOver) {
    // Try to get a precise stack for perfect
    await page.mouse.down();
    await page.waitForTimeout(200);
    await page.mouse.up();
    await page.waitForTimeout(1200);
    gs = await getGS();
    console.log('Perfect attempt:', JSON.stringify(gs));
    await shot('08_perfect_attempt');
  }

  // --- OBSERVE 5: Game Over ---
  console.log('\n=== OBSERVATION 5: Force game over ===');
  // If not already game over, let's run into a high gate without stacking
  while (gs && !gs.gameOver) {
    await page.waitForTimeout(1500);
    gs = await getGS();
    if (gs.gates > 8) {
      // Try to crash: don't stack, just dash
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(2000);
      gs = await getGS();
    }
  }
  console.log('Game over:', JSON.stringify(gs));
  await page.waitForTimeout(500);
  await shot('09_gameover');

  // --- OBSERVE 6: Retry screen ---
  console.log('\n=== OBSERVATION 6: Retry ===');
  await page.waitForTimeout(1000);
  await shot('10_retry_screen');
  // Click to restart
  await page.mouse.click(cx, cy);
  await page.waitForTimeout(800);
  await shot('11_restarted');

  // Play a bit more
  await page.mouse.down();
  await page.waitForTimeout(300);
  await page.mouse.up();
  await page.waitForTimeout(1000);
  await shot('12_playing_again');

  // Report errors
  if (errors.length > 0) {
    console.log('\n=== ERRORS ===');
    for (const e of errors) console.log(`  ${e}`);
  } else {
    console.log('\n=== NO ERRORS ===');
  }

  console.log(`\nTotal screenshots: ${shotIdx}`);
  await browser.close();
})();
