// ============================================================
// Theme.ts — Color palette, typography, and visual constants
// for Tower Dash (hypercasual, minimal-geometric, high-saturation).
// All values are runtime-ready — no external asset dependencies.
// ============================================================

/**
 * Semantic color palette for Tower Dash.
 *
 * Every color has a clear semantic role:
 * - TOWER_*     → stackable tower blocks (bottom-to-top gradient)
 * - DOOR_*      → height-gate visuals
 * - ROAD_*      → scrolling ground plane
 * - BG_*        → parallax background layers
 * - PLAYER_*    → player character
 * - PERFECT_*   → perfect-pass feedback
 * - DANGER_*    → collision / low-tower warnings
 * - COLLECT_*   → pick-up items
 * - PARTICLE_*  → juice particle emitters
 * - HUD_*       → heads-up display chrome
 */
export const COLORS = {
  // ── Tower blocks ──────────────────────────────────────────
  /** Base tower block (lower layers) — vibrant teal */
  TOWER_BASE: 0x4ecdc4,
  /** Mid-tower block — warm gold */
  TOWER_MID: 0xffd93d,
  /** Top tower block (highest layers) — coral warning */
  TOWER_TOP: 0xff6b6b,
  /** Tower block outline / edge highlight */
  TOWER_OUTLINE: 0x2c3e50,

  // ── Height gates / doors ──────────────────────────────────
  /** Door frame / posts */
  DOOR_FRAME: 0xecf0f1,
  /** Door crossbar / header bar */
  DOOR_HEADER: 0xbdc3c7,
  /** Height-requirement number fill */
  DOOR_HEIGHT_LABEL: 0x2c3e50,
  /** Danger-zone tint when tower < required */
  DOOR_DANGER: 0xe74c3c,
  /** Safe-zone tint when tower >= required */
  DOOR_SAFE: 0x2ecc71,

  // ── Road / surface ────────────────────────────────────────
  /** Main road surface */
  ROAD_SURFACE: 0x34495e,
  /** Road lane dashes */
  ROAD_LANE: 0xecf0f1,
  /** Road shoulder / edge */
  ROAD_EDGE: 0x2c3e50,

  // ── Background ────────────────────────────────────────────
  /** Sky gradient top */
  BG_SKY_TOP: 0x667eea,
  /** Sky gradient bottom */
  BG_SKY_BOTTOM: 0x764ba2,
  /** Far mountain silhouette */
  BG_MOUNTAIN_FAR: 0x5b4a8f,
  /** Near mountain silhouette */
  BG_MOUNTAIN_NEAR: 0x4a3f7a,
  /** Cloud white */
  BG_CLOUD: 0xffffff,

  // ── Player ────────────────────────────────────────────────
  /** Player body fill */
  PLAYER_BODY: 0x3498db,
  /** Player darker outline / accent */
  PLAYER_ACCENT: 0x2980b9,

  // ── Feedback — perfect pass ───────────────────────────────
  /** Perfect-pass gold */
  PERFECT_GOLD: 0xffd700,
  /** Perfect-pass glow / secondary */
  PERFECT_GLOW: 0xffec8b,

  // ── Feedback — failure ────────────────────────────────────
  /** Crash / danger red */
  DANGER_RED: 0xe74c3c,
  /** Danger dark accent */
  DANGER_DARK: 0xc0392b,

  // ── Feedback — general ────────────────────────────────────
  SUCCESS_GREEN: 0x2ecc71,
  WARNING_ORANGE: 0xf39c12,

  // ── Collectibles ──────────────────────────────────────────
  /** Small block pick-up */
  COLLECT_SMALL: 0x00d2ff,
  /** Large gold block pick-up */
  COLLECT_LARGE: 0xffd700,
  /** Combo flame block pick-up */
  COLLECT_COMBO: 0xff4500,

  // ── Particles ─────────────────────────────────────────────
  /** Perfect-pass burst particle */
  PARTICLE_PERFECT: 0xffd700,
  /** Crash / shatter debris particle */
  PARTICLE_CRASH: 0xe74c3c,
  /** Dash trail particle */
  PARTICLE_DASH: 0x00d2ff,

  // ── HUD chrome ────────────────────────────────────────────
  /** Score text colour */
  HUD_SCORE: 0xffffff,
  /** High-score accent */
  HUD_HIGH_SCORE: 0xffd700,
  /** Tower indicator — safe (green zone) */
  HUD_TOWER_SAFE: 0x2ecc71,
  /** Tower indicator — warning (yellow zone) */
  HUD_TOWER_WARNING: 0xf39c12,
  /** Tower indicator — danger (red zone) */
  HUD_TOWER_DANGER: 0xe74c3c,
} as const;

