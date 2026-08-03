// ============================================================
// Tower Dash — Game Constants (GDD v2.0)
// All numeric values sourced from docs/GDD.md sections 4.1–4.4
// ============================================================

// ---- Core speeds (GDD 4.1) ----
export const SLIDE_SPEED = 5; // u/s, auto-advance
export const DASH_SPEED = 18; // u/s, release-triggered

// ---- Tower / stacking (GDD 4.1) ----
export const STACK_INTERVAL = 0.12; // seconds per layer
export const STACK_RATE = 1 / STACK_INTERVAL; // ~8.33 layers/s
export const MAX_TOWER = 25; // max layers
export const INITIAL_TOWER = 1; // starting layers

// ---- Perfect pass window (GDD 4.4) ----
// gateHeight <= towerHeight <= gateHeight + PERFECT_WINDOW → perfect
export const PERFECT_WINDOW = 2;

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
