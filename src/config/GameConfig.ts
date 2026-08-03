import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../types';
import { BootScene } from '../scenes/BootScene';
import { PreloadScene } from '../scenes/PreloadScene';
import { GameScene } from '../scenes/GameScene';
import { UpgradeScene } from '../scenes/UpgradeScene';
import { MetaSelectScene } from '../scenes/MetaSelectScene';

/**
 * Central game configuration.
 *
 * Portrait / mobile-first scaling strategy:
 * - Game designed at 390x844 (iPhone 14/15/16 logical resolution).
 * - Phaser.Scale.FIT maintains aspect ratio and scales the canvas to
 *   fill the available viewport without cropping.
 * - Phaser.Scale.CENTER_BOTH centers the canvas with black letterboxing
 *   when the device aspect ratio differs.
 * - This means: design once at 390x844, and it works on any screen
 *   (taller phones get more letterbox; wider tablets get side bars).
 */
export const gameConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,

  // Design resolution (portrait, mobile-first)
  width: GAME_WIDTH,
  height: GAME_HEIGHT,

  parent: 'game-container',

  backgroundColor: '#1a1a2e',

  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },

  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false,
    },
  },

  input: {
    activePointers: 1, // single touch for hypercasual
  },

  scene: [BootScene, PreloadScene, GameScene, UpgradeScene, MetaSelectScene],
};
