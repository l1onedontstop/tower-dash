import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await p.goto('http://localhost:8080/', { waitUntil: 'load', timeout: 30000 });
await p.waitForTimeout(1500);
await p.evaluate(() => localStorage.clear());
await p.reload({ waitUntil: 'load' });
await p.waitForTimeout(1500);
const read = () => p.evaluate(() => {
  const g = window.__GAME__; const gs = g.scene.getScene('GameScene');
  let ng = 0; for (const gate of gs.gateManager?.gates || []) if (!gate.passed) { ng = gate.requiredHeight; break; }
  return { d: Math.round(gs.distance), gates: gs.gatesPassed, tower: Math.round(gs.player.towerHeight * 10) / 10, ng, over: gs.gameOver };
});
await p.mouse.move(195, 500);
let holding = true; await p.mouse.down();
let lastGates = 0;
for (let t = 0; t < 400; t++) {
  const s = await read();
  if (s.over) {
    const cause = s.tower < s.ng ? 'crash_low(不够高)' : (s.tower > s.ng + 3 ? 'crash_high(堆过头)' : 'in-window?!');
    console.log(`DEATH@${t * 30}ms d=${s.d} gates=${s.gates} tower=${s.tower} nextGate=${s.ng} → ${cause}`);
    break;
  }
  if (s.gates > lastGates) { console.log(`+门@${t * 30}ms d=${s.d} 过门后tower=${s.tower} nextGate=${s.ng}`); lastGates = s.gates; }
  if (s.ng > 0 && s.tower >= s.ng && holding) { console.log(`松手@${t * 30}ms tower=${s.tower} nextGate=${s.ng}`); await p.mouse.up(); holding = false; }
  if (!holding && s.tower < s.ng) { await p.mouse.down(); holding = true; }
  await p.waitForTimeout(30);
}
await b.close();
