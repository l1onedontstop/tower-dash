// ============================================================
// Map definitions & palette accessor (GDD v3.4 §4)
// ============================================================

/** Map identifier union type. */
export type MapId = 'sunrise' | 'sunset' | 'midnight';

/**
 * Per-map background colour palette.
 *
 * skyTop / skyBottom → vertical gradient for the sky layer
 * farMountain        → distant mountain silhouette
 * nearMountain       → mid-ground mountain silhouette
 * cloud              → cloud layer tint
 * road               → road/ground surface
 *
 * All values are Phaser-compatible 0xRRGGBB integers.
 */
export interface MapPalette {
  skyTop: number;
  skyBottom: number;
  farMountain: number;
  nearMountain: number;
  cloud: number;
  road: number;
}

/**
 * Dual unlock condition for maps (GDD v3.4 §4).
 *
 * A map is unlocked when the player EITHER pays the gold cost
 * OR reaches the cumulative score threshold.
 */
export interface MapUnlockCondition {
  /** Gold cost (0 = free). */
  gold: number;
  /** Cumulative total-score threshold (0 = no score gate). */
  score: number;
}

/** Per-map static metadata. */
export interface MapDef {
  id: MapId;
  name: string;
  /** Gold cost for purchase (redundant with unlock.gold; kept for shop UI). */
  cost: number;
  unlock: MapUnlockCondition;
  palette: MapPalette;
}

/**
 * All three maps defined in GDD v3.4 §4.
 *
 * Unlock conditions:
 *   sunrise  — free
 *   sunset   — 600 gold OR cumulative 5 000 points
 *   midnight — 1 200 gold OR cumulative 15 000 points
 */
export const MAP_DEFS: Record<MapId, MapDef> = {
  sunrise: {
    id: 'sunrise',
    name: '朝阳',
    cost: 0,
    unlock: { gold: 0, score: 0 },
    palette: {
      // v38: brightened ~25% (v' = v + (255-v)*0.25) — the tint×texture
      // multiply fix already removed the extra darkening; these pull the
      // palette back to hypercasual bright. nearMountain stays darker than
      // farMountain for depth.
      skyTop: 0x8c9eef, // purple-blue, brighter
      skyBottom: 0x9878b9, // deep purple, brighter
      farMountain: 0x8477ab,
      nearMountain: 0x776f9b,
      cloud: 0xffffff,
      road: 0x526476, // slate, +15% (road stays darker than sky)
    },
  },
  sunset: {
    id: 'sunset',
    name: '黄昏',
    cost: 600,
    unlock: { gold: 600, score: 5000 },
    palette: {
      // v38: brightened ~20% (v' = v + (255-v)*0.20)
      skyTop: 0xfa8f45, // orange, brighter
      skyBottom: 0xb977f9, // purple, brighter
      farMountain: 0x9661f1,
      nearMountain: 0x8a53e1,
      cloud: 0xfed7aa, // warm peach
      road: 0x605d59, // warm dark, +15%
    },
  },
  midnight: {
    id: 'midnight',
    name: '深夜',
    cost: 1200,
    unlock: { gold: 1200, score: 15000 },
    palette: {
      skyTop: 0x1e1b4b, // deep indigo
      skyBottom: 0x0f172a, // near-black blue
      farMountain: 0x312e81,
      nearMountain: 0x1e1b4b,
      cloud: 0x6366f1, // neon indigo
      road: 0x1e293b, // slate-800
    },
  },
};

/** Ordered list of map IDs (free → most expensive). */
export const MAP_ORDER: MapId[] = ['sunrise', 'sunset', 'midnight'];

/**
 * Return the full background palette for a map.
 * Falls back to sunrise if the id is unrecognised.
 */
export function getMapPalette(id: MapId): MapPalette {
  return MAP_DEFS[id]?.palette ?? MAP_DEFS.sunrise.palette;
}
