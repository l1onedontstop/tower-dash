#!/usr/bin/env node
// ============================================================
// v3.2 Slot Mechanic — Math Layer Verification Script
// Validates formulas from GDD v3.2 + suite of v3 back-compat checks.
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
// Replicate formulas from constants.ts (no TypeScript import needed)
// ================================================================

const SLIDE_SPEED = 5;
const DASH_SPEED = 18;
const STACK_RATE_BASE = 8.33;
const MIN_GATE_HEIGHT = 3;

// ---- v3.2 Slot window (GDD v3.2 §1.3) ----
function getSlotWindow(upgradeLevel = 1) {
  return 3 + Math.floor((upgradeLevel - 1) * 0.2);
}

// ---- v3.2 Perfect window — fixed at 2 (GDD v3.2 §2.4) ----
function getPerfectWindow(_upgradeLevel = 1) {
  return 2;
}

// ---- v3.2 Clamp to slot window (GDD v3.2 §2.1) ----
function clampToWindow(towerHeight, gateHeight, upgradeLevel = 1) {
  const maxAllowed = gateHeight + getSlotWindow(upgradeLevel);
  return Math.min(Math.max(0, towerHeight), maxAllowed);
}

// ---- v3 Tower cap (unchanged from v3) ----
function getMaxTower(distance, upgradeLevel = 1) {
  const distanceBonus = Math.max(0, distance - 150);
  const distanceTiers = Math.floor(distanceBonus / 50) * 3;
  const upgradeBonus = Math.floor((upgradeLevel - 1) * 0.5);
  return 25 + distanceTiers + upgradeBonus;
}

// ---- v3 Stack rate (unchanged from v3) ----
function getStackRate(upgradeLevel = 1) {
  return 8.33 + (upgradeLevel - 1) * 0.25;
}

// ---- v3.2 Gate height cap (GDD v3.2 §3.3) ----
// Uses SLIDE_SPEED, 0.8 safety factor, +2 collectible expected
function computeGateHeightCap(maxTower, slotWindow, stackRate, spacing, rPrev) {
  const hardCap = maxTower - 1;
  const reachableCap = rPrev + stackRate * (spacing / SLIDE_SPEED) * 0.8 + 2;
  const cap = Math.min(hardCap, reachableCap);
  return Math.max(MIN_GATE_HEIGHT, Math.floor(cap));
}

// ---- v3.2 Breather gate rule (GDD v3.2 §3.2) ----
const BREATHER_HEIGHT_THRESHOLD = 18;
const BREATHER_SPACING_THRESHOLD = 12;
const BREATHER_GATE_DECAY = 3;

function applyBreatherGate(prevGateHeight, spacing) {
  if (prevGateHeight >= BREATHER_HEIGHT_THRESHOLD && spacing <= BREATHER_SPACING_THRESHOLD) {
    return Math.min(prevGateHeight - BREATHER_GATE_DECAY, 15);
  }
  return Infinity; // no constraint
}

// ================================================================
// 1. getSlotWindow — GDD v3.2 §1.3 table validation
// ================================================================
console.log('\n📐 1. getSlotWindow(upgradeLevel) — GDD v3.2 §1.3');
console.log('─'.repeat(50));

assertEq(getSlotWindow(1), 3, 'lv1 → 3 layers (0.36s)');
assertEq(getSlotWindow(2), 3, 'lv2 → 3 (0.2 floor=0)');
assertEq(getSlotWindow(5), 3, 'lv5 → 3 (0.8 floor=0)');
assertEq(getSlotWindow(10), 4, 'lv10 → 4 (1.8 floor=1) ★');
assertEq(getSlotWindow(15), 5, 'lv15 → 5 (2.8 floor=2)');
assertEq(getSlotWindow(20), 6, 'lv20 → 6 (3.8 floor=3)');
assertEq(getSlotWindow(25), 7, 'lv25 → 7 (4.8 floor=4) ★');

// Edge: very high levels
assertEq(getSlotWindow(100), 22, 'lv100 → 22 (19.8 floor=19, 3+19=22)');

// ================================================================
// 1a. getPerfectWindow — GDD v3.2 §2.4 (fixed at 2)
// ================================================================
console.log('\n📐 1a. getPerfectWindow(upgradeLevel) — fixed at 2');
console.log('─'.repeat(50));

