// ============================================================
// UpgradeScene.ts — Upgrade shop (GDD v3 §5.5)
//
// Displays 5 upgrade cards with levels, progress bars, costs,
// and handles gold spending with animation.
//
// Entry: scene.start('UpgradeScene', { goldSystem, progressSystem })
// Exit:  scene.start('GameScene', { goldSystem, progressSystem })
// ============================================================

import Phaser from 'phaser';
import { GAME_WIDTH } from '../types';
import { GoldSystem } from '../systems/gold/GoldSystem';
import { ProgressSystem, UpgradeLevels } from '../systems/progress/ProgressSystem';
import { UPGRADES, UpgradeMeta, MAX_UPGRADE_LEVEL, costForLevel } from '../systems/progress/upgrades';
import {
  getStackSpeedRate,
  getStartingTower,
  getMaxTowerBonus,
  getCollectibleBoost,
} from '../systems/progress/ProgressSystem';
import { getSlotWindow } from '../game/constants';
import { GameButton } from '../ui/GameButton';
import { transitionTo, fadeIn } from '../ui/SceneTransitions';

// ── Layout ──────────────────────────────────────────────────

const CARD_W = 340;
const CARD_H = 96;
const CARD_GAP = 14;
const CARD_X = GAME_WIDTH / 2 - CARD_W / 2;
const FIRST_CARD_Y = 105;
const PAD = 12;

const UPGRADE_ORDER: (keyof UpgradeLevels)[] = [
  'stackSpeed',
  'startingTower',
  'slotWindow',
  'maxTowerBonus',
  'collectibleBoost',
];

interface UpgradeSceneData {
  goldSystem: GoldSystem;
  progressSystem: ProgressSystem;
}

export class UpgradeScene extends Phaser.Scene {
  private goldSystem!: GoldSystem;
  private progressSystem!: ProgressSystem;

  private goldText!: Phaser.GameObjects.Text;

