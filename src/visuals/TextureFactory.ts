// ============================================================
// TextureFactory.ts — Runtime texture generation via Phaser
// Graphics. Every texture is drawn programmatically — zero
// external image file dependencies.
//
// Pattern: each exported function accepts a Phaser.Scene,
// generates a unique texture key (idempotent — skips if the
// key already exists), and returns the key string.
// ============================================================

import { COLORS } from './Theme';

// ── Internal helpers ─────────────────────────────────────────

/** Check whether a texture key already exists; return true if it can be reused. */
function cached(scene: Phaser.Scene, key: string): boolean {
  return scene.textures.exists(key);
}

/**
 * Common pattern: create a Graphics object, draw, generate a texture,
 * destroy the Graphics, return the key.
 */
function generate(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (gfx: Phaser.GameObjects.Graphics) => void,
): string {
  if (cached(scene, key)) return key;
  const gfx = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(gfx);
  gfx.generateTexture(key, w, h);
  gfx.destroy();
  return key;
}

// ── Tower block ──────────────────────────────────────────────

/**
 * Single tower block texture.
 *
 * A rounded rectangle with a slight highlight on the top edge
 * — mimics the "stackable block" look used in the tower column.
 *
 * @param scene     Active Phaser Scene
 * @param width     Block width (px), default 40
 * @param height    Block height (px), default 18
 * @returns         Texture key: `'tex_tower_block'`
 */
export function createTowerBlock(
  scene: Phaser.Scene,
  width = 40,
  height = 18,
): string {
  const key = 'tex_tower_block';
  return generate(scene, key, width, height, (gfx) => {
    // v38: fill is white so runtime tint reproduces the palette color exactly.
    // The old teal fill × tint multiplied down to near-black (#0c4c69).
    gfx.fillStyle(0xffffff, 1);
    gfx.fillRoundedRect(0, 0, width, height, 4);

    // Outline (dark — × tint ≈ near-black thin edge, keeps the block shape)
    gfx.lineStyle(2, COLORS.TOWER_OUTLINE, 1);
    gfx.strokeRoundedRect(1, 1, width - 2, height - 2, 4);

    // Top-edge highlight
    gfx.lineStyle(1, 0xffffff, 0.5);
    gfx.lineBetween(4, 3, width - 4, 3);
  });
}

// ── Door / height gate ──────────────────────────────────────

/**
 * Height-gate / door texture.
 *
 * Two vertical posts + a horizontal header bar displaying the
 * required height number. The header bar fills red when the
 * player is below the requirement.
 *
 * @param scene         Active Phaser Scene
 * @param width         Total gate width (px), default 80
 * @param height        Total gate height including header (px), default 120
 * @returns             Texture key: `'tex_gate'`
 */
export function createGateTexture(
  scene: Phaser.Scene,
  width = 80,
  height = 120,
): string {
  const key = 'tex_gate';
  return generate(scene, key, width, height, (gfx) => {
    const postW = 6;
    const headerH = 14;
    const postH = height - headerH;

    // Header bar (neutral — game code will tint at runtime)
    gfx.fillStyle(COLORS.DOOR_HEADER, 1);
    gfx.fillRect(0, 0, width, headerH);

    // Header accent line
    gfx.fillStyle(COLORS.DOOR_FRAME, 1);
    gfx.fillRect(0, headerH - 2, width, 2);

    // Left post
    gfx.fillStyle(COLORS.DOOR_FRAME, 1);
    gfx.fillRect(0, headerH, postW, postH);

    // Right post
    gfx.fillRect(width - postW, headerH, postW, postH);

    // Post inner shadows (dark edge on inside)
    gfx.fillStyle(COLORS.DOOR_HEIGHT_LABEL, 0.15);
    gfx.fillRect(postW, headerH, 1, postH);
    gfx.fillRect(width - postW - 1, headerH, 1, postH);

    // Danger zone stripes at the bottom of the posts
    const stripeH = 4;
    const stripeCount = 3;
    for (let i = 0; i < stripeCount; i++) {
      const sy = postH + headerH - (i + 1) * stripeH * 2;
      gfx.fillStyle(COLORS.DOOR_DANGER, 0.5);
      gfx.fillRect(0, sy, postW, stripeH);
      gfx.fillRect(width - postW, sy, postW, stripeH);
    }
  });
}

/**
 * Smaller texture used as the gate's height-number badge.
 *
 * @param scene   Active Phaser Scene
 * @param size    Badge width & height (square), default 24
 * @returns       Texture key: `'tex_gate_badge'`
 */
export function createGateBadge(
  scene: Phaser.Scene,
  size = 24,
): string {
  const key = 'tex_gate_badge';
  return generate(scene, key, size, size, (gfx) => {
    gfx.fillStyle(COLORS.DOOR_FRAME, 1);
    gfx.fillCircle(size / 2, size / 2, size / 2);
    gfx.lineStyle(2, COLORS.DOOR_HEIGHT_LABEL, 1);
    gfx.strokeCircle(size / 2, size / 2, size / 2 - 1);
  });
}