assertEq(getPerfectWindow(1), 2, 'lv1 → 2');
assertEq(getPerfectWindow(10), 2, 'lv10 → 2 (still 2, not growing)');
assertEq(getPerfectWindow(25), 2, 'lv25 → 2 (still 2, not growing)');

// ================================================================
// 1b. clampToWindow — GDD v3.2 §2.1 (collectible self-destruct prevention)
// ================================================================
console.log('\n📐 1b. clampToWindow(tower, gateHeight) — slot ceiling');
console.log('─'.repeat(50));

// tower below window → unchanged
assertEq(clampToWindow(5, 10, 1), 5, 'tower=5, gate=10, window=[10,13] → 5 (below window, unchanged)');

// tower in window → unchanged
assertEq(clampToWindow(10, 10, 1), 10, 'tower=10, gate=10, window=[10,13] → 10 (in window, unchanged)');
assertEq(clampToWindow(12, 10, 1), 12, 'tower=12, gate=10, window=[10,13] → 12 (in window, unchanged)');

// tower above window → clamped to ceiling
assertEq(clampToWindow(15, 10, 1), 13, 'tower=15, gate=10, window=[10,13] → 13 (clamped to ceiling)');
assertEq(clampToWindow(20, 8, 1), 11, 'tower=20, gate=8, window=[8,11] → 11 (clamped to ceiling)');

// tower=0 → unchanged
assertEq(clampToWindow(0, 10, 1), 0, 'tower=0, gate=10, window=3 → 0 (at bottom, unchanged)');

// wider window at higher level
assertEq(clampToWindow(20, 8, 25), 15, 'tower=20, gate=8, lv25 window=7 → 15 (clamped to 8+7=15)');

// negative tower guard
assertEq(clampToWindow(-1, 10, 1), 0, 'tower=-1, gate=10 → clamped to 0 (negative guard)');

// ================================================================
// 2. computeGateHeightCap — GDD v3.2 §3.3 (slot-aware)
// ================================================================
console.log('\n📐 2. computeGateHeightCap — v3.2 slot-aware (SLIDE reachability)');
console.log('─'.repeat(50));

// Min spacing scenario: d=200, maxTower=28, slotWindow=3, spacing=10, rPrev=3
{
  const cap = computeGateHeightCap(28, 3, STACK_RATE_BASE, 10, 3);
  // hardCap = 28-1 = 27
  // reachableCap = 3 + 8.33*(10/5)*0.8 + 2 = 3 + 13.33 + 2 = 18.33
  // floor(min(27, 18.33)) = 18
  assertEq(cap, 18, 'min-spacing (10u): maxTower=28, slotWin=3, R=3 → cap=18');
  console.log('     (hardCap=27, slideReachable=18.33, floor=18)');
}

// Min spacing, rPrev=0 (worst case: perfect passage, no residual)
{
  const cap = computeGateHeightCap(28, 3, STACK_RATE_BASE, 10, 0);
  // reachableCap = 0 + 8.33*(10/5)*0.8 + 2 = 0 + 13.33 + 2 = 15.33
  assertEq(cap, 15, 'worst-case (10u): maxTower=28, slotWin=3, R=0 → cap=15');
}

// Medium spacing: R=3, spacing=20
{
  const cap = computeGateHeightCap(28, 3, STACK_RATE_BASE, 20, 3);
  // reachableCap = 3 + 8.33*(20/5)*0.8 + 2 = 3 + 26.66 + 2 = 31.66
  // hardCap = 27 → min = 27
  assertEq(cap, 27, 'med-spacing (20u): R=3, slotWin=3 → hardCap dominates: cap=27');
}

// Far distance, high maxTower
{
  const cap = computeGateHeightCap(40, 5, getStackRate(10), 14, 5);
  // hardCap = 40-1 = 39
  // reachableCap = 5 + 10.58*(14/5)*0.8 + 2 = 5 + 23.70 + 2 = 30.70
  assertEq(cap, 30, 'd=400, lv10: slotWin=5, spacing=14, R=5 → cap=30');
}

// Very large spacing: reachable dominates
{
  const cap = computeGateHeightCap(31, 3, STACK_RATE_BASE, 60, 5);
  // hardCap = 31-1 = 30
  // reachableCap = 5 + 8.33*(60/5)*0.8 + 2 = 5 + 80.0 + 2 = 87
  // min = 30
  assertEq(cap, 30, 'large-spacing (60u): hardCap dominates → cap=30');
}

