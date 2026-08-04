// ============================================================
// SlotIndicator.ts — visual slot-window bar for Tower Dash (v3.2).
//
// Shows the next gate's safe window so the player can *see* when to
// stop stacking: white = too short, green = safe window [gate, gate+window],
// red = danger (over-stacking will smash into the top of the gate).
//
// Usage from GameScene:
//   const slot = SlotIndicator.attach(this);   // in create()
//   slot.update(nextGateHeight, slotWindow, player.towerHeight); // each frame
//   slot.hide() / slot.show() / slot.destroy();
// ============================================================
import Phaser from 'phaser';
import { GAME_WIDTH } from '../types';

const BAR_X = 40;
const BAR_Y = 104;
const BAR_W = GAME_WIDTH - 80; // 310
const BAR_H = 8;
// v3.8: PX_PER_LAYER is now computed per-frame (see update) so the scale adapts
// to the gate — the safe window keeps a readable width even on tall gates.
const PX_PER_LAYER_MIN = 2;
const PX_PER_LAYER_MAX = 10;
/** Layers of over-stack headroom drawn after the safe zone. */
const DANGER_ROOM = 6;
/** Layers shown below the gate (anchors the zoom around the gate). */
const BACKSPAN = 4;

const COLOR_EMPTY = 0xffffff;
const COLOR_SAFE = 0x2ecc71;
const COLOR_DANGER = 0xe74c3c;
const COLOR_MARKER = 0xfff04d;

export class SlotIndicator {
  private gfx: Phaser.GameObjects.Graphics;
  private marker: Phaser.GameObjects.Graphics;
  private towerText: Phaser.GameObjects.Text;
  private gateText: Phaser.GameObjects.Text;
  private isHidden = false;

  private constructor(scene: Phaser.Scene) {
    this.gfx = scene.add.graphics().setDepth(9);
    this.marker = scene.add.graphics().setDepth(10);
    this.towerText = scene.add
      .text(BAR_X, BAR_Y - 28, '', {
        fontFamily: "'Segoe UI', Arial, sans-serif",
        fontSize: '13px',
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setDepth(10)
      .setOrigin(0, 0.5);
    this.gateText = scene.add
      .text(BAR_X, BAR_Y - 15, '', {
        fontFamily: "'Segoe UI', Arial, sans-serif",
        fontSize: '12px',
        color: '#ffdd88',
      })
      .setDepth(10)
      .setOrigin(0, 0.5);
  }

  static attach(scene: Phaser.Scene): SlotIndicator {
    return new SlotIndicator(scene);
  }

  /**
   * Redraw the bar every frame with the current gate + tower state.
   *
   * v3.8: dynamic scale. The bar zooms to the gate's neighborhood
   * [gate − BACKSPAN, gate + window + DANGER_ROOM] instead of always spanning
   * from 0 layers, so a tall gate can't squeeze the safe window into a thin
   * sliver at the bar's edge. The below-gate segment still reads as
   * "not stacked enough" (white), then green = safe window, red = over-stack.
   */
  update(nextGateHeight: number, slotWindow: number, tower: number): void {
    if (this.isHidden) return;
    const g = this.gfx.clear();
    const base = BAR_X;

    const windowW = Math.max(slotWindow, 0);
    const lo = Math.max(0, nextGateHeight - BACKSPAN);
    const span = Math.max(nextGateHeight + windowW + DANGER_ROOM - lo, 8);
    const pxPerLayer = clamp(Math.floor(BAR_W / span), PX_PER_LAYER_MIN, PX_PER_LAYER_MAX);

    // "Not stacked enough" — from the anchored floor up to the gate.
    const emptyW = Math.min(Math.max(0, nextGateHeight - lo) * pxPerLayer, BAR_W);
    // Safe window — the strip the player must release inside.
    const safeW = Math.min(windowW * pxPerLayer, BAR_W - emptyW);
    // Over-stack danger — fills the rest of the bar.
    const dangerW = Math.max(BAR_W - emptyW - safeW, 0);

    if (emptyW > 0) g.fillStyle(COLOR_EMPTY, 0.25).fillRect(base, BAR_Y, emptyW, BAR_H);
    if (safeW > 0) g.fillStyle(COLOR_SAFE, 0.9).fillRect(base + emptyW, BAR_Y, safeW, BAR_H);
    if (dangerW > 0) g.fillStyle(COLOR_DANGER, 0.5).fillRect(base + emptyW + safeW, BAR_Y, dangerW, BAR_H);
    g.lineStyle(1, 0xffffff, 0.6).strokeRect(base, BAR_Y, BAR_W, BAR_H);

    // Tower position marker — positioned relative to the anchored floor.
    const m = this.marker.clear();
    const tx = base + clamp(tower - lo, 0, span) * pxPerLayer;
    m.fillStyle(COLOR_MARKER, 1)
      .fillTriangle(tx - 5, BAR_Y + BAR_H + 4, tx + 5, BAR_Y + BAR_H + 4, tx, BAR_Y + BAR_H + 9)
      .fillRect(tx - 1, BAR_Y - 2, 2, BAR_H + 4);

    this.towerText.setText(`塔 ${Math.floor(tower)} 层`);
    this.gateText.setText(`门 ${nextGateHeight} ｜ 安全窗 +${Math.floor(slotWindow)}`);
  }

  hide(): void {
    this.isHidden = true;
    this.gfx.clear();
    this.marker.clear();
    this.towerText.setVisible(false);
    this.gateText.setVisible(false);
  }

  show(): void {
    this.isHidden = false;
    this.towerText.setVisible(true);
    this.gateText.setVisible(true);
  }

  destroy(): void {
    this.gfx.destroy();
    this.marker.destroy();
    this.towerText.destroy();
    this.gateText.destroy();
  }
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(n, hi));
}
