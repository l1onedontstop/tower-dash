// ============================================================
// Tower Dash — Gate Rhythm State Machine
//
// 驱动"锯齿爬坡"难度曲线（GDD §5.1-5.2）。
// 不再纯随机生成门高，而是跟踪上一个门的高度，
// 在段边界插入喘息门，在段内执行拉升→平台节奏。
//
// 【v3 Part B — GDD §4.5】新增动态门高上限约束。
// 核心保证：只要玩家操作完美，理论上能永远玩下去。
//
// 核心算法（优先级从高到低）：
//   1. 前 3 道门 → 显式高度（3/4/5），按索引匹配
//   2. 待处理的喘息门（跨段时未触发则延迟到下一道门）
//   3. 到达 highPressureAt → 高压门（一次性）
//   4. rewardGateEvery 触发 → 低奖励门
//   5. 普通门 → surgeStep 爬升 + 随机抖动 + 偶尔下探
//   6. 【v3】约束检查 → clampGateHeight 保底可过性
// ============================================================

import { SEGMENT_RHYTHMS, getSegmentIndexForDistance } from './levelConfig';
import {
  computeGateHeightCap,
  MIN_GATE_HEIGHT,
  BREATHER_HEIGHT_THRESHOLD,
  BREATHER_SPACING_THRESHOLD,
  BREATHER_GATE_DECAY,
} from './constants';

/** Explicit heights for the first 3 gates (GDD §5.2: "我懂了" 教学感) */
const EXPLICIT_FIRST_GATES = [3, 4, 5];

/**
 * Gate height constraint parameters (v3 Part B — GDD §4.5).
 * Pass these to getNextHeight() to enable dynamic clamping.
 */
export interface GateHeightConstraints {
  /** Gate spacing in game units (from GateManager.getSpacingForDistance). */
  spacing: number;
  /** Current max tower cap: getMaxTower(distance, upgradeLevel). */
  maxTower: number;
  /** Current slot window: getSlotWindow(upgradeLevel). */
  slotWindow: number;
  /** Current stack rate: getStackRate(upgradeLevel). */
  stackRate: number;
  /** Remaining tower after the previous gate was passed (0 if first gate or unknown). */
  rPrev: number;
}

export class GateRhythm {
  private totalGatesGenerated = 0;
  private currentSegmentIdx = -1;
  private gatesInSegment = 0;
  private lastGateHeight = 0;
  private prevSegmentPeak = 0;
  private highPressurePlaced = false;
  private rewardGateCounter = 0;
  private currentSegmentPeak = 0;
  /** Breath gate pending: set when entering a new segment but deferred by explicit gates */
  private breathGatePending = false;

  reset(): void {
    this.totalGatesGenerated = 0;
    this.currentSegmentIdx = -1;
    this.gatesInSegment = 0;
    this.lastGateHeight = 0;
    this.prevSegmentPeak = 0;
    this.highPressurePlaced = false;
    this.rewardGateCounter = 0;
    this.currentSegmentPeak = 0;
    this.breathGatePending = false;
  }

