// ============================================================
// Tower Dash — Game Constants (GDD v3 Part B)
// All numeric values sourced from docs/GDD-v3.md section 4.
// ============================================================

// ---- Core speeds (GDD 4.1) ----
export const SLIDE_SPEED = 5; // u/s, auto-advance
export const DASH_SPEED = 18; // u/s, release-triggered

// ---- Tower / stacking (GDD 4.1) ----
export const STACK_INTERVAL = 0.12; // seconds per layer
/** @deprecated Use getStackRate(upgradeLevel) for v3 upgrade-aware stacking. */
export const STACK_RATE = 1 / STACK_INTERVAL; // ~8.33 layers/s
/** @deprecated Use getMaxTower(distance, upgradeLevel) for v3 infinite-score ceiling. */
export const MAX_TOWER = 25; // max layers
export const INITIAL_TOWER = 1; // starting layers

// ---- Perfect pass window (GDD 4.4) ----
// gateHeight <= towerHeight <= gateHeight + PERFECT_WINDOW → perfect
/** @deprecated Use getPerfectWindow(upgradeLevel) for v3 upgrade-aware window. */
export const PERFECT_WINDOW = 2;

// ============================================================
// v3 Part B — Infinite Score Math Layer (GDD §4.2–4.6)
// ============================================================

/** Minimum gate height to keep challenge (GDD §4.5). */
export const MIN_GATE_HEIGHT = 3;

// ---- GDD §4.2: Tower cap grows with distance + upgrade level ----

/**
 * Dynamic tower height cap.
 *
 * Formula (GDD §4.2 + §5.3 upgrade #4):
 *   MAX_TOWER(distance, upgradeLevel) =
 *     25 + floor(max(0, distance − 150) / 50) × 3
 *        + floor((upgradeLevel − 1) × 0.5)
 *
 * @param distance   Current game distance in units.
 * @param upgradeLevel  Upgrade level for "Max Tower Bonus" (1–25, default 1).
 * @returns Tower layer cap at this distance.
 */
export function getMaxTower(distance: number, upgradeLevel: number = 1): number {
  const distanceBonus = Math.max(0, distance - 150);
  const distanceTiers = Math.floor(distanceBonus / 50) * 3;
  const upgradeBonus = Math.floor((upgradeLevel - 1) * 0.5);
  return 25 + distanceTiers + upgradeBonus;
}

// ---- GDD §5.3 upgrade #3: Perfect window grows with upgrade level ----

/**
 * Perfect-pass tolerance window.
 *
 * Formula (GDD §5.3 upgrade #3):
 *   PERFECT_WINDOW(upgradeLevel) = 2 + floor((upgradeLevel − 1) × 0.2)
 *
 * A pass is "perfect" when tower ∈ [gateHeight, gateHeight + perfectWindow].
 *
 * @param upgradeLevel  Upgrade level for "Perfect Window" (1–25, default 1).
 * @returns Integer window size.
 */
export function getPerfectWindow(upgradeLevel: number = 1): number {
  return 2 + Math.floor((upgradeLevel - 1) * 0.2);
}

// ---- GDD §5.3 upgrade #1: Stack rate grows with upgrade level ----

/**
 * Tower stack rate (layers per second).
 *
 * Formula (GDD §5.3 upgrade #1):
 *   STACK_RATE(upgradeLevel) = 8.33 + (upgradeLevel − 1) × 0.25
 *
 * @param upgradeLevel  Upgrade level for "Stack Speed" (1–25, default 1).
 * @returns Stack rate in layers/second.
 */
export function getStackRate(upgradeLevel: number = 1): number {
  return 8.33 + (upgradeLevel - 1) * 0.25;
}

// ---- GDD §5.3 upgrade #5: Collectible effect multiplier ----

/**
 * Collectible layer bonus multiplier.
 *
 * Formula (GDD §5.3 upgrade #5):
 *   COLLECTIBLE_BOOST(upgradeLevel) = 1.0 + (upgradeLevel − 1) × 0.04
 *
 * @param upgradeLevel  Upgrade level for "Collectible Effect" (1–25, default 1).
 * @returns Multiplier in range [1.0, 2.0).
 */
export function getCollectibleBoost(upgradeLevel: number = 1): number {
  return 1.0 + (upgradeLevel - 1) * 0.04;
}

// ---- GDD §4.5: Gate-height cap helper ----

/**
 * Compute the dynamic gate-height cap that guarantees "perfect play = infinite score".
 *
 * Formula (GDD §4.5):
 *   cap = min(maxTower − perfectWindow − 1,
 *             R_prev + stackRate × (spacing / DASH_SPEED) − 1)
 *   result = max(MIN_GATE_HEIGHT, cap)
 *
 * @param maxTower      Current MAX_TOWER(distance, upgradeLevel).
 * @param perfectWindow Current PERFECT_WINDOW(upgradeLevel).
 * @param stackRate     Current STACK_RATE(upgradeLevel).
 * @param spacing       Gate spacing in units (from GateManager.getSpacingForDistance).
 * @param rPrev         Remaining tower after previous gate pass (0 if unknown).
 * @returns Maximum allowed gate height for this position.
 */
