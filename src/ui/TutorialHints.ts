// ============================================================
// TutorialHints.ts — Real-time HUD target hints (GDD v3 §3.4)
//
// Displays dynamic contextual prompts below the score area
// to guide the player toward the next correct action.
//
// Usage:
//   const hints = new TutorialHints(scene);
//   hints.update({ towerHeight, nextGateHeight, combo, maxTower, playerState, gateSpacing });
//   hints.showTutorialStep(stepNumber);  // for first-session tutorial
// ============================================================

import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../types';
import { PlayerState } from '../types';

// ── Layout ──────────────────────────────────────────────────

const HINT_Y = 180; // below score, above gameplay
const HINT_COLOR_NORMAL = '#ffffff';
const HINT_COLOR_WARNING = '#ffcc00';
const HINT_COLOR_DANGER = '#ff4444';
const HINT_COLOR_SUCCESS = '#44ff44';

export interface HintContext {
  towerHeight: number;
  nextGateHeight: number;
  combo: number;
  maxTower: number;
  playerState: PlayerState;
  gateSpacing: number; // distance to next gate in screen px
  /** v3.2: Current slot window width (layers). Tower passes when in [gateH, gateH+slotWindow]. */
  slotWindow?: number;
}

// ── Tutorial step data (GDD §3.2) ───────────────────────────

export interface TutorialStep {
  step: number;
  text: string;
  condition: (ctx: HintContext) => boolean;
  /** If true, the tutorial step completes when this condition is met */
  completeCondition: () => boolean;
}

export class TutorialHints {
  private scene: Phaser.Scene;
  private hintText: Phaser.GameObjects.Text;
  private tutorialText: Phaser.GameObjects.Text;
  private fingerIcon: Phaser.GameObjects.Graphics;
  private comboText: Phaser.GameObjects.Text;

  private currentHint: string = '';
  private hintColor: string = HINT_COLOR_NORMAL;

  // Tutorial state
  private tutorialActive: boolean = false;
  private tutorialStep: number = 0;
  private tutorialTimer: Phaser.Time.TimerEvent | null = null;

  // Tracked values for hint cooldown
  private lastComboHint: number = 0;
  private comboHintCooldown: number = 0;

  private destroyed: boolean = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    // Main hint text (centered below score)
    this.hintText = scene.add
      .text(GAME_WIDTH / 2, HINT_Y, '', {
        fontSize: '16px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        fontStyle: 'bold',
        color: HINT_COLOR_NORMAL,
        stroke: '#000000',
        strokeThickness: 3,
        align: 'center',
      })
      .setOrigin(0.5, 0.5)
      .setDepth(10)
      .setAlpha(0);

