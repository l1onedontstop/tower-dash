// ============================================================
// Hud.ts — Score HUD + tower-height indicator for Tower Dash.
//
// Usage from GameScene:
// ```ts
// import { Hud } from '../ui/Hud';
// const hud = Hud.attach(this);        // Phase 4 — creates & mounts HUD
// hud.updateTowerHeight(currentLayers); // call each frame
// ```
//
// Subscribes to `GameEvents.SCORE_CHANGED` automatically.
// Tower-height indicator uses green→yellow→red gradient
// (GDD 7.3 requirement).
// ============================================================

import Phaser from 'phaser';
import { COLORS, FONTS, towerIndicatorColor, TOWER_THRESHOLDS } from '../visuals/Theme';
import { GameEvents, GAME_WIDTH } from '../types';

// ── Layout constants ─────────────────────────────────────────

const PAD_X = 16;
const PAD_TOP = 48; // below notch / status bar
const TOWER_BAR_W = 8;
const TOWER_BAR_H = 100;
const TOWER_BAR_X = PAD_X;
const TOWER_BAR_Y = PAD_TOP + 40;

// ─────────────────────────────────────────────────────────────
// Hud class
// ─────────────────────────────────────────────────────────────

export class Hud {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;

  // Score
  private scoreText: Phaser.GameObjects.Text;
  private highScoreText: Phaser.GameObjects.Text;

  // Tower indicator
  private towerBarBg: Phaser.GameObjects.Graphics;
  private towerBarFill: Phaser.GameObjects.Graphics;
  private towerLabel: Phaser.GameObjects.Text;
  private towerValueText: Phaser.GameObjects.Text;
  private currentTower = 0;

  private destroyed = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.container = scene.add.container(0, 0).setDepth(900).setName('HUD');

    this.createScoreDisplay();
    this.createTowerIndicator();
    this.subscribe();
  }

  // ── Public static attach ───────────────────────────────────

  /**
   * Create and attach the HUD to a scene.
   *
   * @param scene   Active Phaser Scene (typically GameScene)
   * @returns       Hud instance — hold the reference for per-frame calls
   */
  static attach(scene: Phaser.Scene): Hud {
    return new Hud(scene);
  }

  // ── Score display ─────────────────────────────────────────

  private createScoreDisplay(): void {
    const rightX = GAME_WIDTH - PAD_X;

    // High score (small, top-right)
    this.highScoreText = this.scene.add.text(
      rightX,
      PAD_TOP,
      this.formatHighScore(0),
      {
        fontFamily: "'Segoe UI', Arial, sans-serif",
        fontSize: FONTS.HIGH_SCORE,
        color: Phaser.Display.Color.IntegerToColor(COLORS.HUD_HIGH_SCORE).rgba,
      },
    ).setOrigin(1, 0);

    // Current score (large, below high score)
    this.scoreText = this.scene.add.text(
      rightX,
      PAD_TOP + 20,
      '0',
      {
        fontFamily: "'Segoe UI', Arial, sans-serif",
        fontSize: FONTS.SCORE,
        fontStyle: 'bold',
        color: Phaser.Display.Color.IntegerToColor(COLORS.HUD_SCORE).rgba,
        stroke: '#000000',
        strokeThickness: 2,
      },
    ).setOrigin(1, 0);

    this.container.add([this.highScoreText, this.scoreText]);
  }

  // ── Tower height indicator ────────────────────────────────

  private createTowerIndicator(): void {
    // Label above the bar
    this.towerLabel = this.scene.add.text(
      TOWER_BAR_X + TOWER_BAR_W / 2,
      TOWER_BAR_Y - 12,
      '塔',
      {
        fontFamily: "'Segoe UI', Arial, sans-serif",
        fontSize: FONTS.TOWER_READOUT,
        fontStyle: 'bold',
        color: '#ffffff',
      },
    ).setOrigin(0.5, 1);

    // Background track (dark grey rectangle)
    this.towerBarBg = this.scene.add.graphics();
    this.towerBarBg.fillStyle(0x000000, 0.4);
    this.towerBarBg.fillRoundedRect(
      TOWER_BAR_X,
      TOWER_BAR_Y,
      TOWER_BAR_W,
      TOWER_BAR_H,
      4,
    );

    // Fill bar (colored, drawn from bottom up)
    this.towerBarFill = this.scene.add.graphics();

    // Value readout below the bar
    this.towerValueText = this.scene.add.text(
      TOWER_BAR_X + TOWER_BAR_W / 2,
      TOWER_BAR_Y + TOWER_BAR_H + 6,
      '0',
      {
        fontFamily: "'Segoe UI', Arial, sans-serif",
        fontSize: FONTS.TOWER_READOUT,
        fontStyle: 'bold',
        color: '#ffffff',
      },
    ).setOrigin(0.5, 0);

    this.container.add([this.towerBarBg, this.towerBarFill, this.towerLabel, this.towerValueText]);
    this.drawTowerBar(0);
  }

  /**
   * Re-draw the tower fill bar for `layers` current tower height.
   */
  private drawTowerBar(layers: number): void {
    const color = towerIndicatorColor(layers);
    const pct = Math.min(layers / TOWER_THRESHOLDS.MAX, 1);
    const fillH = pct * TOWER_BAR_H;

    this.towerBarFill.clear();

    // Draw the fill from the bottom up
    if (fillH > 0) {
      this.towerBarFill.fillStyle(color, 1);
      this.towerBarFill.fillRoundedRect(
        TOWER_BAR_X,
        TOWER_BAR_Y + TOWER_BAR_H - fillH,
        TOWER_BAR_W,
        fillH,
        4,
      );
    }

    this.towerValueText.setText(String(layers));
  }

  // ── Events ────────────────────────────────────────────────

  private subscribe(): void {
    const handler = (payload: { score: number; highScore: number; delta: number }) => {
      if (this.destroyed) return;
      this.scoreText.setText(String(payload.score));
      this.highScoreText.setText(this.formatHighScore(payload.highScore));
    };
    this.scene.game.events.on(GameEvents.SCORE_CHANGED, handler);
    // Must unregister from the *global* game events when this scene shuts
    // down. Otherwise a restarted GameScene's ScoreSystem.reset() re-fires
    // SCORE_CHANGED into the destroyed HUD's text objects, crashing with
    // "Cannot read properties of null (reading 'drawImage')" and freezing
    // the next run.
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scene.game.events.off(GameEvents.SCORE_CHANGED, handler);
    });
  }

  // ── Public API ────────────────────────────────────────────

  /**
   * Update the tower-height indicator.
   *
   * Call this from `GameScene.update()` every frame.
   *
   * @param layers   Current number of tower layers (0..25)
   */
  updateTowerHeight(layers: number): void {
    if (this.destroyed) return;
    // Clamp to valid range
    const clamped = Math.max(0, Math.min(Math.round(layers), TOWER_THRESHOLDS.MAX));
    if (clamped === this.currentTower) return;
    this.currentTower = clamped;
    this.drawTowerBar(clamped);
  }

  /**
   * Tear down the HUD (scene restart / shutdown).
   */
  destroy(): void {
    this.destroyed = true;
    this.container.destroy();
  }

  // ── Private helpers ────────────────────────────────────────

  private formatHighScore(score: number): string {
    return `最高 ${score}`;
  }
}