export function computeGateHeightCap(
  maxTower: number,
  perfectWindow: number,
  stackRate: number,
  spacing: number,
  rPrev: number,
): number {
  const hardCap = maxTower - perfectWindow - 1;
  const reachableCap = rPrev + stackRate * (spacing / DASH_SPEED) - 1;
  const cap = Math.min(hardCap, reachableCap);
  return Math.max(MIN_GATE_HEIGHT, Math.floor(cap));
}

// ---- Gate generation (GDD 4.2) ----
// Note: Gate height generation has been replaced by GateRhythm (src/game/gateRhythm.ts)
// and gate spacing moved to levelConfig.ts SEGMENT_RHYTHMS as the single source of truth.

/** @deprecated Replaced by GateRhythm + levelConfig.ts SEGMENT_RHYTHMS. Kept for reference. */
export interface GateRange {
  minDist: number;
  maxDist: number;
  minHeight: number;
  maxHeight: number;
}

/** @deprecated Replaced by GateRhythm + levelConfig.ts SEGMENT_RHYTHMS. Kept for reference. */
export const GATE_RANGES: GateRange[] = [
  { minDist: 0, maxDist: 60, minHeight: 3, maxHeight: 8 },
  { minDist: 60, maxDist: 130, minHeight: 8, maxHeight: 14 },
  { minDist: 130, maxDist: 200, minHeight: 12, maxHeight: 20 },
  { minDist: 200, maxDist: Infinity, minHeight: 16, maxHeight: 25 },
];

export const MIN_GATE_SPACING = 10; // absolute minimum spacing (units)

// First gate distance (GDD 5.2)
// (height is now controlled by gateRhythm.ts EXPLICIT_FIRST_GATES)
export const FIRST_GATE_HEIGHT = 3;
export const FIRST_GATE_DISTANCE = 25;

// ---- Collectibles (GDD 4.3) ----
export const COLLECTIBLE_SMALL_LAYERS = 2;
export const COLLECTIBLE_LARGE_LAYERS = 5;
export const COLLECTIBLE_COMBO_LAYERS = 1;
export const COLLECTIBLE_SMALL_SPAWN_EVERY = 1; // spawn small between every 1-2 gates
export const COLLECTIBLE_LARGE_SPAWN_EVERY = 3; // spawn large every 2-4 gates (avg 3)
export const COLLECTIBLE_LARGE_CUTOFF_DISTANCE = 200; // GDD 4.3: large blocks only in 0-200 units

// ---- Scoring (GDD 4.4) ----
export const SCORE_GATE_NORMAL = 10;
export const SCORE_GATE_PERFECT = 35; // 10 base + 25 bonus
export const SCORE_COLLECTIBLE_SMALL = 5;
export const SCORE_COLLECTIBLE_LARGE = 15;
export const SCORE_COLLECTIBLE_COMBO = 5; // +1 layer + combo count
export const SCORE_DISTANCE_PER_UNIT = 1;
export const SCORE_REMAINING_TOWER_MULT = 2;
export const SCORE_COMBO_MULT = 5; // combo × 5

// ---- Visual layout ----
export const PIXELS_PER_UNIT = 10; // 1 game unit = 10 pixels
export const PLAYER_SCREEN_X = 130; // player fixed screen X
export const PLAYER_WIDTH = 32;
export const PLAYER_HEIGHT = 40;
export const ROAD_Y = 720; // road top Y
export const GROUND_Y = 760; // ground surface Y
export const TOWER_LAYER_HEIGHT = 7; // px per tower layer (visual)
export const TOWER_LAYER_WIDTH = 28;
export const GATE_VISUAL_WIDTH = 24;
export const GATE_POST_WIDTH = 6;
export const COLLECTIBLE_SIZE = 20;

// ---- Look-ahead / spawn ----
export const SPAWN_LOOK_AHEAD = 600; // px ahead of right edge to spawn
export const CLEANUP_LEFT_MARGIN = -100; // px left of screen to clean up

// ---- Speed lerp (smooth transitions) ----
export const SPEED_LERP_FACTOR = 8; // per-second lerp factor for smooth speed changes

// ---- Sound effect keys (matches audio naming convention) ----
export const SFX = {
  STACK: 'sfx_stack_player',
  DASH: 'sfx_dash_player',
  GATE_PASS: 'sfx_gate_pass',
  GATE_PERFECT: 'sfx_gate_perfect',
  GATE_SMASH: 'sfx_gate_smash',
  COLLECT_SMALL: 'sfx_collect_small',
  COLLECT_LARGE: 'sfx_collect_large',
} as const;

export const BGM_GAMEPLAY = 'bgm_gameplay';