    // Tutorial overlay text (larger, centered)
    this.tutorialText = scene.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 80, '', {
        fontSize: '22px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 4,
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(11)
      .setAlpha(0);

    // Finger icon (simple animated circle)
    this.fingerIcon = scene.add.graphics().setDepth(11).setAlpha(0);

    // Combo counter text
    this.comboText = scene.add
      .text(GAME_WIDTH / 2, HINT_Y + 30, '', {
        fontSize: '28px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        fontStyle: 'bold',
        color: '#ff8800',
        stroke: '#000000',
        strokeThickness: 3,
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(10)
      .setAlpha(0);
  }

  // ================================================================
  // Per-frame update (GDD §3.4 — 9 hint conditions)
  // ================================================================

  update(ctx: HintContext): void {
    if (this.destroyed) return;

    let hint: string | null = null;
    let color = HINT_COLOR_NORMAL;

    const slotWin = ctx.slotWindow ?? 3;

    // Priority-ordered checks (first match wins)
    // V3.2: Slot mechanic — 11 hints (from GDD §4.1)

    // Priority 1 (fatal): Stacked too high — "堆过头了！！"
    if (
      ctx.nextGateHeight > 0 &&
      ctx.towerHeight > ctx.nextGateHeight + slotWin
    ) {
      hint = '堆过头了！！';
      color = HINT_COLOR_DANGER;
    }
    // Priority 2 (high-risk): Nearing slot upper bound — "别堆过头！松手！"
    else if (
      ctx.nextGateHeight > 0 &&
      ctx.towerHeight > ctx.nextGateHeight + slotWin - 1
    ) {
      hint = '别堆过头！松手！';
      color = HINT_COLOR_DANGER;
    }
    // Priority 3 (success): Tower in slot window — "松手！塔刚好！"
    else if (
      ctx.nextGateHeight > 0 &&
      ctx.towerHeight >= ctx.nextGateHeight &&
      ctx.towerHeight <= ctx.nextGateHeight + slotWin
    ) {
      hint = '松手！塔刚好！';
      color = HINT_COLOR_SUCCESS;
    }
    // Priority 4 (warning): Near slot upper bound — "窗口危险！"
    else if (
      ctx.nextGateHeight > 0 &&
      ctx.towerHeight >= ctx.nextGateHeight + slotWin - 2 &&
      ctx.towerHeight <= ctx.nextGateHeight + slotWin
    ) {
      hint = '窗口危险！';
      color = HINT_COLOR_WARNING;
    }
    // Priority 5 (progress): Still too low — "继续堆！还不够"
    else if (ctx.nextGateHeight > 0 && ctx.towerHeight < ctx.nextGateHeight) {
      hint = '继续堆！还不够';
      color = HINT_COLOR_NORMAL;
    }
    // Priority 6 (info): Tower at 0 sliding — "按住重新堆叠"
    else if (ctx.playerState === PlayerState.SLIDE && ctx.towerHeight <= 0) {
      hint = '按住重新堆叠';
      color = HINT_COLOR_WARNING;
    }
    // Priority 7 (info): Gate spacing tight — "连门！快准备！"
    else if (ctx.gateSpacing > 0 && ctx.gateSpacing < 150) {
      hint = '连门！快准备！';
      color = HINT_COLOR_WARNING;
    }

    // Combo hints (show briefly after combo change, then fade)
    if (ctx.combo >= 2 && ctx.combo !== this.lastComboHint) {
      this.lastComboHint = ctx.combo;
      this.comboHintCooldown = 2.0; // 2 seconds
      if (ctx.combo >= 5) {
        this.showComboFlash(`无人能挡 x${ctx.combo}！🔥🔥`);
      } else if (ctx.combo >= 3) {
        this.showComboFlash(`连续完美 x${ctx.combo}！🔥`);
      } else {
        this.showComboFlash(`连续完美 x${ctx.combo}！`);
      }
    }

    // Apply hint
    if (hint !== this.currentHint || color !== this.hintColor) {
      this.currentHint = hint || '';
      this.hintColor = color;

      if (hint) {
        this.hintText.setText(hint);
        this.hintText.setColor(color);
        this.scene.tweens.killTweensOf(this.hintText);
        this.hintText.setAlpha(1);
      } else {
        this.scene.tweens.add({
          targets: this.hintText,
          alpha: 0,
          duration: 200,
        });
      }
    }
  }

  /** Call each frame with dt to handle combo hint cooldown */
  updateComboTimer(dt: number): void {
    if (this.comboHintCooldown > 0) {
      this.comboHintCooldown -= dt;
      if (this.comboHintCooldown <= 0) {
        this.scene.tweens.add({
          targets: this.comboText,
          alpha: 0,
          duration: 400,
        });
      }
    }
  }

  private showComboFlash(text: string): void {
    this.comboText.setText(text);
    this.comboText.setAlpha(1);
    // Flash scale
    this.comboText.setScale(1.3);
    this.scene.tweens.add({
      targets: this.comboText,
      scaleX: 1,
      scaleY: 1,
      duration: 300,
      ease: 'Back.easeOut',
    });
  }

  // ================================================================
  // First-session 3-step tutorial (GDD §3.2)
  // ================================================================

  /** Start the 3-step tutorial. Called from GameScene.create() if !tutorialCompleted. */
  startTutorial(): void {
    this.tutorialActive = true;
    this.tutorialStep = 0;
    this.showTutorialStep(1);
  }

  /** Show a specific tutorial step */
  showTutorialStep(step: number): void {
    this.tutorialStep = step;

    // Cancel any pending timer
    if (this.tutorialTimer) {
      this.tutorialTimer.destroy();
      this.tutorialTimer = null;
    }

    switch (step) {
      case 1:
        // Step 1: Hold to stack
        this.showFingerAnimation();
        this.tutorialText.setText('按住屏幕堆高塔');
        this.fadeInTutorial();
        break;

      case 2:
        // Step 2: Collect + perfect (v3.2: mention slot mechanic)
        this.tutorialText.setText('收集方块补充塔\n塔要刚好，太高也会碎！');
        this.fadeInTutorial();
        break;

      case 3:
        // Step 3: Combo
        this.tutorialText.setText('连续完美 = Combo 奖励！');
        this.fadeInTutorial();
        // Auto-dismiss after 3 seconds
        this.tutorialTimer = this.scene.time.delayedCall(3000, () => {
          this.completeTutorial();
        });
        break;

      default:
        this.completeTutorial();
        break;
    }
  }

  /** Advance to next tutorial step. Called by GameScene when conditions met. */
  advanceTutorial(): void {
    if (!this.tutorialActive) return;
    this.showTutorialStep(this.tutorialStep + 1);
  }

  /** Called when player starts holding — dismiss step 1 finger icon */
  onPlayerHold(): void {
    if (this.tutorialStep === 1) {
      // Change text to "Release to dash!"
      this.tutorialText.setText('松手冲刺！');
      this.hideFingerAnimation();
    }
  }

  /** Mark tutorial as completed */
  completeTutorial(): void {
    this.tutorialActive = false;
    this.tutorialStep = 0;

    if (this.tutorialTimer) {
      this.tutorialTimer.destroy();
      this.tutorialTimer = null;
    }

    this.hideFingerAnimation();

    // Show completion message
    this.tutorialText.setText('教程完成！去挑战更高分吧');
    this.fadeInTutorial();

    // Auto-dismiss
    this.tutorialTimer = this.scene.time.delayedCall(3000, () => {
      this.fadeOutTutorial();
    });
  }

  get isTutorialActive(): boolean {
    return this.tutorialActive;
  }

  get currentTutorialStep(): number {
    return this.tutorialStep;
  }

  // ================================================================
  // Finger icon animation (GDD §3.2 step 1)
  // ================================================================

  private showFingerAnimation(): void {
    const gfx = this.fingerIcon;
    gfx.clear();
    gfx.setAlpha(0.6);

    // Simple circle
    gfx.fillStyle(0xffffff, 0.4);
    gfx.fillCircle(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 180, 20);
    gfx.lineStyle(2, 0xffffff, 0.7);
    gfx.strokeCircle(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 180, 20);

    // Pulse animation
    this.scene.tweens.add({
      targets: gfx,
      alpha: 0.2,
      duration: 600,
      yoyo: true,
      repeat: -1,
    });
  }

  private hideFingerAnimation(): void {
    this.scene.tweens.killTweensOf(this.fingerIcon);
    this.fingerIcon.setAlpha(0);
  }

  // ================================================================
  // Fade helpers
  // ================================================================

  private fadeInTutorial(): void {
    this.scene.tweens.killTweensOf(this.tutorialText);
    this.tutorialText.setAlpha(0);
    this.scene.tweens.add({
      targets: this.tutorialText,
      alpha: 1,
      duration: 300,
    });
  }

  private fadeOutTutorial(): void {
    this.scene.tweens.killTweensOf(this.tutorialText);
    this.scene.tweens.add({
      targets: this.tutorialText,
      alpha: 0,
      duration: 400,
    });
  }

  // ================================================================
  // Cleanup
  // ================================================================

  destroy(): void {
    this.destroyed = true;
    this.hintText.destroy();
    this.tutorialText.destroy();
    this.fingerIcon.destroy();
    this.comboText.destroy();
    if (this.tutorialTimer) {
      this.tutorialTimer.destroy();
    }
  }

  /** Reset all visible state (for game restart) */
  reset(): void {
    this.currentHint = '';
    this.hintColor = HINT_COLOR_NORMAL;
    this.lastComboHint = 0;
    this.comboHintCooldown = 0;
    this.hintText.setAlpha(0);
    this.tutorialText.setAlpha(0);
    this.comboText.setAlpha(0);
    this.hideFingerAnimation();
    if (this.tutorialTimer) {
      this.tutorialTimer.destroy();
      this.tutorialTimer = null;
    }
    this.tutorialActive = false;
    this.tutorialStep = 0;
  }
}
