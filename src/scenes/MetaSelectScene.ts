// ============================================================
// MetaSelectScene.ts — Meta progression selection UI (GDD v3.4)
//
// Three-tab interface for character / skin / map selection.
// Cards show previews, prices, unlock/select states.
//
// Entry: scene.start('MetaSelectScene', { goldSystem, progressSystem })
// Exit:  scene.start('UpgradeScene', ...) or scene.start('GameScene', ...)
// ============================================================

import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../types';
import { GoldSystem } from '../systems/gold/GoldSystem';
import { ProgressSystem } from '../systems/progress/ProgressSystem';
import {
  CHARACTER_DEFS,
  CHARACTER_ORDER,
} from '../systems/progress/characters';
import { SKIN_DEFS, SKIN_ORDER } from '../systems/progress/skins';
import { MAP_DEFS, MAP_ORDER } from '../systems/progress/maps';
import type { CharacterId } from '../systems/progress/characters';
import type { SkinId } from '../systems/progress/skins';
import type { MapId } from '../systems/progress/maps';

// ---- Types ----

type TabId = 'character' | 'skin' | 'map';

interface MetaSelectData {
  goldSystem: GoldSystem;
  progressSystem: ProgressSystem;
}

// ---- Layout constants ----

const HEADER_Y = 30;
const TAB_Y = 70;
const TAB_H = 36;
const CARD_W = 340;
const CARD_H = 84;
const CARD_GAP = 8;
const CARD_X = (GAME_WIDTH - CARD_W) / 2;
const FIRST_CARD_Y = TAB_Y + TAB_H + 12;
const BOTTOM_BTN_Y = GAME_HEIGHT - 50;

// ================================================================

export class MetaSelectScene extends Phaser.Scene {
  private goldSystem!: GoldSystem;
  private progressSystem!: ProgressSystem;

  private activeTab: TabId = 'character';
  private goldText!: Phaser.GameObjects.Text;

  // Tab buttons
  private tabChar!: Phaser.GameObjects.Text;
  private tabSkin!: Phaser.GameObjects.Text;
  private tabMap!: Phaser.GameObjects.Text;

  // Card container (dynamic per tab)
  private cardElements: Phaser.GameObjects.GameObject[] = [];

  // Bottom buttons
  private backBtn!: Phaser.GameObjects.Text;
  private startBtn!: Phaser.GameObjects.Text;

  constructor() {
    super({ key: 'MetaSelectScene' });
  }

  // ================================================================
  // Phaser lifecycle
  // ================================================================

