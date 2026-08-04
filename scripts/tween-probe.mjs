import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
async function center() {
  return page.evaluate(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
}
async function dumpTweens(label) {
  return page.evaluate((lbl) => {
    const sc = window.__GAME__.scene.getScene('GameScene');
    const tms = sc.tweens.tweens || [];
    const active = tms.filter(t => t.isActive && !t.hasCompleted).map(t => ({
      target: (t.targets && t.targets[0] && t.targets[0].constructor && t.targets[0].constructor.name) || t.targets?.[0]?.type || '?',
      props: Object.keys(t.propStore?.props ?? {}).filter(p => p !== 'duration'),
      dur: t.duration,
      ease: t.ease ? (typeof t.ease === 'function' ? t.ease.name : String(t.ease)) : '?',
      progress: Math.round((t.elapsed / Math.max(1, t.duration)) * 100),
    }));
    return { label: lbl, timeScale: sc.time.timeScale, count: active.length, tweens: active.slice(0, 15) };
  }, label);
}
await page.goto('http://localhost:8080', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('canvas', { timeout: 15000 });
await page.waitForTimeout(2000);
await page.evaluate(() => { const sc = window.__GAME__.scene.getScene('GameScene'); sc.progressSystem.tutorialCompleted = true; sc.tutorialHints.completeTutorial(); });
// stack briefly then dump during stacking
const { x, y } = await center();
await page.mouse.move(x, y);
await page.mouse.down();
await page.waitForTimeout(300);
console.log('STACKING:', JSON.stringify(await dumpTweens('stacking')));
await page.mouse.up();
await page.waitForTimeout(50);
console.log('DASH:', JSON.stringify(await dumpTweens('dash')));
// wait for gate pass (perfect)
const pass = await page.evaluate(() => new Promise(res => {
  const sc = window.__GAME__.scene.getScene('GameScene'); const iv = setInterval(() => {
    if (sc.gateManager.gates[0]?.passed) { clearInterval(iv); res({ perfect: sc.statsPerfectGates }); }
  }, 6);
}));
console.log('pass:', JSON.stringify(pass));
await page.waitForTimeout(60);
console.log('PERFECT+60ms:', JSON.stringify(await dumpTweens('perfect')));
await page.waitForTimeout(200);
console.log('PERFECT+260ms:', JSON.stringify(await dumpTweens('perfect260')));
// let it crash
await page.waitForTimeout(2000);
await page.mouse.down(); await page.waitForTimeout(120); await page.mouse.up();
for (let i=0;i<200;i++){ const st=await page.evaluate(()=>window.__GAME__.scene.getScene('GameScene').gameOver); if(st)break; await page.waitForTimeout(50); }
await page.waitForTimeout(200);
console.log('GAMEOVER+200ms:', JSON.stringify(await dumpTweens('gameover')));
await page.waitForTimeout(1000);
console.log('GAMEOVER+1.2s:', JSON.stringify(await dumpTweens('gameover1200')));
await browser.close();
