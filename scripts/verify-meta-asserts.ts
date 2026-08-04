/**
 * verify-meta-asserts.ts — Runtime assertions for GDD v3.4 meta data layer.
 *
 * Validates:
 *   A. Character definitions & skill bonus values
 *   B. Skin definitions & colour palettes
 *   C. Map definitions, palettes & dual unlock conditions
 *   D. ProgressSystem unlock-select-persist lifecycle (simulated localStorage)
 *   E. Free-tier defaults on fresh load
 *
 * Run via: npx tsx scripts/verify-meta-asserts.ts
 *          (called by verify-meta.mjs orchestrator)
 */

import {
  CHARACTER_DEFS,
  CHARACTER_ORDER,
  getSlotWindowBonus,
  getDashBurstBonus,
  getStackRateBonus,
  getCollectibleMult,
  type CharacterId,
} from '../src/systems/progress/characters';

import {
  SKIN_DEFS,
  SKIN_ORDER,
  getSkinColors,
  type SkinId,
} from '../src/systems/progress/skins';

import {
  MAP_DEFS,
  MAP_ORDER,
  getMapPalette,
  type MapId,
} from '../src/systems/progress/maps';

// We need a mock GoldSystem to test ProgressSystem.
// The simplest approach: implement a fake localStorage + GoldSystem.

let _store: Record<string, string> = {};

// Mock localStorage
const fakeLocalStorage = {
  getItem: (key: string) => _store[key] ?? null,
  setItem: (key: string, value: string) => { _store[key] = value; },
  removeItem: (key: string) => { delete _store[key]; },
};
(globalThis as any).localStorage = fakeLocalStorage;

// Minimal GoldSystem mock
class MockGoldSystem {
  private gold = 0;
  private totalEarned = 0;
  setState(g: number, e: number) { this.gold = g; this.totalEarned = e; }
  getGold() { return this.gold; }
  getTotalEarned() { return this.totalEarned; }
  spendGold(n: number) {
    if (this.gold < n) return false;
    this.gold -= n;
    return true;
  }
  addGold(n: number) { this.gold += n; this.totalEarned += n; }
}

// We need to import ProgressSystem, but it depends on GoldSystem.
// Dynamically load it so we can inject our mock.
async function getProgressSystem() {
  const mod = await import('../src/systems/progress/ProgressSystem');
  const gold = new MockGoldSystem();
  const ps = new mod.ProgressSystem(gold as any);
  return { ps, gold, mod };
}

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string): void {
  if (condition) {
    passed++;
    console.log(`  PASS  ${label}`);
  } else {
    failed++;
    console.log(`  FAIL  ${label}`);
  }
}

function assertEq<T>(actual: T, expected: T, label: string): void {
  const ok = actual === expected;
  if (ok) {
    passed++;
    console.log(`  PASS  ${label}`);
  } else {
    failed++;
    console.log(`  FAIL  ${label}`);
    console.log(`        expected: ${JSON.stringify(expected)}`);
    console.log(`        actual:   ${JSON.stringify(actual)}`);
  }
}

// ═══════════════════════════════════════════════════════════════
// A. Characters
// ═══════════════════════════════════════════════════════════════

console.log('\n── A. Characters ──');

// A1 — Exactly 5 characters in correct order
assertEq(CHARACTER_ORDER.length, 5, '5 characters defined');
assertEq(CHARACTER_ORDER[0], 'towerDasher', 'ORDER[0] = towerDasher (free)');
assertEq(CHARACTER_ORDER[1], 'builder', 'ORDER[1] = builder');
assertEq(CHARACTER_ORDER[2], 'sprinter', 'ORDER[2] = sprinter');
assertEq(CHARACTER_ORDER[3], 'stacker', 'ORDER[3] = stacker');
assertEq(CHARACTER_ORDER[4], 'collector', 'ORDER[4] = collector');

// A2 — Cost ladder
assertEq(CHARACTER_DEFS.towerDasher.cost, 0, 'towerDasher cost = 0 (free)');
assertEq(CHARACTER_DEFS.builder.cost, 500, 'builder cost = 500');
assertEq(CHARACTER_DEFS.sprinter.cost, 800, 'sprinter cost = 800');
assertEq(CHARACTER_DEFS.stacker.cost, 1200, 'stacker cost = 1200');
assertEq(CHARACTER_DEFS.collector.cost, 1600, 'collector cost = 1600');