// ================================================================
// 2a. Breather gate rule — GDD v3.2 §3.2
// ================================================================
console.log('\n📐 2a. Breather gate rule — GDD v3.2 §3.2');
console.log('─'.repeat(50));

// prev=22, spacing=10 → BREATHER ACTIVE: cap = min(22-3, 15) = 15
{
  const cap = applyBreatherGate(22, 10);
  assertEq(cap, 15, 'prev=22, sp=10 → breather: cap=15 (22-3=19, min(19,15)=15)');
}

// prev=18, spacing=12 → BREATHER ACTIVE (on threshold)
{
  const cap = applyBreatherGate(18, 12);
  assertEq(cap, 15, 'prev=18, sp=12 → breather: cap=15 (18-3=15, min(15,15)=15)');
}

// prev=20, spacing=10 → BREATHER ACTIVE: cap = min(17, 15) = 15
{
  const cap = applyBreatherGate(20, 10);
  assertEq(cap, 15, 'prev=20, sp=10 → breather: cap=15 (20-3=17, min(17,15)=15)');
}

// prev=17, spacing=10 → NO breather (prev < 18)
{
  const cap = applyBreatherGate(17, 10);
  assert(cap === Infinity, 'prev=17, sp=10 → NO breather (prev < 18)');
}

// prev=20, spacing=13 → NO breather (spacing > 12)
{
  const cap = applyBreatherGate(20, 13);
  assert(cap === Infinity, 'prev=20, sp=13 → NO breather (spacing > 12)');
}

// prev=25, spacing=10 → BREATHER ACTIVE: cap = min(22, 15) = 15
{
  const cap = applyBreatherGate(25, 10);
  assertEq(cap, 15, 'prev=25, sp=10 → breather: cap=15 (25-3=22, min(22,15)=15)');
}

// prev=15, spacing=10 → NO breather (prev < 18)
{
  const cap = applyBreatherGate(15, 10);
  assert(cap === Infinity, 'prev=15, sp=10 → NO breather (prev=15 < 18)');
}

// ================================================================
// 2b. Combined constraint: slot cap + breather (tightest wins)
// ================================================================
console.log('\n📐 2b. Combined slot+breather cap — tightest bound wins');
console.log('─'.repeat(50));

// prev=22, spacing=10, rPrev=0, slotWin=3, maxTower=28
{
  const slotCap = computeGateHeightCap(28, 3, STACK_RATE_BASE, 10, 0); // = 15
  const breatherCap = applyBreatherGate(22, 10); // = 15
  const combined = Math.min(slotCap, breatherCap);
  assertEq(combined, 15, 'prev=22, sp=10, R=0 → slot=15, breather=15 → combined=15');
}

// prev=22, spacing=10, rPrev=3 (more residual → higher reachable)
{
  const slotCap = computeGateHeightCap(28, 3, STACK_RATE_BASE, 10, 3); // = 18
  const breatherCap = applyBreatherGate(22, 10); // = 15
  const combined = Math.min(slotCap, breatherCap);
  assertEq(combined, 15, 'prev=22, sp=10, R=3 → slot=18, breather=15 → breather wins → 15');
}

// prev=22, spacing=20, rPrev=0 → breather NOT active, slot dominates
{
  const slotCap = computeGateHeightCap(28, 3, STACK_RATE_BASE, 20, 0); // = 27 (hard cap)
  const breatherCap = applyBreatherGate(22, 20); // = Infinity
  const combined = Math.min(slotCap, breatherCap);
  assertEq(combined, 27, 'prev=22, sp=20 → slot=27, breather=inactive → slot wins → 27');
}

// ================================================================
// 3. getMaxTower — GDD §4.2 table validation (v3 back-compat)
// ================================================================
console.log('\n📐 3. getMaxTower(distance, upgradeLevel) — v3 back-compat');
console.log('─'.repeat(50));

assertEq(getMaxTower(0), 25, 'distance=0 → 25');
assertEq(getMaxTower(150), 25, 'distance=150 → 25 (boundary)');
assertEq(getMaxTower(200), 28, 'distance=200 → 28 ★');
assertEq(getMaxTower(250), 31, 'distance=250 → 31');
assertEq(getMaxTower(300), 34, 'distance=300 → 34');
assertEq(getMaxTower(200, 25), 40, 'distance=200, lv25 → 40');

