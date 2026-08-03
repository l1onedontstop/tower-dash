import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
p.on('pageerror', e => console.log('PAGEERROR STACK:\n' + (e.stack || e).slice(0, 1400) + '\n---'));
await p.goto('http://localhost:8080/', { waitUntil: 'load', timeout: 30000 });
await p.waitForTimeout(2000);
await p.mouse.move(195, 500);
await p.mouse.down(); await p.waitForTimeout(120); await p.mouse.up();
await p.waitForTimeout(3500);
await p.evaluate(() => {
  const g = window.__GAME__;
  const gs = g.scene.getScene('GameScene');
  gs.scene.start('UpgradeScene', { goldSystem: gs.goldSystem, progressSystem: gs.progressSystem });
});
await p.waitForTimeout(800);
await p.mouse.click(195, 804);
await p.waitForTimeout(2500);
const st = await p.evaluate(() => {
  const g = window.__GAME__;
  return { active: g.scene.getScenes(true).map(s => s.scene.key) };
});
console.log('active:', JSON.stringify(st.active));
await b.close();
