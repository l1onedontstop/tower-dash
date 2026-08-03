// V3 verification Playwright script
import { chromium } from 'playwright';

const URL = 'http://localhost:5173/';

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 480, height: 854 },
  });

  // ================================================================
  // Test 1: First session — tutorial appears
  // ================================================================
  console.log('=== Test 1: Tutorial on first session ===');
  const page1 = await context.newPage();
  await page1.goto(URL, { waitUntil: 'domcontentloaded' });
  await page1.evaluate(() => localStorage.clear());
  await page1.reload({ waitUntil: 'domcontentloaded' });
  await page1.waitForTimeout(2500);

  // Check for tutorial text
  const tutorialText = await page1.evaluate(() => {
    const texts = [];
    document.querySelectorAll('*').forEach(el => {
      if (el.textContent && el.textContent.length > 0 && el.textContent.length < 100) {
        texts.push(el.textContent.trim());
      }
    });
    return texts.filter(t => t.includes('按住') || t.includes('堆') || t.includes('松手') || t.includes('冲刺'));
  });
  console.log('  Tutorial HUD texts found:', JSON.stringify(tutorialText));

  // ================================================================
  // Test 2: Interact — hold to stack, release to dash
  // ================================================================
  console.log('\n=== Test 2: Basic interaction ===');
  const centerX = 240, centerY = 427;

  // Tap and hold
  await page1.mouse.move(centerX, centerY);
  await page1.mouse.down();
  await page1.waitForTimeout(400);
  await page1.mouse.up();
  await page1.waitForTimeout(2000);

  // Check page for any game-related text
  const pageBody = await page1.evaluate(() => document.body.innerText.substring(0, 300));
  console.log('  Page body (first 300 chars):', pageBody);

  // ================================================================
  // Test 3: Play several stack-dash cycles
  // ================================================================
  console.log('\n=== Test 3: Multi-gate gameplay ===');
  for (let i = 0; i < 15; i++) {
    const holdTime = 200 + Math.random() * 300;
    await page1.mouse.down();
    await page1.waitForTimeout(holdTime);
    await page1.mouse.up();
    await page1.waitForTimeout(800);
  }
  await page1.waitForTimeout(5000);

  // Check for game over panel
  const gameOverContent = await page1.evaluate(() => {
    const texts = [];
    document.querySelectorAll('*').forEach(el => {
      const t = (el.textContent || '').trim();
      if (t && t.length > 2 && t.length < 100) texts.push(t);
    });
    return texts;
  });
  const relevant = gameOverContent.filter(t =>
    t.includes('GAME OVER') || t.includes('再来一次') || t.includes('升级商店') ||
    t.includes('金币') || t.includes('得分') || t.includes('完美') || t.includes('Combo') ||
    t.includes('过门') || t.includes('收集')
  );
  console.log('  Game Over / HUD texts:', JSON.stringify(relevant));

  // ================================================================
  // Test 4: Click retry if available
  // ================================================================
  console.log('\n=== Test 4: Restart ===');
  const clicked = await page1.evaluate(() => {
    const all = document.querySelectorAll('*');
    for (const el of all) {
      if (el.textContent && el.textContent.includes('再来一次')) {
        el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        return true;
      }
    }
    return false;
  });
  console.log('  Retry clicked:', clicked);
  await page1.waitForTimeout(2000);

  // Check localStorage
  const lsData = await page1.evaluate(() => {
    const raw = localStorage.getItem('tower_dash_progress');
    return raw ? JSON.parse(raw) : null;
  });
  console.log('  localStorage data:', lsData ? JSON.stringify(lsData) : 'NOT FOUND');

  await page1.close();

  // ================================================================
  // Test 5: Persistence
  // ================================================================
  console.log('\n=== Test 5: Persistence across sessions ===');
  const page2 = await context.newPage();
  await page2.goto(URL, { waitUntil: 'domcontentloaded' });
  await page2.waitForTimeout(2000);

  const lsData2 = await page2.evaluate(() => {
    const raw = localStorage.getItem('tower_dash_progress');
    return raw ? JSON.parse(raw) : null;
  });
  console.log('  Persisted data:', lsData2 ? JSON.stringify(lsData2) : 'NOT FOUND');

  await page2.close();
  await browser.close();

  console.log('\n=== Verification Complete ===');
}

main().catch(console.error);
