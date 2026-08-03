// ============================================================
// GameOverPanel.ts — Score breakdown + gold + action buttons
// (GDD v3 §3.3 "得分构成拆解")
//
// Displays 7-line score breakdown (non-zero items only),
// gold earnings, and [Upgrade Shop] button after game over.
//
// Usage:
//   const panel = new GameOverPanel(scene);
//   panel.show({ score, highScore, gatesPassed, breakdown, goldEarned });
//   panel.onRetry(() => { ... });
//   panel.onShop(() => { ... });
// ============================================================

import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../types';

// ── Layout ──────────────────────────────────────────────────

const PANEL_W = 300;
const PANEL_PAD = 16;
const LINE_H = 22;

export interface ScoreBreakdown {
  gates: number;          // gates passed
  gateScore: number;      // gates * 10
  perfects: number;       // perfect gates
  perfectScore: number;   // perfects * 25
  comboBonus: number;     // total combo bonus
  smallCollect: number;   // small collectibles
  smallScore: number;
  largeCollect: number;   // large collectibles
  largeScore: number;
  distance: number;       // distance units
  distanceScore: number;
  remainingTower: number; // remaining tower layers
  remainingScore: number;
}

export class GameOverPanel {
  private scene: Phaser.Scene;
  private overlay: Phaser.GameObjects.Rectangle;
  private panel: Phaser.GameObjects.Graphics;
  private titleText: Phaser.GameObjects.Text;
  private scoreText: Phaser.GameObjects.Text;
  private highScoreText: Phaser.GameObjects.Text;
  private detailTexts: Phaser.GameObjects.Text[] = [];
  private goldText: Phaser.GameObjects.Text;
  private retryBtn: Phaser.GameObjects.Text;
  private shopBtn: Phaser.GameObjects.Text;
  private gatesText: Phaser.GameObjects.Text;

  private onRetryCb: (() => void) | null = null;
  private onShopCb: (() => void) | null = null;

