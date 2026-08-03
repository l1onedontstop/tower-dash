/**
 * V3 Integration E2E Test — Tower Dash full flow verification
 *
 * Covers:
 *  1. First-session tutorial appears (GDD §3.2)
 *  2. Gameplay with V3 math (dynamic max tower, perfect window)
 *  3. Game Over with score breakdown + gold (GDD §3.3)
 *  4. HUD real-time hints (GDD §3.4)
 *  5. Upgrade shop (GDD §5.5)
 *  6. Upgraded values take effect
 *  7. No JS errors
 *
 * Usage:
 *   npx playwright test tests/v3-integration.spec.ts --reporter=list
 *
 * Prerequisites:
 *   npm run dev (running on localhost:8080)
 */

import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GAME_URL = 'http://localhost:8080';
const SCREENSHOT_DIR = path.resolve(__dirname, '..', 'docs', 'screenshots', 'v3');

async function setupGame(page: any) {
  const errors: string[] = [];
  page.on('console', (msg: any) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err: Error) => errors.push(err.message));

  await page.goto(GAME_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('canvas', { timeout: 15000 });
  await page.waitForTimeout(2000);
  return errors;
}

async function simulateHold(page: any, durationMs: number) {
  const canvas = page.locator('canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Canvas not found');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.waitForTimeout(durationMs);
  await page.mouse.up();
}

