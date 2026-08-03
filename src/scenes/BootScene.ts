import Phaser from 'phaser';

/**
 * BootScene — minimal first scene. Sets up global game settings,
 * then immediately transitions to PreloadScene.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  create(): void {
    // Set global physics world bounds to match game dimensions.
    // This prevents objects from going off-screen if we use world bounds collision.
    this.physics.world.setBounds(0, 0, this.scale.width, this.scale.height);

    // Transition to asset loading
    this.scene.start('PreloadScene');
  }
}