  /**
   * Generate the next gate height.
   *
   * When `constraints` are provided (v3), the generated height is clamped
   * to guarantee that a perfectly-playing human can always pass the gate
   * (GDD §4.5 fair-failure principle).
   *
   * @param distance     Current game distance in units.
   * @param constraints  Optional v3 gate-height constraints.
   *                     Omit for v2-compatible (unconstrained) behavior.
   */
  getNextHeight(distance: number, constraints?: GateHeightConstraints): number {
    const segIdx = getSegmentIndexForDistance(distance);
    const seg = SEGMENT_RHYTHMS[segIdx];

    // Detect segment transition
    const segmentChanged = segIdx !== this.currentSegmentIdx;
    if (segmentChanged) {
      if (this.currentSegmentIdx >= 0) {
        this.prevSegmentPeak = this.currentSegmentPeak;
      }
      this.currentSegmentIdx = segIdx;
      this.gatesInSegment = 0;
      this.currentSegmentPeak = 0;
      this.rewardGateCounter = 0;
      // Mark breath gate as pending (may be deferred by explicit/reward/high-pressure gates)
      this.breathGatePending = seg.breathOffset > 0 && this.prevSegmentPeak > 0;
    }

    let rawHeight: number;

    // ---- PRIORITY 1: Explicit first gates ----
    if (this.totalGatesGenerated < EXPLICIT_FIRST_GATES.length) {
      rawHeight = EXPLICIT_FIRST_GATES[this.totalGatesGenerated];
      rawHeight = this.applyConstraint(rawHeight, constraints);
      this.commitGate(rawHeight);
      return rawHeight;
    }

    // ---- PRIORITY 2: Pending breath gate (may have been deferred by explicit gates) ----
    if (this.breathGatePending) {
      this.breathGatePending = false;
      const breathHeight = Math.max(
        seg.heightMin,
        this.prevSegmentPeak - seg.breathOffset,
      );
      rawHeight = this.applyConstraint(breathHeight, constraints);
      this.commitGate(rawHeight);
      return rawHeight;
    }

    // ---- PRIORITY 3: High-pressure gate (one-shot) ----
    if (
      seg.highPressureAt > 0 &&
      !this.highPressurePlaced &&
      distance >= seg.highPressureAt
    ) {
      this.highPressurePlaced = true;
      rawHeight = this.applyConstraint(seg.highPressureHeight, constraints);
      this.commitGate(rawHeight);
      return rawHeight;
    }

    // ---- PRIORITY 4: Reward gate ----
    this.rewardGateCounter++;
    if (seg.rewardGateEvery > 0 && this.rewardGateCounter >= seg.rewardGateEvery) {
      this.rewardGateCounter = 0;
      rawHeight = this.applyConstraint(seg.rewardGateHeight, constraints);
      this.lastGateHeight = rawHeight;
      this.totalGatesGenerated++;
      this.gatesInSegment++;
      return rawHeight;
    }

    // ---- PRIORITY 5: Normal gate with surge climb ----
    rawHeight = this.generateNormalGate(seg);
    rawHeight = this.applyConstraint(rawHeight, constraints);
    this.commitGate(rawHeight);
    return rawHeight;
  }

  // ---- v3: Clamp height to guarantee fair-failure ----

  /**
   * Apply the dynamic gate-height cap (GDD §4.5 + v3.2 §3.2-3.3).
   *
   * Constraints applied (in order):
   *   1. computeGateHeightCap — hard cap + slide reachability (v3.2 §3.3)
   *   2. Breather gate rule — consecutive high gates with tight spacing (v3.2 §3.2)
   *
   * Returns the raw height unchanged when constraints are absent (v2 backward-compatible).
   */
  private applyConstraint(rawHeight: number, constraints?: GateHeightConstraints): number {
    if (!constraints) return rawHeight;

    // ---- Constraint 1: Slot-aware cap (hard + slide reachability) ----
    const cap = computeGateHeightCap(
      constraints.maxTower,
      constraints.slotWindow,
      constraints.stackRate,
      constraints.spacing,
      constraints.rPrev,
    );

    let clamped = Math.min(rawHeight, cap);

    // ---- Constraint 2: Breather gate rule (GDD v3.2 §3.2) ----
    // If the previous gate was very tall AND the spacing to this gate is tight,
    // force this gate lower to give the player breathing room.
    if (
      this.lastGateHeight >= BREATHER_HEIGHT_THRESHOLD &&
      constraints.spacing <= BREATHER_SPACING_THRESHOLD
    ) {
      // Cap = min(prevGateHeight - 3, 15)
      const breatherCap = Math.min(
        this.lastGateHeight - BREATHER_GATE_DECAY,
        15,
      );
      clamped = Math.min(clamped, breatherCap);
    }

    return Math.max(MIN_GATE_HEIGHT, Math.floor(clamped));
  }

  private commitGate(height: number): void {
    this.lastGateHeight = height;
    this.currentSegmentPeak = Math.max(this.currentSegmentPeak, height);
    this.totalGatesGenerated++;
    this.gatesInSegment++;
  }

  private generateNormalGate(seg: typeof SEGMENT_RHYTHMS[number]): number {
    if (seg.surgeStep === 0) {
      return seg.heightMin + Math.floor(Math.random() * (seg.heightMax - seg.heightMin + 1));
    }

    let target = this.lastGateHeight + seg.surgeStep;
    target += Math.floor(Math.random() * 3) - 1; // -1, 0, or +1 jitter
    target = Math.max(seg.heightMin, Math.min(seg.heightMax, target));

    // Occasional intra-segment dip (12% chance, after at least 2 normal gates)
    if (this.gatesInSegment > 2 && Math.random() < 0.12) {
      const dipTarget = seg.heightMin + Math.floor(Math.random() * 3);
      if (dipTarget < target - 2) {
        return dipTarget;
      }
    }

    return target;
  }

  get currentSegment(): number {
    return this.currentSegmentIdx;
  }

  get gatesGenerated(): number {
    return this.totalGatesGenerated;
  }
}