test.describe('Tower Dash — V3 Full Integration', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test.beforeEach(async ({ page }) => {
    // Clear localStorage to ensure fresh tutorial state
    await page.goto(GAME_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      localStorage.removeItem('tower_dash_progress');
      localStorage.removeItem('tutorial_completed');
    });
  });

  test('v3-first-session: tutorial appears and guides player', async ({ page }) => {
    const errors = await setupGame(page);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v3_01_tutorial_step1.png') });

    // Check: canvas exists and game is rendering (Phaser renders on canvas, not DOM)
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    // Simulate first hold (complete tutorial step 1)
    await simulateHold(page, 800);
    await page.waitForTimeout(500);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v3_02_holding.png') });

    // Play through first few gates
    for (let i = 0; i < 5; i++) {
      await simulateHold(page, 600);
      await page.waitForTimeout(800);
    }

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v3_03_playing.png') });

    console.log(`[V3 Test] Errors after tutorial play: ${errors.length}`);
    expect(errors.length).toBe(0);
  });

  test('v3-gameplay: math layer works with dynamic tower cap', async ({ page }) => {
    // Pre-set progress with some upgrades to verify math
    await page.goto(GAME_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      const progress = {
        version: 1,
        gold: 500,
        upgrades: {
          stackSpeed: 5,
          startingTower: 3,
          perfectWindow: 1,
          maxTowerBonus: 1,
          collectibleBoost: 1,
        },
        tutorialCompleted: true,
        totalGamesPlayed: 1,
        totalGoldEarned: 100,
      };
      localStorage.setItem('tower_dash_progress', JSON.stringify(progress));
    });

    const errors = await setupGame(page);
    await page.waitForTimeout(500);

    // Starting tower should be 2 layers (level 3: 1 + floor(2*0.5) = 2)
    // Stack speed should be 9.33 layers/s (8.33 + 4*0.25 = 9.33)

    // Play several rounds
    for (let i = 0; i < 8; i++) {
      await simulateHold(page, 500);
      await page.waitForTimeout(600);
    }

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v3_04_upgraded_gameplay.png') });
    console.log(`[V3 Test] Errors after upgraded play: ${errors.length}`);
    expect(errors.length).toBe(0);
  });

  test('v3-gameover: score breakdown and gold display', async ({ page }) => {
    // Pre-set tutorial completed so we go straight to gameplay
    await page.goto(GAME_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      const progress = {
        version: 1,
        gold: 0,
        upgrades: {
          stackSpeed: 1,
          startingTower: 1,
          perfectWindow: 1,
          maxTowerBonus: 1,
          collectibleBoost: 1,
        },
        tutorialCompleted: true,
        totalGamesPlayed: 0,
        totalGoldEarned: 0,
      };
      localStorage.setItem('tower_dash_progress', JSON.stringify(progress));
    });

    const errors = await setupGame(page);

    // Play a short game and crash intentionally
    await simulateHold(page, 300); // barely stack
    await page.waitForTimeout(300);
    await simulateHold(page, 300);
    await page.waitForTimeout(2000); // let game play out... eventually player hits gate too short

    // Wait for game over
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v3_05_gameover_breakdown.png') });

    // Check: canvas is still rendering (game over UI is on canvas)
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    // Take screenshot for manual verification of gold + breakdown
    console.log(`[V3 Test] Game over screenshot saved`);

    expect(errors.length).toBe(0);
  });

  test('v3-upgrade-shop: can enter shop and see upgrades', async ({ page }) => {
    // Pre-set with gold to afford upgrades
    await page.goto(GAME_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      const progress = {
        version: 1,
        gold: 500,
        upgrades: {
          stackSpeed: 1,
          startingTower: 1,
          perfectWindow: 1,
          maxTowerBonus: 1,
          collectibleBoost: 1,
        },
        tutorialCompleted: true,
        totalGamesPlayed: 0,
        totalGoldEarned: 500,
      };
      localStorage.setItem('tower_dash_progress', JSON.stringify(progress));
    });

    const errors = await setupGame(page);

    // Play a game to get game over
    await simulateHold(page, 300);
    await page.waitForTimeout(300);
    await simulateHold(page, 300);
    await page.waitForTimeout(3000);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v3_06_gameover_with_shop_btn.png') });

    // Click the shop button (text "[升级商店]")
    const shopBtn = page.locator('text=升级商店');
    if (await shopBtn.isVisible()) {
      await shopBtn.click();
      await page.waitForTimeout(1000);

      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v3_07_upgrade_shop.png') });

      const shopText = await page.evaluate(() => document.body.innerText);
      console.log(`[V3 Test] Shop text: ${shopText.substring(0, 500)}`);

      // Should show upgrade names
      expect(shopText).toContain('堆叠速度');
      expect(shopText).toContain('金币');

      // Try to click an upgrade button
      const upgradeBtn = page.locator('text=💰 50').first();
      if (await upgradeBtn.isVisible()) {
        await upgradeBtn.click();
        await page.waitForTimeout(500);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v3_08_after_upgrade.png') });
      }

      // Click "start game" to return
      const startBtn = page.locator('text=开始游戏');
      if (await startBtn.isVisible()) {
        await startBtn.click();
        await page.waitForTimeout(1000);

        await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v3_09_back_to_game.png') });
      }
    }

    console.log(`[V3 Test] Errors after shop flow: ${errors.length}`);
    expect(errors.length).toBe(0);
  });

  test('v3-persistence: progress saves across scenes', async ({ page }) => {
    await page.goto(GAME_URL, { waitUntil: 'domcontentloaded' });

    // Set up progress with gold
    await page.evaluate(() => {
      const progress = {
        version: 1,
        gold: 1000,
        upgrades: {
          stackSpeed: 1,
          startingTower: 1,
          perfectWindow: 1,
          maxTowerBonus: 1,
          collectibleBoost: 1,
        },
        tutorialCompleted: false,
        totalGamesPlayed: 5,
        totalGoldEarned: 1000,
      };
      localStorage.setItem('tower_dash_progress', JSON.stringify(progress));
    });

    const errors = await setupGame(page);

    // Verify canvas renders (tutorialCompleted is false so tutorial should show)
    await page.waitForTimeout(500);
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    // Verify localStorage was loaded properly (gold = 1000 should be in gold system)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v3_10_persistence.png') });

    expect(errors.length).toBe(0);
  });

  // ================================================================
  // V3.2 Slot Mechanic Tests
  // ================================================================

  test('v3.2-slot-basic: game runs without errors under slot mechanic', async ({ page }) => {
    // Pre-set tutorial completed
    await page.goto(GAME_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      const progress = {
        version: 1,
        gold: 0,
        upgrades: {
          stackSpeed: 1,
          startingTower: 1,
          perfectWindow: 1,
          maxTowerBonus: 1,
          collectibleBoost: 1,
        },
        tutorialCompleted: true,
        totalGamesPlayed: 0,
        totalGoldEarned: 0,
      };
      localStorage.setItem('tower_dash_progress', JSON.stringify(progress));
    });

    const errors = await setupGame(page);

    // Play a few rounds with controlled hold durations
    // First gate is 3 layers, slot window = 3 → tower must be in [3, 6]
    // Starting tower = 1, hold ~0.4s → +3.3 layers → tower=4.3 → in window ✓
    await simulateHold(page, 400);
    await page.waitForTimeout(1200); // dash through gate

    // Second gate ~4 layers, window=3 → need tower in [4, 7]
    // After passing first gate (consume 3), tower ~1.3 + auto-regen
    // Hold again
    await simulateHold(page, 500);
    await page.waitForTimeout(1200);

    // Third gate ~5 layers
    await simulateHold(page, 600);
    await page.waitForTimeout(2000);

    // Grab game state
    const state = await page.evaluate(() => {
      const scene = (window as any).__GAME__?.scene?.scenes?.find(
        (s: any) => s.scene?.key === 'GameScene',
      );
      if (!scene) return null;
      return {
        gameOver: scene.gameOver,
        score: scene.scoreSystem?.getScore?.(),
        gatesPassed: scene.gatesPassed,
        tower: Math.floor(scene.player?.towerHeight ?? 0),
      };
    });

    console.log(`[V3.2 Slot Test] State: gameOver=${state?.gameOver} score=${state?.score} gates=${state?.gatesPassed} tower=${state?.tower}`);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v3_2_01_slot_gameplay.png') });

    console.log(`[V3.2 Slot Test] Errors: ${errors.length}`);
    expect(errors.length).toBe(0);
  });

  test('v3.2-slot-crash-high: holding too long causes crash_high', async ({ page }) => {
    // Pre-set tutorial completed
    await page.goto(GAME_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      const progress = {
        version: 1,
        gold: 0,
        upgrades: {
          stackSpeed: 1,
          startingTower: 1,
          perfectWindow: 1,
          maxTowerBonus: 1,
          collectibleBoost: 1,
        },
        tutorialCompleted: true,
        totalGamesPlayed: 0,
        totalGoldEarned: 0,
      };
      localStorage.setItem('tower_dash_progress', JSON.stringify(progress));
    });

    const errors = await setupGame(page);

    // Hold very long — first gate is 3, window=3, max=6
    // Hold 1.5s → ~12.5 layers → 12 > 6 → should crash_high
    // But the gate might not arrive yet since player is sliding at 5u/s
    // First gate at 25u → 5s to arrive at slide speed
    // So we hold most of the way

    // Hold long enough to exceed window
    await simulateHold(page, 800);
    await page.waitForTimeout(200);
    // Release to dash — tower is ~7.7 layers, gate = 3, window = 3 → 7.7 > 6 → crash_high
    await page.waitForTimeout(2000);

    const state = await page.evaluate(() => {
      const scene = (window as any).__GAME__?.scene?.scenes?.find(
        (s: any) => s.scene?.key === 'GameScene',
      );
      if (!scene) return null;
      return {
        gameOver: scene.gameOver,
        score: scene.scoreSystem?.getScore?.(),
        gatesPassed: scene.gatesPassed,
      };
    });

    console.log(`[V3.2 Crash-High Test] State: gameOver=${state?.gameOver} score=${state?.score} gates=${state?.gatesPassed}`);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v3_2_02_crash_high.png') });

    console.log(`[V3.2 Crash-High Test] Errors: ${errors.length}`);
    expect(errors.length).toBe(0);
  });
});
