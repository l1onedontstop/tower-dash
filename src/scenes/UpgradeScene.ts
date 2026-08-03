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
import { GAME_WIDTH, GAME_HEIGHT } from '../types';
import { GoldSystem } from '../systems/gold/GoldSystem';
import { ProgressSystem, UpgradeLevels } from '../systems/progress/ProgressSystem';
import { UPGRADES, UpgradeMeta, MAX_UPGRADE_LEVEL, costForLevel } from '../systems/progress/upgrades';
import {
  getStackSpeedRate,
  getStartingTower,
  getPerfectWindow,
  getMaxTowerBonus,
  getCollectibleBoost,
} from '../systems/progress/ProgressSystem';

// ── Layout ──────────────────────────────────────────────────

const CARD_W = 340;
const CARD_H = 72;
const CARD_GAP = 10;
const CARD_X = GAME_WIDTH / 2 - CARD_W / 2;
const FIRST_CARD_Y = 100;
const PAD = 12;

const UPGRADE_ORDER: (keyof UpgradeLevels)[] = [
  'stackSpeed',
  'startingTower',
  'perfectWindow',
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
  private backBtn!: Phaser.GameObjects.Text;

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
    // Background
    this.cameras.main.setBackgroundColor('#1a1a2e');

    // Title
    this.add
      .text(GAME_WIDTH / 2, 30, '升级商店', {
        fontSize: '28px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffffff',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0)
      .setDepth(1);

    // Gold display
    this.goldText = this.add
      .text(GAME_WIDTH / 2, 68, '', {
        fontSize: '20px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffd700',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0)
      .setDepth(1);

    this.updateGoldDisplay();

    // Build upgrade cards
    this.buildCards();

    // V3.4: Meta selection button (character/skin/map)
    const metaBtn = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 72, '[角色/皮肤/地图]', {
        fontSize: '18px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffd700',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(1)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.openMetaSelect())
      .on('pointerover', () => metaBtn.setColor('#ffec8b'))
      .on('pointerout', () => metaBtn.setColor('#ffd700'));

    // Back button at bottom
    this.backBtn = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 40, '[开始游戏]', {
        fontSize: '24px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#2ecc71',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(1)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.startGame())
      .on('pointerover', () => this.backBtn.setColor('#55ff88'))
      .on('pointerout', () => this.backBtn.setColor('#2ecc71'));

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

    // Card background
    const cardBg = this.add.graphics().setDepth(2);
    cardBg.fillStyle(isMaxed ? 0x3d3d1a : 0x2c3e50, 0.9);
    cardBg.fillRoundedRect(cardX, cardY, CARD_W, CARD_H, 12);
    cardBg.lineStyle(1, 0xffffff, 0.1);
    cardBg.strokeRoundedRect(cardX, cardY, CARD_W, CARD_H, 12);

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

    // Description
    const descText = this.add
      .text(cardX + PAD + 40, cardY + PAD + 16, meta.description, {
        fontSize: '11px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#aaaaaa',
      })
      .setDepth(3);

    // Current value
    const valText = this.add
      .text(cardX + PAD, cardY + PAD + 16, this.formatValue(key, currentValue), {
        fontSize: '12px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setDepth(3);

    // Next value preview (if not maxed)
    if (!isMaxed) {
      const nextValStr = `→ ${this.formatValue(key, nextValue)}`;
      const nextText = this.add
        .text(cardX + PAD + 70, cardY + PAD + 16, nextValStr, {
          fontSize: '11px',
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

    // Level fraction
    const fracText = this.add
      .text(barBgX + barW + 4, barBgY - 4, `${level}/${MAX_UPGRADE_LEVEL}`, {
        fontSize: '9px',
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
        // Show deficit
        const deficit = nextCost - this.goldSystem.getGold();
        const deficitText = this.add
          .text(btnX, btnY - 14, `还差 ${deficit}`, {
            fontSize: '10px',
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
      case 'perfectWindow': return getPerfectWindow(level);
      case 'maxTowerBonus': return getMaxTowerBonus(level);
      case 'collectibleBoost': return getCollectibleBoost(level);
      default: return 0;
    }
  }

  private formatValue(key: keyof UpgradeLevels, value: number): string {
    switch (key) {
      case 'stackSpeed': return `${value.toFixed(2)} 层/s`;
      case 'startingTower': return `${value} 层`;
      case 'perfectWindow': return `${value} 层容错`;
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
    this.scene.start('MetaSelectScene', {
      goldSystem: this.goldSystem,
      progressSystem: this.progressSystem,
    });
  }

  private startGame(): void {
    this.scene.start('GameScene', {
      goldSystem: this.goldSystem,
      progressSystem: this.progressSystem,
    });
  }
}
