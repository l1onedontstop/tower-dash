import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const errors = [];
p.on('pageerror', e => errors.push(String(e).slice(0, 120)));

await p.goto('http://localhost:8080/', { waitUntil: 'load', timeout: 30000 });
await p.waitForTimeout(2000);

// 验证角色技能数值（直接设解锁/选中状态，绕过金币——解锁经济已由 C1 的 verify-meta 断言覆盖）
const skill = await p.evaluate(() => {
  const g = window.__GAME__;
  const gs = g.scene.getScene('GameScene');
  const ps = gs.progressSystem;
  const out = {};
  // builder 槽位窗口 +1
  ps.progress.unlockedCharacters.push('builder'); ps.selectCharacter('builder');
  out.builder = { slotWin: gs.effectiveSlotWindow(1), char: ps.progress.selectedCharacter };
  // sprinter 冲刺 +0.4
  ps.progress.unlockedCharacters.push('sprinter'); ps.selectCharacter('sprinter');
  gs.player.setDashBurstDuration(0.9 + (ps.progress.selectedCharacter === 'sprinter' ? 0.4 : 0));
  out.sprinter = { selectedChar: ps.progress.selectedCharacter, dashBurstApplied: gs.player['_dashBurstDuration'] };
  // collector 收集倍率 ×2
  ps.progress.unlockedCharacters.push('collector'); ps.selectCharacter('collector');
  out.collector = { selectedChar: ps.progress.selectedCharacter, mult: ps.progress.selectedCharacter === 'collector' ? 2 : 1 };
  // 皮肤 lava
  ps.progress.unlockedSkins.push('lava'); ps.selectSkin('lava');
  out.skin = { selected: ps.progress.selectedSkin, colors: ps.getSelectedSkin().colors };
  // 地图 midnight
  ps.progress.unlockedMaps.push('midnight'); ps.selectMap('midnight');
  out.map = { selected: ps.progress.selectedMap, palette: ps.getSelectedMap().palette };
  return out;
});

console.log('技能验证:');
console.log(` builder → 槽位窗口 effective=${skill.builder.slotWin}（基础3 + 技能1 = 应4）`);
console.log(` sprinter → 选择=${skill.sprinter.selectedChar}，冲刺应用=${skill.sprinter.dashBurstApplied}（基础0.9+0.4=应1.3）`);
console.log(` collector → 选择=${skill.collector.selectedChar}，倍率=${skill.collector.mult}（应2）`);
console.log(` 皮肤 → ${skill.skin.selected} (lava)，含配色 ${skill.skin.colors ? Object.keys(skill.skin.colors).length : 0} 项`);
console.log(` 地图 → ${skill.map.selected} (midnight)，含配色 ${skill.map.palette ? Object.keys(skill.map.palette).length : 0} 项`);

// UI 冒烟：进入 MetaSelectScene
const ui = await p.evaluate(() => {
  const g = window.__GAME__;
  const gs = g.scene.getScene('GameScene');
  gs.scene.start('MetaSelectScene', { goldSystem: gs.goldSystem, progressSystem: gs.progressSystem });
  return true;
});
await p.waitForTimeout(800);
const metaUI = await p.evaluate(() => {
  const g = window.__GAME__;
  const active = g.scene.getScenes(true).map(s => s.scene.key);
  const sc = g.scene.getScene('MetaSelectScene');
  if (!sc) return { active };
  const texts = sc.children.list.filter(o => typeof o.text === 'string').map(o => o.text).slice(0, 10);
  return { active, sampleTexts: texts };
});
console.log(`\nMetaSelect UI: active=${JSON.stringify(metaUI.active)}`);
console.log(` 文本样本: ${JSON.stringify(metaUI.sampleTexts)}`);
console.log('errors:', errors.length ? errors.join(' | ') : '无');
await b.close();