// A3 — Skill bonus numeric values (GDD v3.4 §2)
assertEq(getSlotWindowBonus('towerDasher'), 0, 'slotWindowBonus(towerDasher) = 0');
assertEq(getSlotWindowBonus('builder'), 1, 'slotWindowBonus(builder) = 1');
assertEq(getSlotWindowBonus('sprinter'), 0, 'slotWindowBonus(sprinter) = 0');
assertEq(getSlotWindowBonus('stacker'), 0, 'slotWindowBonus(stacker) = 0');
assertEq(getSlotWindowBonus('collector'), 0, 'slotWindowBonus(collector) = 0');

assertEq(getDashBurstBonus('towerDasher'), 0, 'dashBurstBonus(towerDasher) = 0');
assertEq(getDashBurstBonus('builder'), 0, 'dashBurstBonus(builder) = 0');
assertEq(getDashBurstBonus('sprinter'), 0.4, 'dashBurstBonus(sprinter) = 0.4');
assertEq(getDashBurstBonus('stacker'), 0, 'dashBurstBonus(stacker) = 0');
assertEq(getDashBurstBonus('collector'), 0, 'dashBurstBonus(collector) = 0');

assertEq(getStackRateBonus('towerDasher'), 0, 'stackRateBonus(towerDasher) = 0');
assertEq(getStackRateBonus('builder'), 0, 'stackRateBonus(builder) = 0');
assertEq(getStackRateBonus('sprinter'), 0, 'stackRateBonus(sprinter) = 0');
assertEq(getStackRateBonus('stacker'), 1.5, 'stackRateBonus(stacker) = 1.5');
assertEq(getStackRateBonus('collector'), 0, 'stackRateBonus(collector) = 0');

assertEq(getCollectibleMult('towerDasher'), 1, 'collectibleMult(towerDasher) = 1');
assertEq(getCollectibleMult('builder'), 1, 'collectibleMult(builder) = 1');
assertEq(getCollectibleMult('sprinter'), 1, 'collectibleMult(sprinter) = 1');
assertEq(getCollectibleMult('stacker'), 1, 'collectibleMult(stacker) = 1');
assertEq(getCollectibleMult('collector'), 2, 'collectibleMult(collector) = 2');

// A4 — Metadata completeness
for (const id of CHARACTER_ORDER) {
  const c = CHARACTER_DEFS[id];
  assert(typeof c.name === 'string' && c.name.length > 0, `${id}.name present`);
  assert(typeof c.skillName === 'string', `${id}.skillName present`);
  assert(typeof c.effectDesc === 'string' && c.effectDesc.length > 0, `${id}.effectDesc present`);
  assert(typeof c.icon === 'number' && c.icon > 0, `${id}.icon is a valid colour (>0)`);
}

// ═══════════════════════════════════════════════════════════════
// B. Skins
// ═══════════════════════════════════════════════════════════════

console.log('\n── B. Skins ──');

// B1 — Exactly 4 skins in order
assertEq(SKIN_ORDER.length, 4, '4 skins defined');
assertEq(SKIN_ORDER[0], 'classic', 'ORDER[0] = classic (free)');
assertEq(SKIN_ORDER[1], 'neon', 'ORDER[1] = neon');
assertEq(SKIN_ORDER[2], 'ice', 'ORDER[2] = ice');
assertEq(SKIN_ORDER[3], 'lava', 'ORDER[3] = lava');

// B2 — Cost ladder
assertEq(SKIN_DEFS.classic.cost, 0, 'classic cost = 0 (free)');
assertEq(SKIN_DEFS.neon.cost, 300, 'neon cost = 300');
assertEq(SKIN_DEFS.ice.cost, 300, 'ice cost = 300');
assertEq(SKIN_DEFS.lava.cost, 500, 'lava cost = 500');

// B3 — Colour palette completeness
for (const id of SKIN_ORDER) {
  const s = SKIN_DEFS[id];
  const keys: (keyof typeof s.colors)[] = ['towerStart', 'towerEnd', 'playerTint', 'gateSafe', 'gateDanger'];
  for (const k of keys) {
    assert(typeof s.colors[k] === 'number' && s.colors[k] > 0, `${id}.colors.${k} valid`);
  }
}

// B4 — getSkinColors helper
const classicColors = getSkinColors('classic');
assertEq(classicColors.towerStart, 0x4ecdc4, 'getSkinColors(classic).towerStart');
const neonColors = getSkinColors('neon');
assert(typeof neonColors.towerStart === 'number', 'getSkinColors(neon) returns valid colors');
// Unknown fallback
const bogusColors = getSkinColors('nonexistent' as any);
assertEq(bogusColors.towerStart, classicColors.towerStart, 'getSkinColors(unknown) falls back to classic');

// ═══════════════════════════════════════════════════════════════
// C. Maps
// ═══════════════════════════════════════════════════════════════

console.log('\n── C. Maps ──');