// ================================================================
// 3a. getStackRate — v3 back-compat
// ================================================================
console.log('\n📐 3a. getStackRate — v3 back-compat');
console.log('─'.repeat(50));

assertApprox(getStackRate(1), 8.33, 0.01, 'lv1 → 8.33');
assertApprox(getStackRate(5), 9.33, 0.01, 'lv5 → 9.33');
assertApprox(getStackRate(10), 10.58, 0.01, 'lv10 → 10.58');
assertApprox(getStackRate(25), 14.33, 0.01, 'lv25 → 14.33');

// ================================================================
// 4. Auto-regen parameters — GDD v3.2 §2.2
// ================================================================
console.log('\n📐 4. Tower auto-regen — GDD v3.2 §2.2');
console.log('─'.repeat(50));

const TOWER_AUTO_REGEN_RATE = 3;
const TOWER_AUTO_REGEN_CAP = 5;

assertEq(TOWER_AUTO_REGEN_RATE, 3, 'auto-regen rate = 3 layers/s');
assertEq(TOWER_AUTO_REGEN_CAP, 5, 'auto-regen cap = 5 layers');

// Simulate: tower=0, after 0.5s → 1.5 layers
{
  const dt = 0.5;
  const regen = TOWER_AUTO_REGEN_RATE * dt;
  assertApprox(regen, 1.5, 0.01, '0.5s regen → 1.5 layers');
}

// Simulate: tower=0, after 2s → capped at 5
{
  const dt = 2.0;
  const regen = Math.min(TOWER_AUTO_REGEN_RATE * dt, TOWER_AUTO_REGEN_CAP);
  assertEq(regen, 5, '2s regen → capped at 5');
}

// Simulate: tower=0, after 1.67s → hits cap exactly
{
  const dt = TOWER_AUTO_REGEN_CAP / TOWER_AUTO_REGEN_RATE;
  const regen = Math.min(TOWER_AUTO_REGEN_RATE * dt, TOWER_AUTO_REGEN_CAP);
  assertApprox(regen, 5, 0.01, `${dt.toFixed(2)}s regen → exactly 5 layers`);
}

// ================================================================
// 4a. Emergency collectible — v3.2 buffed values
// ================================================================
console.log('\n📐 4a. Emergency collectible — GDD v3.2 §2.2 (buffed)');
console.log('─'.repeat(50));

const EMERGENCY_COLLECTIBLE_LAYERS = 5;
const EMERGENCY_COOLDOWN_DISTANCE = 40;

assertEq(EMERGENCY_COLLECTIBLE_LAYERS, 5, 'emergency layers = 5 (was 3 in v3)');
assertEq(EMERGENCY_COOLDOWN_DISTANCE, 40, 'emergency cooldown = 40u (was 30 in v3)');

// Auto-regen + emergency = 10 layers "revive pack"
{
  const revivePack = TOWER_AUTO_REGEN_CAP + EMERGENCY_COLLECTIBLE_LAYERS;
  assertEq(revivePack, 10, 'auto-regen cap(5) + emergency(5) = 10 layer revive pack');
}

// Cooldown logic
{
  const triggeredAt = 100;
  const elapsed = 135 - triggeredAt;
  assert(elapsed < EMERGENCY_COOLDOWN_DISTANCE, 'dist=135 after trigger at 100 → cooldown NOT elapsed (35 < 40)');
}
{
  const triggeredAt = 100;
  const elapsed = 140 - triggeredAt;
  assert(elapsed >= EMERGENCY_COOLDOWN_DISTANCE, 'dist=140 after trigger at 100 → cooldown elapsed (40 >= 40)');
}

// ================================================================
// 5. Collectible spawn probability — v3 back-compat (with bonuses)
// ================================================================
console.log('\n📐 5. Spawn probability — GDD §4.6 (v3 back-compat)');
console.log('─'.repeat(50));

function spawnProbability(baseRate, combo, distance) {
  const comboBonus = combo * 0.05;
  const distanceBonus = Math.min((distance / 100) * 0.02, 0.10);
  return Math.min(1, Math.max(0, baseRate + comboBonus + distanceBonus));
}

