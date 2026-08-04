import Phaser from 'phaser';
import { InputSystem } from '../systems/input/InputSystem';
import { ScoreSystem } from '../systems/score/ScoreSystem';
import { AudioSystem } from '../systems/audio/AudioSystem';
import { PhysicsSystem } from '../systems/physics/PhysicsSystem';
import { GAME_WIDTH, GAME_HEIGHT, GameEvents } from '../types';
import { Player } from '../game/player';
import { GateManager } from '../game/gates';
import { GateRhythm, GateHeightConstraints } from '../game/gateRhythm';
import { CollectibleManager } from '../game/collectibles';
import {
  PIXELS_PER_UNIT,
  PLAYER_SCREEN_X,
  PLAYER_WIDTH,
  PLAYER_HEIGHT,
  ROAD_Y,
  GROUND_Y,
  TOWER_LAYER_HEIGHT,
  TOWER_LAYER_WIDTH,
  GATE_VISUAL_WIDTH,
  GATE_POST_WIDTH,
  COLLECTIBLE_SIZE,
  SPAWN_LOOK_AHEAD,
  CLEANUP_LEFT_MARGIN,
  SCORE_GATE_NORMAL,
  SCORE_GATE_PERFECT,
  SCORE_COLLECTIBLE_SMALL,
  SCORE_COLLECTIBLE_LARGE,
  SCORE_COLLECTIBLE_COMBO,
  SCORE_DISTANCE_PER_UNIT,
  SCORE_REMAINING_TOWER_MULT,
  SCORE_COMBO_MULT,
  FIRST_GATE_DISTANCE,
  DASH_BURST_DURATION,
  SFX,
  BGM_GAMEPLAY,
  getMaxTower,
  getStackRate,
  getSlotWindow,
  getCollectibleBoost,
  TUTORIAL_GATE_COUNT,
  TUTORIAL_WINDOW_NARROW,
} from '../game/constants';
import { COLORS, towerBlockColor } from '../visuals/Theme';
import {
  createTowerBlock,
  createPlayerTexture,
  createRoadTile,
  createParticleDot,
  createParticleShard,
  createCollectibleSmall,
  createCollectibleLarge,
  createCollectibleCombo,
} from '../visuals/TextureFactory';
import * as Juice from '../visuals/Juice';
import { Hud } from '../ui/Hud';
import { SlotIndicator } from '../ui/SlotIndicator';
import { TutorialHints, HintContext } from '../ui/TutorialHints';
import { GameOverPanel, ScoreBreakdown } from '../ui/GameOverPanel';
import { GoldSystem } from '../systems/gold/GoldSystem';
import { ProgressSystem } from '../systems/progress/ProgressSystem';
import { getStartingTower } from '../systems/progress/ProgressSystem';
import { transitionTo, fadeIn } from '../ui/SceneTransitions';
import { getSlotWindowBonus, getDashBurstBonus, getStackRateBonus, getCollectibleMult, getCharacterColors } from '../systems/progress/characters';
import { getSkinColors } from '../systems/progress/skins';
import { getMapPalette } from '../systems/progress/maps';
import type { CharacterId, CharacterColors } from '../systems/progress/characters';
import type { SkinId } from '../systems/progress/skins';
import type { MapId } from '../systems/progress/maps';
import type { SkinColors } from '../systems/progress/skins';
import type { MapPalette } from '../systems/progress/maps';
import type { CollectibleData } from '../types';

/**
 * GameScene — Tower Dash main gameplay scene.
 *
 * Phase 4 integration: TextureFactory textures + Juice effects + HUD + audio.
 */
export class GameScene extends Phaser.Scene {
  // ---- Systems ----
  inputSystem!: InputSystem;
  scoreSystem!: ScoreSystem;
  audioSystem!: AudioSystem;
  physicsSystem!: PhysicsSystem;

  // ---- Core gameplay state ----
  private player!: Player;
  private gateManager!: GateManager;
  private gateRhythm!: GateRhythm;
  private collectibleManager!: CollectibleManager;
  private distance: number = 0;
  private nextGateSpawnDist: number = 0;
  private gameOver: boolean = false;
  private restartAllowed: boolean = false;
  private gameStarted: boolean = false;
  private gatesPassed: number = 0;
  private lastDistanceScoreInt: number = 0;

  // ---- Parallax background ----
  private mountainFarGfx!: Phaser.GameObjects.Graphics;
  private mountainNearGfx!: Phaser.GameObjects.Graphics;
  private cloudGfx!: Phaser.GameObjects.Graphics;
  private cloudNearGfx!: Phaser.GameObjects.Graphics;

  // ---- Texture-based visuals ----
  private roadTile!: Phaser.GameObjects.TileSprite;
  private playerSprite!: Phaser.GameObjects.Sprite;
  private towerSprites: Phaser.GameObjects.Sprite[] = [];
  private gateGfx!: Phaser.GameObjects.Graphics;
  private gateNumberTexts: Phaser.GameObjects.Text[] = [];
  private collectibleSprites: Map<string, Phaser.GameObjects.Sprite> = new Map();

  // ---- Juice ----
  private dashTrailHandle: { update: () => void; stop: () => void } | null = null;
  private lastTowerInt: number = 0;
  private slowMoRestore: (() => void) | null = null;
  private lastStackSfxTime: number = 0;

  // ---- V3.2: Near-miss tracker (throttle "差一点!" to once per 1.5s) ----
  private lastNearMissTime: number = 0;
  /** v3.8: throttle for the DASH_STACK auto-stop "release" hint. */
  private lastDashStackHintTime: number = 0;

  // ---- HUD ----
  private hud!: Hud;

  // ---- Tutorial hints (GDD §3.4) ----
  private tutorialHints!: TutorialHints;

  private hintText!: Phaser.GameObjects.Text;

  // ---- V3 Economy systems ----
  private goldSystem!: GoldSystem;
  private progressSystem!: ProgressSystem;

  // ---- V3.4 Meta-progression state (read once at start) ----
  private selectedCharId!: CharacterId;
  private selectedSkinId!: SkinId;
  private selectedMapId!: MapId;
  private selectedCharColors!: CharacterColors;
  private selectedSkinColors!: SkinColors;
  private selectedMapPalette!: MapPalette;

  // ---- V3.2 Slot window indicator ----
  private slotIndicator!: SlotIndicator;
  private lastGoldEarned: number = 0;

  // ---- V3-A: Track remaining tower after each gate pass for rPrev constraint ----
  private lastRemainingAfterPass: number = 3;

  // ---- Game-over panel (GDD §3.3) ----
  private gameOverPanel!: GameOverPanel;

  // ---- Old Game-over UI (kept for fallback) ----
  private goOverlay!: Phaser.GameObjects.Rectangle;
  private goPanel!: Phaser.GameObjects.Graphics;
  private goTitle!: Phaser.GameObjects.Text;
  private goScoreText!: Phaser.GameObjects.Text;
  private goHighScoreText!: Phaser.GameObjects.Text;
  private goGatesText!: Phaser.GameObjects.Text;
  private goRetryText!: Phaser.GameObjects.Text;

  // ---- Score breakdown tracking (for game-over panel) ----
  private statsGatesPassed: number = 0;
  private statsPerfectGates: number = 0;
  private statsMaxCombo: number = 0;
  private statsCollectiblesCollected: number = 0;
  private statsSmallCollectibles: number = 0;
  private statsLargeCollectibles: number = 0;
  private statsComboScore: number = 0;
  private statsDistanceAtGameOver: number = 0;
  private statsRemainingTower: number = 0;

  // ---- Tutorial flags ----
  private tutorialStepCompleted: number = 0; // 0=not started, 1-3=steps done

  // ---- Floating score popups ----
  private floatingTexts: Phaser.GameObjects.Text[] = [];

  constructor() {
    super({ key: 'GameScene' });
  }

  // ---- V3.4 Meta-progression helpers ----

  /** Slot window with character skill bonus applied. */
  private effectiveSlotWindow(upgradeLevel: number): number {
    return getSlotWindow(upgradeLevel) + getSlotWindowBonus(this.selectedCharId);
  }

  /**
   * Slot window for a freshly-spawned gate. Tightened on the 2nd and 3rd gates
   * of the tutorial segment (polish #1) so a fresh run teaches the "can't hold
   * forever" reflex. Gate 1 keeps the full window — GDD guarantees a brand-new
   * player clears the first gate, so it must stay forgiving.
   */
  private slotWindowForGate(): number {
    const base = this.effectiveSlotWindow(
      this.progressSystem.getUpgradeLevel('slotWindow'),
    );
    // Gate index is 0-based: 1, 2 are the 2nd/3rd gates (heights 4/5).
    if (
      this.gateRhythm.gatesGenerated >= 1 &&
      this.gateRhythm.gatesGenerated < TUTORIAL_GATE_COUNT
    ) {
      return Math.max(1, base - TUTORIAL_WINDOW_NARROW);
    }
    return base;
  }