export type ColorKey = keyof typeof COLORS;

// ─────────────────────────────────────────────────────────────
// Typography
// ─────────────────────────────────────────────────────────────

/** Shared font family — system stack, no web-font download needed. */
const FONT_FAMILY = "'Segoe UI', Arial, Helvetica, sans-serif";

/**
 * Font-size & ready-to-use style-string specifications.
 * Every style string is directly passable to `Phaser.GameObjects.Text`.
 */
export const FONTS = {
  /** Score display */
  SCORE: '28px',
  /** High-score label */
  HIGH_SCORE: '13px',
  /** Floating "+N" / "Perfect!" text */
  FLOATING: '22px',
  /** Gate height number */
  GATE_NUMBER: '20px',
  /** Game-over heading */
  GAME_OVER_TITLE: '44px',
  /** Game-over final score */
  GAME_OVER_SCORE: '28px',
  /** Retry button label */
  RETRY_BUTTON: '20px',
  /** Combo counter */
  COMBO: '16px',
  /** "完美!" label */
  PERFECT_LABEL: '30px',
  /** Tower indicator height readout */
  TOWER_READOUT: '14px',

  // Pre-baked style strings (Phaser-compatible)
  STYLE_SCORE: `bold 28px ${FONT_FAMILY}`,
  STYLE_HIGH_SCORE: `13px ${FONT_FAMILY}`,
  STYLE_FLOATING: `bold 22px ${FONT_FAMILY}`,
  STYLE_PERFECT: `bold 30px ${FONT_FAMILY}`,
  STYLE_TOWER_READOUT: `bold 14px ${FONT_FAMILY}`,
} as const;

// ─────────────────────────────────────────────────────────────
// Tower-height indicator thresholds
// ─────────────────────────────────────────────────────────────

/**
 * Thresholds (in layers) that drive the tower-height indicator colour.
 *
 * Usage:
 * ```ts
 * import { towerIndicatorColor, TOWER_THRESHOLDS } from './Theme';
 * const color = towerIndicatorColor(currentTower);
 * ```
 */
export const TOWER_THRESHOLDS = {
  /** 0 .. SAFE → green */
  SAFE: 8,
  /** SAFE .. WARNING → yellow */
  WARNING: 16,
  /** WARNING .. MAX → red */
  MAX: 25,
} as const;

/**
 * Return the HUD indicator colour for a given current tower height.
 * @param tower — current number of tower layers
 * @returns Phaser-compatible colour number (0xRRGGBB)
 */
export function towerIndicatorColor(tower: number): number {
  if (tower <= TOWER_THRESHOLDS.SAFE) return COLORS.HUD_TOWER_SAFE;
  if (tower <= TOWER_THRESHOLDS.WARNING) return COLORS.HUD_TOWER_WARNING;
  return COLORS.HUD_TOWER_DANGER;
}

/**
 * Return the tower block colour for a given layer index.
 * Creates a subtle bottom-to-top gradient across the stack.
 *
 * @param layerIndex — 0-based index from bottom of stack
 * @param totalLayers — total layers in the tower (controls interpolation)
 * @returns Phaser-compatible colour number
 */
export function towerBlockColor(layerIndex: number, totalLayers: number, startColor?: number, endColor?: number): number {
  const start = startColor ?? COLORS.TOWER_BASE;
  const end = endColor ?? COLORS.TOWER_TOP;
  if (totalLayers <= 1) return start;
  const t = layerIndex / (totalLayers - 1);

  // v38: interpolate in HSV instead of RGB. RGB-linear teal→coral passes
  // through muddy gray (mid-point ≈ #94a5a0). In HSV the hue takes the short
  // warm path (teal→green→gold→orange→coral) at full saturation — no gray,
  // and it works for every skin's start/end colors automatically.
  const c1 = new Phaser.Display.Color(
    ((start >> 16) & 0xff),
    ((start >> 8) & 0xff),
    (start & 0xff),
  );
  const c2 = new Phaser.Display.Color(
    ((end >> 16) & 0xff),
    ((end >> 8) & 0xff),
    (end & 0xff),
  );
  let dh = (c2.h - c1.h) % 1;
  if (dh > 0.5) dh -= 1;
  if (dh < -0.5) dh += 1;
  const out = new Phaser.Display.Color();
  out.setFromHSV(
    (c1.h + dh * t + 1) % 1,
    c1.s + (c2.s - c1.s) * t,
    c1.v + (c2.v - c1.v) * t,
  );
  return out.color;
}
