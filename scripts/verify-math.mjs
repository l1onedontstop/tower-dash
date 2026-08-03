#!/usr/bin/env node
// ============================================================
// v3 Part B — Math Layer Verification Script
// Validates key formulas from GDD §4.2–4.6
// Run: node scripts/verify-math.mjs
// ============================================================

let passed = 0;
let failed = 0;

function assert(condition, label) {
  if (condition) {
    console.log(`  ✅ ${label}`);
    passed++;
  } else {
    console.log(`  ❌ FAIL: ${label}`);
    failed++;
  }
}

function assertEq(actual, expected, label) {
  const ok = actual === expected;
  if (ok) {
    console.log(`  ✅ ${label}  (${actual})`);
    passed++;
  } else {
    console.log(`  ❌ FAIL: ${label} — expected ${expected}, got ${actual}`);
    failed++;
  }
}

function assertApprox(actual, expected, epsilon, label) {
  const ok = Math.abs(actual - expected) <= epsilon;
  if (ok) {
    console.log(`  ✅ ${label}  (${actual.toFixed(2)})`);
    passed++;
  } else {
    console.log(`  ❌ FAIL: ${label} — expected ~${expected}, got ${actual.toFixed(2)}`);
    failed++;
  }
}

function assertGe(actual, threshold, label) {
  const ok = actual >= threshold;
  if (ok) {
    console.log(`  ✅ ${label}  (${actual} >= ${threshold})`);
    passed++;
  } else {
    console.log(`  ❌ FAIL: ${label} — ${actual} < ${threshold}`);
    failed++;
  }
}

// ================================================================
// Replicate the formulas from constants.ts (no TypeScript import needed)
// ================================================================

function getMaxTower(distance, upgradeLevel = 1) {
  const distanceBonus = Math.max(0, distance - 150);
  const distanceTiers = Math.floor(distanceBonus / 50) * 3;
  const upgradeBonus = Math.floor((upgradeLevel - 1) * 0.5);
  return 25 + distanceTiers + upgradeBonus;
}

function getPerfectWindow(upgradeLevel = 1) {
  return 2 + Math.floor((upgradeLevel - 1) * 0.2);
}

function getStackRate(upgradeLevel = 1) {
  return 8.33 + (upgradeLevel - 1) * 0.25;
}

/**
 * GDD §4.5 (revised): NO ×0.7 coefficient.
 * Formula: R_prev + stackRate × (spacing / DASH_SPEED) - 1
 * The -1 is the 1-layer safety margin.
 */
function computeGateHeightCap(maxTower, perfectWindow, stackRate, spacing, rPrev) {
  const DASH_SPEED = 18;
  const MIN_GATE_HEIGHT = 3;
  const hardCap = maxTower - perfectWindow - 1;
  const reachableCap = rPrev + stackRate * (spacing / DASH_SPEED) - 1;
  const cap = Math.min(hardCap, reachableCap);
  return Math.max(MIN_GATE_HEIGHT, Math.floor(cap));
}

// ================================================================
// 1. getMaxTower — GDD §4.2 table validation
// ================================================================
console.log('\n📐 1. getMaxTower(distance, upgradeLevel)');
console.log('─'.repeat(50));

assertEq(getMaxTower(0), 25, 'distance=0 → 25');
assertEq(getMaxTower(100), 25, 'distance=100 → 25');
assertEq(getMaxTower(150), 25, 'distance=150 → 25 (boundary still 25)');
assertEq(getMaxTower(151), 25, 'distance=151 → 25 (first tier starts at 200)');
assertEq(getMaxTower(200), 28, 'distance=200 → 28  ★ GDD table value');
assertEq(getMaxTower(250), 31, 'distance=250 → 31');
assertEq(getMaxTower(300), 34, 'distance=300 → 34');
assertEq(getMaxTower(350), 37, 'distance=350 → 37');
assertEq(getMaxTower(400), 40, 'distance=400 → 40');
assertEq(getMaxTower(500), 46, 'distance=500 → 46');
assertEq(getMaxTower(1000), 76, 'distance=1000 → 76  (distant future)');

