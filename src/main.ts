import Phaser from 'phaser';
import { gameConfig } from './config/GameConfig';

/**
 * Entry point — creates the Phaser.Game instance.
 *
 * Phaser auto-starts with the first scene in the config (BootScene).
 * Do NOT add gameplay logic here; it belongs in scenes.
 */
const game = new Phaser.Game(gameConfig);

// Expose for debugging (remove in production builds)
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__GAME__ = game;
}
