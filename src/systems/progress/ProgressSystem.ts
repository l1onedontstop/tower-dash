import { GoldSystem } from '../gold/GoldSystem';
import type { CharacterId, CharacterDef } from './characters';
import { CHARACTER_DEFS } from './characters';
import type { SkinId, SkinDef } from './skins';
import { SKIN_DEFS } from './skins';
import type { MapId, MapDef } from './maps';
import { MAP_DEFS } from './maps';

// ---- Storage ----

const LS_KEY = 'tower_dash_progress';
const VERSION = 1;

// ---- Types (GDD 5.6) ----

export interface UpgradeLevels {
  stackSpeed: number; // 1–25
  startingTower: number; // 1–25
  slotWindow: number; // 1–25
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
  // ---- v3.4 meta-progression (GDD §6) ----
  selectedCharacter: string;
  unlockedCharacters: string[];
  selectedSkin: string;
  unlockedSkins: string[];
  selectedMap: string;
  unlockedMaps: string[];
  totalScore: number;
}

// ---- Defaults ----

const DEFAULT_UPGRADES: UpgradeLevels = {
  stackSpeed: 1,
  startingTower: 1,
  slotWindow: 1,
  maxTowerBonus: 1,
  collectibleBoost: 1,
};

/**
 * Migrate saved upgrade levels across key renames.
 * v3.8: 'perfectWindow' renamed to 'slotWindow' — the upgrade drives
 * getSlotWindow() (the pass window), never the constant perfect sub-window.
 */
function migrateUpgrades(saved: Record<string, number>): UpgradeLevels {
  const merged: Record<string, number> = { ...DEFAULT_UPGRADES, ...saved };
  if (saved.slotWindow === undefined && saved.perfectWindow !== undefined) {
    merged.slotWindow = saved.perfectWindow;
  }
  delete merged.perfectWindow;
  return merged as unknown as UpgradeLevels;
}