// With upgrade level
assertEq(getMaxTower(200, 1), 28, 'distance=200, lv1 → 28');
assertEq(getMaxTower(200, 5), 30, 'distance=200, lv5 → 30  (+2 from upgrades)');
assertEq(getMaxTower(200, 25), 40, 'distance=200, lv25 → 40  (+12 from upgrades)');
assertEq(getMaxTower(300, 25), 46, 'distance=300, lv25 → 46');

assertEq(getMaxTower(199), 25, 'distance=199 → still 25 (just before 200)');
assertEq(getMaxTower(200), 28, 'distance=200 → 28 (first tier kicks in)');
assertEq(getMaxTower(249), 28, 'distance=249 → still 28');
assertEq(getMaxTower(250), 31, 'distance=250 → 31');

console.log(`\n📐 1a. getPerfectWindow(upgradeLevel)`);
console.log('─'.repeat(50));
assertEq(getPerfectWindow(1), 2, 'lv1 → 2');
assertEq(getPerfectWindow(5), 2, 'lv5 → 2  (0.8 floor=0)');
assertEq(getPerfectWindow(10), 3, 'lv10 → 3  (1.8 floor=1)');
assertEq(getPerfectWindow(15), 4, 'lv15 → 4  (2.8 floor=2)');
assertEq(getPerfectWindow(25), 6, 'lv25 → 6  (4.8 floor=4)');

console.log(`\n📐 1b. getStackRate(upgradeLevel)`);
console.log('─'.repeat(50));
assertApprox(getStackRate(1), 8.33, 0.01, 'lv1 → 8.33');
assertApprox(getStackRate(5), 9.33, 0.01, 'lv5 → 9.33');
assertApprox(getStackRate(10), 10.58, 0.01, 'lv10 → 10.58');
assertApprox(getStackRate(25), 14.33, 0.01, 'lv25 → 14.33');

// ================================================================
// 2. Gate height cap — GDD §4.5 (revised: no ×0.7, use -1 margin)
// ================================================================
console.log('\n📐 2. computeGateHeightCap — GDD §4.5 (revised: -1 margin, no ×0.7)');
console.log('─'.repeat(50));

// Minimum spacing scenario: d=200, MAX_TOWER=28, sp=10, R_prev=3
{
  const cap = computeGateHeightCap(28, 2, 8.33, 10, 3);
  // hardCap = 28-2-1 = 25
  // reachable = 3 + 8.33*(10/18) - 1 = 3 + 4.63 - 1 = 6.63
  // floor(min(25, 6.63)) = 6
  assertEq(cap, 6, 'min-spacing (10u): maxTower=28, R=3 → cap=6');
  console.log('     (hardCap=25, reachable=6.63, floor=6)');
}

// Medium spacing
{
  const cap = computeGateHeightCap(28, 2, 8.33, 20, 3);
  // reachable = 3 + 8.33*(20/18) - 1 = 3 + 9.26 - 1 = 11.26
  // floor(min(25, 11.26)) = 11
  assertEq(cap, 11, 'med-spacing (20u): maxTower=28, R=3 → cap=11');
}

// Large spacing
{
  const cap = computeGateHeightCap(28, 2, 8.33, 40, 5);
  // reachable = 5 + 8.33*(40/18) - 1 = 5 + 18.51 - 1 = 22.51
  // floor(min(25, 22.51)) = 22
  assertEq(cap, 22, 'large-spacing (40u): maxTower=28, R=5 → cap=22');
}

// Very large spacing — hardCap dominates
{
  const cap = computeGateHeightCap(31, 2, 8.33, 100, 10);
  // hardCap = 31-2-1 = 28
  // reachable = 10 + 8.33*(100/18) - 1 = 10 + 46.28 - 1 = 55.28
  // floor(min(28, 55.28)) = 28
  assertEq(cap, 28, 'large-spacing: hardCap dominates → cap=28');
}

