// ============================================================
// Tower Dash — Collectible generation & collection logic
// ============================================================
import { CollectibleData } from '../types';
import {
  COLLECTIBLE_SMALL_LAYERS,
  COLLECTIBLE_LARGE_LAYERS,
  COLLECTIBLE_COMBO_LAYERS,
  COLLECTIBLE_LARGE_CUTOFF_DISTANCE,
  GROUND_Y,
  PLAYER_HEIGHT,
  COLLECTIBLE_SIZE,
} from './constants';
import { getSegmentForDistance } from './levelConfig';

function randBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function randInt(min: number, max: number): number {
  return Math.floor(min + Math.random() * (max - min + 1));
}

export class CollectibleManager {
  collectibles: CollectibleData[] = [];
  private gatesSinceLastLarge = 0;

  /** Reset for new game */
  reset(): void {
    this.collectibles = [];
    this.gatesSinceLastLarge = 0;
  }

  /**
   * Spawn collectibles between two gate positions.
   *
   * @param gateAScreenX - previous gate screen X (or off-screen for first gate)
   * @param gateBScreenX - current gate screen X
   * @param distance - current game distance (units), used for segment-based rules
   */
  spawnBetweenGates(
    gateAScreenX: number,
    gateBScreenX: number,
    distance: number,
  ): void {
    const seg = getSegmentForDistance(distance);
    const span = gateBScreenX - gateAScreenX;

    // ---- Small collectibles (GDD 4.3: 1-2 per gate interval, depends on segment) ----
    const smallCount = randInt(seg.smallPerGateMin, seg.smallPerGateMax);
    for (let i = 0; i < smallCount; i++) {
      // Distribute evenly across the span with some jitter
      const t = (i + 1) / (smallCount + 1) + (Math.random() - 0.5) * 0.3;
      const screenX = gateAScreenX + span * Math.max(0.1, Math.min(0.9, t));

      this.collectibles.push({
        worldX: screenX,
        worldY: GROUND_Y - PLAYER_HEIGHT / 2 + randBetween(-15, 15),
        type: 'small',
        collected: false,
      });
    }

    // ---- Large collectibles (GDD 4.3: every N gates, only before 200 units) ----
    if (distance < COLLECTIBLE_LARGE_CUTOFF_DISTANCE && seg.largeEveryNGates > 0) {
      this.gatesSinceLastLarge++;
      if (this.gatesSinceLastLarge >= seg.largeEveryNGates) {
        this.gatesSinceLastLarge = 0;
        const t = randBetween(0.2, 0.8);
        const screenX = gateAScreenX + span * t;

        this.collectibles.push({
          worldX: screenX,
          worldY: GROUND_Y - PLAYER_HEIGHT / 2 + randBetween(-10, 10),
          type: 'large',
          collected: false,
        });
      }
    }
  }

  /**
   * Spawn a combo collectible (GDD 4.3: +1 layer + combo count)
   * Appears with some probability after a perfect gate pass.
   * Placed at the given screen X, just past the gate.
   */
  spawnComboAfterPerfect(gateScreenX: number, probability: number = 0.5): void {
    if (Math.random() > probability) return;

    this.collectibles.push({
      worldX: gateScreenX + randBetween(80, 160),
      worldY: GROUND_Y - PLAYER_HEIGHT / 2 + randBetween(-20, 20),
      type: 'combo',
      collected: false,
    });
  }

  /**
   * Check if the player overlaps with any uncollected collectible.
   * Returns the first collectible that overlaps with the player.
   */
  checkCollection(
    playerCenterX: number,
    playerCenterY: number,
    playerHalfW: number,
    playerHalfH: number,
  ): CollectibleData | null {
    const halfSize = COLLECTIBLE_SIZE / 2;

    for (const c of this.collectibles) {
      if (c.collected) continue;

      const cHalf = c.type === 'large' ? COLLECTIBLE_SIZE * 0.75 : halfSize;

      const cLeft = c.worldX - cHalf;
      const cRight = c.worldX + cHalf;
      const cTop = c.worldY - cHalf;
      const cBottom = c.worldY + cHalf;

      const pLeft = playerCenterX - playerHalfW;
      const pRight = playerCenterX + playerHalfW;
      const pTop = playerCenterY - playerHalfH;
      const pBottom = playerCenterY + playerHalfH;

      if (pLeft < cRight && pRight > cLeft && pTop < cBottom && pBottom > cTop) {
        c.collected = true;
        return c;
      }
    }
    return null;
  }

  /** Get the layer bonus for a collectible type */
  static getLayerBonus(type: 'small' | 'large' | 'combo'): number {
    if (type === 'small') return COLLECTIBLE_SMALL_LAYERS;
    if (type === 'large') return COLLECTIBLE_LARGE_LAYERS;
    return COLLECTIBLE_COMBO_LAYERS;
  }

  /** Remove collected/off-screen collectibles */
  cleanup(leftBoundary: number): void {
    this.collectibles = this.collectibles.filter(
      (c) => c.worldX > leftBoundary && !c.collected,
    );
  }
}
