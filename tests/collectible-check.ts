/**
 * Targeted test: verify collectible pickup actually works.
 * Run: npx tsx tests/collectible-check.ts
 */
import { chromium } from 'playwright';

const GAME_URL = 'http://localhost:8080';

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto(GAME_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('canvas', { timeout: 15000 });
  await page.waitForTimeout(2000);

  // Track collectible pickups
  await page.evaluate(() => {
    (window as any).__collected = [];
    const g = (window as any).__GAME__;
    const scene = g.scene.getScene('GameScene');
    if (scene.collectibleManager) {
      scene.collectibleManager.collectibles.forEach((c: any) => {
        (window as any).__collected.push({ type: c.type, worldX: c.worldX, worldY: c.worldY });
      });
    }
  });

  // Report initial collectible positions
  const initial = await page.evaluate(() => (window as any).__collected);
  console.log('Initial collectibles:', JSON.stringify(initial.slice(0, 3)));

  // Get player overlap dimensions
  const playerBox = await page.evaluate(() => {
    const g = (window as any).__GAME__;
    const scene = g.scene.getScene('GameScene');
    return {
      playerCX: 130, // PLAYER_SCREEN_X
      playerCY: 760 - 20, // GROUND_Y - PLAYER_HEIGHT/2
      halfW: 16 + 10, // PLAYER_WIDTH/2 + COLLECTIBLE_SIZE/2
      halfH: 20 + 10, // PLAYER_HEIGHT/2 + COLLECTIBLE_SIZE/2
      playerTop: 760 - 20 - 30, // centerY - halfH
      playerBottom: 760 - 20 + 30, // centerY + halfH
    };
  });
  console.log('Player box:', JSON.stringify(playerBox));

  // Monitor SFX
  const sfxLog: string[] = [];
  await page.evaluate(() => {
    (window as any).__sfx = [];
    const g = (window as any).__GAME__;
    const scene = g.scene.getScene('GameScene');
    const orig = scene.audioSystem.playSfx.bind(scene.audioSystem);
    scene.audioSystem.playSfx = function(name: string, opts: any) {
      (window as any).__sfx.push(name);
      return orig(name, opts);
    };
  });

  // Play: hold long enough to build tower, then dash
  const canvas = page.locator('canvas');
  const box = await canvas.boundingBox()!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  for (let round = 0; round < 10; round++) {
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.waitForTimeout(800 + Math.random() * 300);
    await page.mouse.up();
    await page.waitForTimeout(1500 + Math.random() * 500);

    // Check if game over
    const isOver = await page.evaluate(() => {
      const g = (window as any).__GAME__;
      const scene = g.scene.getScene('GameScene');
      return scene?.gameOver || false;
    });
    if (isOver) {
      await page.mouse.click(cx, cy);
      await page.waitForTimeout(500);
    }
  }

  const finalSfx = await page.evaluate(() => (window as any).__sfx);
  console.log('\nSFX played:', finalSfx.join(', '));

  const hasCollectSmall = finalSfx.includes('sfx_collect_small');
  const hasCollectLarge = finalSfx.includes('sfx_collect_large');

  console.log('\n=== RESULTS ===');
  console.log('Collect small SFX triggered:', hasCollectSmall);
  console.log('Collect large SFX triggered:', hasCollectLarge);

  if (!hasCollectSmall && !hasCollectLarge) {
    console.log('\n🚨 CRITICAL BUG: Collectibles are NEVER collected!');
    console.log('Root cause: Collectibles spawned at Y ~660-700,');
    console.log('player collection zone at Y ~710-770.');
    console.log('Vertical gap prevents any collection.');
  }

  // Check collectible positions within player reach
  const reachable = await page.evaluate(() => {
    const g = (window as any).__GAME__;
    const scene = g.scene.getScene('GameScene');
    if (!scene.collectibleManager) return [];
    const playerCY = 760 - 20; // 740
    const halfH = 20 + 10; // 30
    const playerTop = playerCY - halfH; // 710
    const playerBottom = playerCY + halfH; // 770

    return scene.collectibleManager.collectibles
      .filter((c: any) => !c.collected)
      .map((c: any) => ({
        type: c.type,
        worldY: c.worldY,
        reachable: c.worldY > playerTop && c.worldY < playerBottom,
        gap: Math.min(Math.abs(c.worldY - playerTop), Math.abs(c.worldY - playerBottom)),
      }))
      .slice(0, 5);
  });

  console.log('\nCollectible reachability check:');
  for (const r of reachable) {
    console.log(`  ${r.type} at Y=${Math.round(r.worldY)}: reachable=${r.reachable}, gap=${Math.round(r.gap)}px`);
  }

  // Verify with a known collectible position right next to player
  await page.evaluate(() => {
    const g = (window as any).__GAME__;
    const scene = g.scene.getScene('GameScene');
    // Spawn a test collectible right at the player's overlap zone
    scene.collectibleManager.collectibles.push({
      worldX: 130, // PLAYER_SCREEN_X
      worldY: 740, // player center Y
      type: 'small',
      collected: false,
    });
  });

  await page.waitForTimeout(200); // let next frame collection check run

  const collected = await page.evaluate(() => {
    const g = (window as any).__GAME__;
    const scene = g.scene.getScene('GameScene');
    return scene.collectibleManager.collectibles
      .filter((c: any) => c.worldY === 740)
      .map((c: any) => ({ collected: c.collected, type: c.type }));
  });

  console.log('\nTest collectible at Y=740 (player center):');
  for (const c of collected) {
    console.log(`  ${c.type}: collected=${c.collected}`);
  }

  // Now spawn at the actual collectible Y range
  await page.evaluate(() => {
    const g = (window as any).__GAME__;
    const scene = g.scene.getScene('GameScene');
    scene.collectibleManager.collectibles.push({
      worldX: 130,
      worldY: 690, // typical collectible position
      type: 'small',
      collected: false,
    });
  });

  await page.waitForTimeout(200);
  const collected2 = await page.evaluate(() => {
    const g = (window as any).__GAME__;
    const scene = g.scene.getScene('GameScene');
    return scene.collectibleManager.collectibles
      .filter((c: any) => c.worldY === 690)
      .map((c: any) => ({ collected: c.collected, type: c.type }));
  });

  console.log('\nTest collectible at Y=690 (actual collectible position):');
  for (const c of collected2) {
    console.log(`  ${c.type}: collected=${c.collected}`);
  }

  console.log('\nErrors:', errors.length > 0 ? errors : 'None');
  await browser.close();
})();