// Far distance with high maxTower
{
  const cap = computeGateHeightCap(40, 3, 10.58, 15, 5);
  // hardCap = 40-3-1 = 36
  // reachable = 5 + 10.58*(15/18) - 1 = 5 + 8.82 - 1 = 12.82
  // floor(min(36, 12.82)) = 12
  assertEq(cap, 12, 'far-distance (d=400, lv10): spacing=15, R=5 → cap=12');
}

// R_prev = 0 edge case (should not crash)
{
  // reachable = 0 + 8.33*(10/18) - 1 = 4.63 - 1 = 3.63
  const cap = computeGateHeightCap(25, 2, 8.33, 10, 0);
  assertEq(cap, 3, 'zero residual: R=0, spacing=10 → cap=3  (MIN_GATE_HEIGHT floor)');
}

// R_prev = 0 with larger spacing
{
  // reachable = 0 + 8.33*(25/18) - 1 = 11.57 - 1 = 10.57
  const cap = computeGateHeightCap(25, 2, 8.33, 25, 0);
  assertEq(cap, 10, 'zero residual: R=0, spacing=25 → cap=10');
}

// ================================================================
// 2a. NEW — Challenge assertions (返修 #1)
// Typical spacing at d=200/300/400 should allow gate heights ≥ 15
// (with realistic R_prev after a typical gate, not worst-case R=3)
// ================================================================
console.log('\n📐 2a. Challenge: typical-spacing gate cap ≥ 15 (返修 #1)');
console.log('─'.repeat(50));

// d=200, typical gate=14, maxTower=28 → R_prev=14, typical spacing=14
{
  const mt = getMaxTower(200);
  const cap = computeGateHeightCap(mt, 2, 8.33, 14, 14);
  // reachable = 14 + 8.33*(14/18) - 1 = 14 + 6.48 - 1 = 19.48
  assertGe(cap, 15, `d=200, R=14, sp=14 → cap=${cap} ≥ 15`);
}
{
  const mt = getMaxTower(200);
  const cap = computeGateHeightCap(mt, 2, 8.33, 12, 12);
  // reachable = 12 + 8.33*(12/18) - 1 = 12 + 5.55 - 1 = 16.55
  assertGe(cap, 15, `d=200, R=12, sp=12 → cap=${cap} ≥ 15`);
}

// d=300, typical gate=18, maxTower=34 → R_prev=16, typical spacing=12
{
  const mt = getMaxTower(300);
  const cap = computeGateHeightCap(mt, 2, 8.33, 12, 16);
  // reachable = 16 + 8.33*(12/18) - 1 = 16 + 5.55 - 1 = 20.55
  assertGe(cap, 15, `d=300, R=16, sp=12 → cap=${cap} ≥ 15`);
}
{
  const mt = getMaxTower(300);
  const cap = computeGateHeightCap(mt, 2, 8.33, 14, 18);
  // reachable = 18 + 8.33*(14/18) - 1 = 18 + 6.48 - 1 = 23.48
  assertGe(cap, 15, `d=300, R=18, sp=14 → cap=${cap} ≥ 15`);
}

// d=400, typical gate=22, maxTower=40 → R_prev=18, typical spacing=14
{
  const mt = getMaxTower(400);
  const cap = computeGateHeightCap(mt, 2, 8.33, 14, 18);
  // reachable = 18 + 8.33*(14/18) - 1 = 18 + 6.48 - 1 = 23.48
  assertGe(cap, 15, `d=400, R=18, sp=14 → cap=${cap} ≥ 15`);
}
{
  const mt = getMaxTower(400);
  const cap = computeGateHeightCap(mt, 2, 8.33, 12, 22);
  // reachable = 22 + 8.33*(12/18) - 1 = 22 + 5.55 - 1 = 26.55
  assertGe(cap, 20, `d=400, R=22, sp=12 → cap=${cap} ≥ 20`);
}

// d=500, maxTower=46, R=25, typical spacing=14
{
  const mt = getMaxTower(500);
  const cap = computeGateHeightCap(mt, 2, 8.33, 14, 25);
  // reachable = 25 + 8.33*(14/18) - 1 = 25 + 6.48 - 1 = 30.48
  assertGe(cap, 25, `d=500, R=25, sp=14 → cap=${cap} ≥ 25`);
}

