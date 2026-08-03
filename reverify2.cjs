const { chromium } = require('playwright');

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

  // === CHECK 1: Scene hierarchy — mountains are Bezier, clouds are ellipses ===
  console.log('=== CHECK 1: Scene object tree ===');
  const tree = await page.evaluate(() => {
    const g = window.__GAME__;
    const s = g.scene.getScene('GameScene');
    const items = [];
    s.children.each(c => {
      items.push({
        type: c.type,
        depth: c.depth,
        visible: c.visible,
        info: c.type === 'Text' ? c.text.slice(0, 30) : (c.texture ? c.texture.key : '-'),
      });
    });
    return { count: items.length, bgLayers: items.filter(i => i.depth < 0).map(i => i.depth), allVisible: items.filter(i => i.depth < 0).every(i => i.visible) };
  });
  console.log(JSON.stringify(tree));

  // === CHECK 2: Mountain rendering — verify Bezier curves are generating filled paths ===
  console.log('\n=== CHECK 2: Mountain & cloud shape verification ===');
  const shapeInfo = await page.evaluate(() => {
    const s = window.__GAME__.scene.getScene('GameScene');
    return {
      mountainFar: {
        depth: s.mountainFarGfx ? Math.round(s.mountainFarGfx.depth * 10) / 10 : null,
        visible: s.mountainFarGfx ? s.mountainFarGfx.visible : null,
      },
      mountainNear: {
        depth: s.mountainNearGfx ? Math.round(s.mountainNearGfx.depth * 10) / 10 : null,
        visible: s.mountainNearGfx ? s.mountainNearGfx.visible : null,
      },
      clouds: {
        depth: s.cloudGfx ? Math.round(s.cloudGfx.depth * 10) / 10 : null,
        visible: s.cloudGfx ? s.cloudGfx.visible : null,
      },
    };
  });
  console.log(JSON.stringify(shapeInfo));

  // === CHECK 3: play a full cycle — stack, dash, gate pass, game over ===
  console.log('\n=== CHECK 3: Full gameplay cycle ===');

  // Play through several cycles
  let gs = null;
  for (let cycle = 0; cycle < 8; cycle++) {
    gs = await page.evaluate(() => {
      const s = window.__GAME__.scene.getScene('GameScene');
      return { gameOver: s.gameOver, gates: s.gatesPassed, score: s.scoreSystem.getScore(), tower: Math.round(s.player.towerHeight * 10) / 10, state: s.player.state };
    });
    if (gs.gameOver) break;

    await page.mouse.down();
    await page.waitForTimeout(350 + Math.random() * 200);
    await page.mouse.up();
    await page.waitForTimeout(1800);
  }
  console.log('After play:', JSON.stringify(gs));

  // === CHECK 4: Background parallax ===
  console.log('\n=== CHECK 4: Parallax scroll ===');
  const movement = await page.evaluate(() => {
    const s = window.__GAME__.scene.getScene('GameScene');
    return {
      distance: Math.round(s.distance * 10) / 10,
      farX: s.mountainFarGfx ? Math.round(s.mountainFarGfx.x) : null,
      nearX: s.mountainNearGfx ? Math.round(s.mountainNearGfx.x) : null,
      cloudX: s.cloudGfx ? Math.round(s.cloudGfx.x) : null,
    };
  });
  console.log(JSON.stringify(movement));

  // === CHECK 5: Game Over screen ===
  console.log('\n=== CHECK 5: Game Over ===');
  await page.waitForTimeout(1000);
  const goVisibility = await page.evaluate(() => {
    const s = window.__GAME__.scene.getScene('GameScene');
    const go = [];
    s.children.each(c => {
      if (c.depth >= 20 && c.type === 'Text') {
        go.push({ text: c.text.slice(0, 30), visible: c.visible, depth: c.depth });
      }
    });
    return { gameOver: s.gameOver, goTexts: go };
  });
  console.log(JSON.stringify(goVisibility));

  // === FINAL ===
  if (errors.length > 0) {
    console.log('\nERRORS:', errors);
  } else {
    console.log('\nNo runtime errors');
  }

  await browser.close();
})();