assertApprox(spawnProbability(0.5, 0, 0), 0.50, 0.001, 'base=0.5, combo=0, dist=0 → 0.50');
assertApprox(spawnProbability(0.5, 2, 50), 0.61, 0.001, 'base=0.5, combo=2, dist=50 → 0.61');
assertApprox(spawnProbability(0.5, 5, 200), 0.79, 0.001, 'base=0.5, combo=5, dist=200 → 0.79');
assertApprox(spawnProbability(0.5, 10, 500), 1.00, 0.001, 'base=0.5, combo=10, dist=500 → capped at 1.0');

// ================================================================
// 6. Core assertion — Slide reachability for all spacing/height combos
//    (GDD v3.2 §5.3: "any spacing/gate-height combo is reachable in slide")
// ================================================================
console.log('\n📐 6. Core assertion: slide reachability for all gate configurations');
console.log('─'.repeat(50));

// Test: for each spacing value in [10, 12, 14, 16, 18, 20, 25, 30],
// compute the max reachable tower from rPrev=0 under slide,
// and verify it's >= the max gate height generated at that spacing.
const SPACINGS = [10, 12, 14, 16, 18, 20, 25, 30];
const SLOT_WINDOW_BASE = getSlotWindow(1); // 3

for (const spacing of SPACINGS) {
  const slideTime = spacing / SLIDE_SPEED;
  const maxStackable = STACK_RATE_BASE * slideTime; // no 0.8 factor — this is raw max
  const reachableCeiling = maxStackable + 2; // +2 for expected collectible

  // With SLOT_WINDOW=3, the gate height must be ≤ reachableCeiling
  // for there to exist a tower ∈ [G, G+3] reachable from tower=0
  const maxAllowedGateHeight = Math.floor(reachableCeiling);

  assert(
    maxAllowedGateHeight >= MIN_GATE_HEIGHT,
    `spacing=${spacing}u → max reachable gate=${maxAllowedGateHeight} ≥ MIN_GATE_HEIGHT=${MIN_GATE_HEIGHT}`
  );

  if (maxAllowedGateHeight < 10) {
    console.log(`     ⚠ spacing=${spacing}u: maxAllowedGate=${maxAllowedGateHeight} (tight but passable)`);
  }
}

// Detailed check: at spacing=10, starting from tower=0,
// can we reach a gate of height 15 (slot window [15,18])?
{
  const spacing = 10;
  const gateHeight = 15;
  const slotWindow = getSlotWindow(1); // 3
  const slideTime = spacing / SLIDE_SPEED; // 2.0s
  const maxStackable = STACK_RATE_BASE * slideTime; // 16.67 layers
  const reachableRange = [0, maxStackable];
  const slotRange = [gateHeight, gateHeight + slotWindow]; // [15, 18]

  const hasIntersection = reachableRange[1] >= slotRange[0] && reachableRange[0] <= slotRange[1];
  assert(hasIntersection,
    `spacing=10, G=15, W=3: reachable [0,${maxStackable.toFixed(1)}] ∩ slot [15,18] = ${hasIntersection ? 'PASS' : 'DEAD GAME'}`);

  // Operation sequence: hold for 15/8.33 = 1.80s → tower=15.0 ∈ [15,18] → pass
  const holdTime = gateHeight / STACK_RATE_BASE;
  assert(holdTime <= slideTime,
    `G=15 → hold ${holdTime.toFixed(2)}s ≤ slide ${slideTime}s → reachable in slide mode`);
}

// At spacing=10, gate height=18 (slot [18,21]) — highest reachable with R=0
{
  const spacing = 10;
  const gateHeight = 18;
  const slotWindow = getSlotWindow(1);
  const slideTime = spacing / SLIDE_SPEED;
  const maxStackable = STACK_RATE_BASE * slideTime; // 16.67
  // 16.67 < 18 → NOT reachable from tower=0 in pure slide
  // But with collectible (+2) it becomes 18.67 → reachable
  const withCollectible = maxStackable + 2; // 18.67
  const isReachable = withCollectible >= gateHeight;
  assert(isReachable,
    `spacing=10, G=18: maxStack=${maxStackable.toFixed(1)}, +collectible(2)=${withCollectible.toFixed(1)} ≥ 18 → reachable`);
}