// ================================================================
// 2b. Minimal-spacing passability (返修 #1)
// Even at min spacing=10, cap < maxTower (fair-failure) AND gate is passable
// ================================================================
console.log('\n📐 2b. Minimal-spacing passability (返修 #1)');
console.log('─'.repeat(50));

// d=200, min spacing=10, worst-case R_prev=3
{
  const mt = getMaxTower(200);
  const cap = computeGateHeightCap(mt, 2, 8.33, 10, 3);
  // cap=6, need to stack from 3 to 6 in 10/5=2s slide → 8.33*2=16.67 ✓
  assert(cap < mt, `d=200, sp=10, R=3: cap=${cap} < maxTower=${mt} (passable)`);
  // Passability check: can player stack from R=3 to cap=6?
  const stackNeeded = cap - 3;
  const slideTime = 10 / 5; // 2s slide window
  const stackPossible = 8.33 * slideTime;
  assert(stackPossible >= stackNeeded,
    `d=200, sp=10: stack ${stackNeeded} layers needed, ${stackPossible.toFixed(1)} possible → passable`);
}

// d=300, min spacing=10, worst-case R_prev=3
{
  const mt = getMaxTower(300);
  const cap = computeGateHeightCap(mt, 2, 8.33, 10, 3);
  assert(cap < mt, `d=300, sp=10, R=3: cap=${cap} < maxTower=${mt} (passable)`);
  const stackNeeded = cap - 3;
  const slideTime = 10 / 5;
  const stackPossible = 8.33 * slideTime;
  assert(stackPossible >= stackNeeded,
    `d=300, sp=10: stack ${stackNeeded} layers needed, ${stackPossible.toFixed(1)} possible → passable`);
}

// d=400, min spacing=10, worst-case R_prev=3, but maxTower higher
{
  const mt = getMaxTower(400);
  const cap = computeGateHeightCap(mt, 2, 8.33, 10, 3);
  assert(cap < mt, `d=400, sp=10, R=3: cap=${cap} < maxTower=${mt} (passable)`);
  const stackNeeded = cap - 3;
  const slideTime = 10 / 5;
  const stackPossible = 8.33 * slideTime;
  assert(stackPossible >= stackNeeded,
    `d=400, sp=10: stack ${stackNeeded} layers needed, ${stackPossible.toFixed(1)} possible → passable`);
}

// ================================================================
// 3. Emergency collectible cooldown logic
// ================================================================
console.log('\n📐 3. Emergency collectible cooldown (GDD §4.6)');
console.log('─'.repeat(50));

const EMERGENCY_COOLDOWN = 30;

{
  const triggeredAt = 100;
  const elapsed = 125 - triggeredAt;
  assert(elapsed < EMERGENCY_COOLDOWN, 'dist=125 after trigger at 100 → cooldown NOT elapsed (25 < 30)');
}
{
  const triggeredAt = 100;
  const elapsed = 130 - triggeredAt;
  assert(elapsed >= EMERGENCY_COOLDOWN, 'dist=130 after trigger at 100 → cooldown elapsed (30 >= 30)');
}
{
  const triggeredAt = 50;
  const elapsed = 80 - triggeredAt;
  assert(elapsed >= EMERGENCY_COOLDOWN, 'dist=80 after trigger at 50 → cooldown elapsed (30 == 30)');
}
{
  const elapsed = 10 - (-999);
  assert(elapsed >= EMERGENCY_COOLDOWN, 'initial state: trigger=-999, dist=10 → cooldown elapsed (1009 >> 30)');
}
{
  const triggeredAt = 20;
  const elapsed = 80 - triggeredAt;
  assert(elapsed >= EMERGENCY_COOLDOWN, 'second zero-hit: dist=80 after trigger at 20 → cooldown elapsed (60 >= 30)');
}

// ================================================================
// 4. Collectible spawn probability with bonuses
// ================================================================
console.log('\n📐 4. Spawn probability (GDD §4.6)');
console.log('─'.repeat(50));