  /** Slot window of the next (first unpassed) gate — for HUD/auto-stop/hints. */
  private nextGateSlotWindow(): number {
    for (const gate of this.gateManager.gates) {
      if (!gate.passed) {
        return gate.slotWindow ?? this.effectiveSlotWindow(
          this.progressSystem.getUpgradeLevel('slotWindow'),
        );
      }
    }
    return this.effectiveSlotWindow(this.progressSystem.getUpgradeLevel('slotWindow'));
  }

  /** Stack rate with character skill bonus applied. */
  private effectiveStackRate(upgradeLevel: number): number {
    return getStackRate(upgradeLevel) + getStackRateBonus(this.selectedCharId);
  }

  // ================================================================
  // CREATE
  // ================================================================

  create(data?: { goldSystem?: GoldSystem; progressSystem?: ProgressSystem }): void {
    // v38: soft reveal when arriving via a scene transition (or first boot)
    fadeIn(this);

    // ---- Init systems ----
    this.inputSystem = new InputSystem(this);
    this.scoreSystem = new ScoreSystem(this.game);
    this.audioSystem = new AudioSystem(this);
    this.physicsSystem = new PhysicsSystem(this);
    this.physicsSystem.setGravity(0, 0);

    // ---- Init V3 economy systems (carry over from UpgradeScene, or create new) ----
    if (data?.goldSystem && data?.progressSystem) {
      this.goldSystem = data.goldSystem;
      this.progressSystem = data.progressSystem;
    } else {
      this.goldSystem = new GoldSystem(this.game);
      this.progressSystem = new ProgressSystem(this.goldSystem);
    }

    // ---- V3.4: Read meta-progression selections ----
    const selChar = this.progressSystem.getSelectedCharacter();
    this.selectedCharId = selChar.id;
    this.selectedCharColors = getCharacterColors(this.selectedCharId);
    const selSkin = this.progressSystem.getSelectedSkin();
    this.selectedSkinId = selSkin.id;
    this.selectedSkinColors = getSkinColors(this.selectedSkinId);
    const selMap = this.progressSystem.getSelectedMap();
    this.selectedMapId = selMap.id;
    this.selectedMapPalette = getMapPalette(this.selectedMapId);

    // ---- Init game state ----
    this.player = new Player();
    this.gateManager = new GateManager();
    this.gateRhythm = new GateRhythm();
    this.collectibleManager = new CollectibleManager();
    this.distance = 0;
    this.nextGateSpawnDist = FIRST_GATE_DISTANCE;
    this.gameOver = false;
    this.gameStarted = false;
    this.gatesPassed = 0;
    this.lastDistanceScoreInt = 0;
    this.lastTowerInt = 0;
    this.scoreSystem.reset();

    // ---- V3: Set starting tower from upgrade level ----
    const startTowerLevel = this.progressSystem.getUpgradeLevel('startingTower');
    const startTower = getStartingTower(startTowerLevel);
    this.player.towerHeight = startTower;

    // ---- Reset score breakdown stats ----
    this.statsGatesPassed = 0;
    this.statsPerfectGates = 0;
    this.statsMaxCombo = 0;
    this.statsCollectiblesCollected = 0;
    this.statsSmallCollectibles = 0;
    this.statsLargeCollectibles = 0;
    this.statsComboScore = 0;
    this.statsDistanceAtGameOver = 0;
    this.statsRemainingTower = 0;
    this.tutorialStepCompleted = 0;
    this.lastRemainingAfterPass = 3;
    this.lastGoldEarned = 0;

    this.floatingTexts = [];
    this.collectibleSprites = new Map();
    this.towerSprites = [];
    this.gateNumberTexts = [];
    this.dashTrailHandle = null;
    this.slowMoRestore = null;

    // ---- Generate all textures ----
    this.generateTextures();

    // ---- Visual layers (draw order: sky → mountains → clouds → road → gate → collectible → tower → player) ----
    this.createBackground();
    this.createRoad();
    this.gateGfx = this.add.graphics().setDepth(1);
    // Collectible sprites are depth 2, created dynamically
    // Tower sprites are depth 3, created dynamically
    this.createPlayerSprite();

    // ---- Input ----
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.gameOver) {
        // v38b: taps on the panel's action buttons are consumed by them — don't
        // also restart the run (the plugin-level handler fires for every tap).
        if (this.gameOverPanel.isOverActionButton(pointer)) return;
        if (!this.restartAllowed) return;
        this.restartGame();
        return;
      }
      if (!this.gameStarted) {
        this.gameStarted = true;
        this.audioSystem.playBgm(BGM_GAMEPLAY);
        this.tweens.add({
          targets: this.hintText,
          alpha: 0,
          duration: 300,
          onComplete: () => this.hintText.setVisible(false),
        });
      }
      this.player.onPointerDown();
      // Tutorial: notify on hold
      this.tutorialHints.onPlayerHold();
      if (this.player.isHolding) {
        // Pitch rises with tower height for tension; throttle SFX to prevent overlap
        const now = this.time.now;
        if (now - this.lastStackSfxTime > 80) {
          const maxTower = this.player.maxTower;
          const rate = 0.8 + (this.player.towerHeight / maxTower) * 0.6;
          this.audioSystem.playSfx(SFX.STACK, { rate });
          this.lastStackSfxTime = now;
        }
      }
    });

    this.input.on('pointerup', () => {
      if (this.gameOver) return;
      const wasStacking = this.player.isHolding;
      this.player.onPointerUp();
      if (wasStacking && this.player.isDashing) {
        // GDD 7.3: 2-3 frame windup squash before dash burst
        this.playerSprite.setScale(0.85, 1.2); // Compress like a spring
        this.tweens.add({
          targets: this.playerSprite,
          scaleX: 1.25,
          scaleY: 0.8,
          duration: 60, // ~3-4 frames at 60fps
          ease: 'Quad.easeIn',
          onComplete: () => {
            // Stretch into dash pose
            this.tweens.add({
              targets: this.playerSprite,
              scaleX: 1.15,
              scaleY: 0.9,
              duration: 80,
              ease: 'Quad.easeOut',
            });
          },
        });
        this.audioSystem.playSfx(SFX.DASH, { rate: 1.1 });
        this.startDashTrail();
      }
    });

    // ---- HUD ----
    this.hud = Hud.attach(this);

    // ---- V3.2 Slot window indicator (shows the next gate's safe window) ----
    this.slotIndicator = SlotIndicator.attach(this);

    // ---- Tutorial hints (GDD §3.4) ----
    this.tutorialHints = new TutorialHints(this);

    // v38 E2: hint text moved below the tutorial line (was overlapping at 502)
    // and hidden entirely during the first-session tutorial, which owns the
    // teaching copy.
    this.hintText = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 130, '按住堆塔　松手冲刺', {
        fontSize: '20px',
        color: '#aaaaaa',
        fontFamily: 'Arial, sans-serif',
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(10);

    // ---- V3: First-session tutorial check (GDD §3.2) ----
    if (!this.progressSystem.tutorialCompleted) {
      this.tutorialHints.startTutorial();
      this.hintText.setVisible(false);
    }

    // ---- Game-over panel (GDD §3.3) ----
    this.gameOverPanel = new GameOverPanel(this);
    this.gameOverPanel.onRetry(() => this.restartGame());
    this.gameOverPanel.onShop(() => this.openUpgradeShop());

    // ---- Old Game-over UI (hidden, kept as fallback) ----
    this.createGameOverUI();
  }

  // ================================================================
  // TEXTURE GENERATION
  // ================================================================

  private generateTextures(): void {
    // Generate textures with dimensions matching gameplay constants
    createTowerBlock(this, TOWER_LAYER_WIDTH, TOWER_LAYER_HEIGHT);
    createPlayerTexture(this, PLAYER_WIDTH, PLAYER_HEIGHT);
    // v38: road color baked into the tile texture (keyed per color)
    createRoadTile(this, this.selectedMapPalette.road);
    createParticleDot(this);
    createParticleShard(this);
    createCollectibleSmall(this, COLLECTIBLE_SIZE);
    createCollectibleLarge(this, Math.round(COLLECTIBLE_SIZE * 1.2));
    createCollectibleCombo(this, COLLECTIBLE_SIZE);
  }

  // ================================================================
  // VISUAL SETUP — Parallax Background
  // ================================================================

  private createBackground(): void {
    const pal = this.selectedMapPalette;
    // Sky gradient: top→bottom (uses map palette)
    const sky = this.add.graphics().setDepth(-1);
    const steps = 40;
    const stepH = ROAD_Y / steps;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const r = Phaser.Math.Interpolation.Linear([
        (pal.skyTop >> 16) & 0xff,
        (pal.skyBottom >> 16) & 0xff,
      ], t);
      const g = Phaser.Math.Interpolation.Linear([
        (pal.skyTop >> 8) & 0xff,
        (pal.skyBottom >> 8) & 0xff,
      ], t);
      const b = Phaser.Math.Interpolation.Linear([
        pal.skyTop & 0xff,
        pal.skyBottom & 0xff,
      ], t);
      const color = (r << 16) | (g << 8) | b;
      sky.fillStyle(color, 1);
      sky.fillRect(0, i * stepH, GAME_WIDTH, stepH + 1);
    }

    // Far mountains — low alpha, slow parallax (*0.3)
    this.mountainFarGfx = this.add.graphics().setDepth(-0.8);
    this.drawMountainRange(this.mountainFarGfx, pal.farMountain, 0.3, ROAD_Y + 20, 80, 180, 5);

    // Near mountains — medium alpha, fast parallax (*0.6)
    this.mountainNearGfx = this.add.graphics().setDepth(-0.5);
    this.drawMountainRange(this.mountainNearGfx, pal.nearMountain, 0.45, ROAD_Y + 40, 60, 120, 7);

    // Clouds — far layer at alpha 0.3 (uses map palette cloud tint)
    this.cloudGfx = this.add.graphics().setDepth(-0.3);
    this.drawClouds(this.cloudGfx, pal.cloud);

    // v38 E4: sun glow ball — fills the empty mid-sky, gentle ±4px breathing.
    // Anchor the graphics at the sun's position and draw circles at local (0,0)
    // so the y-tween only bobs the sun 150↔154 — NOT the whole graphics 0↔154
    // (that bug made the sun drift down into the game-over panel area).
    const sun = this.add.graphics().setDepth(-0.9);
    sun.setPosition(300, 150);
    sun.fillStyle(0xfff6d5, 0.9);
    sun.fillCircle(0, 0, 28);
    sun.fillStyle(0xfff6d5, 0.35);
    sun.fillCircle(0, 0, 48);
    this.tweens.add({
      targets: sun,
      y: 154,
      duration: 2000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // v38 E4: second cloud layer lower in the sky (fills the lower mid-screen),
    // slightly larger and faster parallax than the far layer.
    this.cloudNearGfx = this.add.graphics().setDepth(-0.15);
    this.drawClouds(this.cloudNearGfx, pal.cloud, 150);

    // v38 B.4: horizon light band — a soft white haze just above the road that
    // separates the sky/mountains edge and adds atmospheric depth. Drawn above
    // both mountain layers so it hazes their bases.
    const horizon = this.add.graphics().setDepth(-0.45);
    const bandH = 60;
    const strips = 8;
    for (let i = 0; i < strips; i++) {
      const t = i / strips;
      horizon.fillStyle(0xffffff, 0.12 * (1 - t));
      horizon.fillRect(0, ROAD_Y - bandH + i * (bandH / strips), GAME_WIDTH, bandH / strips + 1);
    }
    horizon.lineStyle(2, 0xffffff, 0.2);
    horizon.lineBetween(0, ROAD_Y, GAME_WIDTH, ROAD_Y);
  }

  private drawMountainRange(
    gfx: Phaser.GameObjects.Graphics,
    color: number,
    alpha: number,
    baseY: number,
    minH: number,
    maxH: number,
    peaks: number,
  ): void {
    gfx.clear();
    const totalW = GAME_WIDTH * 2.5;
    const totalPeaks = peaks * 2 + 1;

    // Generate peak points with heights
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= totalPeaks; i++) {
      const x = -GAME_WIDTH * 0.5 + (totalW / totalPeaks) * i;
      const h = minH + Math.random() * (maxH - minH);
      pts.push({ x, y: baseY - h });
    }

    // Sample smooth Bezier ridge from generated points
    const samples: { x: number; y: number }[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const mx = (a.x + b.x) / 2;
      // Control point pulls the curve above the midpoint for a rounded hump
      const cpY = Math.min(a.y, b.y) - 10;
      const cpX = mx;
      const curve = new Phaser.Curves.QuadraticBezier(
        new Phaser.Math.Vector2(a.x, a.y),
        new Phaser.Math.Vector2(cpX, cpY),
        new Phaser.Math.Vector2(b.x, b.y),
      );
      const segSamples = curve.getPoints(12);
      for (const p of segSamples) {
        samples.push(p);
      }
    }

    gfx.fillStyle(color, alpha);
    gfx.beginPath();
    gfx.moveTo(pts[0].x - 40, baseY);
    for (const p of samples) {
      gfx.lineTo(p.x, p.y);
    }
    gfx.lineTo(pts[pts.length - 1].x + 40, baseY);
    gfx.lineTo(pts[0].x - 40, baseY);
    gfx.closePath();
    gfx.fillPath();
  }

  private drawClouds(
    gfx: Phaser.GameObjects.Graphics,
    tintColor?: number,
    yOffset = 0,
  ): void {
    gfx.clear();
    const cloudColor = tintColor ?? COLORS.BG_CLOUD;
    gfx.fillStyle(cloudColor, yOffset ? 0.4 : 0.35);

    // Fixed cloud positions — each cloud is 2-3 flat overlapping ellipses
    const clouds = [
      { x: 60, y: 95, rw: 26, rh: 15 },
      { x: 190, y: 65, rw: 32, rh: 18 },
      { x: 330, y: 120, rw: 22, rh: 12 },
      { x: 470, y: 80, rw: 28, rh: 16 },
      { x: 590, y: 140, rw: 24, rh: 14 },
      { x: 110, y: 190, rw: 20, rh: 11 },
      { x: 410, y: 205, rw: 26, rh: 15 },
      { x: 660, y: 170, rw: 22, rh: 13 },
    ];

    for (const c of clouds) {
      const cy = c.y + yOffset;
      // Main body: wide flat ellipse
      gfx.fillEllipse(c.x, cy, c.rw * 2, c.rh * 2);
      // Left lobe
      gfx.fillEllipse(c.x - c.rw * 0.55, cy + c.rh * 0.2, c.rw * 1.3, c.rh * 1.6);
      // Right lobe
      gfx.fillEllipse(c.x + c.rw * 0.5, cy + c.rh * 0.1, c.rw * 1.2, c.rh * 1.5);
    }
  }

  private syncBackgroundScroll(): void {
    const distPx = this.distance * PIXELS_PER_UNIT;

    // Far mountains: slow drift (*0.3)
    this.mountainFarGfx.setX(-(distPx * 0.3) % GAME_WIDTH);

    // Near mountains: faster drift (*0.6)
    this.mountainNearGfx.setX(-(distPx * 0.6) % GAME_WIDTH);

    // Clouds: subtle drift (*0.15)
    this.cloudGfx.setX(-(distPx * 0.15) % GAME_WIDTH);

    // v38 E4: lower cloud layer drifts a bit faster (*0.35)
    this.cloudNearGfx.setX(-(distPx * 0.35) % GAME_WIDTH);
  }

  private createRoad(): void {
    this.roadTile = this.add
      .tileSprite(
        0,
        ROAD_Y,
        GAME_WIDTH,
        GAME_HEIGHT - ROAD_Y,
        `tex_road_tile_${this.selectedMapPalette.road.toString(16).padStart(6, '0')}`,
      )
      .setOrigin(0, 0)
      .setDepth(0);
  }

  private createPlayerSprite(): void {
    this.playerSprite = this.add
      .sprite(PLAYER_SCREEN_X, GROUND_Y - PLAYER_HEIGHT / 2, 'tex_player')
      .setOrigin(0.5, 1)
      .setDepth(5);
  }

  // ================================================================
  // UPDATE
  // ================================================================

  update(_time: number, deltaMs: number): void {
    if (this.gameOver) return;

    const dt = deltaMs / 1000;

    // ---- V3.2: Apply upgrade-aware math each frame ----
    const stackLv = this.progressSystem.getUpgradeLevel('stackSpeed');
    const towerBonusLv = this.progressSystem.getUpgradeLevel('maxTowerBonus');
    const boostLv = this.progressSystem.getUpgradeLevel('collectibleBoost');

    const maxTower = getMaxTower(this.distance, towerBonusLv);
    const stackRate = this.effectiveStackRate(stackLv);
    this.player.setMaxTower(maxTower);
    this.player.setStackRate(stackRate);

    // V3.4: Apply character dash burst bonus
    this.player.setDashBurstDuration(DASH_BURST_DURATION + getDashBurstBonus(this.selectedCharId));

    // V3.2: Update slot-aware DASH_STACK auto-stop info
    let nextGateH = 0;
    for (const gate of this.gateManager.gates) {
      if (!gate.passed) { nextGateH = gate.requiredHeight; break; }
    }
    const slotWin = this.nextGateSlotWindow();
    this.player.setNextGateSlot(nextGateH, slotWin);
    this.slotIndicator.update(nextGateH, slotWin, this.player.towerHeight);

    // ---- V3.2: Near-miss "差一点!" when tower is just below the safe window ----
    if (
      nextGateH > 0 &&
      this.player.towerHeight >= nextGateH - 2 &&
      this.player.towerHeight < nextGateH
    ) {
      const now = this.time.now;
      if (now - this.lastNearMissTime > 1500) {
        this.lastNearMissTime = now;
        this.showFloatingText('差一点!', PLAYER_SCREEN_X, GROUND_Y - 50, '#ffaa44');
      }
    }

    // 1. Update player state machine (uses dynamic maxTower/stackRate set above)
    this.player.update(dt);

    // ---- v3.8: DASH_STACK auto-stop hint (polish #2) — when the safety
    // ceiling blocks further stacking, tell the player to release instead of
    // silently cruising in the window. Throttled like the near-miss hint.
    if (this.player.dashStackBlocked) {
      const now = this.time.now;
      if (now - this.lastDashStackHintTime > 1200) {
        this.lastDashStackHintTime = now;
        this.showFloatingText('堆叠到顶，松手!', PLAYER_SCREEN_X, GROUND_Y - 50, '#88ffaa');
      }
    }

    // v3.5: Movement speed ramps up with distance (difficulty from speed, not
    // from cramped gates). Ramps only after 150u, max +50% at distance 400+.
    const speedRamp = Math.min(1 + Math.max(0, this.distance - 150) / 500, 1.5);
    this.player.setSpeedRamp(speedRamp);

    // 2. Advance distance
    this.distance += this.player.speed * dt;

    // 3. Distance-based scoring
    const distInt = Math.floor(this.distance);
    if (distInt > this.lastDistanceScoreInt) {
      const pts = (distInt - this.lastDistanceScoreInt) * SCORE_DISTANCE_PER_UNIT;
      this.scoreSystem.addScore(pts);
      this.lastDistanceScoreInt = distInt;
    }

    // ---- V3-A: Emergency collectible check (GDD §4.6) ----
    const collectibleBoost = getCollectibleBoost(boostLv);
    const emergency = this.collectibleManager.trySpawnEmergency(
      this.distance,
      this.player.towerHeight,
      PLAYER_SCREEN_X + 60,
      collectibleBoost,
    );
    if (emergency) {
      // Flash effect on emergency collectible
      this.showEmergencyFlash(emergency);
    }

    // 4. Scroll all world objects
    const scrollPx = this.player.speed * PIXELS_PER_UNIT * dt;
    this.scrollGates(scrollPx);
    this.scrollCollectibles(scrollPx);

    // 5. Generate new gates + collectibles ahead (v3 constraints)
    this.spawnAhead();

    // 6. Check gate passage
    const playerRightEdge = PLAYER_SCREEN_X + PLAYER_WIDTH / 2;
    this.checkGatePassage(playerRightEdge);

    // 7. Check collectible pickup
    this.checkCollectiblePickup();

    // 8. Cleanup off-screen objects
    this.gateManager.cleanup(CLEANUP_LEFT_MARGIN);
    this.collectibleManager.cleanup(CLEANUP_LEFT_MARGIN);

    // 9. Sync visuals
    this.syncBackgroundScroll();
    this.syncRoadScroll();
    this.syncPlayerVisuals();
    this.syncTowerSprites();
    this.drawGates();
    this.syncGateNumbers();
    this.syncCollectibleSprites();

    // 10. Update dash trail
    if (this.dashTrailHandle) {
      this.dashTrailHandle.update();
    }

    // 11. Stop dash trail if no longer dashing
    if (!this.player.isDashing && this.dashTrailHandle) {
      this.dashTrailHandle.stop();
      this.dashTrailHandle = null;
    }

    // 12. Update HUD tower indicator
    this.hud.updateTowerHeight(Math.floor(this.player.towerHeight));

    // 13. Tower block squashStretch on layer addition
    this.checkTowerLayerAdded();

    // ---- V3: HUD tutorial hints (GDD §3.4) ----
    this.updateTutorialHints();
    this.tutorialHints.updateComboTimer(dt);
  }

  // ================================================================
  // SPAWNING
  // ================================================================

  private spawnAhead(): void {
    const lookAheadUnits = (SPAWN_LOOK_AHEAD + GAME_WIDTH - PLAYER_SCREEN_X) / PIXELS_PER_UNIT;
    const maxGenDist = this.distance + lookAheadUnits;

    // V3 upgrade levels
    const towerBonusLv = this.progressSystem.getUpgradeLevel('maxTowerBonus');
    const stackLv = this.progressSystem.getUpgradeLevel('stackSpeed');
    const boostLv = this.progressSystem.getUpgradeLevel('collectibleBoost');

    const collectibleBoost = getCollectibleBoost(boostLv);

    while (this.nextGateSpawnDist <= maxGenDist) {
      // ---- V3.2: Compute per-gate constraints with slot window ----
      const maxTower = getMaxTower(this.nextGateSpawnDist, towerBonusLv);
      // v3.8: per-gate window (tutorial-tightened during the first 3 gates).
      const slotWindow = this.slotWindowForGate();
      const stackRate = this.effectiveStackRate(stackLv);

      const spacing = GateManager.getSpacingForDistance(this.nextGateSpawnDist);

      // V3-A: Use tracked remaining tower from last gate pass as rPrev
      const rPrev = this.lastRemainingAfterPass;

      const constraints: GateHeightConstraints = {
        spacing,
        maxTower,
        slotWindow,
        stackRate,
        rPrev,
      };

      const gateHeight = this.gateRhythm.getNextHeight(this.nextGateSpawnDist, constraints);
      const gateScreenX = PLAYER_SCREEN_X + (this.nextGateSpawnDist - this.distance) * PIXELS_PER_UNIT;
      const newGateScreenX = Math.max(gateScreenX, GAME_WIDTH + 10);

      this.gateManager.gates.push({
        worldX: newGateScreenX,
        requiredHeight: gateHeight,
        passed: false,
        slotWindow,
      });

      const prevGateScreenX =
        this.gateManager.gates.length >= 2
          ? this.gateManager.gates[this.gateManager.gates.length - 2].worldX
          : PLAYER_SCREEN_X - 50;

      // ---- V3: Pass combo + collectibleBoost to spawn logic ----
      this.collectibleManager.spawnBetweenGates(
        prevGateScreenX,
        newGateScreenX,
        this.nextGateSpawnDist,
        this.player.combo,
        collectibleBoost,
      );

      this.nextGateSpawnDist += spacing;
    }
  }

  // ================================================================
  // SCROLLING
  // ================================================================

  private scrollGates(px: number): void {
    for (const gate of this.gateManager.gates) {
      gate.worldX -= px;
    }
  }

  private scrollCollectibles(px: number): void {
    for (const c of this.collectibleManager.collectibles) {
      c.worldX -= px;
    }
  }

  // ================================================================
  // GATE PASSAGE CHECK
  // ================================================================

  private checkGatePassage(playerRightEdge: number): void {
    for (const gate of this.gateManager.gates) {
      if (gate.passed) continue;
      if (gate.worldX > playerRightEdge) continue;

      gate.passed = true;

      // V3.2: Per-gate slot window — stored at spawn so the tutorial gates use
      // their tightened window (v3.8) + V3.4 character bonus.
      const slotWindow =
        gate.slotWindow ??
        this.effectiveSlotWindow(this.progressSystem.getUpgradeLevel('slotWindow'));

      const tower = this.player.towerHeight;
      const required = gate.requiredHeight;
      const slotUpper = required + slotWindow;

      // ---- V3.2 SLOT MECHANIC: ternary determination ----

      if (tower < required) {
        // ---- CRASH_LOW: tower too short (hit bottom of gate) ----
        this.audioSystem.playSfx(SFX.GATE_SMASH);
        this.showFloatingText('不够高！', PLAYER_SCREEN_X, GROUND_Y - 60, '#88aaff');
        this.triggerGameOver('crash_low');
        return;
      }

      if (tower > slotUpper) {
        // ---- CRASH_HIGH: tower too tall (hit top of gate) ----
        this.audioSystem.playSfx(SFX.GATE_SMASH);
        Juice.particleBurst(
          this,
          gate.worldX,
          GROUND_Y - slotUpper * TOWER_LAYER_HEIGHT,
          COLORS.DANGER_RED,
          25,
        );
        this.triggerGameOver('crash_high');
        return;
      }

      // ---- PASS: tower is in [required, required+slotWindow] ----
      const isPerfect = tower >= required && tower <= required + 1; // 2-layer perfect sub-window

      this.player.consumeTower(required);
      // V3-A: Record remaining tower after pass for next gate's rPrev constraint
      this.lastRemainingAfterPass = this.player.towerHeight;
      // v3.5: End the dash burst at the gate so the post-pass dash does not
      // carry the player into the next gate with zero rebuild time.
      this.player.endDashBurst();
      this.gatesPassed++;

      if (isPerfect) {
        // ---- PERFECT PASS ----
        this.player.incrementCombo();
        const comboBonus = this.player.combo * SCORE_COMBO_MULT;
        this.scoreSystem.addScore(SCORE_GATE_PERFECT + comboBonus);

        // Track for breakdown
        this.statsPerfectGates++;
        this.statsMaxCombo = Math.max(this.statsMaxCombo, this.player.combo);
        this.statsComboScore += comboBonus;

        // v38: shorter world-only hit-stop — the celebration fires on REAL time
        // after the freeze+ramp (90ms freeze + 80ms ramp ≈ 175ms), so the
        // "PERFECT!" burst / flash / zoom is never frozen by the frame-stop.
        Juice.hitStop(this, 90);
        Juice.screenShake(this, 3, 80);
        const burstX = gate.worldX;
        const burstY = GROUND_Y - gate.requiredHeight * TOWER_LAYER_HEIGHT;
        window.setTimeout(
          () => this.celebratePerfect(burstX, burstY, this.player.combo),
          175,
        );

        // Pitch rises with success
        this.audioSystem.playSfx(SFX.GATE_PERFECT, { rate: 1.2 });

        // Spawn combo collectible with collectible boost
        const boostLv = this.progressSystem.getUpgradeLevel('collectibleBoost');
        const boost = getCollectibleBoost(boostLv);
        this.collectibleManager.spawnComboAfterPerfect(gate.worldX, 0.5, boost);

        // ---- Tutorial step 2/3: Perfect pass triggers tutorial advance ----
        if (this.tutorialHints.currentTutorialStep === 1) {
          this.tutorialHints.advanceTutorial();
        } else if (this.tutorialHints.currentTutorialStep === 2) {
          this.tutorialHints.advanceTutorial();
        }
      } else {
        // ---- NORMAL PASS ----
        this.player.resetCombo();
        this.scoreSystem.addScore(SCORE_GATE_NORMAL);

        // ---- v3.2: "差一点!" hint if just missed perfect (tower=required+2) ----
        if (tower <= required + 2 && tower > required + 1) {
          this.showFloatingText('差一点完美!', PLAYER_SCREEN_X, GROUND_Y - 50, '#ffaa44');
        }

        // Juice: light screen shake on normal pass too
        Juice.screenShake(this, 2, 60);

        // Pitch variation based on tower height
        const maxTower = this.player.maxTower;
        const rate = 1.0 + (this.player.towerHeight / maxTower) * 0.3;
        this.audioSystem.playSfx(SFX.GATE_PASS, { rate });
      }

      break;
    }
  }

  /**
   * v38: the full perfect-pass celebration. Runs at normal game speed (fired
   * from a real-time timeout after the hit-stop), so nothing is frame-frozen:
   * big gold burst + white flashes + chunks, a gold screen flash, a camera
   * zoom punch, and an expanding shockwave ring.
   */
  private celebratePerfect(x: number, y: number, combo: number): void {
    if (!this.scene.isActive()) return;

    Juice.perfectBurst(this, x, y);

    // Gold screen flash (v38b: toned down — was 0.55, too blinding)
    const flash = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0xffd700, 0.35)
      .setDepth(999);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration: 250,
      ease: 'Sine.easeOut',
      onComplete: () => flash.destroy(),
    });

    // Slight camera zoom punch (reset first so rapid perfects don't stack)
    this.tweens.killTweensOf(this.cameras.main);
    this.cameras.main.zoom = 1;
    this.cameras.main.zoomTo(1.05, 180, 'Sine.easeOut');
    this.time.delayedCall(180, () => this.cameras.main.zoomTo(1, 240, 'Sine.easeInOut'));

    // Expanding shockwave ring
    const proxy = { r: 6, a: 1 };
    const ring = this.add.graphics().setDepth(999);
    const drawRing = () => {
      ring.clear();
      ring.lineStyle(4, 0xffd700, Math.max(0, proxy.a));
      ring.strokeCircle(x, y, proxy.r);
    };
    this.tweens.add({
      targets: proxy,
      r: 70,
      a: 0,
      duration: 350,
      ease: 'Quart.easeOut',
      onUpdate: drawRing,
      onComplete: () => ring.destroy(),
    });

    this.showFloatingText('PERFECT!', PLAYER_SCREEN_X, GROUND_Y - 60, '#ffdd00');
    if (combo > 1) {
      this.showFloatingText(`Combo x${combo}`, PLAYER_SCREEN_X, GROUND_Y - 90, '#ff8800');
    }
  }

  // ================================================================
  // COLLECTIBLE PICKUP
  // ================================================================

  private checkCollectiblePickup(): void {
    const playerCX = PLAYER_SCREEN_X;
    const playerCY = GROUND_Y - PLAYER_HEIGHT / 2;
    const halfW = PLAYER_WIDTH / 2 + COLLECTIBLE_SIZE / 2;
    const halfH = PLAYER_HEIGHT / 2 + COLLECTIBLE_SIZE / 2;

    const picked = this.collectibleManager.checkCollection(playerCX, playerCY, halfW, halfH);
    if (picked) {
      const boostLv = this.progressSystem.getUpgradeLevel('collectibleBoost');
      const boost = getCollectibleBoost(boostLv);
      const layers = CollectibleManager.getCollectedLayers(picked, boost);

      // v3.3: Collectibles RESCUE, never interfere. Tower layers only fill
      // toward the next gate when the player is under-stacked; once tower >=
      // gate the player is aiming inside the slot window, so collectibles stop
      // touching tower height and only give score/gold. This removes the
      // "pickup broke my tower aim" complaint without gutting collectibles.
      let gained = 0;
      let nextGate = 0;
      for (const gate of this.gateManager.gates) if (!gate.passed) { nextGate = gate.requiredHeight; break; }
      if (nextGate > 0 && this.player.towerHeight < nextGate) {
        const room = nextGate - this.player.towerHeight;
        gained = Math.min(layers, room, this.player.maxTower - this.player.towerHeight);
        this.player.towerHeight += gained; // fill toward the gate, never past it
      }

      // Track for breakdown
      this.statsCollectiblesCollected++;

      // Juice: squashStretch on player sprite
      Juice.squashStretch(this, this.playerSprite, 1.3, 0.7, 80);

      // V3.4: Collectible score/gold multiplier from character skill
      const collMult = getCollectibleMult(this.selectedCharId);

      if (picked.type === 'small') {
        const smallScore = Math.floor(SCORE_COLLECTIBLE_SMALL * collMult);
        this.scoreSystem.addScore(smallScore);
        this.audioSystem.playSfx(SFX.COLLECT_SMALL);
        this.showFloatingText(gained > 0 ? `+${Math.floor(gained)}` : `+${smallScore}分`, picked.worldX, picked.worldY, '#44ff44');
        this.statsSmallCollectibles++;
      } else if (picked.type === 'large') {
        const largeScore = Math.floor(SCORE_COLLECTIBLE_LARGE * collMult);
        this.scoreSystem.addScore(largeScore);
        this.audioSystem.playSfx(SFX.COLLECT_LARGE);
        this.showFloatingText(gained > 0 ? `+${Math.floor(gained)}` : `+${largeScore}分`, picked.worldX, picked.worldY, '#ffaa00');
        // Extra particle burst for large collectible
        Juice.particleBurst(this, picked.worldX, picked.worldY, COLORS.COLLECT_LARGE, 12);
        this.statsLargeCollectibles++;
      } else {
        const comboScore = Math.floor(SCORE_COLLECTIBLE_COMBO * collMult);
        this.scoreSystem.addScore(comboScore);
        this.player.incrementCombo();
        this.audioSystem.playSfx(SFX.COLLECT_SMALL, { rate: 1.3 });
        this.showFloatingText(`Combo +${layers}!`, picked.worldX, picked.worldY, '#ff44ff');
        this.statsCollectiblesCollected++;
      }

      // Clean up the sprite for collected item
      this.removeCollectibleSprite(picked);
    }
  }

  // ================================================================
  // GAME OVER / RESTART
  // ================================================================

  private triggerGameOver(reason: 'crash_low' | 'crash_high' = 'crash_low'): void {
    this.gameOver = true;
    this.restartAllowed = false; // Prevent accidental restart during slowMo
    this.slotIndicator?.hide();

    // ---- V3.2: Different crash message per reason (GDD §4.1 failure attribution) ----
    let crashMsg: string;
    let crashColor: string;
    if (reason === 'crash_high') {
      crashMsg = '堆过头了！撞上门顶';
      crashColor = '#ff4444';
      // Extra particle burst ABOVE the player for crash_high visual distinction
      Juice.particleBurst(this, PLAYER_SCREEN_X, GROUND_Y - PLAYER_HEIGHT - 60, COLORS.DANGER_RED, 15);
    } else {
      crashMsg = '不够高！堆得太少了';
      crashColor = '#ff8844';
    }

    // Show crash reason as prominent floating text
    this.showFloatingText(crashMsg, PLAYER_SCREEN_X, GROUND_Y - 100, crashColor);

    // Juice: particle burst at player position (crash effect)
    Juice.particleBurst(this, PLAYER_SCREEN_X, GROUND_Y - PLAYER_HEIGHT, COLORS.DANGER_RED, 25);
    // Juice: screen shake
    Juice.screenShake(this, 10, 200);
    // Juice: slow-mo failure
    this.slowMoRestore = Juice.slowMoFailure(this, 0.15, 500).restore;

    const remainingBonus = Math.floor(this.player.towerHeight) * SCORE_REMAINING_TOWER_MULT;
    this.scoreSystem.addScore(remainingBonus);

    this.audioSystem.stopBgm();

    // Stop dash trail
    if (this.dashTrailHandle) {
      this.dashTrailHandle.stop();
      this.dashTrailHandle = null;
    }

    // Save final stats for breakdown
    this.statsGatesPassed = this.gatesPassed;
    this.statsDistanceAtGameOver = Math.floor(this.distance);
    this.statsRemainingTower = Math.floor(this.player.towerHeight);

    // ---- V3-C: Calculate gold earnings (V3.4: collector doubles gold) ----
    const baseGold = this.goldSystem.calculateEarnings(
      this.statsGatesPassed,
      this.statsPerfectGates,
      this.statsMaxCombo,
      this.statsCollectiblesCollected,
      this.statsDistanceAtGameOver,
    );
    const collGoldMult = getCollectibleMult(this.selectedCharId);
    const goldEarned = Math.floor(baseGold * collGoldMult);
    this.goldSystem.addGold(goldEarned);
    this.lastGoldEarned = goldEarned;

    // V3.4: Add cumulative score for map unlock progress
    this.progressSystem.addTotalScore(this.scoreSystem.getScore());

    // Save progress unconditionally (GDD 5.6: persist gold even before tutorial completion)
    this.progressSystem.incrementGamesPlayed();
    this.progressSystem.save();

    this.game.events.emit(GameEvents.GAME_OVER, {
      score: this.scoreSystem.getScore(),
      highScore: this.scoreSystem.getHighScore(),
      gatesPassed: this.gatesPassed,
    });

    // ---- Show V3 game-over panel with breakdown ----
    // v38: delay on REAL time so the slow-mo crash particles get ~600ms of
    // drama before the panel interrupts them. showGameOverUI restores
    // timeScale first so the entrance choreography runs at normal speed.
    window.setTimeout(() => this.showGameOverUI(), 600);

    // Enable restart after real-time delay (unaffected by timeScale)
    window.setTimeout(() => {
      this.restartAllowed = true;
    }, 800);
  }

  private restartGame(): void {
    // Restore normal speed
    if (this.slowMoRestore) {
      this.slowMoRestore();
      this.slowMoRestore = null;
    }
    this.slotIndicator?.show();
    // Force timeScale back to normal
    this.time.timeScale = 1;

    // Save progress before resetting
    this.progressSystem.save();

    // Complete tutorial if it was active
    if (this.tutorialHints.isTutorialActive) {
      this.progressSystem.tutorialCompleted = true;
      this.tutorialHints.completeTutorial();
      // v38 E2: bring back the gameplay hint now that the tutorial is done
      this.hintText.setVisible(true);
    }

    this.player.reset();
    this.gateManager.reset();
    this.gateRhythm.reset();
    this.collectibleManager.reset();
    this.distance = 0;
    this.nextGateSpawnDist = FIRST_GATE_DISTANCE;
    this.gameOver = false;
    this.gameStarted = false;
    this.gatesPassed = 0;
    this.lastDistanceScoreInt = 0;
    this.lastTowerInt = 0;
    this.lastNearMissTime = 0;
    this.scoreSystem.reset();

    // V3: Re-apply starting tower from upgrade level
    const startTowerLevel = this.progressSystem.getUpgradeLevel('startingTower');
    const startTower = getStartingTower(startTowerLevel);
    this.player.towerHeight = startTower;

    // Reset breakdown stats
    this.statsGatesPassed = 0;
    this.statsPerfectGates = 0;
    this.statsMaxCombo = 0;
    this.statsCollectiblesCollected = 0;
    this.statsSmallCollectibles = 0;
    this.statsLargeCollectibles = 0;
    this.statsComboScore = 0;
    this.statsDistanceAtGameOver = 0;
    this.statsRemainingTower = 0;
    this.tutorialStepCompleted = 0;
    this.lastRemainingAfterPass = 3;
    this.lastGoldEarned = 0;

    // Clean up floating texts
    for (const ft of this.floatingTexts) {
      ft.destroy();
    }
    this.floatingTexts = [];

    // Clean up collectible sprites
    for (const sprite of this.collectibleSprites.values()) {
      sprite.destroy();
    }
    this.collectibleSprites.clear();

    // Clean up tower sprites
    for (const sprite of this.towerSprites) {
      sprite.destroy();
    }
    this.towerSprites = [];

    // Clean up gate number texts
    for (const txt of this.gateNumberTexts) {
      txt.destroy();
    }
    this.gateNumberTexts = [];

    // Reset visuals
    this.playerSprite.setScale(1, 1);
    this.hideGameOverUI();

    // Reset tutorial hints display
    this.tutorialHints.reset();

    this.tweens.killTweensOf(this.hintText);
    this.hintText.setAlpha(1).setVisible(true);

    // Reset HUD tower indicator
    this.hud.updateTowerHeight(Math.floor(this.player.towerHeight));
  }

  // ================================================================
  // VISUAL SYNC — Road
  // ================================================================

  private syncRoadScroll(): void {
    // Scroll the road tile based on distance traveled
    this.roadTile.tilePositionX = this.distance * PIXELS_PER_UNIT;
  }

  // ================================================================
  // VISUAL SYNC — Player
  // ================================================================

  private syncPlayerVisuals(): void {
    const sprite = this.playerSprite;
    sprite.setPosition(PLAYER_SCREEN_X, GROUND_Y);
    // V3.4: Apply skin player tint
    sprite.setTint(this.selectedCharColors.playerTint);

    // Squash & stretch idle animation while stacking
    if (this.player.isHolding && !this.player.isDashing) {
      // Subtle breathing animation while stacking
      const breathe = Math.sin(this.time.now * 0.008) * 0.05;
      sprite.setScale(1 - breathe, 1 + breathe);
    }

    // Stretch horizontally while dashing
    if (this.player.isDashing) {
      const targetScaleX = 1.2;
      const targetScaleY = 0.85;
      sprite.scaleX += (targetScaleX - sprite.scaleX) * 0.2;
      sprite.scaleY += (targetScaleY - sprite.scaleY) * 0.2;
    } else if (!this.player.isHolding) {
      // Return to normal
      sprite.scaleX += (1 - sprite.scaleX) * 0.15;
      sprite.scaleY += (1 - sprite.scaleY) * 0.15;
    }
  }

  // ================================================================
  // VISUAL SYNC — Tower sprites
  // ================================================================

  private syncTowerSprites(): void {
    const towerH = this.player.towerHeight;
    const displayedLayers = Math.floor(towerH);
    const towerBaseY = GROUND_Y - PLAYER_HEIGHT;

    // Ensure we have enough sprites in the pool
    while (this.towerSprites.length < displayedLayers) {
      const spr = this.add
        .sprite(PLAYER_SCREEN_X, 0, 'tex_tower_block')
        .setOrigin(0.5, 0.5)
        .setDepth(3);
      this.towerSprites.push(spr);
    }

    // Hide excess sprites
    for (let i = displayedLayers; i < this.towerSprites.length; i++) {
      this.towerSprites[i].setVisible(false);
    }

    // Position and tint visible sprites
    for (let i = 0; i < displayedLayers; i++) {
      const spr = this.towerSprites[i];
      const layerY = towerBaseY - (i + 1) * TOWER_LAYER_HEIGHT + TOWER_LAYER_HEIGHT / 2;
      const wobble = this.player.isHolding ? Math.sin(this.time.now * 0.015 + i * 0.7) * 1.5 : 0;
      const color = towerBlockColor(i, Math.max(displayedLayers, 1),
        this.selectedCharColors.towerStart, this.selectedCharColors.towerEnd);

      spr.setVisible(true);
      spr.setPosition(PLAYER_SCREEN_X + wobble, layerY);
      spr.setTint(color);
    }

    // Handle partial top layer (growing)
    const partialLayer = towerH - displayedLayers;
    if (partialLayer > 0.05) {
      if (this.towerSprites.length <= displayedLayers) {
        const spr = this.add
          .sprite(PLAYER_SCREEN_X, 0, 'tex_tower_block')
          .setOrigin(0.5, 0.5)
          .setDepth(3);
        this.towerSprites.push(spr);
      }
      const spr = this.towerSprites[displayedLayers];
      const layerY = towerBaseY - (displayedLayers + 1) * TOWER_LAYER_HEIGHT + TOWER_LAYER_HEIGHT / 2;
      const wobble = this.player.isHolding
        ? Math.sin(this.time.now * 0.015 + displayedLayers * 0.7) * 1.5
        : 0;
      const color = towerBlockColor(displayedLayers, Math.max(displayedLayers + 1, 1),
        this.selectedCharColors.towerStart, this.selectedCharColors.towerEnd);

      spr.setVisible(true);
      spr.setPosition(PLAYER_SCREEN_X + wobble, layerY);
      spr.setScale(1, partialLayer);
      spr.setTint(color);
    } else if (this.towerSprites.length > displayedLayers) {
      // Reset scale on the partial sprite if it exists
      this.towerSprites[displayedLayers].setScale(1, 1);
    }
  }

  /**
   * Detect when a new tower layer is added and apply squashStretch.
   */
  private checkTowerLayerAdded(): void {
    const currentInt = Math.floor(this.player.towerHeight);
    if (currentInt > this.lastTowerInt && this.towerSprites.length > 0) {
      // SquashStretch the top visible block
      const topIdx = Math.min(currentInt - 1, this.towerSprites.length - 1);
      if (topIdx >= 0 && this.towerSprites[topIdx].visible) {
        Juice.squashStretch(this, this.towerSprites[topIdx], 1.25, 0.6, 60);
      }
    }
    this.lastTowerInt = currentInt;
  }

  // ================================================================
  // VISUAL SYNC — Gates (Graphics, Theme-colored)
  // ================================================================

  private drawGates(): void {
    const gfx = this.gateGfx;
    gfx.clear();

    for (const gate of this.gateManager.gates) {
      if (gate.passed) continue;
      if (gate.worldX < CLEANUP_LEFT_MARGIN || gate.worldX > GAME_WIDTH + 50) continue;

      const gx = gate.worldX;
      const gatePixelHeight = gate.requiredHeight * TOWER_LAYER_HEIGHT;
      const gateTop = GROUND_Y - gatePixelHeight;

      const leftPostX = gx - GATE_VISUAL_WIDTH / 2;
      const rightPostX = gx + GATE_VISUAL_WIDTH / 2 - GATE_POST_WIDTH;

      const canPass = this.player.towerHeight >= gate.requiredHeight;
      const skinColors = this.selectedSkinColors;
      const frameColor = canPass ? skinColors.gateSafe : skinColors.gateDanger;

      // Crossbar at top
      gfx.fillStyle(COLORS.DOOR_HEADER, 1);
      gfx.fillRect(leftPostX, gateTop, GATE_VISUAL_WIDTH, GATE_POST_WIDTH);

      // Posts
      gfx.fillStyle(frameColor, canPass ? 0.7 : 0.9);
      gfx.fillRect(leftPostX, gateTop + GATE_POST_WIDTH, GATE_POST_WIDTH, gatePixelHeight - GATE_POST_WIDTH);
      gfx.fillRect(rightPostX, gateTop + GATE_POST_WIDTH, GATE_POST_WIDTH, gatePixelHeight - GATE_POST_WIDTH);

      // Post inner edge highlights
      gfx.fillStyle(0xffffff, 0.15);
      gfx.fillRect(leftPostX + 1, gateTop + GATE_POST_WIDTH, 1, gatePixelHeight - GATE_POST_WIDTH);
      gfx.fillRect(rightPostX + 1, gateTop + GATE_POST_WIDTH, 1, gatePixelHeight - GATE_POST_WIDTH);

      // Height number on crossbar
      if (gate.requiredHeight > 0) {
        // Simple visual: thicker crossbar for higher gates
        const barThickness = Math.max(2, Math.min(GATE_POST_WIDTH, gate.requiredHeight));
        gfx.fillStyle(frameColor, 0.5);
        gfx.fillRect(leftPostX, gateTop + 1, GATE_VISUAL_WIDTH, barThickness);
      }
    }
  }

  // ================================================================
  // VISUAL SYNC — Gate height numbers
  // ================================================================

  private syncGateNumbers(): void {
    const gateCount = this.gateManager.gates.length;
    let textIdx = 0;

    for (let i = 0; i < gateCount; i++) {
      const gate = this.gateManager.gates[i];
      if (gate.passed) continue;
      if (gate.worldX < CLEANUP_LEFT_MARGIN || gate.worldX > GAME_WIDTH + 50) continue;

      const canPass = this.player.towerHeight >= gate.requiredHeight;
      const gx = gate.worldX;
      const gatePixelHeight = gate.requiredHeight * TOWER_LAYER_HEIGHT;
      const gateTop = GROUND_Y - gatePixelHeight;
      const textX = gx;
      const textY = gateTop - 12;

      // Grow or reuse text from pool
      let txt: Phaser.GameObjects.Text;
      if (textIdx < this.gateNumberTexts.length) {
        txt = this.gateNumberTexts[textIdx];
      } else {
        txt = this.add
          .text(0, 0, '', {
            fontSize: '18px',
            fontFamily: "'Segoe UI', Arial, sans-serif",
            fontStyle: 'bold',
            stroke: '#000000',
            strokeThickness: 3,
          })
          .setOrigin(0.5, 1)
          .setDepth(4);
        this.gateNumberTexts.push(txt);
      }

      txt.setText(String(gate.requiredHeight));
      txt.setPosition(textX, textY);
      txt.setColor(canPass ? '#ffffff' : '#ff4444');
      txt.setVisible(true);
      textIdx++;
    }

    // Hide unused text objects
    for (let i = textIdx; i < this.gateNumberTexts.length; i++) {
      this.gateNumberTexts[i].setVisible(false);
    }
  }

  // ================================================================
  // VISUAL SYNC — Collectible sprites
  // ================================================================

  private syncCollectibleSprites(): void {
    // Track which collectibles should have sprites
    const activeIds = new Set<string>();

    for (const c of this.collectibleManager.collectibles) {
      if (c.collected) continue;
      if (c.worldX < CLEANUP_LEFT_MARGIN || c.worldX > GAME_WIDTH + 50) continue;

      const id = this.collectibleId(c);
      activeIds.add(id);

      let sprite = this.collectibleSprites.get(id);
      if (!sprite) {
        sprite = this.createCollectibleSprite(c);
        this.collectibleSprites.set(id, sprite);
      }

      // Update position
      sprite.setPosition(c.worldX, c.worldY);
      sprite.setVisible(true);

      // Pulse animation for all collectibles
      const pulse = 1 + Math.sin(this.time.now * 0.004) * 0.1;
      sprite.setScale(pulse);
    }

    // Hide/destroy sprites for collectibles no longer active
    for (const [id, sprite] of this.collectibleSprites) {
      if (!activeIds.has(id)) {
        sprite.destroy();
        this.collectibleSprites.delete(id);
      }
    }
  }

  private createCollectibleSprite(c: CollectibleData): Phaser.GameObjects.Sprite {
    let textureKey: string;
    switch (c.type) {
      case 'small':
        textureKey = 'tex_collect_small';
        break;
      case 'large':
        textureKey = 'tex_collect_large';
        break;
      case 'combo':
        textureKey = 'tex_collect_combo';
        break;
    }
    return this.add.sprite(c.worldX, c.worldY, textureKey).setDepth(2);
  }

  private removeCollectibleSprite(c: CollectibleData): void {
    const id = this.collectibleId(c);
    const sprite = this.collectibleSprites.get(id);
    if (sprite) {
      // Pop animation on collection
      this.tweens.add({
        targets: sprite,
        scaleX: 0,
        scaleY: 0,
        alpha: 0,
        duration: 200,
        ease: 'Back.easeIn',
        onComplete: () => {
          sprite.destroy();
          this.collectibleSprites.delete(id);
        },
      });
    }
  }

  private collectibleId(c: CollectibleData): string {
    return `${c.type}_${c.worldX.toFixed(1)}_${c.worldY.toFixed(1)}`;
  }

  // ================================================================
  // DASH TRAIL
  // ================================================================

  private startDashTrail(): void {
    if (this.dashTrailHandle) {
      this.dashTrailHandle.stop();
    }
    this.dashTrailHandle = Juice.dashTrail(this, this.playerSprite, COLORS.PARTICLE_DASH);
  }

  // ================================================================
  // FLOATING TEXT — easeOutBack rise + fade
  // ================================================================

  private showFloatingText(text: string, x: number, y: number, color: string): void {
    const ft = this.add
      .text(x, y, text, {
        fontSize: '22px',
        color,
        fontFamily: "'Segoe UI', Arial, sans-serif",
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(15);

    // GDD 7.3: easeOutBack + 0.5s fade
    this.tweens.add({
      targets: ft,
      y: y - 50,
      alpha: { from: 1, to: 0 },
      duration: 600,
      ease: 'Back.easeOut',
      onComplete: () => {
        ft.destroy();
        const idx = this.floatingTexts.indexOf(ft);
        if (idx >= 0) this.floatingTexts.splice(idx, 1);
      },
    });

    this.floatingTexts.push(ft);
  }

  // ================================================================
  // GAME-OVER UI — upgraded with Theme colors
  // ================================================================

  private createGameOverUI(): void {
    // Dark semi-transparent overlay
    this.goOverlay = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.75)
      .setDepth(20)
      .setVisible(false);

    // Decorative panel background
    this.goPanel = this.add.graphics().setDepth(21).setVisible(false);

    this.goTitle = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 140, 'GAME OVER', {
        fontSize: '36px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: Phaser.Display.Color.IntegerToColor(COLORS.DANGER_RED).rgba,
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false);

    this.goScoreText = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 60, '', {
        fontSize: '32px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#ffffff',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false);

    this.goHighScoreText = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 15, '', {
        fontSize: '20px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: Phaser.Display.Color.IntegerToColor(COLORS.HUD_HIGH_SCORE).rgba,
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false);

    this.goGatesText = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 30, '', {
        fontSize: '18px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: '#cccccc',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false);

    this.goRetryText = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 90, '[ Tap to Retry ]', {
        fontSize: '22px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        color: Phaser.Display.Color.IntegerToColor(COLORS.SUCCESS_GREEN).rgba,
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false);
  }

  private showGameOverUI(): void {
    // v38: restore normal time before the panel entrance — the crash slow-mo
    // (timeScale 0.15) would otherwise drag every entrance tween to ~1/7 speed.
    if (this.slowMoRestore) {
      this.slowMoRestore();
      this.slowMoRestore = null;
    }
    this.time.timeScale = 1;

    const score = this.scoreSystem.getScore();
    const highScore = this.scoreSystem.getHighScore();

    // Build score breakdown (GDD §3.3)
    const bd = this.statsGatesPassed;
    const perfCount = this.statsPerfectGates;
    const breakdown: ScoreBreakdown = {
      gates: bd,
      gateScore: bd * SCORE_GATE_NORMAL,
      perfects: perfCount,
      perfectScore: perfCount * 25,
      comboBonus: this.statsComboScore,
      smallCollect: this.statsSmallCollectibles,
      smallScore: this.statsSmallCollectibles * SCORE_COLLECTIBLE_SMALL,
      largeCollect: this.statsLargeCollectibles,
      largeScore: this.statsLargeCollectibles * SCORE_COLLECTIBLE_LARGE,
      distance: this.statsDistanceAtGameOver,
      distanceScore: this.statsDistanceAtGameOver * SCORE_DISTANCE_PER_UNIT,
      remainingTower: this.statsRemainingTower,
      remainingScore: this.statsRemainingTower * SCORE_REMAINING_TOWER_MULT,
    };

    // Use cached gold value from triggerGameOver (avoid double calculation)
    const goldEarned = this.lastGoldEarned;

    // Show the V3 game-over panel
    this.gameOverPanel.show({
      score,
      highScore,
      gatesPassed: this.gatesPassed,
      breakdown,
      goldEarned,
    });

    // Hide the old GO UI (keep it hidden)
    this.goOverlay.setVisible(false);
    this.goPanel.setVisible(false);
    this.goTitle.setVisible(false);
    this.goScoreText.setVisible(false);
    this.goHighScoreText.setVisible(false);
    this.goGatesText.setVisible(false);
    this.goRetryText.setVisible(false);
  }

  private hideGameOverUI(): void {
    this.gameOverPanel.hide();
    this.goOverlay.setVisible(false);
    this.goPanel.setVisible(false);
    this.goTitle.setVisible(false);
    this.goScoreText.setVisible(false);
    this.goHighScoreText.setVisible(false);
    this.goGatesText.setVisible(false);
    this.goRetryText.setVisible(false);

    this.tweens.killTweensOf(this.goRetryText);
    this.goRetryText.setAlpha(1);
  }

  // ================================================================
  // V3: Tutorial Hints update (GDD §3.4)
  // ================================================================

  private updateTutorialHints(): void {
    // Find the next unpassed gate
    let nextGateHeight = 0;
    let gateSpacingPx = 0;
    for (const gate of this.gateManager.gates) {
      if (!gate.passed) {
        nextGateHeight = gate.requiredHeight;
        gateSpacingPx = gate.worldX - PLAYER_SCREEN_X;
        break;
      }
    }

    const ctx: HintContext = {
      towerHeight: Math.floor(this.player.towerHeight),
      nextGateHeight,
      combo: this.player.combo,
      maxTower: this.player.maxTower,
      playerState: this.player.state,
      gateSpacing: gateSpacingPx,
      slotWindow: this.nextGateSlotWindow(),
    };

    this.tutorialHints.update(ctx);

    // Tutorial step completion tracking
    if (this.tutorialHints.isTutorialActive) {
      const step = this.tutorialHints.currentTutorialStep;
      if (step === 1 && this.gatesPassed >= 1) {
        // First gate passed → move to step 2
        if (this.tutorialStepCompleted < 1) {
          this.tutorialStepCompleted = 1;
          this.tutorialHints.advanceTutorial();
        }
      } else if (step === 2 && this.statsPerfectGates >= 1) {
        // First perfect → move to step 3
        if (this.tutorialStepCompleted < 2) {
          this.tutorialStepCompleted = 2;
          this.tutorialHints.advanceTutorial();
        }
      }
    }
  }

  // ================================================================
  // V3: Emergency collectible flash effect (GDD §4.6)
  // ================================================================

  private showEmergencyFlash(collectible: CollectibleData): void {
    // Create a pulsing glow sprite at the emergency collectible position
    // if we don't have one already
    const existingSprite = this.collectibleSprites.get(
      `emergency_${collectible.worldX.toFixed(1)}`,
    );
    if (existingSprite) return; // already being rendered

    // Play a quick alert sound
    this.audioSystem.playSfx(SFX.COLLECT_SMALL, { rate: 1.6 });

    // Brief flash effect on screen edge
    const flashRect = this.add.rectangle(
      PLAYER_SCREEN_X + 80, GROUND_Y - 60, 40, 40,
      0xffdd00, 0.3,
    ).setDepth(15);

    this.tweens.add({
      targets: flashRect,
      alpha: 0,
      scaleX: 2,
      scaleY: 2,
      duration: 500,
      onComplete: () => flashRect.destroy(),
    });
  }

  // ================================================================
  // V3: Navigate to upgrade shop (GDD §5.5)
  // ================================================================

  private openUpgradeShop(): void {
    // Restore normal speed first
    if (this.slowMoRestore) {
      this.slowMoRestore();
      this.slowMoRestore = null;
    }
    this.time.timeScale = 1;

    // Save progress before switching scenes
    this.progressSystem.save();

    // v38: 150ms camera fade instead of an instant hard cut
    transitionTo(this, 'UpgradeScene', {
      goldSystem: this.goldSystem,
      progressSystem: this.progressSystem,
    });
  }
}
