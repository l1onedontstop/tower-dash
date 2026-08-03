// ============================================================
// Tower Dash — Collectible generation & collection logic
//
// 【v3 Part B — GDD §4.6】新增：
//   - 收集物出现概率 = baseRate + comboBonus + distanceBonus
//   - 紧急收集物（塔=0 后 2 秒内必定出现，+3 层，30 单位冷却）
//   - 收集物效果支持升级倍率（collectibleBoost 1.0-2.0）
// ============================================================
import { CollectibleData } from '../types';
import {
  COLLECTIBLE_SMALL_LAYERS,
  COLLECTIBLE_LARGE_LAYERS,
  COLLECTIBLE_COMBO_LAYERS,
  COLLECTIBLE_LARGE_CUTOFF_DISTANCE,
  EMERGENCY_COLLECTIBLE_LAYERS as EMERGENCY_LAYERS_CONST,
  EMERGENCY_COOLDOWN_DISTANCE as EMERGENCY_COOLDOWN_CONST,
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

// ============================================================
// Emergency collectible state (GDD §4.6 — "复活窗口")
// ============================================================

export interface EmergencyState {
  /** Whether an emergency collectible is currently eligible to spawn. */
  active: boolean;
  /** Game distance at which the emergency condition was last triggered. */
  triggeredAtDistance: number;
  /** Whether the cooldown has elapsed (30 units since last trigger). */
  cooldownElapsed: boolean;
}

export class CollectibleManager {
  collectibles: CollectibleData[] = [];
  private gatesSinceLastLarge = 0;

  // ---- v3: Emergency collectible state ----
  private emergency: EmergencyState = {
    active: false,
    triggeredAtDistance: -999,
    cooldownElapsed: true,
  };

  /** Distance the player must travel between emergency collectible spawns (v3.2: 40u). */
  static readonly EMERGENCY_COOLDOWN_DISTANCE = EMERGENCY_COOLDOWN_CONST;

  /** Layers granted by an emergency collectible (v3.2: buffed to 5 for slot mechanic). */
  static readonly EMERGENCY_LAYERS = EMERGENCY_LAYERS_CONST;

  /** Time window in seconds after tower hits 0 for emergency collectible to appear (v3.2: 1.5s). */
  static readonly EMERGENCY_WINDOW_SEC = 1.5;

  /** Reset for new game */
  reset(): void {
    this.collectibles = [];
    this.gatesSinceLastLarge = 0;
    this.emergency = {
      active: false,
      triggeredAtDistance: -999,
      cooldownElapsed: true,
    };
  }

  // ================================================================
  // v3: Spawn probability with combo & distance bonuses (GDD §4.6)
  // ================================================================

  /**
   * Compute the effective spawn probability for small collectibles,
   * incorporating combo and distance bonuses.
   *
   * Formula (GDD §4.6):
   *   probability = baseRate + comboBonus(combo × 5%) + distanceBonus
   *   distanceBonus = (distance / 100) × 2%, capped at +10%
   *
   * @param baseRate  Base probability from segment config (e.g., 0.5 for 1 out of 2).
   * @param combo     Current player combo count.
   * @param distance  Current game distance in units.
   * @returns Effective probability clamped to [0, 1].
   */
  static spawnProbability(baseRate: number, combo: number, distance: number): number {
    const comboBonus = combo * 0.05;
    const distanceBonus = Math.min((distance / 100) * 0.02, 0.10);
    return Math.min(1, Math.max(0, baseRate + comboBonus + distanceBonus));
  }

  // ================================================================
  // Spawning
  // ================================================================

  /**
   * Spawn collectibles between two gate positions.
   *
   * 【v3】Now accepts optional combo/distance for spawn probability bonuses.
   *
   * @param gateAScreenX - previous gate screen X (or off-screen for first gate)
   * @param gateBScreenX - current gate screen X
   * @param distance - current game distance (units), used for segment-based rules
   * @param combo - current player combo count (v3: boosts spawn probability)
   * @param collectibleBoost - multiplier for layer bonuses (v3: upgrade #5, default 1.0)
   */
  spawnBetweenGates(
    gateAScreenX: number,
    gateBScreenX: number,
    distance: number,
    combo: number = 0,
    collectibleBoost: number = 1.0,
  ): void {
    const seg = getSegmentForDistance(distance);
    const span = gateBScreenX - gateAScreenX;

    // ---- Small collectibles (GDD 4.3: 1-2 per gate interval) ----
    // v3: base probability modified by combo + distance bonuses
    const baseSmallCount = randInt(seg.smallPerGateMin, seg.smallPerGateMax);
    const effectiveProb = CollectibleManager.spawnProbability(
      Math.min(1, baseSmallCount / 3), // normalize to ~probability
      combo,
      distance,
    );

    // Use effective probability to determine actual count
    const smallCount = baseSmallCount > 0
      ? Math.max(1, Math.round(baseSmallCount * (0.5 + effectiveProb * 0.5)))
      : (effectiveProb > 0.6 ? 1 : 0);

    for (let i = 0; i < smallCount; i++) {
      // Distribute evenly across the span with some jitter
      const t = (i + 1) / (smallCount + 1) + (Math.random() - 0.5) * 0.3;
      const screenX = gateAScreenX + span * Math.max(0.1, Math.min(0.9, t));

      this.collectibles.push({
        worldX: screenX,
        worldY: GROUND_Y - PLAYER_HEIGHT / 2 + randBetween(-15, 15),
        type: 'small',
        collected: false,
        layers: Math.floor(COLLECTIBLE_SMALL_LAYERS * collectibleBoost),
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
          layers: Math.floor(COLLECTIBLE_LARGE_LAYERS * collectibleBoost),
        });
      }
    }
  }

  /**
   * Spawn a combo collectible (GDD 4.3: +1 layer + combo count)
   * Appears with some probability after a perfect gate pass.
   * Placed at the given screen X, just past the gate.
   *
   * 【v3】comboBonus increases spawn probability.
   */
  spawnComboAfterPerfect(
    gateScreenX: number,
    probability: number = 0.5,
    collectibleBoost: number = 1.0,
  ): void {
    if (Math.random() > probability) return;

    this.collectibles.push({
      worldX: gateScreenX + randBetween(80, 160),
      worldY: GROUND_Y - PLAYER_HEIGHT / 2 + randBetween(-20, 20),
      type: 'combo',
      collected: false,
      layers: Math.floor(COLLECTIBLE_COMBO_LAYERS * collectibleBoost),
    });
  }

  // ================================================================
  // v3: Emergency collectible (GDD §4.6 — "复活窗口")
  // ================================================================

  /**
   * Call this every frame. When the player's tower is 0, an emergency
   * collectible becomes eligible. If still eligible and cooldown has passed,
   * it will spawn at the given screen position.
   *
   * @param distance        Current game distance (units).
   * @param playerTowerHeight  Current player tower height.
   * @param screenX         Screen X position to place the collectible.
   * @param collectibleBoost  Upgrade multiplier for layer bonus.
   * @returns The spawned emergency collectible, or null.
   */
  trySpawnEmergency(
    distance: number,
    playerTowerHeight: number,
    screenX: number,
    collectibleBoost: number = 1.0,
  ): CollectibleData | null {
    // Check cooldown
    const distSinceLastTrigger = distance - this.emergency.triggeredAtDistance;
    this.emergency.cooldownElapsed =
      distSinceLastTrigger >= CollectibleManager.EMERGENCY_COOLDOWN_DISTANCE;

    // Activate emergency when tower hits 0
    if (playerTowerHeight <= 0 && !this.emergency.active && this.emergency.cooldownElapsed) {
      this.emergency.active = true;
      this.emergency.triggeredAtDistance = distance;
      this.emergency.cooldownElapsed = false;
    }

    // Deactivate if tower recovers
    if (playerTowerHeight > 0 && this.emergency.active) {
      this.emergency.active = false;
    }

    // Spawn emergency collectible if active
    if (this.emergency.active) {
      // Spawn only once per emergency window
      this.emergency.active = false;

      const ec: CollectibleData = {
        worldX: screenX,
        worldY: GROUND_Y - PLAYER_HEIGHT / 2 + randBetween(-15, 15),
        type: 'combo', // reuse combo type for visual distinction; emergency layers override
        collected: false,
        layers: Math.floor(CollectibleManager.EMERGENCY_LAYERS * collectibleBoost),
        isEmergency: true,
      };
      this.collectibles.push(ec);
      return ec;
    }

    return null;
  }

  /**
   * Check whether an emergency collectible can be triggered right now.
   * Used by the integration layer to know if it should show the "emergency available" UI hint.
   */
  canTriggerEmergency(distance: number, playerTowerHeight: number): boolean {
    const distSinceLastTrigger = distance - this.emergency.triggeredAtDistance;
    const cooldownOk = distSinceLastTrigger >= CollectibleManager.EMERGENCY_COOLDOWN_DISTANCE;
    return playerTowerHeight <= 0 && cooldownOk && !this.emergency.active;
  }

  /** Get remaining cooldown distance for the emergency collectible. */
  get emergencyCooldownRemaining(): number {
    return Math.max(
      0,
      CollectibleManager.EMERGENCY_COOLDOWN_DISTANCE -
        (0 /* caller should supply current distance */),
    );
  }

  /** Check if emergency mode is currently active. */
  get isEmergencyActive(): boolean {
    return this.emergency.active;
  }

  // ================================================================
  // Collection
  // ================================================================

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

  /**
   * Get the layer bonus for a collectible type.
   *
   * 【v3】Supports an optional boost multiplier (upgrade #5: collectible effect).
   * When a collectible was spawned with `layers` pre-computed, that stored value
   * takes precedence.
   *
   * @param type   Collectible type.
   * @param boost  Optional multiplier (1.0-2.0). Default 1.0.
   */
  static getLayerBonus(
    type: 'small' | 'large' | 'combo',
    boost: number = 1.0,
  ): number {
    let base: number;
    if (type === 'small') base = COLLECTIBLE_SMALL_LAYERS;
    else if (type === 'large') base = COLLECTIBLE_LARGE_LAYERS;
    else base = COLLECTIBLE_COMBO_LAYERS;
    return Math.floor(base * boost);
  }

  /**
   * Get the layer bonus from a collected collectible, using either
   * its pre-computed `layers` field (v3) or the static type lookup (v2 compat).
   */
  static getCollectedLayers(c: CollectibleData, boost: number = 1.0): number {
    if (c.layers !== undefined) return c.layers;
    return CollectibleManager.getLayerBonus(c.type, boost);
  }

  /** Remove collected/off-screen collectibles */
  cleanup(leftBoundary: number): void {
    this.collectibles = this.collectibles.filter(
      (c) => c.worldX > leftBoundary && !c.collected,
    );
  }
}