  // Card-related objects (rebuilt each refresh)
  private cardElements: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super({ key: 'UpgradeScene' });
  }

  // ================================================================
  // Phaser lifecycle
  // ================================================================

  init(data: UpgradeSceneData): void {
    this.goldSystem = data.goldSystem;
    this.progressSystem = data.progressSystem;
  }

  create(): void {
    // v38: soft reveal when arriving via a scene transition
    fadeIn(this);

    // Background (v38b: brightened from #1a1a2e so cards don't blend in)
    this.cameras.main.setBackgroundColor('#26395a');

    // Title (gold, with outline — readable on the brighter background)
    this.add
      .text(GAME_WIDTH / 2, 30, '升级商店', {
        fontSize: '32px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffd700',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0)
      .setDepth(1);

    // Gold balance pill — a prominent anchored slot for the player's gold
    const goldPill = this.add.graphics().setDepth(0);
    goldPill.fillStyle(0xf5a623, 0.18);
    goldPill.fillRoundedRect(GAME_WIDTH / 2 - 130, 62, 260, 36, 18);
    goldPill.lineStyle(1.5, 0xf5a623, 0.5);
    goldPill.strokeRoundedRect(GAME_WIDTH / 2 - 130, 62, 260, 36, 18);

    this.goldText = this.add
      .text(GAME_WIDTH / 2, 80, '', {
        fontSize: '20px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffd700',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0.5)
      .setDepth(1);

    this.updateGoldDisplay();

    // Build upgrade cards
    this.buildCards();

    // V3.4: Meta selection button (v38b: moved up — was overlapping the start
    // button and hugging the bottom safe area)
    new GameButton(this, GAME_WIDTH / 2, 700, {
      label: '角色/皮肤/地图',
      variant: 'gold',
      width: 200,
      height: 44,
      fontSize: 18,
      onClick: () => this.openMetaSelect(),
    }).setDepth(1);

    // Start game button
    new GameButton(this, GAME_WIDTH / 2, 760, {
      label: '开始游戏',
      variant: 'primary',
      width: 140,
      height: 48,
      fontSize: 20,
      onClick: () => this.startGame(),
    }).setDepth(1);

    // Listen for gold changes (and unregister on shutdown — this listener
    // lives on the global emitter and would otherwise leak across visits).
    const goldHandler = () => {
      this.updateGoldDisplay();
      this.refreshCards();
    };
    this.game.events.on('gold-changed', goldHandler);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off('gold-changed', goldHandler);
    });
  }

  // ================================================================
  // Card building
  // ================================================================

  private buildCards(): void {
    this.clearCards();

    for (let i = 0; i < UPGRADE_ORDER.length; i++) {
      const key = UPGRADE_ORDER[i];
      const meta = UPGRADES[key];
      const y = FIRST_CARD_Y + i * (CARD_H + CARD_GAP);

      this.buildCard(key, meta, CARD_X, y);
    }
  }

  private clearCards(): void {
    for (const el of this.cardElements) {
      el.destroy();
    }
    this.cardElements = [];
  }

  private refreshCards(): void {
    this.buildCards();
  }

  private buildCard(
    key: keyof UpgradeLevels,
    meta: UpgradeMeta,
    cardX: number,
    cardY: number,
  ): void {
    const level = this.progressSystem.getUpgradeLevel(key);
    const isMaxed = level >= MAX_UPGRADE_LEVEL;
    const nextCost = isMaxed ? 0 : costForLevel(level + 1);
    const canAfford = !isMaxed && this.goldSystem.getGold() >= nextCost;
    const currentValue = this.getCurrentValue(key, level);
    const nextValue = isMaxed ? currentValue : this.getCurrentValue(key, level + 1);

    // Card background (v38b: brightened so cards separate from the page bg)
    const cardBg = this.add.graphics().setDepth(2);
    const isAffordable = !isMaxed && canAfford;
    cardBg.fillStyle(isMaxed ? 0x4a4a22 : 0x3a5577, 0.95);
    cardBg.fillRoundedRect(cardX, cardY, CARD_W, CARD_H, 12);
    // v38b: affordable/maxed cards get a gold border (actionable / done state)
    if (isAffordable || isMaxed) {
      cardBg.lineStyle(2, 0xffd700, 0.55);
    } else {
      cardBg.lineStyle(1.5, 0xffffff, 0.28);
    }
    cardBg.strokeRoundedRect(cardX, cardY, CARD_W, CARD_H, 12);

    // v38 E3: idle breathing highlight — a soft sheen that pulses slowly,
    // staggered per card, so the shop reads as "alive" instead of static.
    const breath = this.add.graphics().setDepth(2);
    breath.fillStyle(0xffffff, 1);
    breath.fillRoundedRect(cardX + 2, cardY + 2, CARD_W - 4, CARD_H - 4, 11);
    breath.setAlpha(0.05);
    const stagger = ((cardY - FIRST_CARD_Y) / (CARD_H + CARD_GAP)) * 180;
    this.tweens.add({
      targets: breath,
      alpha: 0.14,
      duration: 1600,
      yoyo: true,
      repeat: -1,
      delay: stagger,
    });
    this.cardElements.push(breath);

    // Level badge
    const badgeColor = isMaxed ? '#ffd700' : '#ffffff';
    const levelStr = isMaxed ? 'MAX' : `Lv.${level}`;
    const badgeText = this.add
      .text(cardX + PAD, cardY + PAD - 2, levelStr, {
        fontSize: '14px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: badgeColor,
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setDepth(3);

    // Name
    const nameText = this.add
      .text(cardX + PAD + 40, cardY + PAD - 2, meta.name, {
        fontSize: '14px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setDepth(3);

    // Description (v38: 11px → 13px; v38b: brighter grey on the lighter card)
    const descText = this.add
      .text(cardX + PAD + 40, cardY + PAD + 18, meta.description, {
        fontSize: '13px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#b8c4d4',
      })
      .setDepth(3);

    // Current value
    const valText = this.add
      .text(cardX + PAD, cardY + PAD + 18, this.formatValue(key, currentValue), {
        fontSize: '13px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setDepth(3);

    // Next value preview (if not maxed)
    if (!isMaxed) {
      const nextValStr = `→ ${this.formatValue(key, nextValue)}`;
      const nextText = this.add
        .text(cardX + PAD + 78, cardY + PAD + 18, nextValStr, {
          fontSize: '13px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#44ff44',
        })
        .setDepth(3);
      this.cardElements.push(nextText);
    }

    // Progress bar background
    const barBgX = cardX + CARD_W - 120;
    const barBgY = cardY + PAD + 18;
    const barW = 90;
    const barH = 6;
    const barBg = this.add.graphics().setDepth(3);
    barBg.fillStyle(0x000000, 0.4);
    barBg.fillRoundedRect(barBgX, barBgY, barW, barH, 3);

    // Progress bar fill
    const pct = level / MAX_UPGRADE_LEVEL;
    const barFill = this.add.graphics().setDepth(3);
    const fillW = Math.max(2, barW * pct);
    barFill.fillStyle(isMaxed ? 0xffd700 : 0x3498db, 1);
    barFill.fillRoundedRect(barBgX, barBgY, fillW, barH, 3);

    // Level fraction (v38: 9px → 12px)
    const fracText = this.add
      .text(barBgX + barW + 4, barBgY - 5, `${level}/${MAX_UPGRADE_LEVEL}`, {
        fontSize: '12px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#aaaaaa',
      })
      .setDepth(3);

    // Upgrade button / MAX badge / "need more gold"
    const btnX = cardX + CARD_W - 60;
    const btnY = cardY + CARD_H - 12;

    if (isMaxed) {
      const maxLabel = this.add
        .text(btnX, btnY, 'MAX', {
          fontSize: '14px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#ffd700',
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(1, 1)
        .setDepth(3);
      this.cardElements.push(maxLabel);
    } else {
      const costStr = `💰 ${nextCost}`;
      const upgradeBtn = this.add
        .text(btnX, btnY, costStr, {
          fontSize: '13px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: canAfford ? '#ffd700' : '#666666',
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(1, 1)
        .setDepth(3);

      if (canAfford) {
        upgradeBtn.setInteractive({ useHandCursor: true });
        upgradeBtn.on('pointerdown', () => this.buyUpgrade(key, nextCost));
        upgradeBtn.on('pointerover', () => upgradeBtn.setColor('#ffec8b'));
        upgradeBtn.on('pointerout', () => upgradeBtn.setColor('#ffd700'));
      } else {
        // Show deficit (v38: 10px → 13px)
        const deficit = nextCost - this.goldSystem.getGold();
        const deficitText = this.add
          .text(btnX, btnY - 16, `还差 ${deficit}`, {
            fontSize: '13px',
            fontFamily: "'Segoe UI', Arial, sans-serif",
            color: '#ff6666',
          })
          .setOrigin(1, 1)
          .setDepth(3);
        this.cardElements.push(deficitText);
      }

      this.cardElements.push(upgradeBtn);
    }

    // Collect all elements for cleanup on refresh
    this.cardElements.push(
      cardBg, badgeText, nameText, descText, valText,
      barBg, barFill, fracText,
    );
  }

  // ================================================================
  // Buy upgrade
  // ================================================================

  private buyUpgrade(key: keyof UpgradeLevels, cost: number): void {
    const success = this.progressSystem.spendGoldOnUpgrade(key, cost);
    if (!success) return;

    // Flash effect on the gold text
    this.tweens.add({
      targets: this.goldText,
      scaleX: 1.3,
      scaleY: 1.3,
      duration: 100,
      yoyo: true,
      ease: 'Back.easeOut',
    });

    // Rebuild cards to reflect new state
    this.refreshCards();
  }

  // ================================================================
  // Value formatting
  // ================================================================

  private getCurrentValue(key: keyof UpgradeLevels, level: number): number {
    switch (key) {
      case 'stackSpeed': return getStackSpeedRate(level);
      case 'startingTower': return getStartingTower(level);
      case 'slotWindow': return getSlotWindow(level);
      case 'maxTowerBonus': return getMaxTowerBonus(level);
      case 'collectibleBoost': return getCollectibleBoost(level);
      default: return 0;
    }
  }

  private formatValue(key: keyof UpgradeLevels, value: number): string {
    switch (key) {
      case 'stackSpeed': return `${value.toFixed(2)} 层/s`;
      case 'startingTower': return `${value} 层`;
      case 'slotWindow': return `${value} 层容错`;
      case 'maxTowerBonus': return `+${value} 层`;
      case 'collectibleBoost': return `${Math.round(value * 100)}%`;
      default: return String(value);
    }
  }

  // ================================================================
  // Gold display
  // ================================================================

  private updateGoldDisplay(): void {
    const gold = this.goldSystem.getGold();
    this.goldText.setText(`💰 金币: ${gold}`);
  }

  // ================================================================
  // Navigation
  // ================================================================

  private openMetaSelect(): void {
    this.progressSystem.save();
    transitionTo(this, 'MetaSelectScene', {
      goldSystem: this.goldSystem,
      progressSystem: this.progressSystem,
    });
  }

  private startGame(): void {
    transitionTo(this, 'GameScene', {
      goldSystem: this.goldSystem,
      progressSystem: this.progressSystem,
    });
  }
}
