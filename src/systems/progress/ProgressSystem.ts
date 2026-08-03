import { GoldSystem } from '../gold/GoldSystem';

// ---- Storage ----

const LS_KEY = 'tower_dash_progress';
const VERSION = 1;

// ---- Types (GDD 5.6) ----

export interface UpgradeLevels {
  stackSpeed: number; // 1–25
  startingTower: number; // 1–25
  perfectWindow: number; // 1–25
  maxTowerBonus: number; // 1–25
  collectibleBoost: number; // 1–25
}

export interface PlayerProgress {
  version: number;
  gold: number;
  upgrades: UpgradeLevels;
  tutorialCompleted: boolean;
  totalGamesPlayed: number;
  totalGoldEarned: number;
}

// ---- Defaults ----

const DEFAULT_UPGRADES: UpgradeLevels = {
  stackSpeed: 1,
  startingTower: 1,
  perfectWindow: 1,
  maxTowerBonus: 1,
  collectibleBoost: 1,
};

const DEFAULT_PROGRESS: PlayerProgress = {
  version: VERSION,
  gold: 0,
  upgrades: { ...DEFAULT_UPGRADES },
  tutorialCompleted: false,
  totalGamesPlayed: 0,
  totalGoldEarned: 0,
};

// ---- Upgrade effect functions (GDD 5.3) ----

/**
 * Tower stacking speed in layers/second.
 * Base 8.33 layer/s, +0.25 per level.
 */
export function getStackSpeedRate(level: number): number {
  return 8.33 + (level - 1) * 0.25;
}

/**
 * Starting tower height (layers) at the beginning of a run.
 * Base 1 layer, +0.5 per level (floored).
 */
export function getStartingTower(level: number): number {
  return 1 + Math.floor((level - 1) * 0.5);
}

/**
 * Perfect-pass tolerance window in layers.
 * Base 2 layers, +0.2 per level (floored).
 * A gate is "perfect" when towerHeight ∈ [gateHeight, gateHeight + window].
 */
export function getPerfectWindow(level: number): number {
  return 2 + Math.floor((level - 1) * 0.2);
}

/**
 * Bonus tower layers added to the distance-based max tower cap.
 * Base 0, +0.5 per level (floored).
 */
export function getMaxTowerBonus(level: number): number {
  return Math.floor((level - 1) * 0.5);
}

/**
 * Multiplier applied to collectible tower-layer bonuses.
 * Base 1.0 (100%), +0.04 (4pp) per level.
 * The caller should floor the product of this multiplier and the raw bonus.
 */
export function getCollectibleBoost(level: number): number {
  return 1 + (level - 1) * 0.04;
}

// ---- Persistence system ----

/**
 * ProgressSystem — manages meta progression across runs.
 *
 * Owns localStorage persistence for gold, upgrades, tutorial flag,
 * and aggregate stats. Delegates runtime gold tracking to GoldSystem.
 *
 * Contract:
 *   - load() / save() with versioned, corruption-resistant storage.
 *   - getUpgradeLevel(key) → number (1–25).
 *   - setUpgradeLevel(key, n) for direct writes (debug / migration).
 *   - spendGoldOnUpgrade(key, cost) — atomically deducts gold and increments the upgrade; returns false if insufficient gold or already maxed.
 *
 * Usage (integration layer):
 *   const goldSys = new GoldSystem(game);
 *   const progress = new ProgressSystem(goldSys);
 *   // After a run:
 *   goldSys.addGold(earnings);
 *   progress.incrementGamesPlayed();
 *   progress.save();
 *   // In the shop:
 *   const ok = progress.spendGoldOnUpgrade('stackSpeed', costForLevel(currentLevel + 1));
 */
export class ProgressSystem {
  private progress: PlayerProgress;
  private goldSystem: GoldSystem;

  constructor(goldSystem: GoldSystem) {
    this.goldSystem = goldSystem;
    this.progress = this.load();
    this.syncGoldToSystem();
  }

  // ---------- Persistence ----------

  /** Load saved progress from localStorage. Returns defaults on any failure. */
  load(): PlayerProgress {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const parsed: PlayerProgress = JSON.parse(raw);
        // Version gate — discard incompatible saved data
        if (parsed.version === VERSION && parsed.upgrades) {
          return {
            ...DEFAULT_PROGRESS,
            gold: parsed.gold ?? DEFAULT_PROGRESS.gold,
            upgrades: {
              ...DEFAULT_UPGRADES,
              ...parsed.upgrades,
            },
            tutorialCompleted:
              parsed.tutorialCompleted ?? DEFAULT_PROGRESS.tutorialCompleted,
            totalGamesPlayed:
              parsed.totalGamesPlayed ?? DEFAULT_PROGRESS.totalGamesPlayed,
            totalGoldEarned:
              parsed.totalGoldEarned ?? DEFAULT_PROGRESS.totalGoldEarned,
          };
        }
      }
    } catch {
      // Corrupted or unreadable — fall through to defaults
    }
    return { ...DEFAULT_PROGRESS, upgrades: { ...DEFAULT_UPGRADES } };
  }

  /**
   * Persist current progress to localStorage.
   * Syncs latest gold values from GoldSystem before writing.
   */
  save(): void {
    try {
      this.progress.gold = this.goldSystem.getGold();
      this.progress.totalGoldEarned = this.goldSystem.getTotalEarned();
      localStorage.setItem(LS_KEY, JSON.stringify(this.progress));
    } catch {
      // localStorage unavailable — silently ignore
    }
  }

  // ---------- Upgrade accessors ----------

  /** Get the current level (1–25) for a given upgrade. */
  getUpgradeLevel(upgrade: keyof UpgradeLevels): number {
    return this.progress.upgrades[upgrade];
  }

  /** Directly set an upgrade level (for debug / migration only). Clamped to 1–25. */
  setUpgradeLevel(upgrade: keyof UpgradeLevels, level: number): void {
    if (level < 1) level = 1;
    if (level > 25) level = 25;
    this.progress.upgrades[upgrade] = level;
    this.save();
  }

  /**
   * Spend gold to level up an upgrade.
   * Atomically checks gold sufficiency, deducts, and increments.
   *
   * @returns true if the upgrade was purchased, false otherwise.
   */
  spendGoldOnUpgrade(upgrade: keyof UpgradeLevels, cost: number): boolean {
    if (this.progress.upgrades[upgrade] >= 25) return false;
    const success = this.goldSystem.spendGold(cost);
    if (success) {
      this.progress.upgrades[upgrade]++;
      this.save();
    }
    return success;
  }

  // ---------- Meta flags ----------

  get tutorialCompleted(): boolean {
    return this.progress.tutorialCompleted;
  }

  set tutorialCompleted(value: boolean) {
    this.progress.tutorialCompleted = value;
    this.save();
  }

  /** Increment the total-games-played counter (call after each run). */
  incrementGamesPlayed(): void {
    this.progress.totalGamesPlayed++;
    this.save();
  }

  // ---------- Snapshot ----------

  /** Read-only snapshot of the full progress state. */
  getProgress(): Readonly<PlayerProgress> {
    return this.progress;
  }

  // ---------- Internal ----------

  /** Push loaded gold values into the GoldSystem for runtime use. */
  private syncGoldToSystem(): void {
    this.goldSystem.setState(this.progress.gold, this.progress.totalGoldEarned);
  }
}
