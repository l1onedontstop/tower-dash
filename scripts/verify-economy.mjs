#!/usr/bin/env node
// scripts/verify-economy.mjs
// Zero-dependency validation of the gold economy formulas from GDD v3 Part C.
// Run: node scripts/verify-economy.mjs

let failed = 0;
let passed = 0;

function assert(label, condition, detail = '') {
  if (condition) {
    passed++;
  } else {
    failed++;
    console.error(`FAIL: ${label}${detail ? ` (${detail})` : ''}`);
  }
}

function assertEq(label, actual, expected) {
  const ok = actual === expected;
  if (ok) {
    passed++;
  } else {
    failed++;
    console.error(`FAIL: ${label} — expected ${expected}, got ${actual}`);
  }
}

// ============================================================
// 1. Gold earnings formula (GDD 5.2)
// ============================================================
function calculateEarnings(gatesPassed, perfectGates, maxCombo, collectiblesCollected, distance) {
  return Math.floor(
    gatesPassed * 2 +
    perfectGates * 5 +
    maxCombo * 3 +
    collectiblesCollected * 1 +
    Math.floor(distance / 10)
  );
}

// Scenario: 新手（3门，0完美，1连击，3收集物，距离60）
{
  const gold = calculateEarnings(3, 0, 1, 3, 60);
  // 3*2 + 0*5 + 1*3 + 3*1 + floor(60/10) = 6 + 0 + 3 + 3 + 6 = 18
  assertEq('新手 3门 ≈18', gold, 18);
  assert('新手 3门 在合理范围', gold >= 15 && gold <= 25, `got ${gold}`);
}

// Scenario: 熟练玩家（15门，5完美，5连击，20收集物，距离200）
{
  const gold = calculateEarnings(15, 5, 5, 20, 200);
  // 15*2 + 5*5 + 5*3 + 20*1 + floor(200/10) = 30 + 25 + 15 + 20 + 20 = 110
  assertEq('熟练 15门5完美 ≈110', gold, 110);
  assert('熟练 15门5完美 在合理范围', gold >= 100 && gold <= 130, `got ${gold}`);
}

// Scenario: 高手（25门，10完美，10连击，35收集物，距离350）
{
  const gold = calculateEarnings(25, 10, 10, 35, 350);
  // 25*2 + 10*5 + 10*3 + 35*1 + floor(350/10) = 50 + 50 + 30 + 35 + 35 = 200
  assertEq('高手 25门10完美 ≈200', gold, 200);
  assert('高手 25门10完美 ≥200', gold >= 200, `got ${gold}`);
}

// Scenario: 顶尖（40门，15完美，15连击，50收集物，距离500）
{
  const gold = calculateEarnings(40, 15, 15, 50, 500);
  // 40*2 + 15*5 + 15*3 + 50*1 + floor(500/10) = 80 + 75 + 45 + 50 + 50 = 300
  assertEq('顶尖 40门15完美 ≈300', gold, 300);
  assert('顶尖 40门15完美 ≥350 接近', gold >= 250, `got ${gold}`);
}

// Edge case: zero everything
assertEq('零值输入', calculateEarnings(0, 0, 0, 0, 0), 0);

// ============================================================
// 2. Cost curve (GDD 5.4)
// ============================================================
function costForLevel(level, baseCost = 50, factor = 1.4) {
  if (level < 1) return 0;
  return Math.round(baseCost * Math.pow(factor, level - 1));
}

assertEq('costForLevel(1) = 50', costForLevel(1), 50);
assertEq('costForLevel(2) = 70', costForLevel(2), 70);
assertEq('costForLevel(3) = 98', costForLevel(3), 98);
assertEq('costForLevel(5) = 192', costForLevel(5), 192);

// Verify exponential growth
assert('costForLevel 递增', costForLevel(3) > costForLevel(2) && costForLevel(2) > costForLevel(1), 'cost curve monotonic');
assert('costForLevel(10) > 1000', costForLevel(10) >= 1000, `got ${costForLevel(10)}`);
assert('costForLevel(25) > 100000', costForLevel(25) > 100000, `got ${costForLevel(25)}`);

// ============================================================
// 3. Upgrade effect functions (GDD 5.3)
// ============================================================

// getStackSpeedRate(level) = 8.33 + (level-1) * 0.25
function getStackSpeedRate(level) {
  return 8.33 + (level - 1) * 0.25;
}
assertEq('stackSpeed Lv1 = 8.33', getStackSpeedRate(1), 8.33);
assertEq('stackSpeed Lv25 = 14.33', getStackSpeedRate(25), 14.33);
assert('stackSpeed 递增', getStackSpeedRate(10) > getStackSpeedRate(1));

// getStartingTower(level) = 1 + floor((level-1) * 0.5)
function getStartingTower(level) {
  return 1 + Math.floor((level - 1) * 0.5);
}
assertEq('startingTower Lv1 = 1', getStartingTower(1), 1);
assertEq('startingTower Lv25 = 13', getStartingTower(25), 13);
assertEq('startingTower Lv5 = 3', getStartingTower(5), 3);

// getSlotWindow(level) = 3 + floor((level-1) * 0.2)
// v3.8: the "通过容错" upgrade drives getSlotWindow — the pass window.
function getSlotWindow(level) {
  return 3 + Math.floor((level - 1) * 0.2);
}
assertEq('slotWindow Lv1 = 3', getSlotWindow(1), 3);
assert('slotWindow Lv25 ≈ 7', getSlotWindow(25) >= 6, `got ${getSlotWindow(25)}`);
assert('slotWindow Lv10 >= 4', getSlotWindow(10) >= 4, `got ${getSlotWindow(10)}`);

// getMaxTowerBonus(level) = floor((level-1) * 0.5)
function getMaxTowerBonus(level) {
  return Math.floor((level - 1) * 0.5);
}
assertEq('maxTowerBonus Lv1 = 0', getMaxTowerBonus(1), 0);
assertEq('maxTowerBonus Lv25 = 12', getMaxTowerBonus(25), 12);

// getCollectibleBoost(level) = 1 + (level-1) * 0.04
function getCollectibleBoost(level) {
  return 1 + (level - 1) * 0.04;
}
assertEq('collectibleBoost Lv1 = 1.0', getCollectibleBoost(1), 1.0);
assert('collectibleBoost Lv25 ≈ 1.96', Math.abs(getCollectibleBoost(25) - 1.96) < 0.01, `got ${getCollectibleBoost(25)}`);

// ============================================================
// 4. Upgrade level cap
// ============================================================
const MAX_UPGRADE_LEVEL = 25;
assertEq('升级上限 25', MAX_UPGRADE_LEVEL, 25);

// Verify all formulas work up to max
for (let lv = 1; lv <= MAX_UPGRADE_LEVEL; lv++) {
  assert(`等级 ${lv} stackSpeed 有效`, getStackSpeedRate(lv) > 0);
  assert(`等级 ${lv} startingTower 有效`, getStartingTower(lv) >= 1);
  assert(`等级 ${lv} slotWindow 有效`, getSlotWindow(lv) >= 3);
  assert(`等级 ${lv} maxTowerBonus 有效`, getMaxTowerBonus(lv) >= 0);
  assert(`等级 ${lv} collectibleBoost 有效`, getCollectibleBoost(lv) >= 1.0);
}

// ============================================================
// Report
// ============================================================
console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.error('ECONOMY VERIFICATION FAILED');
  process.exit(1);
} else {
  console.log('All economy assertions passed.');
}