const DEFAULT_PROGRESS: PlayerProgress = {
  version: VERSION,
  gold: 0,
  upgrades: { ...DEFAULT_UPGRADES },
  tutorialCompleted: false,
  totalGamesPlayed: 0,
  totalGoldEarned: 0,
  // ---- v3.4 defaults (GDD §2/3/4 free tiers) ----
  selectedCharacter: 'towerDasher',
  unlockedCharacters: ['towerDasher'],
  selectedSkin: 'classic',
  unlockedSkins: ['classic'],
  selectedMap: 'sunrise',
  unlockedMaps: ['sunrise'],
  totalScore: 0,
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
            upgrades: migrateUpgrades(
              parsed.upgrades as unknown as Record<string, number>,
            ),
            tutorialCompleted:
              parsed.tutorialCompleted ?? DEFAULT_PROGRESS.tutorialCompleted,
            totalGamesPlayed:
              parsed.totalGamesPlayed ?? DEFAULT_PROGRESS.totalGamesPlayed,
            totalGoldEarned:
              parsed.totalGoldEarned ?? DEFAULT_PROGRESS.totalGoldEarned,
            // ---- v3.4 fields (backward-compat: default if missing in old saves) ----
            selectedCharacter:
              parsed.selectedCharacter ?? DEFAULT_PROGRESS.selectedCharacter,
            unlockedCharacters:
              parsed.unlockedCharacters ?? DEFAULT_PROGRESS.unlockedCharacters,
            selectedSkin:
              parsed.selectedSkin ?? DEFAULT_PROGRESS.selectedSkin,
            unlockedSkins:
              parsed.unlockedSkins ?? DEFAULT_PROGRESS.unlockedSkins,
            selectedMap:
              parsed.selectedMap ?? DEFAULT_PROGRESS.selectedMap,
            unlockedMaps:
              parsed.unlockedMaps ?? DEFAULT_PROGRESS.unlockedMaps,
            totalScore:
              parsed.totalScore ?? DEFAULT_PROGRESS.totalScore,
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

  // ---------- v3.4 Characters (GDD §2) ----------

  /**
   * Attempt to unlock a character by spending gold.
   *
   * @returns true if the unlock succeeded, false if already owned or
   *          insufficient gold.
   */
  unlockCharacter(id: CharacterId): boolean {
    if (this.isUnlocked(id, this.progress.unlockedCharacters)) return false;
    const def = CHARACTER_DEFS[id];
    if (!def || def.cost === 0) {
      // Free characters are always unlocked — no gold deduction.
      this.progress.unlockedCharacters.push(id);
      this.save();
      return true;
    }
    const success = this.goldSystem.spendGold(def.cost);
    if (success) {
      this.progress.unlockedCharacters.push(id);
      this.save();
    }
    return success;
  }

  /** Set the active character. Must already be unlocked. */
  selectCharacter(id: CharacterId): void {
    if (!this.isUnlocked(id, this.progress.unlockedCharacters)) return;
    this.progress.selectedCharacter = id;
    this.save();
  }

  /** Return the full definition of the currently selected character. */
  getSelectedCharacter(): CharacterDef {
    const id = this.progress.selectedCharacter as CharacterId;
    return CHARACTER_DEFS[id] ?? CHARACTER_DEFS.towerDasher;
  }

  // ---------- v3.4 Skins (GDD §3) ----------

  /**
   * Attempt to unlock a skin by spending gold.
   *
   * @returns true if the unlock succeeded.
   */
  unlockSkin(id: SkinId): boolean {
    if (this.isUnlocked(id, this.progress.unlockedSkins)) return false;
    const def = SKIN_DEFS[id];
    if (!def || def.cost === 0) {
      this.progress.unlockedSkins.push(id);
      this.save();
      return true;
    }
    const success = this.goldSystem.spendGold(def.cost);
    if (success) {
      this.progress.unlockedSkins.push(id);
      this.save();
    }
    return success;
  }

  /** Set the active skin. Must already be unlocked. */
  selectSkin(id: SkinId): void {
    if (!this.isUnlocked(id, this.progress.unlockedSkins)) return;
    this.progress.selectedSkin = id;
    this.save();
  }

  /** Return the full definition of the currently selected skin. */
  getSelectedSkin(): SkinDef {
    const id = this.progress.selectedSkin as SkinId;
    return SKIN_DEFS[id] ?? SKIN_DEFS.classic;
  }

  // ---------- v3.4 Maps (GDD §4) ----------

  /**
   * Attempt to unlock a map.
   *
   * Maps have dual unlock conditions: pay gold OR reach a cumulative score
   * threshold. This method checks both automatically.
   *
   * @returns true if the unlock succeeded.
   */
  unlockMap(id: MapId): boolean {
    if (this.isUnlocked(id, this.progress.unlockedMaps)) return false;
    const def = MAP_DEFS[id];
    if (!def) return false;

    // Free maps unlock immediately.
    if (def.unlock.gold === 0 && def.unlock.score === 0) {
      this.progress.unlockedMaps.push(id);
      this.save();
      return true;
    }

    // Dual condition: score threshold OR gold payment.
    if (this.progress.totalScore >= def.unlock.score) {
      this.progress.unlockedMaps.push(id);
      this.save();
      return true;
    }

    const success = this.goldSystem.spendGold(def.unlock.gold);
    if (success) {
      this.progress.unlockedMaps.push(id);
      this.save();
    }
    return success;
  }

  /** Set the active map. Must already be unlocked. */
  selectMap(id: MapId): void {
    if (!this.isUnlocked(id, this.progress.unlockedMaps)) return;
    this.progress.selectedMap = id;
    this.save();
  }

  /** Return the full definition of the currently selected map. */
  getSelectedMap(): MapDef {
    const id = this.progress.selectedMap as MapId;
    return MAP_DEFS[id] ?? MAP_DEFS.sunrise;
  }

  // ---------- v3.4 Score accumulator (GDD §4 map unlock) ----------

  /** Add cumulative score (call after each run with the run total). */
  addTotalScore(n: number): void {
    if (n <= 0) return;
    this.progress.totalScore += n;
    this.save();
  }

  /** Return the lifetime cumulative score. */
  getTotalScore(): number {
    return this.progress.totalScore;
  }

  // ---------- Utility ----------

  /** Check whether an id is present in an unlock list. */
  isUnlocked(id: string, list: readonly string[]): boolean {
    return list.includes(id);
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
