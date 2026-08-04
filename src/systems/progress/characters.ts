// ============================================================
// Character definitions & skill bonus functions (GDD v3.4 §2)
// ============================================================

/** Character identifier union type. */
export type CharacterId =
  | 'towerDasher'
  | 'builder'
  | 'sprinter'
  | 'stacker'
  | 'collector';

/** Per-character static metadata. */
export interface CharacterDef {
  id: CharacterId;
  name: string;
  skillName: string;
  effectDesc: string;
  cost: number;
  /** Icon colour (0xRRGGBB) for shop-card rendering. */
  icon: number;
  /** Tower-gradient start colour (identity) — the player's look. */
  towerStart: number;
  /** Tower-gradient end colour (identity). */
  towerEnd: number;
  /** Player sprite tint (identity). */
  playerTint: number;
}

/** Tower-gradient colours for a character. */
export interface CharacterColors {
  towerStart: number;
  towerEnd: number;
  playerTint: number;
}

/** Look up a character's identity colours (unknown id → towerDasher default). */
export function getCharacterColors(id: CharacterId): CharacterColors {
  const c = CHARACTER_DEFS[id] ?? CHARACTER_DEFS.towerDasher;
  return { towerStart: c.towerStart, towerEnd: c.towerEnd, playerTint: c.playerTint };
}

/**
 * All five characters defined in GDD v3.4 §2.
 * Order: free → cheapest → most expensive.
 */
export const CHARACTER_DEFS: Record<CharacterId, CharacterDef> = {
  towerDasher: {
    id: 'towerDasher',
    name: '塔匠',
    skillName: '无',
    effectDesc: '标准属性',
    cost: 0,
    icon: 0x4ecdc4, // teal — matches default tower
    towerStart: 0x4ecdc4,
    towerEnd: 0xff6b6b,
    playerTint: 0x4ecdc4,
  },
  builder: {
    id: 'builder',
    name: '建筑师',
    skillName: '精准',
    effectDesc: '槽位窗口 +1 层',
    cost: 500,
    icon: 0x3498db, // blue
    towerStart: 0x3498db,
    towerEnd: 0x85c1e9,
    playerTint: 0x5dade2,
  },
  sprinter: {
    id: 'sprinter',
    name: '弹簧腿',
    skillName: '冲刺',
    effectDesc: '冲刺爆发时长 +0.4s',
    cost: 800,
    icon: 0x2ecc71, // green
    towerStart: 0x2ecc71,
    towerEnd: 0x82e0aa,
    playerTint: 0x58d68d,
  },
  stacker: {
    id: 'stacker',
    name: '叠塔师',
    skillName: '堆叠',
    effectDesc: '堆叠速度 +1.5 层/s',
    cost: 1200,
    icon: 0xf39c12, // orange
    towerStart: 0xf39c12,
    towerEnd: 0xf7dc6f,
    playerTint: 0xf5b041,
  },
  collector: {
    id: 'collector',
    name: '收藏家',
    skillName: '收集',
    effectDesc: '收集物得分与金币 ×2',
    cost: 1600,
    icon: 0xffd700, // gold
    towerStart: 0xffd700,
    towerEnd: 0xf5b041,
    playerTint: 0xffe066,
  },
};

/** Ordered list of character IDs (free → most expensive). */
export const CHARACTER_ORDER: CharacterId[] = [
  'towerDasher',
  'builder',
  'sprinter',
  'stacker',
  'collector',
];

// ---- Skill bonus functions (GDD v3.4 §2 "技能实现点") ----
//
// Each function returns the ADDITIVE or MULTIPLICATIVE bonus for a given
// character. The integration layer adds/multiplies these with the base
// values from constants.ts / ProgressSystem.
//
// Defaults (towerDasher / unlisted):
//   slotWindow  → 0   (no bonus)
//   dashBurst   → 0   (no bonus)
//   stackRate   → 0   (no bonus)
//   collectible → 1   (×1, i.e. no multiplier)

/**
 * Slot-window bonus from character skill.
 * Builder gives +1 layer. All others give 0.
 */
export function getSlotWindowBonus(charId: CharacterId): number {
  return charId === 'builder' ? 1 : 0;
}

/**
 * Dash-burst-duration bonus from character skill (seconds).
 * Sprinter gives +0.4 s. All others give 0.
 */
export function getDashBurstBonus(charId: CharacterId): number {
  return charId === 'sprinter' ? 0.4 : 0;
}

/**
 * Stack-rate bonus from character skill (layers/second).
 * Stacker gives +1.5 layer/s. All others give 0.
 */
export function getStackRateBonus(charId: CharacterId): number {
  return charId === 'stacker' ? 1.5 : 0;
}

/**
 * Collectible score & gold multiplier from character skill.
 * Collector gives ×2. All others give ×1 (no multiplier).
 */
export function getCollectibleMult(charId: CharacterId): number {
  return charId === 'collector' ? 2 : 1;
}