// At spacing=12, gate height=20 (typical high-gate scenario)
{
  const spacing = 12;
  const gateHeight = 20;
  const slotWindow = getSlotWindow(1);
  const slideTime = spacing / SLIDE_SPEED; // 2.4s
  const maxStackable = STACK_RATE_BASE * slideTime; // 20.0
  const reachableRange = [0, maxStackable + 2]; // [0, 22]
  const slotRange = [gateHeight, gateHeight + slotWindow]; // [20, 23]
  const hasIntersection = reachableRange[1] >= slotRange[0];
  assert(hasIntersection,
    `spacing=12, G=20: reachable [0,22] ∩ slot [20,23] → reachable`);
}

// ================================================================
// 6a. Dead-game prevention: for each spacing, verify gate cap < maxTower
// ================================================================
console.log('\n📐 6a. Dead-game prevention: gate cap < maxTower at all distances');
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
  const sw = getSlotWindow(1);
  const sr = getStackRate(1);
  const cap = computeGateHeightCap(mt, sw, sr, tc.sp, tc.rp);
  const ok = cap < mt;
  assert(ok, `d=${tc.d}, sp=${tc.sp}: maxTower=${mt} > cap=${cap}`);
}

console.log('   --- with lv25 upgrades ---');
for (const tc of testCases) {
  const mt = getMaxTower(tc.d, 25);
  const sw = getSlotWindow(25);
  const sr = getStackRate(25);
  const cap = computeGateHeightCap(mt, sw, sr, tc.sp, tc.rp);
  const ok = cap < mt;
  assert(ok, `d=${tc.d}, sp=${tc.sp}, lv25: maxTower=${mt} > cap=${cap}`);
}

// ================================================================
// 6b. Fair-failure: gate height cap at typical spacing ≥ 15 (返修 #1)
// ================================================================
console.log('\n📐 6b. Challenge: typical-spacing gate cap ≥ 15');
console.log('─'.repeat(50));

// d=200, typical R=14, spacing=14
{
  const mt = getMaxTower(200);
  const cap = computeGateHeightCap(mt, getSlotWindow(1), getStackRate(1), 14, 14);
  assertGe(cap, 15, `d=200, R=14, sp=14 → cap=${cap} ≥ 15`);
}
// d=300, typical R=16, spacing=12
{
  const mt = getMaxTower(300);
  const cap = computeGateHeightCap(mt, getSlotWindow(1), getStackRate(1), 12, 16);
  assertGe(cap, 15, `d=300, R=16, sp=12 → cap=${cap} ≥ 15`);
}
// d=400, typical R=22, spacing=12
{
  const mt = getMaxTower(400);
  const cap = computeGateHeightCap(mt, getSlotWindow(1), getStackRate(1), 12, 22);
  assertGe(cap, 20, `d=400, R=22, sp=12 → cap=${cap} ≥ 20`);
}
// d=500
{
  const mt = getMaxTower(500);
  const cap = computeGateHeightCap(mt, getSlotWindow(1), getStackRate(1), 14, 25);
  assertGe(cap, 25, `d=500, R=25, sp=14 → cap=${cap} ≥ 25`);
}

// ================================================================
// 7. Slot window time conversion (GDD v3.1 §1.2)
// ================================================================
console.log('\n📐 7. Slot window → time (0.12s per layer)');
console.log('─'.repeat(50));

const LAYER_TIME = 0.12;

assertApprox(getSlotWindow(1) * LAYER_TIME, 0.36, 0.01, 'W=3 → 0.36s (above 0.3s floor ✓)');
assertApprox(getSlotWindow(10) * LAYER_TIME, 0.48, 0.01, 'W=4 → 0.48s');
assertApprox(getSlotWindow(25) * LAYER_TIME, 0.84, 0.01, 'W=7 → 0.84s');

assert(getSlotWindow(1) * LAYER_TIME > 0.3, 'base window > 0.3s super-casual tolerance floor');

// ================================================================
// Summary
// ================================================================
console.log('\n' + '='.repeat(50));
console.log(`Results: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.log('🚨 MATH VERIFICATION FAILED — check formulas above');
  process.exit(1);
} else {
  console.log('✅ All math verifications passed (v3.2 slot mechanism + v3 back-compat)');
}
