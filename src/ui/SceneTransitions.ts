// ============================================================
// SceneTransitions.ts — 150ms camera fade in/out for scene
// switches (v38 UI overhaul).
//
// Previously every scene change was an instant `scene.start()` —
// three screens that felt like three separate demos. A short
// crossfade makes the whole app feel like one connected product.
//
// Usage (outgoing scene, before starting the next):
//   transitionTo(this, 'UpgradeScene', { goldSystem, progressSystem });
//
// And at the top of the target scene's create():
//   fadeIn(this);
// ============================================================

import Phaser from 'phaser';

/**
 * Fade the current camera out over 150ms, then start the target scene.
 * Replace every direct `scene.start(...)` for cross-scene navigation.
 */
export function transitionTo(
  scene: Phaser.Scene,
  key: string,
  data?: object,
): void {
  scene.cameras.main.once('camerafadeoutcomplete', () => {
    scene.scene.start(key, data);
  });
  scene.cameras.main.fadeOut(150, 0, 0, 0);
}

/**
 * Fade the camera in over 150ms. Call as the first line of a target
 * scene's create() so the new screen appears with a soft reveal.
 */
export function fadeIn(scene: Phaser.Scene): void {
  scene.cameras.main.fadeIn(150, 0, 0, 0);
}
