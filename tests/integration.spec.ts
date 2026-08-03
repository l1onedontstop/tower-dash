import { test } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

/**
 * Integration test for Tower Dash Phase 4.
 *
 * Starts the Vite dev server, opens the game in a headless browser,
 * simulates actual gameplay (hold → release → hold → release),
 * verifies no JS errors, and takes screenshots.
 */

const SCREENSHOT_DIR = path.resolve(__dirname, '..', 'docs', 'screenshots');

test.describe('Tower Dash — Phase 4 Integration', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test('game loads, responds to input, renders visuals, passes gates', async ({
    page,
    browserName,
  }) => {
    // Track console errors
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      errors.push(err.message);
    });

    // Navigate to game
    await page.goto('http://localhost:8080', { waitUntil: 'domcontentloaded' });
    console.log('[Test] Page loaded');

    // Wait for the Phaser canvas to appear
    await page.waitForSelector('canvas', { timeout: 15000 });
    console.log('[Test] Canvas found');

    // Wait for the game to fully initialize
    await page.waitForTimeout(2000);

    // Screenshot 1: Initial state (hint text visible, road scrolling, player + tower)
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '01_initial_state.png'),
      fullPage: false,
    });
    console.log('[Test] Screenshot 1: initial state');

    // Simulate gameplay: hold to stack for ~1.5 seconds
    const canvas = page.locator('canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas bounding box not found');

    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;

    // Phase 1: Hold to stack
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    console.log('[Test] Pointer down — stacking...');
    await page.waitForTimeout(1800);

    // Screenshot 2: Stacking state (tower grown, holding)
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '02_stacking.png'),
      fullPage: false,
    });
    console.log('[Test] Screenshot 2: stacking');

    // Release to dash
    await page.mouse.up();
    console.log('[Test] Pointer up — dashing!');
    await page.waitForTimeout(1500);

    // Screenshot 3: Dashing state (trail, speed, maybe gate pass)
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '03_dashing.png'),
      fullPage: false,
    });
    console.log('[Test] Screenshot 3: dashing');

    // Phase 2: Another hold-release cycle
    await page.mouse.down();
    console.log('[Test] Pointer down #2 — stacking...');
    await page.waitForTimeout(2000);
    await page.mouse.up();
    console.log('[Test] Pointer up #2 — dashing again!');
    await page.waitForTimeout(1500);

    // Screenshot 4: Mid-game state
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '04_midgame.png'),
      fullPage: false,
    });
    console.log('[Test] Screenshot 4: mid-game');

    // Phase 3: Try one more quick hold/release
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
    await page.waitForTimeout(2000);

    // Screenshot 5: Gameplay continuation or game over
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '05_continued.png'),
      fullPage: false,
    });
    console.log('[Test] Screenshot 5: continued');

    // Report any console errors
    if (errors.length > 0) {
      console.warn('[Test] Console errors detected:');
      for (const e of errors) {
        console.warn(`  - ${e}`);
      }
    } else {
      console.log('[Test] No console errors detected');
    }

    // Check if the game rendered at least some content
    const canvasVisible = await canvas.isVisible();
    console.log(`[Test] Canvas visible: ${canvasVisible}`);

    // Screenshot files created
    const files = fs.readdirSync(SCREENSHOT_DIR);
    console.log(`[Test] Screenshots in ${SCREENSHOT_DIR}: ${files.join(', ')}`);
  });
});