// C1 — Exactly 3 maps in order
assertEq(MAP_ORDER.length, 3, '3 maps defined');
assertEq(MAP_ORDER[0], 'sunrise', 'ORDER[0] = sunrise (free)');
assertEq(MAP_ORDER[1], 'sunset', 'ORDER[1] = sunset');
assertEq(MAP_ORDER[2], 'midnight', 'ORDER[2] = midnight');

// C2 — Unlock conditions (GDD v3.4 §4)
assertEq(MAP_DEFS.sunrise.cost, 0, 'sunrise cost = 0 (free)');
assertEq(MAP_DEFS.sunrise.unlock.gold, 0, 'sunrise unlock.gold = 0');
assertEq(MAP_DEFS.sunrise.unlock.score, 0, 'sunrise unlock.score = 0');

assertEq(MAP_DEFS.sunset.cost, 600, 'sunset cost = 600');
assertEq(MAP_DEFS.sunset.unlock.gold, 600, 'sunset unlock.gold = 600');
assertEq(MAP_DEFS.sunset.unlock.score, 5000, 'sunset unlock.score = 5000');

assertEq(MAP_DEFS.midnight.cost, 1200, 'midnight cost = 1200');
assertEq(MAP_DEFS.midnight.unlock.gold, 1200, 'midnight unlock.gold = 1200');
assertEq(MAP_DEFS.midnight.unlock.score, 15000, 'midnight unlock.score = 15000');

// C3 — Palette completeness
for (const id of MAP_ORDER) {
  const m = MAP_DEFS[id];
  const keys: (keyof typeof m.palette)[] = ['skyTop', 'skyBottom', 'farMountain', 'nearMountain', 'cloud', 'road'];
  for (const k of keys) {
    assert(typeof m.palette[k] === 'number' && m.palette[k] > 0, `${id}.palette.${k} valid`);
  }
}

// C4 — getMapPalette helper
const sunrisePalette = getMapPalette('sunrise');
// v38: sunrise palette brightened (skyTop 0x667eea → 0x8c9eef)
assertEq(sunrisePalette.skyTop, 0x8c9eef, 'getMapPalette(sunrise).skyTop');
const bogusPalette = getMapPalette('nonexistent' as any);
assertEq(bogusPalette.skyTop, sunrisePalette.skyTop, 'getMapPalette(unknown) falls back to sunrise');

// ═══════════════════════════════════════════════════════════════
// D. ProgressSystem — lifecycle
// ═══════════════════════════════════════════════════════════════

console.log('\n── D. ProgressSystem lifecycle ──');

