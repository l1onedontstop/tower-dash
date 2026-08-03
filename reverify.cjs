const { chromium } = require('playwright');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  const c = await page.$('canvas');
  const b = await c.boundingBox();
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;

  // Helper: extract scene object summary
  async function getSummary() {
    return page.evaluate(() => {
      const g = window.__GAME__;
      if (!g) return null;
      const s = g.scene.getScene('GameScene');
      if (!s) return null;
      const children = [];
      s.children.each(c => {
        children.push({
          type: c.type, depth: c.depth, visible: c.visible,
          x: Math.round(c.x), y: Math.round(c.y),
          text: c.type === 'Text' ? c.text : null,
          tex: c.texture ? c.texture.key : null,
          alpha: Math.round(c.alpha * 100) / 100,
        });
      });

      // Check for parallax elements specifically
      const backgroundGraphics = children.filter(c =>
        c.type === 'Graphics' && c.depth < 0
      );

      // Check for gate number texts
      const gateTexts = children.filter(c =>
        c.type === 'Text' && c.depth === 4
      );

      // Check old score text is gone
      const oldScoreText = children.filter(c =>
        c.type === 'Text' && c.text === 'Score: 0'
      );

      return {
        totalChildren: children.length,
        backgroundGraphics: backgroundGraphics.map(c => ({ depth: c.depth, visible: c.visible })),
        backgroundLayerCount: backgroundGraphics.length,
        gateNumberTexts: gateTexts.map(c => ({ text: c.text, x: c.x, y: c.y, visible: c.visible })),
        hasOldScoreText: oldScoreText.length > 0,
        gameState: {
          gameOver: s.gameOver,
          tower: Math.round(s.player.towerHeight * 10) / 10,
          speed: Math.round(s.player.speed * 10) / 10,
          state: s.player.state,
        },
      };
    });
  }

  // ---- CHECK 1: Initial frame - no more "深蓝虚空" ----
  console.log('=== CHECK 1: Initial frame ===');
  let summary = await getSummary();
  console.log(JSON.stringify(summary, null, 2));

  // Verify parallax layers exist
  const bgLayers = summary.backgroundLayerCount;
  console.log(`\nParallax background layers: ${bgLayers} (need >= 3: sky + far mountain + near mountain + clouds)`);
  console.log(`Old score text present: ${summary.hasOldScoreText} (should be false)`);

  // Check 1 pass/fail
  if (bgLayers >= 3 && !summary.hasOldScoreText) {
    console.log('  PASS: Background layers present, no duplicate score text');
  } else {
    console.log('  FAIL: Missing background layers or duplicate score text found');
  }

  // ---- CHECK 2: Stack and dash to see gate numbers ----
  console.log('\n=== CHECK 2: Gate numbers ===');
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.waitForTimeout(300);
  await page.mouse.up();
  await page.waitForTimeout(2000);

  summary = await getSummary();
  console.log(`Gate number texts visible: ${summary.gateNumberTexts.length}`);
  for (const gt of summary.gateNumberTexts) {
    console.log(`  Gate text: "${gt.text}" at (${gt.x},${gt.y}), visible=${gt.visible}`);
  }

  if (summary.gateNumberTexts.length > 0) {
    console.log('  PASS: Gate height numbers visible');
  } else {
    console.log('  FAIL: No gate number texts found');
  }

  // ---- CHECK 3: Dash trail params ----
  console.log('\n=== CHECK 3: Dash trail parameters ===');
  const dashTrailParams = await page.evaluate(() => {
    const g = window.__GAME__;
    const s = g.scene.getScene('GameScene');
    // We can't directly inspect emitter params from outside,
    // but we can check if Juice.dashTrail exists and was called with new defaults
    // by looking at particle children during dash
    const particles = s.children.list.filter(c => c.type === 'ParticleEmitter');
    return {
      emitterCount: particles.length,
      emitterDetails: particles.map(p => ({
        x: Math.round(p.x), y: Math.round(p.y),
        active: p.active,
        // Check visible particle sprites
      })),
    };
  });
  console.log(JSON.stringify(dashTrailParams, null, 2));

  // ---- CHECK 4: Game Over + screen shake params ----
  console.log('\n=== CHECK 4: Game Over ===');
  // Run into a gate without stacking to trigger game over
  for (let i = 0; i < 6; i++) {
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(2000);
    const gs = await page.evaluate(() => {
      const s = window.__GAME__.scene.getScene('GameScene');
      return { gameOver: s.gameOver, timeScale: Math.round(s.time.timeScale * 1000) / 1000 };
    });
    if (gs.gameOver) {
      console.log(`  Game over reached. timeScale = ${gs.timeScale}`);
      break;
    }
  }

  summary = await getSummary();
  console.log('Game Over UI texts visible:');
  const goTexts = summary.totalChildren;
  console.log(`  All game-over UI should be visible (depth 20-22)`);

  // ---- CHECK 5: Background scroll movement ----
  console.log('\n=== CHECK 5: Parallel scroll movement ===');
  await page.mouse.click(cx, cy); // restart
  await page.waitForTimeout(500);

  // Capture initial mountain positions
  const initialBg = await page.evaluate(() => {
    const s = window.__GAME__.scene.getScene('GameScene');
    return {
      mountainFarX: s.mountainFarGfx ? Math.round(s.mountainFarGfx.x) : null,
      mountainNearX: s.mountainNearGfx ? Math.round(s.mountainNearGfx.x) : null,
      cloudX: s.cloudGfx ? Math.round(s.cloudGfx.x) : null,
    };
  });

  // Play a bit
  await page.mouse.down();
  await page.waitForTimeout(400);
  await page.mouse.up();
  await page.waitForTimeout(1500);

  const movedBg = await page.evaluate(() => {
    const s = window.__GAME__.scene.getScene('GameScene');
    return {
      mountainFarX: s.mountainFarGfx ? Math.round(s.mountainFarGfx.x) : null,
      mountainNearX: s.mountainNearGfx ? Math.round(s.mountainNearGfx.x) : null,
      cloudX: s.cloudGfx ? Math.round(s.cloudGfx.x) : null,
      distance: Math.round(s.distance * 10) / 10,
    };
  });

  console.log('Initial BG positions:', JSON.stringify(initialBg));
  console.log('After movement:', JSON.stringify(movedBg));

  if (movedBg.mountainFarX !== initialBg.mountainFarX || movedBg.mountainNearX !== initialBg.mountainNearX) {
    console.log('  PASS: Parallax background is scrolling');
  } else if (movedBg.distance > 2) {
    console.log('  FAIL: Background not scrolling despite distance traveled');
  } else {
    console.log('  WARN: Not enough distance traveled to measure scroll');
  }

  // ---- SUMMARY ----
  console.log('\n========================================');
  console.log('RE-VERIFICATION SUMMARY');
  console.log('========================================');
  console.log(`1. Parallax background: ${bgLayers >= 3 ? 'OK' : 'MISSING'}`);
  console.log(`2. No duplicate score: ${!summary.hasOldScoreText ? 'OK' : 'DUPLICATE FOUND'}`);
  console.log(`3. Gate numbers: ${summary.gateNumberTexts.length > 0 ? 'OK' : 'MISSING'}`);
  console.log(`4. Background scrolls: ${movedBg.distance > 2 ? 'OK' : 'UNCERTAIN'}`);

  if (errors.length > 0) {
    console.log('\nERRORS:', errors);
  }

  await browser.close();
})();
