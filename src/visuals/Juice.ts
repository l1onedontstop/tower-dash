// ============================================================
// Juice.ts — Game-feel / juice toolbox for Tower Dash.
//
// All effects are fire-and-forget; they self-cleanup when done.
// Usage:
// ```ts
// import * as Juice from './visuals/Juice';
// Juice.screenShake(this, 8, 120);
// Juice.particleBurst(this, x, y, COLORS.PERFECT_GOLD, 20);
// ```
//
// Covers: screen shake, hit-stop, particle burst, squash/stretch,
// floating text, slow-mo failure ramp, and dash trail.
// ============================================================

import { COLORS, FONTS } from './Theme';
import { createParticleDot, createParticleShard } from './TextureFactory';

// ─────────────────────────────────────────────────────────────
// 1. Screen Shake
// ─────────────────────────────────────────────────────────────

/**
 * Trigger a camera shake for juice feedback.
 *
 * @param scene      Active Phaser Scene (used for camera access)
 * @param intensity  Shake strength in px (default 5). Higher = more violent.
 * @param duration   Shake duration in ms (default 100).
 */
export function screenShake(
  scene: Phaser.Scene,
  intensity = 5,
  duration = 100,
): void {
  scene.cameras.main.shake(duration, intensity / 200);
}

// ─────────────────────────────────────────────────────────────
// 2. Hit-Stop (Frame Freeze)
// ─────────────────────────────────────────────────────────────

/**
 * Brief "hit-stop" / frame-freeze for impact emphasis.
 *
 * Scales the scene's time to 0 for `ms` milliseconds,
 * then linearly restores it back to 1. Feels like a punch.
 *
 * **Usage**: call on perfect pass or collision.
 *
 * @param scene   Active Phaser Scene
 * @param ms      Freeze duration in ms (default 80). Recommended: 60-120.
 */
export function hitStop(
  scene: Phaser.Scene,
  ms = 80,
): void {
  // Freeze time instantly
  scene.time.timeScale = 0;

  scene.time.delayedCall(ms, () => {
    // Ramp timeScale smoothly from 0 → 1 (no downward dip)
    scene.tweens.add({
      targets: scene.time,
      timeScale: { from: 0, to: 1 },
      duration: 80,
      ease: 'Sine.easeOut',
    });
  });
}

// ─────────────────────────────────────────────────────────────
// 3. Particle Burst
// ─────────────────────────────────────────────────────────────

/**
 * Instant one-shot particle burst at a world position.
 *
 * Spawns a short-lived emitter that fires `n` particles in a
 * radial pattern, then auto-destroys after the last particle dies.
 *
 * @param scene   Active Phaser Scene
 * @param x       World X of burst origin
 * @param y       World Y of burst origin
 * @param color   Tint color (0xRRGGBB number)
 * @param n       Number of particles (default 15)
 */
export function particleBurst(
  scene: Phaser.Scene,
  x: number,
  y: number,
  color: number,
  n = 15,
): void {
  const dotKey = createParticleDot(scene);

  const emitter = scene.add.particles(x, y, dotKey, {
    speed: { min: 40, max: 160 },
    angle: { min: 0, max: 360 },
    scale: { start: 0.8, end: 0 },
    alpha: { start: 1, end: 0 },
    lifespan: { min: 300, max: 600 },
    quantity: n,
    tint: color,
    emitting: false,
  });

  emitter.explode(n);

  // Cleanup after the last particle fades
  scene.time.delayedCall(700, () => {
    emitter.destroy();
  });
}

// ─────────────────────────────────────────────────────────────
// 3b. Perfect Burst (v38) — a bigger, juicier perfect-pass celebration
// ─────────────────────────────────────────────────────────────

/**
 * Enhanced perfect-pass particle burst: 48 × 6px gold dots + 10 white flash
 * particles + 6 large warm chunks. Replaces the old 20 × 4px barely-visible
 * burst. Self-cleans after the last particle dies.
 *
 * @param scene   Active Phaser Scene
 * @param x       Burst origin X
 * @param y       Burst origin Y
 */
export function perfectBurst(
  scene: Phaser.Scene,
  x: number,
  y: number,
): void {
  const goldDot = createParticleDot(scene, 6);
  const gold = scene.add.particles(x, y, goldDot, {
    speed: { min: 60, max: 260 },
    angle: { min: 0, max: 360 },
    scale: { start: 1, end: 0 },
    alpha: { start: 1, end: 0 },
    lifespan: { min: 450, max: 750 },
    quantity: 36,
    tint: COLORS.PERFECT_GOLD,
    emitting: false,
  });
  gold.explode(36);

  // White flash streaks — the "pop" of the impact (v38b: 10 → 6)
  const whiteDot = createParticleDot(scene, 5);
  const white = scene.add.particles(x, y, whiteDot, {
    speed: { min: 80, max: 200 },
    angle: { min: 0, max: 360 },
    scale: { start: 1, end: 0 },
    alpha: { start: 1, end: 0 },
    lifespan: { min: 150, max: 250 },
    quantity: 6,
    tint: 0xffffff,
    emitting: false,
  });
  white.explode(6);

  // Large warm chunks — weight
  const shard = createParticleShard(scene, 8);
  const chunks = scene.add.particles(x, y, shard, {
    speed: { min: 40, max: 160 },
    angle: { min: 0, max: 360 },
    scale: { start: 1, end: 0 },
    alpha: { start: 1, end: 0 },
    lifespan: { min: 600, max: 800 },
    quantity: 6,
    tint: 0xffec8b,
    emitting: false,
  });
  chunks.explode(6);

  scene.time.delayedCall(900, () => {
    gold.destroy();
    white.destroy();
    chunks.destroy();
  });
}

