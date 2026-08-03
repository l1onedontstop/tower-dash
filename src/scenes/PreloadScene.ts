import Phaser from 'phaser';

/**
 * PreloadScene — loads all game assets before the game starts.
 *
 * Asset loading contract:
 *   - All assets must be listed here with their keys.
 *   - Images:  this.load.image(key, path)
 *   - Audio:   this.load.audio(key, [mp3, ogg])  (provide both for cross-browser)
 *   - Spritesheets: this.load.spritesheet(key, path, { frameWidth, frameHeight })
 *   - Atlases: this.load.atlas(key, path, atlasPath)
 *
 * Add new assets as the project grows. The keys defined here are what
 * gameplay code and other systems reference.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super({ key: 'PreloadScene' });
  }

  preload(): void {
    // ---- Loading progress bar (placeholder) ----
    const barW = 200;
    const barH = 16;
    const barX = (this.scale.width - barW) / 2;
    const barY = this.scale.height / 2;

    const bg = this.add.rectangle(this.scale.width / 2, barY, barW, barH, 0x333333);
    const fill = this.add.rectangle(barX + 2, barY, 0, barH - 4, 0x00ff88).setOrigin(0, 0.5);

    this.load.on('progress', (v: number) => {
      fill.width = (barW - 4) * v;
    });

    this.load.on('complete', () => {
      bg.destroy();
      fill.destroy();
    });

    // =============================================
    // Register all asset loads here.
    // Follow the naming conventions:
    //   Images:  {category}_{name}
    //   Audio:   sfx_{action}_{target}  /  bgm_{context}
    // =============================================

    // --- Images (add as needed) ---
    // this.load.image('player_idle', 'assets/images/player_idle.png');
    // this.load.image('obstacle_spike', 'assets/images/obstacle_spike.png');

    // --- Audio (programmatically generated WAV, single format suffices for dev) ---
    // Key naming follows AudioSystem convention: sfx_{action}_{target} / bgm_{context}
    this.load.audio('sfx_stack_player', 'assets/audio/sfx/sfx_stack_player.wav');
    this.load.audio('sfx_dash_player', 'assets/audio/sfx/sfx_dash_player.wav');
    this.load.audio('sfx_gate_pass', 'assets/audio/sfx/sfx_gate_pass.wav');
    this.load.audio('sfx_gate_perfect', 'assets/audio/sfx/sfx_gate_perfect.wav');
    this.load.audio('sfx_gate_smash', 'assets/audio/sfx/sfx_gate_smash.wav');
    this.load.audio('sfx_collect_small', 'assets/audio/sfx/sfx_collect_small.wav');
    this.load.audio('sfx_collect_large', 'assets/audio/sfx/sfx_collect_large.wav');
    this.load.audio('bgm_gameplay', 'assets/audio/bgm/bgm_gameplay.wav');
  }

  create(): void {
    this.scene.start('GameScene');
  }
}
