#!/usr/bin/env node
// scripts/visual-introspect.mjs
// Object-level visual introspection of the live game at each key state.
// Real evidence: text content/size/color/pos, sprites, graphics fill colors,
// active tweens, camera + timeScale. No pixel faking.
// Run: node scripts/visual-introspect.mjs
import { chromium } from 'playwright';
import * as fs from 'fs';

const OUT = '/Users/luzhiyang/dev/hypercasual-game/docs/screenshots/v38-review';
const GAME_URL = 'http://localhost:8080';

const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

async function center() {
  return page.evaluate(() => {
    const c = document.querySelector('canvas');
    const r = c.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
}

async function gstate() {
  return page.evaluate(() => {
    const g = window.__GAME__;
    const sc = g.scene.getScene('GameScene');
    return {
      scene: g.scene.getScenes(true).map(s => s.scene.key),
      timeScale: sc?.time?.timeScale,
      playerState: sc?.player?.state,
      tower: Math.round((sc?.player?.towerHeight ?? -1) * 10) / 10,
      dashing: !!sc?.player?.isDashing,
      gameOver: !!sc?.gameOver,
      gatesPassed: sc?.gatesPassed,
      perfectGates: sc?.statsPerfectGates,
      combo: sc?.player?.combo,
      distance: Math.round((sc?.distance ?? 0) * 10) / 10,
    };
  });
}

// Dump the full visible scene-graph of a scene.
async function dump(label) {
  const d = await page.evaluate((lbl) => {
    const g = window.__GAME__;
    const out = { label: lbl, scenes: {} };
    for (const sc of g.scene.getScenes(true)) {
      const key = sc.scene.key;
      if (key === '__MAIN' || key === 'BootScene' || key === 'PreloadScene') continue;
      const texts = [];
      const sprites = [];
      const gfx = [];
      let tweenCount = 0;
      const tweens = [];
      for (const o of sc.children.list) {
        if (!o || typeof o !== 'object') continue;
        if (!o.visible && o.depth < 900) continue; // skip hidden non-HUD
        if (o.type === 'Text') {
          texts.push({
            txt: String(o.text).slice(0, 30),
            size: o.style?.fontSize ?? o._style?.fontSize,
            color: o.style?.color ?? o._style?.color,
            style: o.style?.fontStyle ?? o._style?.fontStyle,
            x: Math.round(o.x), y: Math.round(o.y),
            s: o.scaleX?.toFixed(2), a: o.alpha?.toFixed(2),
            d: o.depth, v: o.visible,
          });
        } else if (o.type === 'Sprite' || o.type === 'Image') {
          sprites.push({
            tex: o.texture?.key, x: Math.round(o.x), y: Math.round(o.y),
            s: `${o.scaleX.toFixed(2)}x${o.scaleY.toFixed(2)}`, a: o.alpha.toFixed(2),
            tint: typeof o.tintTopLeft === 'number' ? '#' + o.tintTopLeft.toString(16).padStart(6, '0') : undefined,
            d: o.depth, v: o.visible,
          });
        } else if (o.type === 'Graphics') {
          let fills = [];
          let cmds = 0;
          try { cmds = o.commands.length; } catch { cmds = -1; }
          try {
            const seen = new Set();
            for (const c of o.commands.slice(0, 200)) {
              if (c.type === 0 && c.fillStyle && !seen.has(c.fillStyle.color)) {
                seen.add(c.fillStyle.color);
                fills.push('#' + c.fillStyle.color.toString(16).padStart(6, '0') + ' a' + (c.fillStyle.alpha ?? 1).toFixed(2));
              }
            }
          } catch {}
          gfx.push({ x: Math.round(o.x), y: Math.round(o.y), depth: o.depth, cmds, fills: fills.slice(0, 8), visible: o.visible });
        }
      }
      for (const t of sc.tweens?.getAll?.() ?? []) {
        tweenCount++;
        const props = Object.keys(t.propStore?.props ?? t.targets?.[0] ? Object.keys(t) : {}).slice(0, 4);
        tweens.push({
          dur: t.duration, ease: t.ease?.name ?? String(t.ease).split('.').pop(),
          progress: Math.round((t.elapsed / Math.max(1, t.duration)) * 100),
          targets: (t.targets ?? []).map(tg => (tg && tg.constructor && tg.constructor.name) || '?'),
          props: props.slice(0, 4),
        });
      }
      out.scenes[key] = { texts: texts.slice(0, 40), sprites: sprites.slice(0, 25), gfx: gfx.slice(0, 12), tweenCount, tweens: tweens.slice(0, 12) };
    }
    out.game = { timeScale: g.loop.timeScale };
    return out;
  }, label);
  fs.writeFileSync(`${OUT}/introspect_${label}.json`, JSON.stringify(d, null, 1));
  console.log(`\n########## INTROSPECT: ${label} ##########`);
  for (const [k, v] of Object.entries(d.scenes)) {
    console.log(`\n-- scene ${k} (${v.texts.length} texts, ${v.sprites.length} sprites, ${v.gfx.length} gfx, ${v.tweenCount} tweens) --`);
    for (const t of v.texts) console.log(`   TXT "${t.txt}" sz=${t.size} col=${t.color} st=${t.style} @(${t.x},${t.y}) s=${t.s} a=${t.a} d=${t.d}`);
    for (const sp of v.sprites) console.log(`   SPR ${sp.tex} @(${sp.x},${sp.y}) s=${sp.s} a=${sp.a} tint=${sp.tint} d=${sp.d}`);
    for (const gg of v.gfx) console.log(`   GFX cmds=${gg.cmds} fills=[${gg.fills.join(', ')}] d=${gg.depth} v=${gg.visible}`);
    for (const tw of v.tweens) console.log(`   TWEEN dur=${tw.dur} ease=${tw.ease} progress=${tw.progress}% targets=${tw.targets.join(',')} props=${tw.props.join(',')}`);
  }
}

await page.goto(GAME_URL, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('canvas', { timeout: 15000 });
await page.waitForTimeout(2500);
console.log('state:', JSON.stringify(await gstate()));
await dump('tutorial');

// Stacking
const { x, y } = await center();
await page.mouse.move(x, y);
await page.mouse.down();
await page.waitForTimeout(400);
console.log('state:', JSON.stringify(await gstate()));
await dump('stacking');
await page.screenshot({ path: `${OUT}/introspect_stacking.png` });

// Controlled release at tower = gate req (perfect target)
const tgt = await page.evaluate(() => {
  const sc = window.__GAME__.scene.getScene('GameScene');
  const g0 = sc.gateManager.gates.find(g => !g.passed);
  return g0 ? g0.requiredHeight : 3;
});
console.log('target gate req =', tgt);
// release now? We're at 400ms hold. Just release; tower may be near req.
await page.mouse.up();

// Wait for the FIRST gate to pass and detect perfect.
const pass = await page.evaluate((idx) => new Promise((resolve) => {
  const sc = window.__GAME__.scene.getScene('GameScene');
  const t0 = Date.now();
  const iv = setInterval(() => {
    const gate = sc.gateManager.gates[idx];
    if (gate?.passed) { clearInterval(iv); resolve({ req: gate.requiredHeight, perfect: sc.statsPerfectGates }); }
    if (Date.now() - t0 > 20000) { clearInterval(iv); resolve({ timeout: true }); }
  }, 8);
}), 0);
console.log('gate pass:', JSON.stringify(pass));
console.log('state:', JSON.stringify(await gstate()));
await dump('gatepass');
await page.screenshot({ path: `${OUT}/introspect_gatepass.png` });

// Let it run toward next gate, then deliberate crash (release under-stack)
await page.waitForTimeout(2500);
console.log('state before crash:', JSON.stringify(await gstate()));
await page.mouse.down(); // hold a tiny bit
await page.waitForTimeout(120);
await page.mouse.up(); // release low → crash_low
await page.waitForTimeout(300);
console.log('state:', JSON.stringify(await gstate()));

// wait for gameOver
let go = false;
for (let i = 0; i < 200; i++) {
  const st = await gstate();
  if (st.gameOver) { go = true; break; }
  await page.waitForTimeout(50);
}
console.log('gameOver:', go, JSON.stringify(await gstate()));
await dump('crash');
await page.screenshot({ path: `${OUT}/introspect_crash.png` });
await page.waitForTimeout(1500);
await dump('gameover_panel');
await page.screenshot({ path: `${OUT}/introspect_gameover_panel.png` });

// Upgrade shop
await page.evaluate(() => {
  const sc = window.__GAME__.scene.getScene('GameScene');
  sc.gameOverPanel.shopBtn.emit('pointerdown', {});
});
await page.waitForTimeout(1000);
await dump('upgrade_shop');

// Meta select
await page.evaluate(() => {
  const sc = window.__GAME__.scene.getScene('UpgradeScene');
  const meta = sc.children.list.find(o => o.text && o.text.includes('角色'));
  if (meta) meta.emit('pointerdown');
});
await page.waitForTimeout(900);
await dump('meta_characters');
await page.evaluate(() => window.__GAME__.scene.getScene('MetaSelectScene').tabSkin.emit('pointerdown'));
await page.waitForTimeout(400);
await dump('meta_skins');
await page.evaluate(() => window.__GAME__.scene.getScene('MetaSelectScene').tabMap.emit('pointerdown'));
await page.waitForTimeout(400);
await dump('meta_maps');

await browser.close();
console.log('errors:', errors.length ? errors.join(' | ') : 'none');
