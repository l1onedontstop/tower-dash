# ARCHITECTURE.md — Hypercasual Game

> **Target audience**: Subsequent AI agents implementing gameplay, art, audio, and level design. Read this before writing any code.

---

## 1. Project Overview

| Item | Value |
|------|-------|
| **Tech stack** | Phaser 3.90.0 + TypeScript 5.7 + Vite 6 |
| **Target** | Mobile browser (portrait), single-touch |
| **Design resolution** | 390 x 844 (iPhone 14/15/16 logical) |
| **Scaling** | `Phaser.Scale.FIT` + `CENTER_BOTH` — letterboxes on non-matching aspect ratios |
| **Physics** | Phaser Arcade Physics (zero gravity by default) |

### Directory Structure

```
hypercasual-game/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── assets/
│   ├── images/          # Static sprites
│   ├── audio/
│   │   ├── sfx/          # One-shot sound effects
│   │   └── bgm/          # Looping background music
│   └── fonts/            # Web fonts (if any)
├── src/
│   ├── main.ts           # Entry point — creates Phaser.Game
│   ├── config/
│   │   └── GameConfig.ts # Phaser GameConfig + scaling strategy
│   ├── scenes/
│   │   ├── BootScene.ts   # Minimal init, transitions to PreloadScene
│   │   ├── PreloadScene.ts# All asset loading — add new assets here
│   │   └── GameScene.ts   # Main gameplay scene, owns all 4 systems
│   ├── entities/          # Game objects (player, obstacles, collectibles, …)
│   ├── systems/
│   │   ├── input/InputSystem.ts
│   │   ├── score/ScoreSystem.ts
│   │   ├── audio/AudioSystem.ts
│   │   └── physics/PhysicsSystem.ts
│   └── types/
│       └── index.ts       # All shared types, interfaces, constants
├── docs/
│   ├── GDD.md             # Game Design Document (existing, DO NOT DELETE)
│   └── ARCHITECTURE.md    # This file
└── dist/                  # Build output (git-ignored)
```

### Commands

```bash
npm run dev      # Start dev server on port 8080 with HMR
npm run build    # Production build → dist/
npm run preview  # Preview production build locally
```

---

## 2. Module Interface Contracts

### 2.1 Entry Point (`src/main.ts`)

Creates a `Phaser.Game` instance from `gameConfig`. No gameplay logic here.

Exposes `window.__GAME__` in dev mode for debugging.

---

### 2.2 GameConfig (`src/config/GameConfig.ts`)

```ts
import { gameConfig } from './config/GameConfig';
// gameConfig is a Phaser.Types.Core.GameConfig object.
// Import it if you need to read resolution, physics settings, etc.
```

**Key parameters:**
- `width: 390, height: 844` — design canvas; all coordinates are relative to this
- `physics.default: 'arcade'` — gravity `{x:0, y:0}` by default
- `scale.mode: Phaser.Scale.FIT` — canvas scales to fill viewport, preserving aspect ratio
- `scale.autoCenter: Phaser.Scale.CENTER_BOTH` — centers with black bars when needed

---

### 2.3 InputSystem (`src/systems/input/InputSystem.ts`)

**How gameplay code accesses it:**

```ts
const gameScene = this.scene.get('GameScene') as GameScene;
const input = gameScene.inputSystem;
```

**Full API (function signature level):**

| Method | Signature | Description |
|--------|-----------|-------------|
| `isPointerDown()` | `(): boolean` | Is the pointer currently held down? |
| `getPointerX()` | `(): number` | Current pointer X in game coordinates |
| `getPointerY()` | `(): number` | Current pointer Y in game coordinates |
| `onTap(cb)` | `(cb: (p: TapPayload) => void): void` | Fires on tap (down+up < 30px move) |
| `onSwipe(cb)` | `(cb: (p: SwipePayload) => void): void` | Fires on swipe (>=30px, <=500ms) |
| `onHold(cb)` | `(cb: (p: HoldPayload) => void): void` | Fires after 400ms continuous hold |

**Payload types (from `src/types/index.ts`):**

```ts
interface TapPayload  { x: number; y: number; timestamp: number; }
interface SwipePayload {
  direction: 'left' | 'right' | 'up' | 'down';
  distance: number;   // px
  duration: number;   // ms
  startX: number; startY: number;
  endX: number; endY: number;
}
interface HoldPayload  { x: number; y: number; duration: number; }
```

