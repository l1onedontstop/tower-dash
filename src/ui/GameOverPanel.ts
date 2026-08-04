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
import { GameButton } from './GameButton';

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
  private retryBtn: GameButton;
  private shopBtn: GameButton;
  private gatesText: Phaser.GameObjects.Text;

  private onRetryCb: (() => void) | null = null;
  private onShopCb: (() => void) | null = null;

  // Animated score counter (v38: tween proxy — unaffected by scene timeScale)
  private animTargetScore: number = 0;
  private animTween: Phaser.Tweens.Tween | null = null;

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

    // Retry button (v38: GameButton component)
    this.retryBtn = new GameButton(scene, 0, 0, {
      label: '再来一次',
      variant: 'primary',
      width: 140,
      height: 48,
      fontSize: 20,
      onClick: () => {
        if (this.onRetryCb) this.onRetryCb();
      },
    })
      .setDepth(22)
      .setVisible(false);

    // Shop button
    this.shopBtn = new GameButton(scene, 0, 0, {
      label: '升级商店',
      variant: 'gold',
      width: 140,
      height: 48,
      fontSize: 20,
      onClick: () => {
        if (this.onShopCb) this.onShopCb();
      },
    })
      .setDepth(22)
      .setVisible(false);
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

    // Draw panel bg in LOCAL coords and position the Graphics at (panelX, panelY).
    // (v38 fix: the entrance y-tween repositions the Graphics, so drawing at
    // absolute coords double-offset the rectangle below the text content.)
    this.panel.clear();
    this.panel.setPosition(panelX, panelY);
    this.panel.fillStyle(0x2c3e50, 0.97);
    this.panel.fillRoundedRect(0, 0, PANEL_W, panelH, 16);
    this.panel.lineStyle(2, 0xffd700, 0.3);
    this.panel.strokeRoundedRect(0, 0, PANEL_W, panelH, 16);
    this.panel.setVisible(true);

    this.overlay.setVisible(true);

    // ---- v38: staggered entrance choreography ----
    // showGameOverUI restored timeScale to 1 before calling show(), so these
    // tweens run at normal speed. Timeline (ms from show): overlay 0, panel
    // +120, title +240, score count-up +340, detail rows +340.., gold +820,
    // retry +920, shop +1080, retry pulse +1300.
    const dur = 320;

    // Overlay fade-in
    this.overlay.setAlpha(0);
    this.scene.tweens.add({ targets: this.overlay, alpha: 0.75, duration: 250, ease: 'Sine.easeOut' });

    // Panel slide-up + fade-in
    this.panel.setAlpha(0).setY(panelY + 30);
    this.scene.tweens.add({
      targets: this.panel,
      alpha: 1,
      y: panelY,
      duration: dur,
      ease: 'Back.easeOut',
      delay: 120,
    });

    // Title
    let y = panelY + 30;
    this.titleText.setPosition(GAME_WIDTH / 2, y + 20).setVisible(true).setAlpha(0);
    this.scene.tweens.add({
      targets: this.titleText,
      alpha: 1,
      y: y,
      duration: 220,
      ease: 'Cubic.easeOut',
      delay: 240,
    });
    y += 36;

    // Final score (count-up starts after the title lands)
    this.animTargetScore = score;
    this.scoreText.setText('0').setPosition(GAME_WIDTH / 2, y).setVisible(true).setAlpha(0);
    this.scene.tweens.add({ targets: this.scoreText, alpha: 1, duration: 200, ease: 'Sine.easeOut', delay: 340 });
    this.scene.time.delayedCall(340, () => this.startScoreAnimation());
    y += 36;

    // High score + gates — soft fade late
    this.highScoreText
      .setText(`最高分: ${highScore}`)
      .setPosition(GAME_WIDTH / 2, y)
      .setVisible(true)
      .setAlpha(0);
    this.scene.tweens.add({ targets: this.highScoreText, alpha: 1, duration: 180, ease: 'Sine.easeOut', delay: 700 });
    y += 22;

    this.gatesText
      .setText(`通过 ${gatesPassed} 道门`)
      .setPosition(GAME_WIDTH / 2, y)
      .setVisible(true)
      .setAlpha(0);
    this.scene.tweens.add({ targets: this.gatesText, alpha: 1, duration: 180, ease: 'Sine.easeOut', delay: 700 });
    y += 18;

    // ── Separator ──
    y += 4;
    this.drawSeparator(panelY, y, PANEL_W);
    y += 8;

    // ── Detail lines (only non-zero) — staggered reveal ──
    this.cleanupDetailTexts();
    const leftX = panelX + PANEL_PAD + 10;
    const rightX = panelX + PANEL_W - PANEL_PAD - 10;

    for (let i = 0; i < detailEntries.length; i++) {
      const entry = detailEntries[i];
      const txt = this.scene.add
        .text(leftX, y, entry.label, {
          fontSize: '13px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#cccccc',
          stroke: '#000000',
          strokeThickness: 1,
        })
        .setDepth(22)
        .setVisible(true)
        .setAlpha(0);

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
        .setVisible(true)
        .setAlpha(0);

      this.detailTexts.push(txt, valTxt);
      this.scene.tweens.add({
        targets: [txt, valTxt],
        alpha: 1,
        duration: 150,
        ease: 'Sine.easeOut',
        delay: 340 + 60 * (i + 1),
      });
      y += LINE_H;
    }

    // ── Separator ──
    y += 2;
    this.drawSeparator(panelY, y, PANEL_W);
    y += 8;

    // ── Gold earnings — pop ──
    this.goldText
      .setText(`💰 获得金币  +${goldEarned}`)
      .setPosition(GAME_WIDTH / 2, y)
      .setVisible(true)
      .setAlpha(0)
      .setScale(1.15);
    this.scene.tweens.add({
      targets: this.goldText,
      alpha: 1,
      scale: 1,
      duration: 200,
      ease: 'Back.easeOut',
      delay: 820,
    });
    y += 36;

    // ── Action buttons — pop in last ──
    const btnY = y;
    this.retryBtn.setPosition(GAME_WIDTH / 2 - 80, btnY).setVisible(true).setAlpha(0).setScale(0.8);
    this.scene.tweens.add({
      targets: this.retryBtn,
      alpha: 1,
      scale: 1,
      duration: 220,
      ease: 'Back.easeOut',
      delay: 920,
    });
    this.shopBtn.setPosition(GAME_WIDTH / 2 + 80, btnY).setVisible(true).setAlpha(0).setScale(0.8);
    this.scene.tweens.add({
      targets: this.shopBtn,
      alpha: 1,
      scale: 1,
      duration: 220,
      ease: 'Back.easeOut',
      delay: 1080,
    });

    // Retry pulse — starts only after the buttons have landed
    this.scene.time.delayedCall(1300, () => {
      if (!this.retryBtn.visible) return;
      this.scene.tweens.add({
        targets: this.retryBtn,
        alpha: 0.4,
        duration: 600,
        yoyo: true,
        repeat: -1,
      });
    });
  }

  // ================================================================
  // Score count-up animation
  // ================================================================

  private startScoreAnimation(): void {
    if (this.animTween) {
      this.animTween.destroy();
      this.animTween = null;
    }
    // v38: tween a proxy object — TweenManager runs independent of the scene
    // clock's timeScale, so the count-up can't be dragged out by slow-mo.
    const proxy = { v: 0 };
    this.animTween = this.scene.tweens.add({
      targets: proxy,
      v: this.animTargetScore,
      duration: 700,
      ease: 'Cubic.easeOut',
      onUpdate: (tw: Phaser.Tweens.Tween) => {
        this.scoreText.setText(String(Math.round((tw.targets[0] as { v: number }).v)));
      },
    });
  }

  private drawSeparator(panelY: number, absY: number, panelW: number): void {
    // Panel Graphics is positioned at (panelX, panelY) with local coords — the
    // separator line must be drawn relative to that origin.
    const ly = absY - panelY;
    this.panel.lineStyle(1, 0xffffff, 0.15);
    this.panel.lineBetween(12, ly, panelW - 12, ly);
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

  /**
   * v38b: true if the pointer is over either action button (retry / shop).
   * GameScene's global pointerdown handler checks this so a tap on a button
   * doesn't ALSO trigger a restart (the plugin-level handler fires for every
   * tap, and the old instant scene.start used to mask the race).
   */
  isOverActionButton(pointer: Phaser.Input.Pointer): boolean {
    return (
      (this.retryBtn.visible && this.retryBtn.getBounds().contains(pointer.x, pointer.y)) ||
      (this.shopBtn.visible && this.shopBtn.getBounds().contains(pointer.x, pointer.y))
    );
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

    if (this.animTween) {
      this.animTween.destroy();
      this.animTween = null;
    }

    // Reset everything the entrance choreography animated
    this.scene.tweens.killTweensOf([
      this.overlay, this.panel, this.titleText, this.scoreText,
      this.highScoreText, this.gatesText, this.goldText,
      this.retryBtn, this.shopBtn,
    ]);
    this.overlay.setAlpha(1);
    this.panel.setAlpha(1);
    this.titleText.setAlpha(1);
    this.scoreText.setAlpha(1);
    this.highScoreText.setAlpha(1);
    this.gatesText.setAlpha(1);
    this.goldText.setAlpha(1).setScale(1);
    this.retryBtn.setAlpha(1).setScale(1);
    this.shopBtn.setAlpha(1).setScale(1);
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
    if (this.animTween) this.animTween.destroy();
  }
}