  // Animated score counter
  private animTargetScore: number = 0;
  private animCurrentScore: number = 0;
  private animTimer: Phaser.Time.TimerEvent | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    // Dark overlay (intercepts clicks to prevent game restart)
    this.overlay = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.75)
      .setDepth(20)
      .setVisible(false)
      .setInteractive();

    // Decorative panel background
    this.panel = scene.add.graphics().setDepth(21).setVisible(false);

    // Title
    this.titleText = scene.add
      .text(GAME_WIDTH / 2, 0, 'GAME OVER', {
        fontSize: '36px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#e74c3c',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false);

    // Final score (big)
    this.scoreText = scene.add
      .text(GAME_WIDTH / 2, 0, '', {
        fontSize: '42px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffffff',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false);

    // High score
    this.highScoreText = scene.add
      .text(GAME_WIDTH / 2, 0, '', {
        fontSize: '16px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffd700',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false);

    // Gates passed
    this.gatesText = scene.add
      .text(GAME_WIDTH / 2, 0, '', {
        fontSize: '13px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#aaaaaa',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false);

    // Gold earnings
    this.goldText = scene.add
      .text(GAME_WIDTH / 2, 0, '', {
        fontSize: '22px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffd700',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false);

    // Retry button
    this.retryBtn = scene.add
      .text(0, 0, '[再来一次]', {
        fontSize: '20px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#2ecc71',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (this.onRetryCb) this.onRetryCb();
      })
      .on('pointerover', () => this.retryBtn.setColor('#55ff88'))
      .on('pointerout', () => this.retryBtn.setColor('#2ecc71'));

    // Shop button
    this.shopBtn = scene.add
      .text(0, 0, '[升级商店]', {
        fontSize: '20px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffd700',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (this.onShopCb) this.onShopCb();
      })
      .on('pointerover', () => this.shopBtn.setColor('#ffec8b'))
      .on('pointerout', () => this.shopBtn.setColor('#ffd700'));
  }

  // ================================================================
  // Show panel
  // ================================================================

  show(opts: {
    score: number;
    highScore: number;
    gatesPassed: number;
    breakdown: ScoreBreakdown;
    goldEarned: number;
  }): void {
    const { score, highScore, gatesPassed, breakdown, goldEarned } = opts;

    // Compute panel height based on number of detail lines
    const detailEntries = this.buildDetailEntries(breakdown);
    const totalLines = detailEntries.length;
    const panelH = 80 + 24 + totalLines * LINE_H + 40 + 30 + 40; // title + score + details + gold + buttons
    const panelY = GAME_HEIGHT / 2 - panelH / 2;
    const panelX = GAME_WIDTH / 2 - PANEL_W / 2;

    // Draw panel bg
    this.panel.clear();
    this.panel.fillStyle(0x2c3e50, 0.97);
    this.panel.fillRoundedRect(panelX, panelY, PANEL_W, panelH, 16);
    this.panel.lineStyle(2, 0xffd700, 0.3);
    this.panel.strokeRoundedRect(panelX, panelY, PANEL_W, panelH, 16);
    this.panel.setVisible(true);

    this.overlay.setVisible(true);

    // Title
    let y = panelY + 30;
    this.titleText.setPosition(GAME_WIDTH / 2, y).setVisible(true);
    y += 36;

    // Final score (with count-up animation)
    this.animTargetScore = score;
    this.animCurrentScore = 0;
    this.scoreText.setText('0').setPosition(GAME_WIDTH / 2, y).setVisible(true);
    this.startScoreAnimation();
    y += 36;

    // High score
    this.highScoreText
      .setText(`最高分: ${highScore}`)
      .setPosition(GAME_WIDTH / 2, y)
      .setVisible(true);
    y += 22;

    // Gates passed
    this.gatesText
      .setText(`通过 ${gatesPassed} 道门`)
      .setPosition(GAME_WIDTH / 2, y)
      .setVisible(true);
    y += 18;

    // ── Separator ──
    y += 4;
    this.drawSeparator(panelX, y, PANEL_W);
    y += 8;

    // ── Detail lines (only non-zero) ──
    this.cleanupDetailTexts();
    const leftX = panelX + PANEL_PAD + 10;
    const rightX = panelX + PANEL_W - PANEL_PAD - 10;

    for (const entry of detailEntries) {
      const txt = this.scene.add
        .text(leftX, y, entry.label, {
          fontSize: '13px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#cccccc',
          stroke: '#000000',
          strokeThickness: 1,
        })
        .setDepth(22)
        .setVisible(true);

      const valTxt = this.scene.add
        .text(rightX, y, entry.value, {
          fontSize: '13px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#ffffff',
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 1,
        })
        .setOrigin(1, 0)
        .setDepth(22)
        .setVisible(true);

      this.detailTexts.push(txt, valTxt);
      y += LINE_H;
    }

    // ── Separator ──
    y += 2;
    this.drawSeparator(panelX, y, PANEL_W);
    y += 8;

    // ── Gold earnings ──
    this.goldText
      .setText(`💰 获得金币  +${goldEarned}`)
      .setPosition(GAME_WIDTH / 2, y)
      .setVisible(true);
    y += 36;

    // ── Action buttons ──
    const btnY = y;
    this.retryBtn.setPosition(GAME_WIDTH / 2 - 80, btnY).setVisible(true);
    this.shopBtn.setPosition(GAME_WIDTH / 2 + 80, btnY).setVisible(true);

    // Pulse retry text
    this.scene.tweens.add({
      targets: this.retryBtn,
      alpha: 0.4,
      duration: 600,
      yoyo: true,
      repeat: -1,
    });
  }

  // ================================================================
  // Score count-up animation
  // ================================================================

  private startScoreAnimation(): void {
    if (this.animTimer) this.animTimer.destroy();

    const duration = 800; // ms
    const startTime = this.scene.time.now;

    this.animTimer = this.scene.time.addEvent({
      delay: 16, // ~60fps
      repeat: Math.ceil(duration / 16),
      callback: () => {
        const elapsed = this.scene.time.now - startTime;
        const t = Math.min(1, elapsed / duration);
        // Ease out cubic
        const eased = 1 - Math.pow(1 - t, 3);
        this.animCurrentScore = Math.round(this.animTargetScore * eased);
        this.scoreText.setText(String(this.animCurrentScore));
        if (t >= 1 && this.animTimer) {
          this.animTimer.destroy();
          this.animTimer = null;
        }
      },
    });
  }

  private drawSeparator(panelX: number, y: number, panelW: number): void {
    this.panel.lineStyle(1, 0xffffff, 0.15);
    this.panel.lineBetween(panelX + 12, y, panelX + panelW - 12, y);
  }

  // ================================================================
  // Build detail entries (GDD §3.3: 7 items, non-zero only)
  // ================================================================

  private buildDetailEntries(bd: ScoreBreakdown): { label: string; value: string }[] {
    const entries: { label: string; value: string }[] = [];

    if (bd.gates > 0) {
      entries.push({
        label: '过门得分',
        value: `${bd.gates} x 10 = ${bd.gateScore}`,
      });
    }
    if (bd.perfects > 0) {
      entries.push({
        label: '完美奖励',
        value: `${bd.perfects} x 25 = ${bd.perfectScore}`,
      });
    }
    if (bd.comboBonus > 0) {
      entries.push({
        label: 'Combo 加成',
        value: `${bd.comboBonus}`,
      });
    }
    if (bd.smallCollect > 0) {
      entries.push({
        label: '收集物小方块',
        value: `${bd.smallCollect} x 5 = ${bd.smallScore}`,
      });
    }
    if (bd.largeCollect > 0) {
      entries.push({
        label: '收集物大方块',
        value: `${bd.largeCollect} x 15 = ${bd.largeScore}`,
      });
    }
    if (bd.distanceScore > 0) {
      entries.push({
        label: '距离分',
        value: `${bd.distance} x 1 = ${bd.distanceScore}`,
      });
    }
    if (bd.remainingTower > 0) {
      entries.push({
        label: '剩余塔奖励',
        value: `${bd.remainingTower} x 2 = ${bd.remainingScore}`,
      });
    }

    return entries;
  }

  // ================================================================
  // Callbacks
  // ================================================================

  onRetry(cb: () => void): void {
    this.onRetryCb = cb;
  }

  onShop(cb: () => void): void {
    this.onShopCb = cb;
  }

  // ================================================================
  // Cleanup
  // ================================================================

  hide(): void {
    this.overlay.setVisible(false);
    this.panel.setVisible(false);
    this.titleText.setVisible(false);
    this.scoreText.setVisible(false);
    this.highScoreText.setVisible(false);
    this.gatesText.setVisible(false);
    this.goldText.setVisible(false);
    this.retryBtn.setVisible(false);
    this.shopBtn.setVisible(false);

    this.cleanupDetailTexts();

    if (this.animTimer) {
      this.animTimer.destroy();
      this.animTimer = null;
    }

    this.scene.tweens.killTweensOf(this.retryBtn);
    this.retryBtn.setAlpha(1);
  }

  private cleanupDetailTexts(): void {
    for (const txt of this.detailTexts) {
      txt.destroy();
    }
    this.detailTexts = [];
  }

  destroy(): void {
    this.overlay.destroy();
    this.panel.destroy();
    this.titleText.destroy();
    this.scoreText.destroy();
    this.highScoreText.destroy();
    this.gatesText.destroy();
    this.goldText.destroy();
    this.retryBtn.destroy();
    this.shopBtn.destroy();
    this.cleanupDetailTexts();
    if (this.animTimer) this.animTimer.destroy();
  }
}