  init(data: MetaSelectData): void {
    this.goldSystem = data.goldSystem;
    this.progressSystem = data.progressSystem;
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#1a1a2e');

    // ---- Title + Gold display ----
    this.add
      .text(GAME_WIDTH / 2, HEADER_Y, '角色 / 皮肤 / 地图', {
        fontSize: '24px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffffff',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0)
      .setDepth(1);

    this.goldText = this.add
      .text(GAME_WIDTH / 2, HEADER_Y + 26, '', {
        fontSize: '16px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffd700',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0)
      .setDepth(1);
    this.updateGoldDisplay();

    // ---- Tab bar ----
    this.createTabs();

    // ---- Build initial tab content ----
    this.buildCards();

    // ---- Bottom buttons ----
    this.backBtn = this.add
      .text(GAME_WIDTH / 2 - 80, BOTTOM_BTN_Y, '[返回商店]', {
        fontSize: '20px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#aaaaaa',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(1)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.goBack())
      .on('pointerover', () => this.backBtn.setColor('#cccccc'))
      .on('pointerout', () => this.backBtn.setColor('#aaaaaa'));

    this.startBtn = this.add
      .text(GAME_WIDTH / 2 + 80, BOTTOM_BTN_Y, '[开始游戏]', {
        fontSize: '20px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#2ecc71',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(1)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.startGame())
      .on('pointerover', () => this.startBtn.setColor('#55ff88'))
      .on('pointerout', () => this.startBtn.setColor('#2ecc71'));

    // Listen for gold changes
    const goldHandler = () => {
      this.updateGoldDisplay();
      this.buildCards();
    };
    this.game.events.on('gold-changed', goldHandler);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off('gold-changed', goldHandler);
    });
  }

  // ================================================================
  // Tabs
  // ================================================================

  private createTabs(): void {
    const tabW = 80;
    const totalW = tabW * 3 + 20;
    const startX = (GAME_WIDTH - totalW) / 2;

    this.tabChar = this.makeTab(startX, TAB_Y, tabW, '角色', 'character');
    this.tabSkin = this.makeTab(startX + tabW + 10, TAB_Y, tabW, '皮肤', 'skin');
    this.tabMap = this.makeTab(startX + (tabW + 10) * 2, TAB_Y, tabW, '地图', 'map');
    this.updateTabHighlights();
  }

  private makeTab(x: number, y: number, w: number, label: string, tabId: TabId): Phaser.GameObjects.Text {
    return this.add
      .text(x + w / 2, y + TAB_H / 2, label, {
        fontSize: '16px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#aaaaaa',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(2)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.switchTab(tabId));
  }

  private switchTab(tabId: TabId): void {
    if (this.activeTab === tabId) return;
    this.activeTab = tabId;
    this.updateTabHighlights();
    this.buildCards();
  }

  private updateTabHighlights(): void {
    const active = '#ffffff';
    const inactive = '#888888';
    this.tabChar.setColor(this.activeTab === 'character' ? active : inactive);
    this.tabSkin.setColor(this.activeTab === 'skin' ? active : inactive);
    this.tabMap.setColor(this.activeTab === 'map' ? active : inactive);
  }

  // ================================================================
  // Card building (tab-aware)
  // ================================================================

  private buildCards(): void {
    this.clearCards();
    switch (this.activeTab) {
      case 'character':
        this.buildCharacterCards();
        break;
      case 'skin':
        this.buildSkinCards();
        break;
      case 'map':
        this.buildMapCards();
        break;
    }
  }

  private clearCards(): void {
    for (const el of this.cardElements) {
      el.destroy();
    }
    this.cardElements = [];
  }

  // ---- Character cards (GDD v3.4 §2) ----

  private buildCharacterCards(): void {
    const selectedId = this.progressSystem.getProgress().selectedCharacter as CharacterId;

    for (let i = 0; i < CHARACTER_ORDER.length; i++) {
      const id = CHARACTER_ORDER[i];
      const def = CHARACTER_DEFS[id];
      const y = FIRST_CARD_Y + i * (CARD_H + CARD_GAP);
      const isUnlocked = this.progressSystem.isUnlocked(id, this.progressSystem.getProgress().unlockedCharacters);
      const isSelected = id === selectedId;

      this.buildCharacterCard(def, i, y, isUnlocked, isSelected);
    }
  }

  private buildCharacterCard(
    def: { id: CharacterId; name: string; skillName: string; effectDesc: string; cost: number; icon: number },
    _index: number,
    cardY: number,
    isUnlocked: boolean,
    isSelected: boolean,
  ): void {
    // Card background
    const cardBg = this.add.graphics().setDepth(3);
    const bgColor = isSelected ? 0x2a4a3a : 0x2c3e50;
    cardBg.fillStyle(bgColor, 0.9);
    cardBg.fillRoundedRect(CARD_X, cardY, CARD_W, CARD_H, 12);
    if (isSelected) {
      cardBg.lineStyle(2, 0x2ecc71, 0.7);
      cardBg.strokeRoundedRect(CARD_X, cardY, CARD_W, CARD_H, 12);
    } else {
      cardBg.lineStyle(1, 0xffffff, 0.1);
      cardBg.strokeRoundedRect(CARD_X, cardY, CARD_W, CARD_H, 12);
    }

    // Color icon (small colored square)
    const iconGfx = this.add.graphics().setDepth(4);
    iconGfx.fillStyle(def.icon, 1);
    iconGfx.fillRoundedRect(CARD_X + 12, cardY + 16, 32, 32, 6);
    this.cardElements.push(iconGfx);

    // Name
    const nameText = this.add
      .text(CARD_X + 54, cardY + 14, def.name, {
        fontSize: '16px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setDepth(4);
    this.cardElements.push(nameText);

    // Skill name + effect
    const skillText = this.add
      .text(CARD_X + 54, cardY + 34, `${def.skillName}：${def.effectDesc}`, {
        fontSize: '11px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#aaaaaa',
      })
      .setDepth(4);
    this.cardElements.push(skillText);

    // Cost / status label
    const labelX = CARD_X + 54;
    const labelY = cardY + 54;
    if (def.cost === 0) {
      const freeLabel = this.add
        .text(labelX, labelY, '免费', {
          fontSize: '12px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#44ff44',
        })
        .setDepth(4);
      this.cardElements.push(freeLabel);
    } else if (!isUnlocked) {
      const costLabel = this.add
        .text(labelX, labelY, `💰 ${def.cost}`, {
          fontSize: '12px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#ffd700',
        })
        .setDepth(4);
      this.cardElements.push(costLabel);
    } else {
      const unlockedLabel = this.add
        .text(labelX, labelY, '已解锁', {
          fontSize: '12px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#44aa44',
        })
        .setDepth(4);
      this.cardElements.push(unlockedLabel);
    }

    // Action button
    this.buildActionBtn(CARD_X + CARD_W - 80, cardY + CARD_H / 2,
      def.cost, isUnlocked, isSelected,
      () => this.progressSystem.unlockCharacter(def.id),
      () => this.progressSystem.selectCharacter(def.id),
    );

    this.cardElements.push(cardBg);
  }

  // ---- Skin cards (GDD v3.4 §3) ----

  private buildSkinCards(): void {
    const selectedId = this.progressSystem.getProgress().selectedSkin as SkinId;

    for (let i = 0; i < SKIN_ORDER.length; i++) {
      const id = SKIN_ORDER[i];
      const def = SKIN_DEFS[id];
      const y = FIRST_CARD_Y + i * (CARD_H + CARD_GAP);
      const isUnlocked = this.progressSystem.isUnlocked(id, this.progressSystem.getProgress().unlockedSkins);
      const isSelected = id === selectedId;

      this.buildSkinCard(def, i, y, isUnlocked, isSelected);
    }
  }

  private buildSkinCard(
    def: { id: SkinId; name: string; cost: number; colors: { towerStart: number; towerEnd: number; playerTint: number; gateSafe: number; gateDanger: number } },
    _index: number,
    cardY: number,
    isUnlocked: boolean,
    isSelected: boolean,
  ): void {
    // Card background
    const cardBg = this.add.graphics().setDepth(3);
    const bgColor = isSelected ? 0x2a4a3a : 0x2c3e50;
    cardBg.fillStyle(bgColor, 0.9);
    cardBg.fillRoundedRect(CARD_X, cardY, CARD_W, CARD_H, 12);
    if (isSelected) {
      cardBg.lineStyle(2, 0x2ecc71, 0.7);
      cardBg.strokeRoundedRect(CARD_X, cardY, CARD_W, CARD_H, 12);
    } else {
      cardBg.lineStyle(1, 0xffffff, 0.1);
      cardBg.strokeRoundedRect(CARD_X, cardY, CARD_W, CARD_H, 12);
    }

    // Color preview blocks (4 blocks: towerStart, towerEnd, playerTint, gateSafe)
    const colors = [def.colors.towerStart, def.colors.towerEnd, def.colors.playerTint, def.colors.gateSafe];
    const blockSize = 14;
    const blockGap = 4;
    const previewX = CARD_X + 12;
    const previewY = cardY + 18;
    const previewGfx = this.add.graphics().setDepth(4);
    for (let j = 0; j < colors.length; j++) {
      const bx = previewX + j * (blockSize + blockGap);
      previewGfx.fillStyle(colors[j], 1);
      previewGfx.fillRoundedRect(bx, previewY, blockSize, blockSize, 3);
    }
    this.cardElements.push(previewGfx);

    // Name
    const nameText = this.add
      .text(previewX, previewY + 22, def.name, {
        fontSize: '16px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setDepth(4);
    this.cardElements.push(nameText);

    // Cost / status label
    const labelX = CARD_X + 12;
    const labelY = cardY + 62;
    if (def.cost === 0) {
      const freeLabel = this.add
        .text(labelX, labelY, '免费', {
          fontSize: '12px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#44ff44',
        })
        .setDepth(4);
      this.cardElements.push(freeLabel);
    } else if (!isUnlocked) {
      const costLabel = this.add
        .text(labelX, labelY, `💰 ${def.cost}`, {
          fontSize: '12px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#ffd700',
        })
        .setDepth(4);
      this.cardElements.push(costLabel);
    } else {
      const unlockedLabel = this.add
        .text(labelX, labelY, '已解锁', {
          fontSize: '12px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#44aa44',
        })
        .setDepth(4);
      this.cardElements.push(unlockedLabel);
    }

    // Action button
    this.buildActionBtn(CARD_X + CARD_W - 80, cardY + CARD_H / 2,
      def.cost, isUnlocked, isSelected,
      () => this.progressSystem.unlockSkin(def.id),
      () => this.progressSystem.selectSkin(def.id),
    );

    this.cardElements.push(cardBg);
  }

  // ---- Map cards (GDD v3.4 §4) ----

  private buildMapCards(): void {
    const selectedId = this.progressSystem.getProgress().selectedMap as MapId;

    for (let i = 0; i < MAP_ORDER.length; i++) {
      const id = MAP_ORDER[i];
      const def = MAP_DEFS[id];
      const y = FIRST_CARD_Y + i * (CARD_H + CARD_GAP);
      const isUnlocked = this.progressSystem.isUnlocked(id, this.progressSystem.getProgress().unlockedMaps);
      const isSelected = id === selectedId;

      this.buildMapCard(def, i, y, isUnlocked, isSelected);
    }
  }

  private buildMapCard(
    def: { id: MapId; name: string; cost: number; unlock: { gold: number; score: number }; palette: { skyTop: number; skyBottom: number; farMountain: number; nearMountain: number; cloud: number; road: number } },
    _index: number,
    cardY: number,
    isUnlocked: boolean,
    isSelected: boolean,
  ): void {
    // Card background
    const cardBg = this.add.graphics().setDepth(3);
    const bgColor = isSelected ? 0x2a4a3a : 0x2c3e50;
    cardBg.fillStyle(bgColor, 0.9);
    cardBg.fillRoundedRect(CARD_X, cardY, CARD_W, CARD_H, 12);
    if (isSelected) {
      cardBg.lineStyle(2, 0x2ecc71, 0.7);
      cardBg.strokeRoundedRect(CARD_X, cardY, CARD_W, CARD_H, 12);
    } else {
      cardBg.lineStyle(1, 0xffffff, 0.1);
      cardBg.strokeRoundedRect(CARD_X, cardY, CARD_W, CARD_H, 12);
    }

    // Color preview blocks (4 blocks: skyTop, skyBottom, cloud, road)
    const paletteColors = [def.palette.skyTop, def.palette.skyBottom, def.palette.cloud, def.palette.road];
    const blockSize = 14;
    const blockGap = 4;
    const previewX = CARD_X + 12;
    const previewY = cardY + 18;
    const previewGfx = this.add.graphics().setDepth(4);
    for (let j = 0; j < paletteColors.length; j++) {
      const bx = previewX + j * (blockSize + blockGap);
      previewGfx.fillStyle(paletteColors[j], 1);
      previewGfx.fillRoundedRect(bx, previewY, blockSize, blockSize, 3);
    }
    this.cardElements.push(previewGfx);

    // Name
    const nameText = this.add
      .text(previewX, previewY + 22, def.name, {
        fontSize: '16px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setDepth(4);
    this.cardElements.push(nameText);

    // Unlock condition label
    const labelX = CARD_X + 12;
    const labelY = cardY + 62;
    if (def.cost === 0) {
      const freeLabel = this.add
        .text(labelX, labelY, '免费', {
          fontSize: '12px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#44ff44',
        })
        .setDepth(4);
      this.cardElements.push(freeLabel);
    } else if (!isUnlocked) {
      const totalScore = this.progressSystem.getTotalScore();
      const scoreMet = totalScore >= def.unlock.score;
      const condText = scoreMet
        ? `分数达标! (${totalScore}/${def.unlock.score})`
        : `需 ${def.unlock.score} 分 或 💰${def.unlock.gold}`;
      const condColor = scoreMet ? '#44ff44' : '#aaaaaa';
      const condLabel = this.add
        .text(labelX, labelY, condText, {
          fontSize: '11px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: condColor,
        })
        .setDepth(4);
      this.cardElements.push(condLabel);
    } else {
      const unlockedLabel = this.add
        .text(labelX, labelY, '已解锁', {
          fontSize: '12px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#44aa44',
        })
        .setDepth(4);
      this.cardElements.push(unlockedLabel);
    }

    // Action button
    this.buildMapActionBtn(CARD_X + CARD_W - 80, cardY + CARD_H / 2,
      def, isUnlocked, isSelected,
      () => this.progressSystem.unlockMap(def.id),
      () => this.progressSystem.selectMap(def.id),
    );

    this.cardElements.push(cardBg);
  }

  // ---- Shared action button builder ----

  private buildActionBtn(
    btnX: number,
    btnY: number,
    cost: number,
    isUnlocked: boolean,
    isSelected: boolean,
    onUnlock: () => boolean,
    onSelect: () => void,
  ): void {
    if (isSelected) {
      const selectedBtn = this.add
        .text(btnX, btnY, '已选中', {
          fontSize: '14px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#2ecc71',
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setDepth(4);
      this.cardElements.push(selectedBtn);
      return;
    }

    if (isUnlocked) {
      const selectBtn = this.add
        .text(btnX, btnY, '[选择]', {
          fontSize: '14px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#3498db',
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setDepth(4)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          onSelect();
          this.buildCards();
        })
        .on('pointerover', () => selectBtn.setColor('#5dade2'))
        .on('pointerout', () => selectBtn.setColor('#3498db'));
      this.cardElements.push(selectBtn);
      return;
    }

    // Not unlocked — check affordability
    if (cost === 0) {
      const unlockBtn = this.add
        .text(btnX, btnY, '[解锁]', {
          fontSize: '14px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#ffd700',
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setDepth(4)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          onUnlock();
          this.buildCards();
        })
        .on('pointerover', () => unlockBtn.setColor('#ffec8b'))
        .on('pointerout', () => unlockBtn.setColor('#ffd700'));
      this.cardElements.push(unlockBtn);
      return;
    }

    const gold = this.goldSystem.getGold();
    if (gold >= cost) {
      const unlockBtn = this.add
        .text(btnX, btnY, `[解锁 💰${cost}]`, {
          fontSize: '13px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#ffd700',
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setDepth(4)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          onUnlock();
          this.buildCards();
        })
        .on('pointerover', () => unlockBtn.setColor('#ffec8b'))
        .on('pointerout', () => unlockBtn.setColor('#ffd700'));
      this.cardElements.push(unlockBtn);
    } else {
      const deficit = cost - gold;
      const lockedBtn = this.add
        .text(btnX, btnY, `还差 ${deficit}`, {
          fontSize: '13px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#ff6666',
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setDepth(4);
      this.cardElements.push(lockedBtn);
    }
  }

  /**
   * Map-specific action button — supports dual unlock (score OR gold).
   */
  private buildMapActionBtn(
    btnX: number,
    btnY: number,
    def: { id: MapId; name: string; cost: number; unlock: { gold: number; score: number } },
    isUnlocked: boolean,
    isSelected: boolean,
    onUnlock: () => boolean,
    onSelect: () => void,
  ): void {
    if (isSelected) {
      const selectedBtn = this.add
        .text(btnX, btnY, '已选中', {
          fontSize: '14px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#2ecc71',
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setDepth(4);
      this.cardElements.push(selectedBtn);
      return;
    }

    if (isUnlocked) {
      const selectBtn = this.add
        .text(btnX, btnY, '[选择]', {
          fontSize: '14px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#3498db',
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setDepth(4)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          onSelect();
          this.buildCards();
        })
        .on('pointerover', () => selectBtn.setColor('#5dade2'))
        .on('pointerout', () => selectBtn.setColor('#3498db'));
      this.cardElements.push(selectBtn);
      return;
    }

    // Not unlocked — check dual conditions
    const totalScore = this.progressSystem.getTotalScore();
    const scoreMet = totalScore >= def.unlock.score;
    const gold = this.goldSystem.getGold();

    if (scoreMet) {
      // Score threshold met — unlock without spending gold
      const unlockBtn = this.add
        .text(btnX, btnY, '[解锁(分数)]', {
          fontSize: '12px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#44ff44',
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setDepth(4)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          onUnlock();
          this.buildCards();
        })
        .on('pointerover', () => unlockBtn.setColor('#88ff88'))
        .on('pointerout', () => unlockBtn.setColor('#44ff44'));
      this.cardElements.push(unlockBtn);
    } else if (gold >= def.unlock.gold && def.unlock.gold > 0) {
      const unlockBtn = this.add
        .text(btnX, btnY, `[解锁 💰${def.unlock.gold}]`, {
          fontSize: '12px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#ffd700',
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setDepth(4)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          onUnlock();
          this.buildCards();
        })
        .on('pointerover', () => unlockBtn.setColor('#ffec8b'))
        .on('pointerout', () => unlockBtn.setColor('#ffd700'));
      this.cardElements.push(unlockBtn);
    } else {
      const deficit = `需分${def.unlock.score}或金${def.unlock.gold}`;
      const lockedBtn = this.add
        .text(btnX, btnY, deficit, {
          fontSize: '10px',
          fontFamily: "'Segoe UI', Arial, sans-serif",
          color: '#ff6666',
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setDepth(4);
      this.cardElements.push(lockedBtn);
    }
  }

  // ================================================================
  // Gold display
  // ================================================================

  private updateGoldDisplay(): void {
    const gold = this.goldSystem.getGold();
    const totalScore = this.progressSystem.getTotalScore();
    this.goldText.setText(`💰 金币: ${gold}    ⭐ 总分: ${totalScore}`);
  }

  // ================================================================
  // Navigation
  // ================================================================

  private goBack(): void {
    this.progressSystem.save();
    this.scene.start('UpgradeScene', {
      goldSystem: this.goldSystem,
      progressSystem: this.progressSystem,
    });
  }

  private startGame(): void {
    this.progressSystem.save();
    this.scene.start('GameScene', {
      goldSystem: this.goldSystem,
      progressSystem: this.progressSystem,
    });
  }
}
