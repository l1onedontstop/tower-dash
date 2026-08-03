const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const SCREENSHOT_DIR = '/Users/luzhiyang/dev/hypercasual-game/screenshots/review';

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  const c = await page.$('canvas');
  const b = await c.boundingBox();
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;

  // Helper to sample pixel colors at specific positions
  async function sampleColors(label, positions) {
    const screenshot = await page.screenshot();
    const { PNG } = require('pngjs');
    const png = PNG.sync.read(screenshot);

    console.log(`\n=== COLOR SAMPLE: ${label} ===`);
    for (const pos of positions) {
      const idx = (png.width * pos.y + pos.x) * 4;
      const r = png.data[idx];
      const g = png.data[idx + 1];
      const b_val = png.data[idx + 2];
      const hex = '#' + [r, g, b_val].map(v => v.toString(16).padStart(2, '0')).join('');
      console.log(`  (${pos.x},${pos.y}) → ${hex} (rgb: ${r},${g},${b_val})`);
    }
  }

  // Sample initial state colors at key positions
  await sampleColors('00_initial', [
    { x: 10, y: 10, name: 'top-left corner' },
    { x: 195, y: 100, name: 'upper sky' },
    { x: 195, y: 422, name: 'mid screen' },
    { x: 195, y: 700, name: 'lower screen (road area)' },
    { x: 120, y: 720, name: 'player position X' },
    { x: 195, y: 750, name: 'road surface' },
    { x: 350, y: 50, name: 'top-right (HUD area)' },
    { x: 20, y: 100, name: 'top-left (tower indicator area)' },
  ]);

  // --- Stacking state ---
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.waitForTimeout(400);
  await sampleColors('01_stacking (hold)', [
    { x: 130, y: 660, name: 'tower mid (8 layers)' },
    { x: 130, y: 700, name: 'tower base' },
    { x: 130, y: 620, name: 'tower top (8 layers)' },
    { x: 195, y: 720, name: 'road' },
    { x: 20, y: 100, name: 'tower indicator bar' },
  ]);

  await page.mouse.up();

  // --- Dashing state ---
  await page.waitForTimeout(300);
  await sampleColors('02_dashing', [
    { x: 130, y: 720, name: 'player X position' },
    { x: 100, y: 720, name: 'behind player (trail?)' },
    { x: 195, y: 720, name: 'road' },
  ]);

  // Wait for first gate
  await page.waitForTimeout(2500);

  // Sample during gameplay
  let gs = await page.evaluate(() => {
    const g = window.__GAME__;
    if (!g) return null;
    const s = g.scene.getScene('GameScene');
    if (!s) return null;
    const gate = s.gateManager.gates.find(g => !g.passed && g.worldX > 0 && g.worldX < 390);
    return {
      gameOver: s.gameOver,
      gates: s.gatesPassed,
      nextGate: gate ? { worldX: Math.round(gate.worldX), reqH: gate.requiredHeight } : null,
      tower: Math.round(s.player.towerHeight * 100) / 100,
    };
  });
  console.log('\n=== GAME STATE ===');
  console.log(JSON.stringify(gs, null, 2));

  await sampleColors('03_gameplay (near gate)', [
    { x: 130, y: 720, name: 'player position' },
    { x: 20, y: 100, name: 'tower bar HUD' },
    { x: 195, y: 40, name: 'sky top' },
    { x: 195, y: 400, name: 'sky bottom/gradient' },
    { x: 195, y: 740, name: 'road surface' },
  ]);

  // If next gate exists, sample it
  if (gs && gs.nextGate) {
    const gx = gs.nextGate.worldX;
    console.log(`\n=== GATE AT worldX=${gx}, required=${gs.nextGate.reqH} ===`);
    await sampleColors('gate_details', [
      { x: gx, y: 600, name: 'gate area' },
      { x: gx, y: 756, name: 'gate bottom' },
      { x: gx - 15, y: 600, name: 'left of gate' },
      { x: gx + 15, y: 600, name: 'right of gate' },
    ]);
  }

  // Play more and then die
  for (let i = 0; i < 5 && gs && !gs.gameOver; i++) {
    await page.mouse.down();
    await page.waitForTimeout(200 + Math.random() * 100);
    await page.mouse.up();
    await page.waitForTimeout(2000);
    gs = await page.evaluate(() => {
      const g = window.__GAME__;
      const s = g.scene.getScene('GameScene');
      return { gameOver: s.gameOver, gates: s.gatesPassed, score: s.scoreSystem.getScore() };
    });
  }

  // Game over screen
  await page.waitForTimeout(1500);
  await sampleColors('04_gameover', [
    { x: 195, y: 422, name: 'center screen (overlay)' },
    { x: 195, y: 300, name: 'game over title area' },
    { x: 195, y: 520, name: 'retry button area' },
    { x: 130, y: 720, name: 'player (should be stopped)' },
  ]);

  console.log('\n=== DONE ===');
  await browser.close();
})();
