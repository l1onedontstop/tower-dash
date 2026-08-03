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
      skyTop: 0x667eea, // purple-blue
      skyBottom: 0x764ba2, // deep purple
      farMountain: 0x5b4a8f,
      nearMountain: 0x4a3f7a,
      cloud: 0xffffff,
      road: 0x34495e, // dark slate
    },
  },
  sunset: {
    id: 'sunset',
    name: '黄昏',
    cost: 600,
    unlock: { gold: 600, score: 5000 },
    palette: {
      skyTop: 0xf97316, // orange
      skyBottom: 0xa855f7, // purple
      farMountain: 0x7c3aed,
      nearMountain: 0x6d28d9,
      cloud: 0xfed7aa, // warm peach
      road: 0x44403c, // warm dark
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