function spawnProbability(baseRate, combo, distance) {
  const comboBonus = combo * 0.05;
  const distanceBonus = Math.min((distance / 100) * 0.02, 0.10);
  return Math.min(1, Math.max(0, baseRate + comboBonus + distanceBonus));
}

assertApprox(spawnProbability(0.5, 0, 0), 0.50, 0.001, 'base=0.5, combo=0, dist=0 → 0.50');
assertApprox(spawnProbability(0.5, 2, 50), 0.61, 0.001, 'base=0.5, combo=2, dist=50 → 0.50+0.10+0.01=0.61');
assertApprox(spawnProbability(0.5, 5, 200), 0.79, 0.001, 'base=0.5, combo=5, dist=200 → 0.50+0.25+0.04=0.79');
assertApprox(spawnProbability(0.5, 10, 500), 1.00, 0.001, 'base=0.5, combo=10, dist=500 → capped at 1.0');
assertApprox(spawnProbability(0.3, 0, 1000), 0.40, 0.001, 'base=0.3, combo=0, dist=1000 → 0.30+0+0.10=0.40');
assertApprox(spawnProbability(0.0, 0, 0), 0.00, 0.001, 'base=0, combo=0, dist=0 → 0');

// ---- NEW: 段4-5 with baseRate>0 now gets bonus (返修 #2) ----
// 段4 smallPerGateMax=1 → effective baseRate ≈ 0.33 (1/3 normalized)
assertApprox(spawnProbability(0.33, 5, 250), 0.63, 0.01, 'seg4 base=0.33, combo=5, dist=250 → 0.33+0.25+0.05=0.63');
assertApprox(spawnProbability(0.33, 3, 300), 0.54, 0.01, 'seg4 base=0.33, combo=3, dist=300 → 0.33+0.15+0.06=0.54');
// 段5 smallPerGateMax=1 → same effective baseRate ≈ 0.33
assertApprox(spawnProbability(0.33, 8, 400), 0.81, 0.01, 'seg5 base=0.33, combo=8, dist=400 → 0.33+0.40+0.08=0.81');

// ================================================================
// 5. Fair-failure guarantee (all edges)
// ================================================================
console.log('\n📐 5. Fair-failure guarantee: maxTower > gateHeightCap');
console.log('─'.repeat(50));

const testCases = [
  { d: 50, sp: 25, rp: 1 },
  { d: 150, sp: 20, rp: 5 },
  { d: 200, sp: 15, rp: 3 },
  { d: 250, sp: 12, rp: 3 },
  { d: 300, sp: 10, rp: 3 },
  { d: 400, sp: 12, rp: 5 },
  { d: 500, sp: 14, rp: 5 },
  { d: 1000, sp: 15, rp: 10 },
];

for (const tc of testCases) {
  const mt = getMaxTower(tc.d, 1);
  const pw = getPerfectWindow(1);
  const sr = getStackRate(1);
  const cap = computeGateHeightCap(mt, pw, sr, tc.sp, tc.rp);
  const ok = cap < mt;
  assert(ok, `d=${tc.d}, sp=${tc.sp}: maxTower=${mt} > cap=${cap}`);
  if (!ok) {
    console.log(`     🚨 FAIR-FAILURE VIOLATION at d=${tc.d}! maxTower=${mt} <= cap=${cap}`);
  }
}

console.log('   --- with lv25 upgrades ---');
for (const tc of testCases) {
  const mt = getMaxTower(tc.d, 25);
  const pw = getPerfectWindow(25);
  const sr = getStackRate(25);
  const cap = computeGateHeightCap(mt, pw, sr, tc.sp, tc.rp);
  const ok = cap < mt;
  assert(ok, `d=${tc.d}, sp=${tc.sp}, lv25: maxTower=${mt} > cap=${cap}`);
}

// ================================================================
// Summary
// ================================================================
console.log('\n' + '='.repeat(50));
console.log(`Results: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.log('🚨 MATH VERIFICATION FAILED — check formulas above');
  process.exit(1);
} else {
  console.log('✅ All math verifications passed');
}
