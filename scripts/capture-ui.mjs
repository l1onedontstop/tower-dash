#!/usr/bin/env node
// scripts/capture-ui.mjs
// Capture the game's UI/animation states for aesthetic review.
// Run: node scripts/capture-ui.mjs   (requires dev server on :8080)
import { chromium } from 'playwright';
import * as path from 'path';
import { fileURLToPath } from 'url';
import * as fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.argv[2] ?? path.resolve(__dirname, '..', 'docs', 'screenshots', 'v38');
const GAME_URL = 'http://localhost:8080';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

async function shot(name, waitMs = 500) {
  await page.waitForTimeout(waitMs);
  await page.screenshot({ path: path.join(OUT, name + '.png') });
  console.log('  saved', name);
}
async function center() {
  return page.evaluate(() => {
    const c = document.querySelector('canvas');
    const r = c.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
}
async function gotoScene(sceneKey, fromScene) {
  return page.evaluate(({ key, from }) => {
    const g = window.__GAME__;
    const src = from ? g.scene.getScene(from) : null;
    g.scene.start(key, {
      goldSystem: src?.goldSystem,
      progressSystem: src?.progressSystem,
    });
  }, { key: sceneKey, from: fromScene });
}

// ---- Fresh session (tutorial visible) ----
await page.goto(GAME_URL, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('canvas', { timeout: 15000 });
await page.waitForTimeout(2500);
await shot('01_tutorial_step1');

// Hold to stack (tutorial step 1 in progress)
const { x, y } = await center();
await page.mouse.move(x, y);
await page.mouse.down();
await page.waitForTimeout(900);
await shot('02_stacking_hold');
await page.mouse.up();
await page.waitForTimeout(1200);
await shot('03_after_release_dash');

// Let it run / pass gates
await page.waitForTimeout(6000);
await shot('04_mid_run');

// Slot indicator close-up state (tower near gate)
await page.evaluate(() => {
  const g = window.__GAME__;
  const scene = g.scene.getScene('GameScene');
  scene.player.towerHeight = scene.player.towerHeight + 1;
});
await shot('05_near_gate');

// Perfect celebration (call the celebration directly at a fixed point)
await page.evaluate(() => {
  const g = window.__GAME__;
  const scene = g.scene.getScene('GameScene');
  scene.celebratePerfect(195, 500, 3);
});
await shot('06a_perfect_burst_t100', 100);
await shot('06b_perfect_burst_t350', 250);

// ---- Game over panel ----
await page.evaluate(() => {
  const g = window.__GAME__;
  const scene = g.scene.getScene('GameScene');
  scene.triggerGameOver('crash_low');
});
await shot('07_game_over_panel', 1800);

// ---- Upgrade shop ----
await gotoScene('UpgradeScene', 'GameScene');
await shot('08_upgrade_shop', 1400);

// ---- Meta select: characters ----
await gotoScene('MetaSelectScene', 'UpgradeScene');
await shot('09_meta_characters', 1400);

await browser.close();
console.log(`\nDone — ${errors.length ? errors.length + ' page errors: ' + errors.join(' | ') : 'no page errors'}`);
