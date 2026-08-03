// ============================================================
// Tower Dash — Gate Rhythm State Machine
//
// 驱动"锯齿爬坡"难度曲线（GDD §5.1-5.2）。
// 不再纯随机生成门高，而是跟踪上一个门的高度，
// 在段边界插入喘息门，在段内执行拉升→平台节奏。
//
// 核心算法（优先级从高到低）：
//   1. 前 3 道门 → 显式高度（3/4/5），按索引匹配
//   2. 待处理的喘息门（跨段时未触发则延迟到下一道门）
//   3. 到达 highPressureAt → 高压门（一次性）
//   4. rewardGateEvery 触发 → 低奖励门
//   5. 普通门 → surgeStep 爬升 + 随机抖动 + 偶尔下探
// ============================================================

import { SEGMENT_RHYTHMS, getSegmentIndexForDistance } from './levelConfig';

/** Explicit heights for the first 3 gates (GDD §5.2: "我懂了" 教学感) */
const EXPLICIT_FIRST_GATES = [3, 4, 5];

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

  getNextHeight(distance: number): number {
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

    // ---- PRIORITY 1: Explicit first gates ----
    if (this.totalGatesGenerated < EXPLICIT_FIRST_GATES.length) {
      const h = EXPLICIT_FIRST_GATES[this.totalGatesGenerated];
      this.commitGate(h);
      // Don't clear breathGatePending — it stays pending for the next gate
      return h;
    }

    // ---- PRIORITY 2: Pending breath gate (may have been deferred by explicit gates) ----
    if (this.breathGatePending) {
      this.breathGatePending = false;
      const breathHeight = Math.max(
        seg.heightMin,
        this.prevSegmentPeak - seg.breathOffset,
      );
      this.commitGate(breathHeight);
      return breathHeight;
    }

    // ---- PRIORITY 3: High-pressure gate (one-shot) ----
    if (
      seg.highPressureAt > 0 &&
      !this.highPressurePlaced &&
      distance >= seg.highPressureAt
    ) {
      this.highPressurePlaced = true;
      const h = seg.highPressureHeight;
      this.commitGate(h);
      return h;
    }

    // ---- PRIORITY 4: Reward gate ----
    this.rewardGateCounter++;
    if (seg.rewardGateEvery > 0 && this.rewardGateCounter >= seg.rewardGateEvery) {
      this.rewardGateCounter = 0;
      const h = seg.rewardGateHeight;
      this.lastGateHeight = h;
      this.totalGatesGenerated++;
      this.gatesInSegment++;
      return h;
    }

    // ---- PRIORITY 5: Normal gate with surge climb ----
    const height = this.generateNormalGate(seg);
    this.commitGate(height);
    return height;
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
