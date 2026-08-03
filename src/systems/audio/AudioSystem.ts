import Phaser from 'phaser';
import { SoundConfig } from '../../types';

/**
 * AudioSystem — centralized audio playback.
 *
 * How gameplay code consumes it:
 *   const audio = this.scene.get('GameScene').audioSystem;
 *   audio.playSfx('sfx_jump_player');
 *   audio.playBgm('bgm_gameplay');
 *
 * Naming convention:
 *   - SFX:     sfx_{action}_{target}   e.g. "sfx_jump_player", "sfx_score_pop"
 *   - BGM:     bgm_{context}           e.g. "bgm_gameplay", "bgm_menu"
 *
 * Asset loading convention:
 *   - All audio assets are loaded in PreloadScene with matching keys.
 *   - SFX files:  assets/audio/sfx/  (MP3 + OGG for cross-browser)
 *   - BGM files:  assets/audio/bgm/  (MP3 + OGG for cross-browser)
 *
 * Contract:
 *   - `playSfx(name, opts?)` — one-shot sound effect, not looped by default.
 *   - `playBgm(name, opts?)` — looping background music; stops current BGM first.
 *   - `stopBgm()` — stops current BGM with fade-out.
 *   - Volume controls: 3-tier (master / sfx / bgm).
 *   - Missing audio keys are silently ignored (no crash).
 */
export class AudioSystem {
  private scene: Phaser.Scene;
  private currentBgm: Phaser.Sound.BaseSound | null = null;

  private masterVolume = 1;
  private sfxVolume = 1;
  private bgmVolume = 1;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  // ---------- Public API ----------

  /** Play a one-shot sound effect. */
  playSfx(name: string, opts?: SoundConfig): void {
    if (!this.scene.cache.audio.exists(name)) return;
    this.scene.sound.play(name, {
      volume: (opts?.volume ?? 1) * this.sfxVolume * this.masterVolume,
      loop: false,
      rate: opts?.rate ?? 1,
      detune: opts?.detune ?? 0,
    });
  }

  /** Play looping background music. Stops any currently playing BGM first. */
  playBgm(name: string, opts?: SoundConfig): void {
    if (!this.scene.cache.audio.exists(name)) return;
    this.stopBgm();
    this.currentBgm = this.scene.sound.add(name, {
      volume: (opts?.volume ?? 1) * this.bgmVolume * this.masterVolume,
      loop: opts?.loop ?? true,
      rate: opts?.rate ?? 1,
    });
    this.currentBgm.play();
  }

  /** Stop the current BGM with a short fade-out. */
  stopBgm(): void {
    if (this.currentBgm) {
      this.scene.tweens.add({
        targets: this.currentBgm,
        volume: 0,
        duration: 300,
        onComplete: () => {
          this.currentBgm?.stop();
          this.currentBgm?.destroy();
          this.currentBgm = null;
        },
      });
    }
  }

  /** Set master volume (0–1). Applies to both SFX and BGM. */
  setMasterVolume(vol: number): void {
    this.masterVolume = Phaser.Math.Clamp(vol, 0, 1);
  }

  /** Set SFX volume (0–1). */
  setSfxVolume(vol: number): void {
    this.sfxVolume = Phaser.Math.Clamp(vol, 0, 1);
  }

  /** Set BGM volume (0–1). */
  setBgmVolume(vol: number): void {
    this.bgmVolume = Phaser.Math.Clamp(vol, 0, 1);
    if (this.currentBgm) {
      (this.currentBgm as Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound).setVolume(this.bgmVolume * this.masterVolume);
    }
  }
}