**IMPORTANT**: Only ONE active pointer is tracked. Hypercasual games use single-touch.

---

### 2.4 ScoreSystem (`src/systems/score/ScoreSystem.ts`)

**How gameplay code accesses it:**

```ts
const gameScene = this.scene.get('GameScene') as GameScene;
const score = gameScene.scoreSystem;
```

**Full API:**

| Method | Signature | Description |
|--------|-----------|-------------|
| `addScore(pts)` | `(points: number): void` | Add points; fires `'score-changed'` event |
| `getScore()` | `(): number` | Current session score |
| `getHighScore()` | `(): number` | All-time high score (from localStorage) |
| `reset()` | `(): void` | Reset session score to 0; high score preserved |

**How UI reacts:**

```ts
// Listen on the global Phaser event bus (this.game.events):
this.game.events.on('score-changed', (payload: ScorePayload) => {
  // Update score display
  // payload = { score: number, highScore: number, delta: number }
});
```

**Persistence**: High score is auto-saved to `localStorage` under key `'hypercasual_game_state'`.

---

### 2.5 AudioSystem (`src/systems/audio/AudioSystem.ts`)

**How gameplay code accesses it:**

```ts
const gameScene = this.scene.get('GameScene') as GameScene;
const audio = gameScene.audioSystem;
```

**Full API:**

| Method | Signature | Description |
|--------|-----------|-------------|
| `playSfx(name, opts?)` | `(name: string, opts?: SoundConfig): void` | One-shot SFX, no loop |
| `playBgm(name, opts?)` | `(name: string, opts?: SoundConfig): void` | Looping BGM; stops current BGM first |
| `stopBgm()` | `(): void` | Fade-out current BGM over 300ms |
| `setMasterVolume(v)` | `(vol: number): void` | 0–1, applies to all |
| `setSfxVolume(v)` | `(vol: number): void` | 0–1, SFX only |
| `setBgmVolume(v)` | `(vol: number): void` | 0–1, BGM only |

**SoundConfig:**

```ts
interface SoundConfig {
  volume?: number;  // 0–1, default 1
  loop?: boolean;   // default: false for sfx, true for bgm
  rate?: number;    // playback rate, default 1
  detune?: number;  // pitch shift in cents, default 0
}
```

**Audio asset naming convention (STRICT):**

| Type | Pattern | Examples |
|------|---------|----------|
| SFX | `sfx_{action}_{target}` | `sfx_jump_player`, `sfx_score_pop`, `sfx_hit_obstacle`, `sfx_collect_coin` |
| BGM | `bgm_{context}` | `bgm_menu`, `bgm_gameplay`, `bgm_gameover` |

**Loading audio in PreloadScene:**

```ts
// SFX
this.load.audio('sfx_jump_player', [
  'assets/audio/sfx/jump_player.mp3',
  'assets/audio/sfx/jump_player.ogg',
]);
// BGM
this.load.audio('bgm_gameplay', [
  'assets/audio/bgm/gameplay.mp3',
  'assets/audio/bgm/gameplay.ogg',
]);
```

**IMPORTANT**: Always provide both MP3 and OGG for cross-browser compatibility. Missing keys are silently ignored (no crash).

---

### 2.6 PhysicsSystem (`src/systems/physics/PhysicsSystem.ts`)

Wraps Phaser Arcade Physics. Gameplay code should prefer this wrapper over direct `this.scene.physics` calls — it provides named groups and a cleaner API.

**How gameplay code accesses it:**

```ts
const gameScene = this.scene.get('GameScene') as GameScene;
const physics = gameScene.physicsSystem;
```

**Full API:**

| Method | Signature | Description |
|--------|-----------|-------------|
| `makeGroup(name)` | `(name: PhysicsGroup): Arcade.Group` | Create or get a named physics group |
| `getGroup(name)` | `(name: PhysicsGroup): Arcade.Group \| undefined` | Get existing group, undefined if not created |
| `addCollider(a, b, cb?)` | `(a, b, cb?): Arcade.Collider` | Register a collider between two targets |
| `addOverlap(a, b, cb?)` | `(a, b, cb?): Arcade.Collider` | Register an overlap detector (no physical push) |
| `setVelocity(target, vx, vy)` | `(target, vx, vy): void` | Set velocity on sprite or body |
| `enable(sprite)` | `(sprite: Sprite): void` | Enable Arcade physics on a sprite |
| `setGravity(x, y)` | `(x: number, y: number): void` | Set world gravity |

