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
const PX_PER_LAYER = 10; // 1 layer = 10px → up to 31 layers visible
const MAX_VISIBLE = 40;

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
      .text(BAR_X, BAR_Y - 26, '', {
        fontFamily: "'Segoe UI', Arial, sans-serif",
        fontSize: '12px',
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setDepth(10)
      .setOrigin(0, 0.5);
    this.gateText = scene.add
      .text(BAR_X, BAR_Y - 14, '', {
        fontFamily: "'Segoe UI', Arial, sans-serif",
        fontSize: '10px',
        color: '#ffdd88',
      })
      .setDepth(10)
      .setOrigin(0, 0.5);
  }

  static attach(scene: Phaser.Scene): SlotIndicator {
    return new SlotIndicator(scene);
  }

  /** Redraw the bar every frame with the current gate + tower state. */
  update(nextGateHeight: number, slotWindow: number, tower: number): void {
    if (this.isHidden) return;
    const g = this.gfx.clear();
    const base = BAR_X;

    const emptyW = Math.min(clampLayers(nextGateHeight) * PX_PER_LAYER, BAR_W);
    const safeW = Math.min(Math.max(slotWindow, 0) * PX_PER_LAYER, BAR_W - emptyW);
    const dangerW = Math.max(BAR_W - emptyW - safeW, 0);

    if (emptyW > 0) g.fillStyle(COLOR_EMPTY, 0.25).fillRect(base, BAR_Y, emptyW, BAR_H);
    if (safeW > 0) g.fillStyle(COLOR_SAFE, 0.9).fillRect(base + emptyW, BAR_Y, safeW, BAR_H);
    if (dangerW > 0) g.fillStyle(COLOR_DANGER, 0.5).fillRect(base + emptyW + safeW, BAR_Y, dangerW, BAR_H);
    g.lineStyle(1, 0xffffff, 0.6).strokeRect(base, BAR_Y, BAR_W, BAR_H);

    // Tower position marker
    const m = this.marker.clear();
    const tx = base + Math.min(Math.max(tower, 0), MAX_VISIBLE) * PX_PER_LAYER;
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

function clampLayers(n: number): number {
  return Math.max(0, Math.min(n, MAX_VISIBLE));
}