// ── Player ──────────────────────────────────────────────────

/**
 * Player character texture.
 *
 * A simple geometric figure — circle head + trapezoid body —
 * colored with the player palette.
 *
 * @param scene   Active Phaser Scene
 * @param width   Total sprite width (px), default 32
 * @param height  Total sprite height (px), default 48
 * @returns       Texture key: `'tex_player'`
 */
export function createPlayerTexture(
  scene: Phaser.Scene,
  width = 32,
  height = 48,
): string {
  const key = 'tex_player';
  return generate(scene, key, width, height, (gfx) => {
    const cx = width / 2;

    // v38: grayscale silhouette baked in — the sprite is tinted with the
    // selected character's color at runtime, so a white/grayscale texture
    // reproduces that color exactly (the old blue texture × tint darkened).
    // Relative contrast (body vs outline vs pupils) survives the tint.

    // Body (rounded rect)
    const bodyW = width * 0.7;
    const bodyH = height * 0.55;
    const bodyX = cx - bodyW / 2;
    const bodyY = height * 0.4;
    gfx.fillStyle(0xffffff, 1);
    gfx.fillRoundedRect(bodyX, bodyY, bodyW, bodyH, 4);

    // Body outline (mid-gray — under tint becomes a darker edge)
    gfx.lineStyle(1.5, 0xb0b0b0, 1);
    gfx.strokeRoundedRect(bodyX, bodyY, bodyW, bodyH, 4);

    // Head (circle)
    const headR = width * 0.22;
    gfx.fillStyle(0xffffff, 1);
    gfx.fillCircle(cx, headR + 2, headR);
    gfx.lineStyle(1.5, 0xb0b0b0, 1);
    gfx.strokeCircle(cx, headR + 2, headR);

    // Eyes (white with gray pupils — contrast reads through the tint)
    gfx.fillStyle(0xe8e8e8, 1);
    gfx.fillCircle(cx - 4, headR, 3);
    gfx.fillCircle(cx + 4, headR, 3);
    gfx.fillStyle(0x808080, 1);
    gfx.fillCircle(cx - 4, headR, 1.5);
    gfx.fillCircle(cx + 4, headR, 1.5);

    // Legs (two short blocks)
    const legW = bodyW * 0.3;
    const legH = height * 0.15;
    const legY = bodyY + bodyH;
    gfx.fillStyle(0xcccccc, 1);
    gfx.fillRect(cx - legW - 2, legY, legW, legH);
    gfx.fillRect(cx + 2, legY, legW, legH);
  });
}

// ── Road tile ───────────────────────────────────────────────

/**
 * Seamless road surface tile for horizontal scrolling via
 * `Phaser.GameObjects.TileSprite`.
 *
 * @param scene     Active Phaser Scene
 * @param width     Tile width (px), default 64
 * @param height    Tile height (px), default 64
 * @returns         Texture key: `'tex_road_tile'`
 */
export function createRoadTile(
  scene: Phaser.Scene,
  roadColor: number = COLORS.ROAD_SURFACE,
  width = 64,
  height = 64,
): string {
  // v38: the road color is baked into the texture (keyed by color so switching
  // maps generates the right tile), and the runtime setTint is removed — the
  // old palette tint × texture multiply darkened the road to near-black.
  const key = `tex_road_tile_${roadColor.toString(16).padStart(6, '0')}`;
  return generate(scene, key, width, height, (gfx) => {
    // Road surface
    gfx.fillStyle(roadColor, 1);
    gfx.fillRect(0, 0, width, height);

    // Center lane dashes
    const laneY = height / 2;
    const dashW = width * 0.35;
    const dashH = 3;
    gfx.fillStyle(COLORS.ROAD_LANE, 0.85);
    gfx.fillRect((width - dashW) / 2, laneY - dashH / 2, dashW, dashH);

    // Edge lines
    gfx.fillStyle(COLORS.ROAD_LANE, 0.5);
    gfx.fillRect(0, 4, width, 1.5);
    gfx.fillRect(0, height - 5, width, 1.5);

    // Subtle road texture (horizontal grain)
    gfx.fillStyle(0xffffff, 0.04);
    for (let y = 8; y < height - 8; y += 8) {
      gfx.fillRect(0, y, width, 1);
    }
  });
}

// ── Particles ───────────────────────────────────────────────

/**
 * Single-particle dot — used as the frame source for
 * `Phaser.GameObjects.Particles.ParticleEmitter`.
 *
 * A small soft circle, white by default (tinted by the emitter).
 *
 * @param scene   Active Phaser Scene
 * @param size    Dot diameter (px), default 4
 * @returns       Texture key: `'tex_particle_dot'`
 */
export function createParticleDot(
  scene: Phaser.Scene,
  size = 4,
): string {
  // v38: key by size so a bigger particle (perfect burst) renders a bigger dot
  const key = `tex_particle_dot_${size}`;
  return generate(scene, key, size, size, (gfx) => {
    gfx.fillStyle(0xffffff, 1);
    gfx.fillCircle(size / 2, size / 2, size / 2);
  });
}

