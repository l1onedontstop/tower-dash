// ============================================================
// Upgrade metadata & cost curve (GDD v3 5.3 / 5.4)
// ============================================================

/** Maximum level for every upgrade. */
export const MAX_UPGRADE_LEVEL = 25;

/** Per-upgrade metadata for shop UI rendering. */
export interface UpgradeMeta {
  id: string;
  name: string;
  description: string;
  /** Human-readable per-level increment label (e.g. "+0.25 层/s"). */
  incrementLabel: string;
}

/**
 * The five upgrades the player can level up.
 * Keys match `UpgradeLevels` in ProgressSystem.
 */
export const UPGRADES: Record<string, UpgradeMeta> = {
  stackSpeed: {
    id: 'stackSpeed',
    name: '堆叠速度',
    description: '塔增长速度加快',
    incrementLabel: '+0.25 层/s',
  },
  startingTower: {
    id: 'startingTower',
    name: '初始塔层',
    description: '开局自带塔层数',
    incrementLabel: '+0.5 层',
  },
  perfectWindow: {
    id: 'perfectWindow',
    name: '完美窗口',
    description: '完美通过的容错范围',
    incrementLabel: '+0.2 层',
  },
  maxTowerBonus: {
    id: 'maxTowerBonus',
    name: '塔高上限加成',
    description: '距离触发的塔高上限额外增加',
    incrementLabel: '+0.5 层',
  },
  collectibleBoost: {
    id: 'collectibleBoost',
    name: '收集物效果',
    description: '收集物提供的塔层加成比例',
    incrementLabel: '+4%',
  },
} as const;

/**
 * Gold cost to reach level (i.e. cost from level-1 → level).
 *
 * GDD 5.4 formula: costForLevel(level) = baseCost × factor^(level - 1)
 *
 * Examples (default params):
 *   costForLevel(1)  = 50
 *   costForLevel(2)  = 70
 *   costForLevel(5)  = 192
 *
 * @param level  Target level (1-based). Must be ≥ 1.
 * @param baseCost  Cost for level 1. Default 50.
 * @param factor  Exponential growth factor. Default 1.4.
 */
export function costForLevel(
  level: number,
  baseCost = 50,
  factor = 1.4,
): number {
  if (level < 1) return 0;
  return Math.round(baseCost * Math.pow(factor, level - 1));
}
