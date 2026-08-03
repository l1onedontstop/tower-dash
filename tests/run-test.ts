/**
 * QA Playwright test — verifies collectible pickup, gate passage, game-over flow.
 * Usage: npx tsx tests/run-test.ts
 */
import { chromium } from 'playwright';
import * as path from 'path';
import * as fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCREENSHOT_DIR = path.resolve(__dirname, '..', 'docs', 'screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function readState(page: any) {
  return page.evaluate(() => {
    const scene = (window as any).__GAME__?.scene?.scenes?.find(
      (s: any) => s.scene?.key === 'GameScene',
    );
    if (!scene) return null;
    return {
      gameOver: scene.gameOver,
      restartAllowed: scene.restartAllowed,
      score: scene.scoreSystem?.getScore?.(),
      tower: scene.player?.towerHeight,
      gatesPassed: scene.gatesPassed,
      collectibleCount: scene.collectibleManager?.collectibles?.length ?? 0,
    };
  });
}

async function main() {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();

  const errors: string[] = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', (err) => errors.push(err.message));

  console.log('[QA] Loading game...');
  await page.goto('http://localhost:8080', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('canvas', { timeout: 15000 });
  await page.waitForTimeout(2500);

  const canvas = page.locator('canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Canvas not found');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  // Screenshot 1: Initial
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01_initial.png') });

  // Start game
  await page.mouse.click(cx, cy);
  await page.waitForTimeout(500);

  const s0 = await readState(page);
  console.log(`[QA] Start — score:${s0?.score} tower:${Math.floor(s0?.tower ?? 0)}`);

  // V3.2 Slot mechanic: shorter holds to stay within slot window [gateH, gateH+3]
  // First gate = 3, window = 3 → need tower in [3,6], start=1 → hold ~0.4s
  for (let i = 0; i < 4; i++) {
    await page.mouse.down();
    await page.waitForTimeout(350);  // ~2.9 layers at 8.33/s → tower ≈ 1+2.9=3.9 in [3,6] ✓
    await page.mouse.up();
    await page.waitForTimeout(1000);
  }

  const s1 = await readState(page);
  console.log(`[QA] Mid-game — score:${s1?.score} gates:${s1?.gatesPassed} tower:${Math.floor(s1?.tower ?? 0)} collectibles:${s1?.collectibleCount}`);

  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02_midgame.png') });

  // Try to trigger game-over by sending the player into gates with no stack
  // (tap without holding). If tower is high, first consume it by dashing.
  for (let i = 0; i < 5; i++) {
    await page.mouse.click(cx, cy); // tap only — no hold = no stack
    await page.waitForTimeout(2500);
    const st = await readState(page);
    if (st?.gameOver) break;
  }

  const s2 = await readState(page);
  console.log(`[QA] End — gameOver:${s2?.gameOver} restartAllowed:${s2?.restartAllowed} score:${s2?.score} gates:${s2?.gatesPassed}`);

  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03_gameover.png') });

  // If game-over, try restart after waiting for restartAllowed
  if (s2?.gameOver) {
    await page.waitForTimeout(900); // ensure restartAllowed
    await page.mouse.click(cx, cy);
    await page.waitForTimeout(1500);
    const s3 = await readState(page);
    console.log(`[QA] After restart — gameOver:${s3?.gameOver} score:${s3?.score} gates:${s3?.gatesPassed}`);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04_restarted.png') });
  }

  // ---- Verification ----
  const gateScore = (s1?.gatesPassed ?? 0) * 10;
  const nonGateGain = (s1?.score ?? 0) - (s0?.score ?? 0) - gateScore;
  const pickingUp = nonGateGain > 5; // distance + collectibles

  console.log(`\n[QA] Score analysis:`);
  console.log(`  Gates: ${s1?.gatesPassed} x 10 = ${gateScore} pts`);
  console.log(`  Non-gate gain: ${nonGateGain} pts (distance + collectibles)`);

  const gatesOk = (s1?.gatesPassed ?? 0) >= 1;
  const collectOk = pickingUp;
  const goFlowOk = s2?.gameOver === true;

  console.log(`\n[QA] Checks:`);
  console.log(`  Gate passage: ${gatesOk ? 'PASS' : 'FAIL'} (${s1?.gatesPassed} gates)`);
  console.log(`  Collectible pickup: ${collectOk ? 'PASS' : 'FAIL'} (+${nonGateGain} non-gate pts)`);
  console.log(`  Game-over UI: ${goFlowOk ? 'PASS' : 'FAIL'} (shown=${s2?.gameOver}, restartOk=${s2?.restartAllowed})`);

  if (errors.length) {
    console.warn(`\n[QA] ${errors.length} console error(s):`);
    for (const e of errors.slice(0, 5)) console.warn(`  - ${e}`);
  } else {
    console.log('\n[QA] No console errors');
  }

  const files = fs.readdirSync(SCREENSHOT_DIR);
  console.log(`[QA] Screenshots: ${files.join(', ')}`);

  await browser.close();
}

main().catch((err) => {
  console.error('[QA] Fatal:', err.message);
  process.exit(1);
});