async function testProgressSystem() {
  // Clear localStorage between tests
  _store = {};

  const { ps, gold } = await getProgressSystem();

  // D1 — Fresh load: free items are unlocked & selected
  const selChar = ps.getSelectedCharacter();
  assertEq(selChar.id, 'towerDasher', 'default selected character = towerDasher');
  assertEq(ps.getSelectedSkin().id, 'classic', 'default selected skin = classic');
  assertEq(ps.getSelectedMap().id, 'sunrise', 'default selected map = sunrise');

  // D2 — isUnlocked for free items
  assert(ps.isUnlocked('towerDasher', ps.getProgress().unlockedCharacters), 'towerDasher initially unlocked');
  assert(ps.isUnlocked('classic', ps.getProgress().unlockedSkins), 'classic initially unlocked');
  assert(ps.isUnlocked('sunrise', ps.getProgress().unlockedMaps), 'sunrise initially unlocked');

  // D3 — Paid items NOT initially unlocked
  assert(!ps.isUnlocked('builder', ps.getProgress().unlockedCharacters), 'builder NOT initially unlocked');
  assert(!ps.isUnlocked('neon', ps.getProgress().unlockedSkins), 'neon NOT initially unlocked');
  assert(!ps.isUnlocked('sunset', ps.getProgress().unlockedMaps), 'sunset NOT initially unlocked');

  // D4 — Unlock a character with gold
  (gold as any).setState(5000, 0); // give gold
  const unlockedBuilder = ps.unlockCharacter('builder');
  assert(unlockedBuilder, 'unlockCharacter(builder) succeeds with 5000 gold');
  assert(ps.isUnlocked('builder', ps.getProgress().unlockedCharacters), 'builder now unlocked');

  // D5 — Select the unlocked character
  ps.selectCharacter('builder');
  assertEq(ps.getSelectedCharacter().id, 'builder', 'selectedCharacter → builder after select');

  // D6 — Cannot select an unowned character
  ps.selectCharacter('sprinter');
  assertEq(ps.getSelectedCharacter().id, 'builder', 'selectCharacter(sprinter) ignored — not owned');

  // D7 — Cannot double-unlock
  const doubleUnlock = ps.unlockCharacter('builder');
  assert(!doubleUnlock, 'unlockCharacter(builder) again returns false');

  // D8 — Skin lifecycle
  const unlockedNeon = ps.unlockSkin('neon');
  assert(unlockedNeon, 'unlockSkin(neon) succeeds');
  ps.selectSkin('neon');
  assertEq(ps.getSelectedSkin().id, 'neon', 'selectedSkin → neon');

  // D9 — Map lifecycle (gold path)
  const unlockedSunset = ps.unlockMap('sunset');
  assert(unlockedSunset, 'unlockMap(sunset) succeeds via gold');
  ps.selectMap('sunset');
  assertEq(ps.getSelectedMap().id, 'sunset', 'selectedMap → sunset');

  // D10 — Map unlock via score threshold
  // midnight needs 15000 score OR 1200 gold. Spend remaining gold first.
  const goldBefore = gold.getGold();
  // Burn gold so we can test score path
  while (gold.getGold() >= 1200) {
    // Can't really spend gold on anything except upgrades here.
    // Instead: test that score unlock works independently.
    // Re-create a fresh PS with 0 gold but high score.
    break;
  }
  // Re-create fresh state
  _store = {};
  const { ps: ps2 } = await getProgressSystem();
  ps2.addTotalScore(15000);
  assertEq(ps2.getTotalScore(), 15000, 'totalScore = 15000 after add');

  const unlockedMidnight = ps2.unlockMap('midnight');
  assert(unlockedMidnight, 'unlockMap(midnight) succeeds via score >= 15000');
  assert(ps2.isUnlocked('midnight', ps2.getProgress().unlockedMaps), 'midnight now unlocked via score');

  // D11 — Free character re-unlock returns true (idempotent for free)
  const sunsetReUnlock = ps.unlockMap('sunset');
  assert(!sunsetReUnlock, 'unlockMap(sunset) again returns false (already owned)');

  // D12 — Persistence round-trip
  ps.save();
  // Simulate a fresh load
  const { ps: ps3 } = await getProgressSystem();
  assertEq(ps3.getSelectedCharacter().id, 'builder', 'persist: selectedCharacter = builder');
  assertEq(ps3.getSelectedSkin().id, 'neon', 'persist: selectedSkin = neon');
  assertEq(ps3.getSelectedMap().id, 'sunset', 'persist: selectedMap = sunset');
  assert(ps3.isUnlocked('builder', ps3.getProgress().unlockedCharacters), 'persist: builder unlocked');
  assert(ps3.isUnlocked('neon', ps3.getProgress().unlockedSkins), 'persist: neon unlocked');
  assert(ps3.isUnlocked('sunset', ps3.getProgress().unlockedMaps), 'persist: sunset unlocked');

  // D13 — Backward-compat: partial save (missing v3.4 fields) loads with defaults
  _store['tower_dash_progress'] = JSON.stringify({
    version: 1,
    gold: 100,
    upgrades: { stackSpeed: 1, startingTower: 1, perfectWindow: 1, maxTowerBonus: 1, collectibleBoost: 1 },
    tutorialCompleted: true,
    totalGamesPlayed: 3,
    totalGoldEarned: 500,
    // Note: no selectedCharacter, unlockedCharacters, etc.
  });
  const { ps: ps4 } = await getProgressSystem();
  assertEq(ps4.getSelectedCharacter().id, 'towerDasher', 'backward-compat: defaults to towerDasher');
  assertEq(ps4.getSelectedSkin().id, 'classic', 'backward-compat: defaults to classic');
  assertEq(ps4.getSelectedMap().id, 'sunrise', 'backward-compat: defaults to sunrise');
  assertEq(ps4.getTotalScore(), 0, 'backward-compat: totalScore defaults to 0');
  assertEq(ps4.getProgress().tutorialCompleted, true, 'backward-compat: pre-existing fields preserved');
  // v3.8: old 'perfectWindow' upgrade key migrates to 'slotWindow'
  assertEq(ps4.getUpgradeLevel('slotWindow'), 1, 'backward-compat: perfectWindow migrated to slotWindow');
}

// Run async suite
const result = testProgressSystem();

// Node may exit before async completes if we don't wait.
// tsx handles top-level await, so we use it.
await result;

// ═══════════════════════════════════════════════════════════════
// Summary
// ═══════════════════════════════════════════════════════════════
console.log(`\n${'─'.repeat(40)}`);
console.log(`  Passed: ${passed}  Failed: ${failed}`);
console.log(`${'─'.repeat(40)}\n`);

if (failed > 0) {
  process.exit(1);
}