/**
 * Small sharp particle for crash/shatter effects.
 *
 * @param scene   Active Phaser Scene
 * @param size    Fragment size (px), default 6
 * @returns       Texture key: `'tex_particle_shard'`
 */
export function createParticleShard(
  scene: Phaser.Scene,
  size = 6,
): string {
  // v38: key by size so a bigger chunk (perfect burst) renders a bigger shard
  const key = `tex_particle_shard_${size}`;
  return generate(scene, key, size, size, (gfx) => {
    gfx.fillStyle(0xffffff, 1);
    // Draw a small irregular quad — looks like a shard
    gfx.fillTriangle(
      size / 2, 0,
      0, size / 2,
      size / 2, size,
    );
    gfx.fillTriangle(
      size / 2, 0,
      size, size / 2,
      size / 2, size,
    );
  });
}

// ── Collectibles ─────────────────────────────────────────────

/**
 * Small collectible block — a mini rounded square with a glow.
 *
 * @param scene   Active Phaser Scene
 * @param size    Width & height (px), default 16
 * @returns       Texture key: `'tex_collect_small'`
 */
export function createCollectibleSmall(
  scene: Phaser.Scene,
  size = 16,
): string {
  const key = 'tex_collect_small';
  return generate(scene, key, size, size, (gfx) => {
    // Glow halo
    gfx.fillStyle(COLORS.COLLECT_SMALL, 0.25);
    gfx.fillCircle(size / 2, size / 2, size / 2);

    // Core block
    gfx.fillStyle(COLORS.COLLECT_SMALL, 1);
    gfx.fillRoundedRect(3, 3, size - 6, size - 6, 3);

    // Inner highlight
    gfx.fillStyle(0xffffff, 0.4);
    gfx.fillRoundedRect(5, 5, size - 10, (size - 10) / 2, 2);
  });
}

/**
 * Large collectible block — gold with a prominent glow aura.
 *
 * @param scene   Active Phaser Scene
 * @param size    Width & height (px), default 24
 * @returns       Texture key: `'tex_collect_large'`
 */
export function createCollectibleLarge(
  scene: Phaser.Scene,
  size = 24,
): string {
  const key = 'tex_collect_large';
  return generate(scene, key, size, size, (gfx) => {
    // Outer glow
    gfx.fillStyle(COLORS.COLLECT_LARGE, 0.2);
    gfx.fillCircle(size / 2, size / 2, size / 2);

    // Mid glow
    gfx.fillStyle(COLORS.COLLECT_LARGE, 0.4);
    gfx.fillCircle(size / 2, size / 2, size / 2 - 2);

    // Core block (rotated square)
    gfx.fillStyle(COLORS.COLLECT_LARGE, 1);
    const inset = 4;
    gfx.fillRoundedRect(inset, inset, size - inset * 2, size - inset * 2, 4);

    // Star highlight
    gfx.fillStyle(0xffffff, 0.6);
    const hs = (size - inset * 2) * 0.3;
    gfx.fillRect(size / 2 - hs / 2, inset + 2, hs, hs / 2);
    gfx.fillRect(size / 2 - hs / 4, inset + 2 - hs / 4, hs / 2, hs);
  });
}

/**
 * Combo collectible — flame-colored block with streak marks.
 *
 * @param scene   Active Phaser Scene
 * @param size    Width & height (px), default 18
 * @returns       Texture key: `'tex_collect_combo'`
 */
export function createCollectibleCombo(
  scene: Phaser.Scene,
  size = 18,
): string {
  const key = 'tex_collect_combo';
  return generate(scene, key, size, size, (gfx) => {
    // Flame glow
    gfx.fillStyle(COLORS.COLLECT_COMBO, 0.3);
    gfx.fillCircle(size / 2, size / 2, size / 2);

    // Core
    gfx.fillStyle(COLORS.COLLECT_COMBO, 1);
    gfx.fillRoundedRect(3, 3, size - 6, size - 6, 3);

    // Flame streaks (diagonal lines)
    gfx.lineStyle(1.5, 0xffffff, 0.5);
    gfx.lineBetween(5, size - 5, size - 5, 5);
    gfx.lineBetween(7, size - 5, size - 5, 7);

    // Hot spot
    gfx.fillStyle(0xffffff, 0.35);
    gfx.fillCircle(size / 2, size / 2, (size - 6) / 4);
  });
}

// ── Batch initialisation ────────────────────────────────────

/**
 * Generate all textures at once. Call once from `BootScene.create()`
 * or early in `GameScene.create()` so every key is ready.
 *
 * @param scene   Active Phaser Scene
 * @returns       Array of generated texture keys (order stable)
 */
export function generateAllTextures(scene: Phaser.Scene): string[] {
  return [
    createTowerBlock(scene),
    createGateTexture(scene),
    createGateBadge(scene),
    createPlayerTexture(scene),
    createRoadTile(scene),
    createParticleDot(scene),
    createParticleShard(scene),
    createCollectibleSmall(scene),
    createCollectibleLarge(scene),
    createCollectibleCombo(scene),
  ];
}