**PhysicsGroup enum:**

```ts
enum PhysicsGroup {
  DEFAULT = 'default',
  PLAYER = 'player',
  OBSTACLE = 'obstacle',
  COLLECTIBLE = 'collectible',
  BOUNDARY = 'boundary',
}
```

**Usage pattern:**

```ts
// In entity creation:
const playerGroup = physics.makeGroup(PhysicsGroup.PLAYER);
const obstacleGroup = physics.makeGroup(PhysicsGroup.OBSTACLE);

// Add sprite to group:
playerGroup.add(playerSprite);

// Set up collision:
physics.addCollider(playerSprite, obstacleGroup, (player, obstacle) => {
  // Handle collision
});
```

---

### 2.7 Shared Types (`src/types/index.ts`)

All types, enums, and constants live here. **Every agent must read this file first.**

Key exports:

```ts
// Dimensions
export const GAME_WIDTH = 390;
export const GAME_HEIGHT = 844;

// Event names (use these, not raw strings)
export const GameEvents = {
  SCORE_CHANGED: 'score-changed',
  GAME_OVER: 'game-over',
  GAME_START: 'game-start',
  LEVEL_COMPLETE: 'level-complete',
  PLAYER_DIED: 'player-died',
  COLLECTIBLE_PICKED: 'collectible-picked',
} as const;

// Types (see file for full definitions)
export interface LevelConfig { ... }
export interface ScorePayload { ... }
export interface SwipePayload { ... }
export interface TapPayload { ... }
export enum PhysicsGroup { ... }
```

---

## 3. Event Bus Architecture

