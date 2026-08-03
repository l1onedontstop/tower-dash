import Phaser from 'phaser';

// ---- Event contract ----

export const GoldEvents = {
  GOLD_CHANGED: 'gold-changed',
} as const;

export interface GoldPayload {
  gold: number;
  delta: number; // positive for earnings, negative for spending
}

/**
 * GoldSystem — manages in-game currency (gold) earned per run.
 *
 * Contract:
 *   - `calculateEarnings()` implements the GDD v3 5.2 formula.
 *   - `addGold(n)` adds gold and fires GOLD_CHANGED on the global game event bus.
 *   - `spendGold(n)` deducts gold, returns true on success; fires GOLD_CHANGED.
 *   - Totals (gold + totalEarned) are synced to/from ProgressSystem for persistence.
 *
 * Usage (integration layer):
 *   const goldSys = new GoldSystem(this.game);
 *   goldSys.addGold(goldSys.calculateEarnings(...));
 *   goldSys.spendGold(50); // true if enough gold
 */
export class GoldSystem {
  private gold = 0;
  private totalEarned = 0;
  private game: Phaser.Game;

  constructor(game: Phaser.Game) {
    this.game = game;
  }

  // ---------- Earnings calculation (GDD 5.2) ----------

  /**
   * Calculate gold earned for a run. Pure function — does not mutate state.
   *
   * formula: floor(
   *   gatesPassed * 2
   *   + perfectGates * 5
   *   + maxCombo * 3
   *   + collectiblesCollected * 1
   *   + floor(distance / 10)
   * )
   */
  calculateEarnings(
    gatesPassed: number,
    perfectGates: number,
    maxCombo: number,
    collectiblesCollected: number,
    distance: number,
  ): number {
    return Math.floor(
      gatesPassed * 2 +
        perfectGates * 5 +
        maxCombo * 3 +
        collectiblesCollected * 1 +
        Math.floor(distance / 10),
    );
  }

  // ---------- Runtime gold management ----------

  /** Add gold (e.g. end-of-run earnings). Fires GOLD_CHANGED. */
  addGold(amount: number): void {
    if (amount <= 0) return;
    this.gold += amount;
    this.totalEarned += amount;
    this.emit(amount);
  }

  /** Current gold balance. */
  getGold(): number {
    return this.gold;
  }

  /** Lifetime gold earned (across all runs). */
  getTotalEarned(): number {
    return this.totalEarned;
  }

  /**
   * Spend gold. Returns true if the player had enough gold.
   * Fires GOLD_CHANGED on success.
   */
  spendGold(amount: number): boolean {
    if (amount <= 0) return false;
    if (this.gold < amount) return false;
    this.gold -= amount;
    this.emit(-amount);
    return true;
  }

  // ---------- State sync (called by ProgressSystem) ----------

  /**
   * Seed the GoldSystem from persisted state on load.
   * Called by ProgressSystem during initialization only.
   */
  setState(gold: number, totalEarned: number): void {
    this.gold = gold;
    this.totalEarned = totalEarned;
    this.emit(0);
  }

  // ---------- Internal ----------

  private emit(delta: number): void {
    const payload: GoldPayload = { gold: this.gold, delta };
    this.game.events.emit(GoldEvents.GOLD_CHANGED, payload);
  }
}
