// ============================================================
// Tower Dash — Game Constants (GDD v3.2 Slot Mechanic)
// All numeric values sourced from docs/GDD-v3.2-slot.md.
// ============================================================

// ---- Core speeds (GDD 4.1) ----
export const SLIDE_SPEED = 5; // u/s, auto-advance
export const DASH_SPEED = 18; // u/s, release-triggered
// v3.3: Dash is a *burst* — after release the player shoots forward at
// DASH_SPEED for this long, then eases back to SLIDE_SPEED. Without this,
// a release keeps the player dashing into the next gate with no time to
// rebuild the tower (skill play died at gate 3-4 in self-play).
export const DASH_BURST_DURATION = 0.9; // seconds of full dash after release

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
// v3.2 Slot Mechanic — GDD §1
//
// Core change: tower must be in [gateHeight, gateHeight+slotWindow] to pass.
// tower < gateHeight → crash_low (not tall enough)
// tower > gateHeight+slotWindow → crash_high (too tall, hits top of gate)
// ============================================================

/** Base slot window width (layers). Tower passes when tower ∈ [gateH, gateH+window]. */
export const BASE_SLOT_WINDOW = 3;

/** Slot window grows by 0.2 layers per upgrade level (floor'd). */
export const SLOT_WINDOW_PER_LEVEL = 0.2;

/**
 * Compute the slot window width for a given upgrade level.
 * Formula (GDD §1.3):
 *   SLOT_WINDOW(level) = 3 + floor((level − 1) × 0.2)
 *
 * Level 1: 3 layers (0.36s), Level 10: 4, Level 25: 7 (0.84s).
 */
export function getSlotWindow(upgradeLevel: number = 1): number {
  return BASE_SLOT_WINDOW + Math.floor((upgradeLevel - 1) * SLOT_WINDOW_PER_LEVEL);
}

// ---- v3.8: Tutorial slot-window tightening (polish #1) ----
//
// The first few gates use a narrower slot window than the player's upgraded
// one, so a fresh run immediately builds the "can't hold forever" reflex
// (GDD §2.3 — the hold-forever safe-cruise exploit must not feel viable).

/** The tutorial segment's gates 2..N get the tightened window (gate 1 stays forgiving). */
export const TUTORIAL_GATE_COUNT = 3;
/** Layers the tutorial slot window is narrowed by (floor 1 layer). */
export const TUTORIAL_WINDOW_NARROW = 1;

/**
 * Clamp tower height to the slot window upper bound (GDD v3.2 §2.1).
 *
 * When a collectible is picked up near a gate, the added layers could push
 * the tower past gateHeight+slotWindow — causing an instant crash_high.
 * Call this function to truncate the tower to the safe ceiling instead.
 *
 * Usage in GameScene (collectible pickup):
 *   player.towerHeight = clampToWindow(player.towerHeight, nextGateHeight, upgradeLevel);
 *
 * @param towerHeight  Current tower height in layers (float OK).
 * @param gateHeight   The next gate's required height in layers.
 * @param upgradeLevel Upgrade level for slot window width (1-based, default 1).
 * @returns Tower height clamped to [0, gateHeight + slotWindow].
 */
export function clampToWindow(
  towerHeight: number,
  gateHeight: number,
  upgradeLevel: number = 1,
): number {
  const maxAllowed = gateHeight + getSlotWindow(upgradeLevel);
  return Math.min(Math.max(0, towerHeight), maxAllowed);
}

// ---- Tower auto-regen when at 0 (GDD §2.2) ----

/** Auto-regen rate when tower = 0 (layers/s). Kicks in at SLIDE state. */
export const TOWER_AUTO_REGEN_RATE = 3;

/** Auto-regen stops when tower reaches this cap. */
export const TOWER_AUTO_REGEN_CAP = 5;

// ---- Emergency collectible (GDD §2.2) ----

/** Layers granted by emergency collectible (was 3 in v3, buffed for slot mechanic). */
export const EMERGENCY_COLLECTIBLE_LAYERS = 5;

/** Distance between emergency collectible spawns (was 30u in v3, widened for slot). */
export const EMERGENCY_COOLDOWN_DISTANCE = 40;

// ---- DASH_STACK safety valve (GDD §2.3) ----

/**
 * When tower exceeds gateHeight + slotWindow + this margin, DASH_STACK
 * auto-stops stacking to prevent accidental crash_high.
 */
export const DASH_STACK_STOP_MARGIN = 0;

// ---- Breathe gate rules (GDD §3.2) ----

/** If previous gate height >= this threshold and spacing is tight, insert a breath gate. */
export const BREATHER_HEIGHT_THRESHOLD = 18;

/** Max spacing (units) to trigger breath gate after a high gate. */
export const BREATHER_SPACING_THRESHOLD = 12;

/** Breath gate height = prevGateHeight - this offset. */
export const BREATHER_GATE_DECAY = 3;

// ============================================================
// v3 Part B — Infinite Score Math Layer (GDD §4.2–4.6)
// ============================================================

/** Minimum gate height to keep challenge (GDD §4.5). */
export const MIN_GATE_HEIGHT = 3;
// v3.6: Global gate-height ceiling. Gates never rise above this — they mix
// high/low within [heightMin, MAX_GATE_HEIGHT]. Difficulty comes from the
// speed ramp, not from unbounded gate heights (which players read as "the
// game will eventually be impossible").
export const MAX_GATE_HEIGHT = 18;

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
 * v3.2: FIXED at 2 layers (0.24s). The slot window grows with upgrades,
 * but the perfect sub-window stays constant to maintain combo pursuit.
 * A pass is "perfect" when tower ∈ [gateHeight, gateHeight + 1]
 * (i.e., exactly gateHeight or gateHeight+1).
 *
 * Formula (GDD v3.2 §2.4):
 *   PERFECT_WINDOW = 2 (constant, not upgrade-dependent)
 *
 * @param upgradeLevel  Ignored in v3.2; kept for backward compatibility.
 * @returns Always 2.
 */
export function getPerfectWindow(_upgradeLevel: number = 1): number {
  return 2;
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
 * Compute the dynamic gate-height cap that guarantees "perfect play = infinite score"
 * under the slot mechanic (GDD §3.3).
 *
 * v3.2 Formula:
 *   cap = min(maxTower − 1,
 *             R_prev + stackRate × (spacing / SLIDE_SPEED) × 0.8 + COLLECTIBLE_EXPECTED)
 *   result = max(MIN_GATE_HEIGHT, cap)
 *
 * In the slot mechanic, the key guarantee is that there exists some tower
 * ∈ [G, G+slotWindow] that is reachable within the spacing window.
 *
 * @param maxTower      Current MAX_TOWER(distance, upgradeLevel).
 * @param slotWindow    Current slot window (getSlotWindow).
 * @param stackRate     Current STACK_RATE(upgradeLevel).
 * @param spacing       Gate spacing in units.
 * @param rPrev         Remaining tower after previous gate pass.
 * @returns Maximum allowed gate height for this position.
 */
export function computeGateHeightCap(
  maxTower: number,
  _slotWindow: number,
  stackRate: number,
  spacing: number,
  rPrev: number,
): number {
  // Hard cap: must leave room for at least the slot window
  const hardCap = maxTower - 1;
  // Reachability: in SLIDE speed, with 80% of stack window used, + expected collectible
  const reachableCap = rPrev + stackRate * (spacing / SLIDE_SPEED) * 0.8 + 2; // +2 for expected collectible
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
