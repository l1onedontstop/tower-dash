// ============================================================
// GameButton.ts — chunky 3D rounded button (v38 UI overhaul).
//
// Replaces every "[方括号文字]" control with a real game button:
// gradient-ish body (three-layer sheen), bottom 3D edge, stroke,
// gloss line, pressed squash + dip, hover glow, disabled state.
//
// Usage:
//   new GameButton(scene, x, y, {
//     label: '再来一次',
//     variant: 'primary',          // primary | gold | ghost
//     width: 140, height: 48, fontSize: 20,
//     disabled: false,
//     onClick: () => { ... },
//   }).setDepth(22);
//
// All three variants share the same silhouette — only colors differ.
// ============================================================

import Phaser from 'phaser';

export type GameButtonVariant = 'primary' | 'gold' | 'ghost';

export interface GameButtonOptions {
  label: string;
  variant?: GameButtonVariant;
  width?: number;
  height?: number;
  fontSize?: number;
  disabled?: boolean;
  onClick?: () => void;
}

interface VariantStyle {
  /** Light top — dominant color of the upper body */
  top: number;
  /** Darker base — lower body */
  base: number;
  /** Deepest — bottom 3D edge */
  deep: number;
  /** Outline stroke */
  border: number;
  /** Label colour */
  textColor: string;
}

const VARIANTS: Record<GameButtonVariant, VariantStyle> = {
  primary: { top: 0x53e0d0, base: 0x2ea69c, deep: 0x1f7a72, border: 0x1f7a72, textColor: '#ffffff' },
  gold:    { top: 0xffe066, base: 0xf5a623, deep: 0xb86f00, border: 0xb86f00, textColor: '#2c3e50' },
  ghost:   { top: 0x4a6076, base: 0x34495e, deep: 0x2c3e50, border: 0x7f9cae, textColor: '#ffffff' },
};

const DISABLED: VariantStyle = { top: 0x3a4652, base: 0x333d4a, deep: 0x2b3540, border: 0x4a5560, textColor: '#88929e' };

export class GameButton extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Graphics;
  private highlight: Phaser.GameObjects.Graphics;
  private labelText: Phaser.GameObjects.Text;
  /** y position at the start of a press — the dip animates relative to it,
   *  so the button returns to wherever it currently is (buttons may be
   *  repositioned after construction, e.g. the game-over panel). */
  private pressBaseY = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, opts: GameButtonOptions) {
    super(scene, x, y);
    const {
      label,
      variant = 'primary',
      width = 140,
      height = 48,
      fontSize = 20,
      disabled = false,
      onClick,
    } = opts;
    const v = disabled ? DISABLED : VARIANTS[variant];
    const r = Math.min(height / 3, 16);

    // Body (base + top sheen + 3D bottom edge + gloss + stroke)
    this.bg = scene.add.graphics();
    this.bg.fillStyle(v.base, 1);
    this.bg.fillRoundedRect(-width / 2, -height / 2, width, height, r);
    // Top sheen — lighter, upper ~55% (alpha-blended gradient feel)
    this.bg.fillStyle(v.top, 0.85);
    this.bg.fillRoundedRect(-width / 2 + 1, -height / 2 + 1, width - 2, height * 0.55, r);
    // Bottom 3D edge
    this.bg.fillStyle(v.deep, 1);
    this.bg.fillRoundedRect(-width / 2, height / 2 - 5, width, 6, 3);
    // Gloss line
    this.bg.fillStyle(0xffffff, 0.28);
    this.bg.fillRoundedRect(-width / 2 + 7, -height / 2 + 3, width - 14, 2.5, 1.5);
    // Outline
    this.bg.lineStyle(2, v.border, 1);
    this.bg.strokeRoundedRect(-width / 2, -height / 2, width, height, r);

    // Hover glow layer — a soft white overlay whose alpha animates on hover
    this.highlight = scene.add.graphics();
    this.highlight.fillStyle(0xffffff, 1);
    this.highlight.fillRoundedRect(-width / 2, -height / 2, width, height, r);
    this.highlight.setAlpha(0.14);

    this.labelText = scene.add
      .text(0, -2, label, {
        fontSize: `${fontSize}px`,
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: v.textColor,
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    this.add([this.bg, this.highlight, this.labelText]);
    this.setSize(width, height);
    scene.add.existing(this);

    if (!disabled) {
      // v38c: +8px hit-area padding — fingers are imprecise; a tap just off
      // the button edge should still register instead of falling through to
      // the scene's restart handler.
      this.setInteractive(
        new Phaser.Geom.Rectangle(-width / 2 - 8, -height / 2 - 8, width + 16, height + 16),
        Phaser.Geom.Rectangle.Contains,
      );
      // v38b fix: fire onClick on pointerdown (not pointerup). The press tween
      // re-scales the container, which can make the pointer briefly leave its
      // hit area and fire pointerout before pointerup — silently eating clicks.
      // pointerdown-action also matches the original bracket-button behavior.
      this.on('pointerdown', () => {
        this.pressBaseY = this.y;
        this.scene.tweens.killTweensOf(this);
        this.scene.tweens.add({
          targets: this,
          scaleX: 0.94,
          scaleY: 0.94,
          y: this.pressBaseY + 2,
          duration: 90,
          ease: 'Quad.easeOut',
        });
        if (onClick) onClick();
      });
      this.on('pointerup', () => {
        this.popBack();
      });
      this.on('pointerout', () => {
        this.popBack();
        this.scene.tweens.killTweensOf(this.highlight);
        this.scene.tweens.add({ targets: this.highlight, alpha: 0.14, duration: 120, ease: 'Sine.easeOut' });
      });
      this.on('pointerover', () => {
        this.scene.tweens.killTweensOf(this.highlight);
        this.scene.tweens.add({ targets: this.highlight, alpha: 0.3, duration: 120, ease: 'Sine.easeOut' });
      });
    }
  }

  private popBack(): void {
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      scaleX: 1,
      scaleY: 1,
      y: this.pressBaseY,
      duration: 120,
      ease: 'Back.easeOut',
    });
  }

  /** Replace the label text (state changes on unlock/select). */
  setLabel(text: string): void {
    this.labelText.setText(text);
  }
}
