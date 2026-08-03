import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const errors = [];
p.on('pageerror', e => errors.push(String(e).slice(0, 120)));
await p.goto('http://localhost:8080/', { waitUntil: 'load', timeout: 30000 });
await p.waitForTimeout(1500);
// 选 builder + 重启场景（真实流程：MetaSelect → 开始游戏）
const r = await p.evaluate(() => {
  const g = window.__GAME__;
  const gs = g.scene.getScene('GameScene');
  const ps = gs.progressSystem;
  ps.progress.unlockedCharacters.push('builder');
  ps.selectCharacter('builder');
  ps.save();
  gs.scene.start('GameScene', { goldSystem: gs.goldSystem, progressSystem: ps });
  return true;
});
await p.waitForTimeout(1500);
const out = await p.evaluate(() => {
  const g = window.__GAME__;
  const gs = g.scene.getScene('GameScene');
  return {
    selectedChar: gs.selectedCharId,
    slotWin: gs.effectiveSlotWindow(1),
    expected: 'builder → 4',
  };
});
console.log(`真实流程: 选择=${out.selectedChar} 槽位窗口=${out.slotWin}（${out.expected}）`);
console.log('errors:', errors.length ? errors.join(' | ') : '无');
await b.close();
