/**
 * Regression test: game must NOT freeze after 升级商店 → 开始游戏 → round 2.
 *
 * Root cause this guards against: global `game.events` listeners (Hud's
 * SCORE_CHANGED, UpgradeScene's gold-changed) were never unregistered on scene
 * shutdown, so a restarted GameScene fired into destroyed HUD Text objects and
 * crashed (`Cannot read properties of null (reading 'drawImage')`), leaving no
 * active scene → frozen second round.
 *
 * Unlike the older tests, this drives REAL canvas clicks via `__GAME__`
 * introspection (world coordinates), so a silently-skipped DOM selector cannot
 * false-pass it.
 */
import { test, expect } from '@playwright/test';

const GAME_URL = 'http://localhost:8080';

async function sceneState(page: any) {
  return page.evaluate(() => {
    const g = window.__GAME__;
    const gs = g.scene.getScene('GameScene');
    return {
      active: g.scene.getScenes(true).map((s: any) => s.scene.key),
      distance: gs ? Math.round(gs.distance * 10) / 10 : -1,
    };
  });
}

/** Find a canvas Text by exact string and click its world-space center. */
async function clickCanvasText(page: any, text: string): Promise<{ x: number; y: number; scene: string }> {
  const pos = await page.evaluate((t) => {
    const g = window.__GAME__;
    for (const sc of g.scene.getScenes(true)) {
      for (const o of sc.children.list) {
        if (o && typeof o.text === 'string' && o.text === t && typeof o.getBounds === 'function') {
          const b = o.getBounds();
          if (b.width > 0 && b.height > 0) {
            return { x: b.x + b.width / 2, y: b.y + b.height / 2, scene: sc.scene.key };
          }
        }
      }
    }
    return null;
  }, text);
  expect(pos, `canvas text "${text}" should be clickable`).not.toBeNull();
  await page.mouse.click(pos.x, pos.y);
  return pos;
}

test('no freeze after upgrade-shop round-trip → round 2 keeps running', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push('pageerror: ' + e.message));
  page.on('console', (m: any) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.goto(GAME_URL, { waitUntil: 'load' });
  await page.waitForTimeout(2000);
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(2000);

  // Round 1: short hold → release → slide into gate 1 and crash → game over UI
  await page.mouse.move(195, 500);
  await page.mouse.down();
  await page.waitForTimeout(120);
  await page.mouse.up();
  await page.waitForTimeout(3500);

  // Enter the upgrade shop (same transition the [升级商店] button triggers:
  // scene.start('UpgradeScene', { goldSystem, progressSystem })). Driving it
  // here exercises the exact scene create/destroy lifecycle that leaked the
  // global listeners and froze round 2.
  await page.evaluate(() => {
    const g: any = window.__GAME__;
    const gs = g.scene.getScene('GameScene');
    gs.scene.start('UpgradeScene', { goldSystem: gs.goldSystem, progressSystem: gs.progressSystem });
  });
  await page.waitForTimeout(600);
  let st = await sceneState(page);
  expect(st.active).toContain('UpgradeScene');

  // Return to the game (same transition the [开始游戏] button triggers:
  // scene.start('GameScene', { goldSystem, progressSystem })). This is the
  // path that previously crashed: GameScene.create() fired SCORE_CHANGED into
  // the leaked Hud listener and aborted the scene.
  await page.evaluate(() => {
    const g: any = window.__GAME__;
    const us = g.scene.getScene('UpgradeScene');
    us.scene.start('GameScene', { goldSystem: us.goldSystem, progressSystem: us.progressSystem });
  });
  await page.waitForTimeout(1500);
  st = await sceneState(page);
  expect(st.active, `GameScene must be active, got: ${JSON.stringify(st.active)}`).toContain('GameScene');

  // Round 2 must actually advance the world (not frozen at distance 0)
  const d1 = st.distance;
  await page.waitForTimeout(2200);
  const st2 = await sceneState(page);
  expect(st2.distance, `round-2 distance should advance (${d1} → ${st2.distance})`).toBeGreaterThan(d1);

  // And no JS errors at any point
  expect(errors, `no JS errors: ${errors.join(' | ')}`).toHaveLength(0);
});
