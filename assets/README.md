# assets/ — Runtime Texture Generation

This project does **not** use static image files for game sprites.
All visual assets (tower blocks, gates, player, road tiles, particles,
collectibles) are generated at runtime via **Phaser Graphics** in
`src/visuals/TextureFactory.ts`.

## Why

- **Zero external dependencies** — no PNG/JPG/GIF files to track, size-limit,
  or load over the network.
- **Instant iteration** — change a colour in `Theme.ts` and every texture
  rebuilds on the next reload.
- **Smaller payload** — the entire visual system is a few KB of drawing
  commands, not hundreds of KB of raster images.
- **Resolution independence** — all textures render sharply at any device
  pixel ratio without `@2x` / `@3x` asset management.

## How to use

```ts
import { generateAllTextures } from '../visuals/TextureFactory';

// Call once in BootScene.create() or early in GameScene.create():
generateAllTextures(this);
```

After that, use the generated keys like any Phaser texture key:

```ts
this.add.image(x, y, 'tex_player');
this.add.image(x, y, 'tex_tower_block');
this.add.image(x, y, 'tex_gate');
// ... etc.
```

## Generated texture keys

| Key | Size (default) | Description |
|-----|:-------------:|-------------|
| `tex_tower_block` | 40x18 | Single stackable tower block |
| `tex_gate` | 80x120 | Height gate with posts, header, danger stripes |
| `tex_gate_badge` | 24x24 | Circular badge for gate height number |
| `tex_player` | 32x48 | Player character (geometric) |
| `tex_road_tile` | 64x64 | Seamless road surface tile |
| `tex_particle_dot` | 4x4 | Soft circle for particle emitters |
| `tex_particle_shard` | 6x6 | Sharp fragment for crash/shatter |
| `tex_collect_small` | 16x16 | Small collectible block (+2 layers) |
| `tex_collect_large` | 24x24 | Large golden collectible (+5 layers) |
| `tex_collect_combo` | 18x18 | Flame-colored combo pick-up |