// ─────────────────────────────────────────────────────────────
// 4. Squash & Stretch
// ─────────────────────────────────────────────────────────────

/**
 * Apply a squash-and-stretch tween to any Phaser game object.
 *
 * Useful for: tower block addition (squash on land → stretch back),
 * gate pass, collectible pickup "pop".
 *
 * @param scene   Active Phaser Scene (for tween factory)
 * @param obj     Any Phaser game object with `scaleX` / `scaleY`
 * @param sx      Horizontal squash factor (e.g. 1.3 = stretch wide)
 * @param sy      Vertical squash factor (e.g. 0.7 = squash flat)
 * @param dur     Duration of the squash phase in ms (default 100).
 *                A second bounce-back phase follows automatically.
 */
export function squashStretch(
  scene: Phaser.Scene,
  obj: Phaser.GameObjects.Components.Transform & { scaleX: number; scaleY: number },
  sx: number,
  sy: number,
  dur = 100,
): void {
  const origSX = obj.scaleX;
  const origSY = obj.scaleY;

  // Phase 1 — squash to target
  scene.tweens.add({
    targets: obj,
    scaleX: sx,
    scaleY: sy,
    duration: dur,
    ease: 'Back.easeIn',
    onComplete: () => {
      // Phase 2 — bounce back to original
      scene.tweens.add({
        targets: obj,
        scaleX: origSX,
        scaleY: origSY,
        duration: dur * 1.4,
        ease: 'Elastic.easeOut',
        easeParams: [1, 0.5],
      });
    },
  });
}

// ─────────────────────────────────────────────────────────────
// 5. Floating Text
// ─────────────────────────────────────────────────────────────

/**
 * Spawn a floating score / feedback label that rises, fades,
 * and self-destructs.
 *
 * @param scene   Active Phaser Scene
 * @param x       World X
 * @param y       World Y
 * @param text    String to display (e.g. "+10", "完美!", "Combo x3")
 * @param color   CSS-compatible colour string (default: PERFECT_GOLD)
 * @param dur     Total animation duration in ms (default 600)
 */
export function floatingText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  color = '#FFD700',
  dur = 600,
): void {
  const label = scene.add.text(x, y, text, {
    fontFamily: "'Segoe UI', Arial, sans-serif",
    fontSize: FONTS.FLOATING,
    fontStyle: 'bold',
    color,
    stroke: '#000000',
    strokeThickness: 3,
  }).setOrigin(0.5, 0.5).setDepth(1000);

  // Rise + fade
  scene.tweens.add({
    targets: label,
    y: y - 40,
    alpha: { from: 1, to: 0 },
    duration: dur,
    ease: 'Cubic.easeOut',
    onComplete: () => label.destroy(),
  });
}

// ─────────────────────────────────────────────────────────────
// 6. Slow-Mo Failure
// ─────────────────────────────────────────────────────────────

/**
 * Gradually slow down time on failure (crash into gate).
 * Creates the dramatic "oh no..." moment.
 *
 * After the ramp, time stays slow until `restoreSpeed()` is called.
 *
 * @param scene     Active Phaser Scene
 * @param target    Minimum time scale (default 0.2). 1 = normal speed.
 * @param rampMs    How long the ramp-down takes (default 400)
 * @returns         An object with `restore()` to bring speed back
 */
export function slowMoFailure(
  scene: Phaser.Scene,
  target = 0.2,
  rampMs = 400,
): { restore: () => void } {
  scene.tweens.add({
    targets: scene.time,
    timeScale: target,
    duration: rampMs,
    ease: 'Sine.easeIn',
  });

  return {
    /** Restore normal time speed over 300 ms. */
    restore: () => {
      scene.tweens.add({
        targets: scene.time,
        timeScale: 1,
        duration: 300,
        ease: 'Sine.easeOut',
      });
    },
  };
}

// ─────────────────────────────────────────────────────────────
// 7. Dash Trail
// ─────────────────────────────────────────────────────────────

/**
 * Start a continuous dash trail behind a target object.
 *
 * Returns a control handle — call `handle.update()` every frame
 * in the scene's `update()` loop, and `handle.stop()` to end.
 *
 * @param scene   Active Phaser Scene
 * @param target  The game object to trail (player sprite)
 * @param color   Trail tint colour
 * @returns       `{ update: () => void, stop: () => void }`
 */
export function dashTrail(
  scene: Phaser.Scene,
  target: Phaser.GameObjects.Components.Transform & { x: number; y: number; alpha: number },
  color = COLORS.PARTICLE_DASH,
): { update: () => void; stop: () => void } {
  const dotKey = createParticleDot(scene);

  const emitter = scene.add.particles(0, 0, dotKey, {
    speed: { min: 15, max: 40 },
    angle: { min: 150, max: 210 },
    scale: { start: 1.2, end: 0 },
    alpha: { start: 0.85, end: 0 },
    lifespan: { min: 300, max: 500 },
    tint: color,
    frequency: 25,
    emitting: false,
  });

  let active = true;

  return {
    /** Call every frame while dashing. */
    update: () => {
      if (!active) return;
      emitter.setPosition(target.x, target.y);
      emitter.emitting = true;
    },

    /** Stop the trail and clean up. */
    stop: () => {
      active = false;
      emitter.stop();
      scene.time.delayedCall(500, () => {
        emitter.destroy();
      });
    },
  };
}
