import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
p.on('pageerror', e => errors.push('pageerror: ' + String(e).slice(0, 150)));
await p.goto('http://localhost:8080/', { waitUntil: 'load', timeout: 30000 });
await p.waitForTimeout(2000);
await p.mouse.move(195, 500);
await p.mouse.down(); await p.waitForTimeout(120); await p.mouse.up();
await p.waitForTimeout(3500);

// 用 getWorldTransformMatrix 算按钮真实世界坐标
const btn = await p.evaluate(() => {
  const g = window.__GAME__;
  const sc = g.scene.getScenes(true)[0];
  for (const o of sc.children.list) {
    if (o && typeof o.text === 'string' && o.text === '[升级商店]') {
      const m = o.getWorldTransformMatrix();
      return { wx: Math.round(m.tx), wy: Math.round(m.ty), scene: sc.scene.key };
    }
  }
  return null;
});
console.log('[升级商店] world:', JSON.stringify(btn));

if (btn) {
  await p.mouse.click(btn.wx, btn.wy);
  await p.waitForTimeout(700);
  const st = await p.evaluate(() => {
    const g = window.__GAME__;
    return { active: g.scene.getScenes(true).map(s => s.scene.key) };
  });
  console.log('点击后 active:', JSON.stringify(st.active));
}

// 若没进商店，尝试在常见位置点：面板底部中央区域
if (true) {
  const st = await p.evaluate(() => { const g = window.__GAME__; return { active: g.scene.getScenes(true).map(s => s.scene.key) }; });
  if (!st.active.includes('UpgradeScene')) {
    console.log('world 点击未生效，尝试底部区域扫描点击...');
    // 扫描 y=700-780 区域几个点
    for (const y of [710, 730, 750, 770]) {
      for (const x of [150, 195, 240]) {
        await p.mouse.click(x, y);
        await p.waitForTimeout(300);
        const st2 = await p.evaluate(() => { const g = window.__GAME__; return { active: g.scene.getScenes(true).map(s => s.scene.key) }; });
        if (st2.active.includes('UpgradeScene')) { console.log(`✅ 点(${x},${y}) 进入商店`); process.exit(0); }
      }
    }
    console.log('扫描未进入商店');
  }
}
console.log('errors:', errors.length ? errors.join(' | ') : '无');
await b.close();
