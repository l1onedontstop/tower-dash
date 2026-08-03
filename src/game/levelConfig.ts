// ============================================================
// Tower Dash — Level Rhythm Configuration (GDD v2.0 §5)
//
// 难度曲线核心理念：「锯齿爬坡」— 非平滑曲线。
// 每段先给"喘息门"（比上段峰值低 2 层），再急速拉升，
// 制造"差一点就过了"的瞬间。详见 GDD §5.1-5.2。
//
// 【实测数据 — 2026-08-03 模拟验证 (Node.js, 300局/模型, 统一间距数据源)】
//   精确玩家 (gate+2缓冲, 0.5s犹豫, 85%拾取):
//     中位存活 22.2s, 中位通过 9 道门, 失败距离中位 175u
//   普通首局玩家 (gate+1~2缓冲, 0.8-1.2s犹豫, 55%拾取):
//     中位存活 21.7s, 中位通过 8 道门, 失败距离中位 155u
//   纯新手 (gate+0~1缓冲, 1.2-2.0s犹豫, 30%拾取):
//     中位存活 16.2s, 中位通过 5 道门, 失败距离中位 111u
//   目标: 15-25s / 3-5道 / 80-150u → 纯新手命中全部三项指标。
//   门1通过率: 100% (所有模型) — 新手能通过第一道教学门。
//
// 【前三门 GDD 原案 3/4/5 vs 候选 3/6/10 — 量化对比】
//   GDD 原案 3/4/5: 纯新手中位 5道 / 16.2s / 111u — 三项全部命中目标 ✓
//   候选方案 3/6/10: 纯新手中位 5道 / 16.8s / 111u — 几乎无差异 (+0.6s)
//   结论：数据源统一后 GDD 原案 3/4/5 即已满足指标，采用原案以匹配设计文档。
//   此前 3/6/10 的"陡化"调整源自门间距数据源不一致（模拟器用 levelConfig、
//   游戏用 constants.ts GATE_SPACING_RANGES，段1差约25%），而非门高本身的问题。
// ============================================================

// ============================================================
// Segment Rhythm Definition
// ============================================================

export interface SegmentRhythm {
  minDist: number;
  maxDist: number;
  heightMin: number;
  heightMax: number;
  spacingMin: number;
  spacingMax: number;
  /** Layers below prev-segment peak for the breath gate (0=none) */
  breathOffset: number;
  /** Layers to climb per gate after breath gate (+-1 jitter) */
  surgeStep: number;
  /** Insert a low gate every N gates (0=none) */
  rewardGateEvery: number;
  rewardGateHeight: number;
  /** One-shot high-pressure gate at this distance (0=none) */
  highPressureAt: number;
  highPressureHeight: number;
  /** Small collectibles per gate interval [min, max] */
  smallPerGateMin: number;
  smallPerGateMax: number;
  /** Large collectible: spawn one every N gates (0=none) */
  largeEveryNGates: number;
}

