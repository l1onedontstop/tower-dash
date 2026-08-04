// ============================================================
// Shared type definitions — the single source of truth for
// all module contracts. Every agent should read this file first.
// ============================================================

// ---- Asset naming conventions ----
// Images:  {category}_{name}            e.g. "player_idle", "obstacle_spike"
// SFX:     sfx_{action}_{target}        e.g. "sfx_jump_player", "sfx_score_pop"
// BGM:     bgm_{context}                e.g. "bgm_gameplay", "bgm_menu"
// Spritesheets: {name}_sheet            e.g. "player_sheet"
// Atlases:  {name}_atlas                e.g. "ui_atlas"

// ---- Sound configuration ----
export interface SoundConfig {
  volume?: number; // 0–1, default 1
  loop?: boolean;  // default false for sfx, true for bgm
  rate?: number;   // playback rate, default 1
  detune?: number; // pitch shift in cents, default 0
}

// ---- Score events ----
export interface ScorePayload {
  score: number;
  highScore: number;
  delta: number; // points just added
}

// ---- Input events ----
export type SwipeDirection = 'left' | 'right' | 'up' | 'down';

export interface SwipePayload {
  direction: SwipeDirection;
  distance: number;   // pixels
  duration: number;   // ms
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface TapPayload {
  x: number;
  y: number;
  timestamp: number;
}

export interface HoldPayload {
  x: number;
  y: number;
  duration: number; // ms held
}

// ---- Physics groups ----
export enum PhysicsGroup {
  DEFAULT = 'default',
  PLAYER = 'player',
  OBSTACLE = 'obstacle',
  COLLECTIBLE = 'collectible',
  BOUNDARY = 'boundary',
}

// ---- Level configuration JSON schema ----
export interface LevelConfig {
  id: number;
  name: string;
  version: '1.0';
  /** Gameplay tuning */
  gameplay: {
    /** Time limit in seconds; 0 = no limit */
    timeLimit: number;
    /** Score needed to pass; 0 = no threshold (endless) */
    scoreToPass: number;
    /** Starting speed multiplier (1 = base) */
    startSpeed: number;
    /** Max speed multiplier cap */
    maxSpeed: number;
    /** Speed increment per second of play */
    speedRampPerSec: number;
  };
  /** Spawn configuration */
  spawner: {
    /** Obstacle spawn interval range [min, max] in ms */
    obstacleInterval: [number, number];
    /** Collectible spawn interval range [min, max] in ms */
    collectibleInterval: [number, number];
    /** Max obstacles on screen at once */
    maxObstacles: number;
  };
  /** Visual theme overrides (optional) */
  theme?: {
    backgroundColor: string;
    obstacleTint: number;
    collectibleTint: number;
  };
}

// ---- Game state (persisted to localStorage) ----
export interface GameState {
  highScore: number;
  soundEnabled: boolean;
  musicEnabled: boolean;
  sfxVolume: number;
  bgmVolume: number;
}

// ---- Game dimensions (portrait / mobile-first) ----
export const GAME_WIDTH = 390;
export const GAME_HEIGHT = 844;

// ---- Event bus event names (Phaser EventEmitter keys) ----
export const GameEvents = {
  SCORE_CHANGED: 'score-changed',
  GAME_OVER: 'game-over',
  GAME_START: 'game-start',
  LEVEL_COMPLETE: 'level-complete',
  PLAYER_DIED: 'player-died',
  COLLECTIBLE_PICKED: 'collectible-picked',
} as const;

export type GameEvent = (typeof GameEvents)[keyof typeof GameEvents];

// ============================================================
// Tower Dash types — added for core gameplay implementation
// ============================================================

/** Player state machine states (GDD 3.1) */
export enum PlayerState {
  SLIDE = 'SLIDE',           // 5 u/s, tower不变
  STACK = 'STACK',           // 5 u/s, tower增长
  DASH = 'DASH',             // 18 u/s, tower不变
  DASH_STACK = 'DASH_STACK', // 18 u/s, tower增长
}

/** A height gate on the road */
export interface GateData {
  worldX: number;       // screen-x position in game world
  requiredHeight: number;
  passed: boolean;
  /** v3.8: per-gate slot window — tightened during the tutorial gates. */
  slotWindow?: number;
}

/** A collectible on the road */
export interface CollectibleData {
  worldX: number;
  worldY: number;
  type: 'small' | 'large' | 'combo';
  collected: boolean;
  /** v3: pre-computed layer bonus (incorporates collectibleBoost). Falls back to static lookup if absent. */
  layers?: number;
  /** v3: marks emergency collectibles for special visual treatment (blinking effect). */
  isEmergency?: boolean;
}

/** Outcome of a gate passage check */
export type GateResultType = 'pass' | 'perfect' | 'smash';

/** v3.2 Slot mechanic: detailed gate passage result */
export type SlotResultType = 'pass' | 'perfect' | 'crash_low' | 'crash_high';

export interface GateResult {
  type: GateResultType;
  gateHeight: number;
  towerBefore: number;
  towerAfter: number;
}

/** v3.2 Slot mechanic: detailed gate passage result with slot window info */
export interface SlotResult {
  type: SlotResultType;
  gateHeight: number;
  slotWindow: number;
  towerBefore: number;
  towerAfter: number;
}