All cross-system communication goes through `this.game.events` (Phaser's global EventEmitter).

**Event flow:**

```
[Gameplay Logic]
    │
    ├── addScore(10) ──► ScoreSystem ──► emits 'score-changed' ──► [UI Layer]
    │
    ├── player dies ───► emits 'game-over' ──► [UI Layer] [Audio: playSfx('sfx_die_player')]
    │
    └── input system taps ──► [Gameplay Logic] direct callback, no event bus needed
```

**Rule**: Systems talk to each other via the event bus. Gameplay code can call system methods directly (e.g., `audio.playSfx()`). Never import one system into another.

---

## 4. Art Asset Conventions

### Naming

| Category | Pattern | Example |
|----------|---------|---------|
| Sprites (static) | `{category}_{name}` | `player_idle`, `obstacle_spike`, `collectible_coin`, `ui_button_play` |
| Spritesheets | `{name}_sheet` | `player_sheet`, `enemy_sheet` |
| Atlases | `{name}_atlas` | `ui_atlas` |
| Backgrounds | `bg_{name}` | `bg_level1`, `bg_menu` |

### Dimensions

| Asset type | Max size | Notes |
|-----------|----------|-------|
| Character sprites | 128x128 px | Design at 2x if needed, scale down |
| Obstacles | 64x64 px | Smaller obstacles can share a spritesheet |
| Collectibles | 32x32 px | Keep small for performance |
| UI icons | 64x64 px | |
| Backgrounds | 390x844 px | Full screen; if tiled, design the tile |
| BGM files | < 1 MB | MP3 128kbps |
| SFX files | < 100 KB | MP3 128kbps, keep short (< 2 sec) |

### File format

- Images: PNG (with alpha if needed)
- Audio: Provide BOTH `.mp3` AND `.ogg` for every sound
- Fonts: WOFF2 if custom fonts are needed

---

## 5. Level Configuration JSON Schema

Levels are defined as JSON files loaded at runtime. Schema:

```json
{
  "id": 1,
  "name": "Level 1 - Getting Started",
  "version": "1.0",
  "gameplay": {
    "timeLimit": 60,
    "scoreToPass": 100,
    "startSpeed": 1,
    "maxSpeed": 3,
    "speedRampPerSec": 0.02
  },
  "spawner": {
    "obstacleInterval": [1500, 3000],
    "collectibleInterval": [2000, 4000],
    "maxObstacles": 5
  },
  "theme": {
    "backgroundColor": "#1a1a2e",
    "obstacleTint": 0xff4444,
    "collectibleTint": 0x44ff44
  }
}
```

**Field descriptions:**

| Field | Type | Description |
|-------|------|-------------|
| `id` | number | Unique level ID |
| `name` | string | Display name |
| `version` | "1.0" | Schema version for forward compat |
| `gameplay.timeLimit` | number | Seconds; 0 = no time limit (endless) |
| `gameplay.scoreToPass` | number | Score threshold to pass; 0 = no threshold |
| `gameplay.startSpeed` | number | Initial speed multiplier (1 = base) |
| `gameplay.maxSpeed` | number | Speed cap multiplier |
| `gameplay.speedRampPerSec` | number | How much speed increases per second |
| `spawner.obstacleInterval` | [min, max] ms | Random interval range for spawning obstacles |
| `spawner.collectibleInterval` | [min, max] ms | Random interval range for spawning collectibles |
| `spawner.maxObstacles` | number | Max obstacles on screen at once |
| `theme` | object (optional) | Visual theme override; omit to use defaults |

The TypeScript interface (`LevelConfig` in `src/types/index.ts`) is the authoritative definition.

---

## 6. For Subsequent Agents: How to Plug In

### Gameplay Agent

1. Read `src/types/index.ts` — understand types, events, dimensions.
2. Create entity classes in `src/entities/` (e.g., `Player.ts`, `Obstacle.ts`).
3. Write gameplay logic in `src/scenes/GameScene.ts` (the `create()` and `update()` methods).
4. Access systems via `this.scene.get('GameScene')` cast to `GameScene`.
5. Emit events via `this.game.events.emit(GameEvents.XXX, payload)`.
6. Add new events to `GameEvents` in `src/types/index.ts` if needed.
7. Do NOT modify system files unless adding a necessary public method.

### Art Agent

1. Read this document's Section 4 (Art Asset Conventions).
2. Place images in `assets/images/`.
3. Register new assets in `src/scenes/PreloadScene.ts` `preload()` method.
4. Use the naming conventions exactly — code references assets by key string.
5. Design at 390x844; backgrounds should fill exactly this resolution.
6. Character/obstacle sprites should fit within the max sizes listed in Section 4.

### Audio Agent

1. Read Section 2.5 (AudioSystem API) and Section 4 (file naming/sizes).
2. Place SFX in `assets/audio/sfx/`, BGM in `assets/audio/bgm/`.
3. Provide BOTH `.mp3` and `.ogg` for every sound.
4. Register new audio in `src/scenes/PreloadScene.ts` `preload()` method.
5. Use the naming convention: `sfx_{action}_{target}` for effects, `bgm_{context}` for music.
6. SFX should be < 2 seconds, < 100 KB each.
7. The AudioSystem's `playSfx` / `playBgm` methods are the ONLY way to play audio — gameplay code will call these.

### Level Design Agent

1. Read Section 5 (Level Configuration JSON Schema).
2. Create level JSON files in `assets/levels/` (create the directory).
3. Load levels in PreloadScene or a dedicated scene.
4. The `LevelConfig` interface in `src/types/index.ts` is the contract — any JSON that matches this schema is valid.
5. Tune `gameplay` and `spawner` fields per level to control difficulty curve.

### General Rules for All Agents

1. **Never delete or modify existing files without coordination.** Add new files and register them at the designated injection points (PreloadScene for assets, types/index.ts for new types).
2. **Use the event bus for cross-module communication.** Direct imports between system modules are forbidden.
3. **Design at 390x844.** All coordinates, sprite sizes, and layouts are relative to this resolution. The scaling system handles the rest.
4. **Single touch only.** No multi-touch gestures.
5. **Run `npm run build` after changes.** If it fails, fix before handing off.

---

## 7. Open / Pending Decisions

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Gameplay mechanic (runner? flappy? stack?) | **Blocked on GDD** | Will be determined by design agent |
| 2 | Level data loading mechanism | **Pending** | JSON fetch vs. inline import vs. Phaser loader |
| 3 | UI framework (DOM overlay vs Phaser text) | **Pending** | DOM is easier for text; Phaser is consistent for game feel |
| 4 | Asset pipeline (Sprite sheets vs individual PNGs) | **Pending** | Depends on art agent output |
| 5 | State management across scenes | **Pending** | May need a GameStateManager if more scenes are added |
| 6 | Analytics / event tracking | **Out of scope for MVP** | |
| 7 | Multi-language / i18n | **Out of scope for MVP** | |
