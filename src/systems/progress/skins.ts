// ============================================================
// Skin definitions & colour accessor (GDD v3.4 §3)
// ============================================================

/** Skin identifier union type. */
export type SkinId = 'classic' | 'neon' | 'ice' | 'lava';

/**
 * Per-skin colour palette.
 *
 * towerStart → bottom tower-block tint
 * towerEnd   → top tower-block tint
 * playerTint → player body fill
 * gateSafe   → gate safe-zone indicator
 * gateDanger → gate danger-zone indicator
 *
 * All values are Phaser-compatible 0xRRGGBB integers.
 */
export interface SkinColors {
  towerStart: number;
  towerEnd: number;
  playerTint: number;
  gateSafe: number;
  gateDanger: number;
}

/** Per-skin static metadata. */
export interface SkinDef {
  id: SkinId;
  name: string;
  cost: number;
  colors: SkinColors;
}

/**
 * All four skins defined in GDD v3.4 §3.
 */
export const SKIN_DEFS: Record<SkinId, SkinDef> = {
  classic: {
    id: 'classic',
    name: '经典',
    cost: 0,
    colors: {
      towerStart: 0x4ecdc4, // teal
      towerEnd: 0xff6b6b, // coral
      playerTint: 0x3498db, // blue
      gateSafe: 0x2ecc71, // green
      gateDanger: 0xe74c3c, // red
    },
  },
  neon: {
    id: 'neon',
    name: '霓虹',
    cost: 300,
    colors: {
      towerStart: 0xc084fc, // lavender
      towerEnd: 0xec4899, // hot pink
      playerTint: 0xa78bfa, // violet
      gateSafe: 0x34d399, // emerald
      gateDanger: 0xf43f5e, // rose
    },
  },
  ice: {
    id: 'ice',
    name: '冰蓝',
    cost: 300,
    colors: {
      towerStart: 0x22d3ee, // cyan
      towerEnd: 0x60a5fa, // light blue
      playerTint: 0x38bdf8, // sky blue
      gateSafe: 0x4ade80, // light green
      gateDanger: 0xfb7185, // light red
    },
  },
  lava: {
    id: 'lava',
    name: '熔岩',
    cost: 500,
    colors: {
      towerStart: 0xf97316, // orange
      towerEnd: 0xef4444, // red
      playerTint: 0xfb923c, // light orange
      gateSafe: 0xfbbf24, // amber
      gateDanger: 0xdc2626, // dark red
    },
  },
};

/** Ordered list of skin IDs (free → most expensive). */
export const SKIN_ORDER: SkinId[] = ['classic', 'neon', 'ice', 'lava'];

/**
 * Return the full colour palette for a skin.
 * Falls back to classic if the id is unrecognised.
 */
export function getSkinColors(id: SkinId): SkinColors {
  return SKIN_DEFS[id]?.colors ?? SKIN_DEFS.classic.colors;
}
