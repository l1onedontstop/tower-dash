// ============================================================
// Tower Dash — Gate generation & passage logic
// ============================================================
import { GateData } from '../types';
import { MIN_GATE_SPACING } from './constants';
import { getSegmentForDistance } from './levelConfig';

function randBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export class GateManager {
  gates: GateData[] = [];

  /** Reset for new game */
  reset(): void {
    this.gates = [];
  }

  /**
   * Get gate spacing for a given distance.
   * Uses the single source of truth: levelConfig.ts SEGMENT_RHYTHMS.
   * This ensures design config and gameplay use the same spacing values.
   */
  static getSpacingForDistance(distance: number): number {
    const seg = getSegmentForDistance(distance);
    const spacing = randBetween(seg.spacingMin, seg.spacingMax);
    return Math.max(spacing, MIN_GATE_SPACING);
  }

  /** Remove gates that have scrolled off screen (left) */
  cleanup(leftBoundary: number): void {
    this.gates = this.gates.filter((g) => g.worldX > leftBoundary || !g.passed);
  }
}