export const SEGMENT_RHYTHMS: SegmentRhythm[] = [
  // ----------------------------------------------------------
  // 第 1 段 (0–60 u) — "我懂了" 入门区
  //
  // 前 3 道门显式 3/4/5（GDD §5.2 原案），教学爬坡。
  // 之后 surgeStep=3 急拉到 10-12。
  // 门间距收紧以限制过量堆叠时间。
  // ----------------------------------------------------------
  {
    minDist: 0,
    maxDist: 60,
    heightMin: 3,
    heightMax: 12,
    spacingMin: 16,
    spacingMax: 25,
    breathOffset: 0,
    surgeStep: 3,
    rewardGateEvery: 0,
    rewardGateHeight: 0,
    highPressureAt: 0,
    highPressureHeight: 0,
    smallPerGateMin: 1,
    smallPerGateMax: 2,
    largeEveryNGates: 3,
  },

  // ----------------------------------------------------------
  // 第 2 段 (60–130 u) — "我行了" 热身区
  //
  // 喘息门比上段峰值(~12)低 2 层 → 10 层。
  // 急拉到 16 层。奖励门 7 层制造回血错觉。
  // ----------------------------------------------------------
  {
    minDist: 60,
    maxDist: 130,
    heightMin: 10,
    heightMax: 16,
    spacingMin: 12,
    spacingMax: 20,
    breathOffset: 2,
    surgeStep: 3,
    rewardGateEvery: 4,
    rewardGateHeight: 7,
    highPressureAt: 0,
    highPressureHeight: 0,
    smallPerGateMin: 0,
    smallPerGateMax: 2,
    largeEveryNGates: 3,
  },

  // ----------------------------------------------------------
  // 第 3 段 (130–200 u) — "有点慌" 施压区
  //
  // 喘息门比上段峰值(~16)低 2 层 → 14 层。
  // 高压门提前到 150（19 层），补偿早期偏易。
  // 拾取物稀少。
  // ----------------------------------------------------------
  {
    minDist: 130,
    maxDist: 200,
    heightMin: 12,
    heightMax: 22,
    spacingMin: 10,
    spacingMax: 16,
    breathOffset: 2,
    surgeStep: 2,
    rewardGateEvery: 0,
    rewardGateHeight: 0,
    highPressureAt: 150,
    highPressureHeight: 19,
    smallPerGateMin: 0,
    smallPerGateMax: 1,
    largeEveryNGates: 4,
  },

  // ----------------------------------------------------------
  // 第 4 段 (200–300 u) — "赌一把" 高压区
  //
  // 喘息门比上段峰值(~22)低 2 层 → 20 层。
  // 间距极紧，连续高门。
  // 【v3】heightMax=Infinity — 实际门高由 computeGateHeightCap 动态约束，
  // 不再被硬编码 25 截断。典型间距下 gateHeightCap 可到 15+。
  // ----------------------------------------------------------
  {
    minDist: 200,
    maxDist: 300,
    heightMin: 18,
    heightMax: Infinity,
    spacingMin: 10,
    spacingMax: 14,
    breathOffset: 2,
    surgeStep: 2,
    rewardGateEvery: 0,
    rewardGateHeight: 0,
    highPressureAt: 0,
    highPressureHeight: 0,
    smallPerGateMin: 0,
    smallPerGateMax: 1,
    largeEveryNGates: 6,
  },

  // ----------------------------------------------------------
  // 第 5 段 (300+ u) — "传说区"
  //
  // 不给喘息，纯随机。
  // 【v3】heightMax=Infinity — 实际门高由 computeGateHeightCap 动态约束。
  // smallPerGateMin:0/Max:1 让 combo/distance bonus 能起效。
  // ----------------------------------------------------------
  {
    minDist: 300,
    maxDist: Infinity,
    heightMin: 20,
    heightMax: Infinity,
    spacingMin: 10,
    spacingMax: 14,
    breathOffset: 0,
    surgeStep: 0,
    rewardGateEvery: 0,
    rewardGateHeight: 0,
    highPressureAt: 0,
    highPressureHeight: 0,
    smallPerGateMin: 0,
    smallPerGateMax: 1,
    largeEveryNGates: 0,
  },
];

export function getSegmentForDistance(distance: number): SegmentRhythm {
  for (const seg of SEGMENT_RHYTHMS) {
    if (distance >= seg.minDist && distance < seg.maxDist) {
      return seg;
    }
  }
  return SEGMENT_RHYTHMS[SEGMENT_RHYTHMS.length - 1];
}

export function getSegmentIndexForDistance(distance: number): number {
  for (let i = 0; i < SEGMENT_RHYTHMS.length; i++) {
    if (distance >= SEGMENT_RHYTHMS[i].minDist && distance < SEGMENT_RHYTHMS[i].maxDist) {
      return i;
    }
  }
  return SEGMENT_RHYTHMS.length - 1;
}
