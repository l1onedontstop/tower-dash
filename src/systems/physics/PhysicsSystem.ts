import Phaser from 'phaser';
import { PhysicsGroup } from '../../types';

/**
 * PhysicsSystem — thin wrapper over Phaser Arcade Physics.
 *
 * How gameplay code consumes it:
 *   const physics = this.scene.get('GameScene').physicsSystem;
 *   physics.addCollider(player.sprite, obstacleGroup, () => { ... });
 *
 * Contract:
 *   - All methods delegate to `this.scene.physics` (Arcade Physics).
 *   - Groups are created via `makeGroup(name)` and returned as
 *     `Phaser.Physics.Arcade.Group`.
 *   - Collider/overlap callbacks receive the two colliding game objects.
 *   - This wrapper exists so gameplay code never imports Phaser directly
 *     (optional — but useful for testability and mocking).
 */
export class PhysicsSystem {
  private scene: Phaser.Scene;
  private groups: Map<string, Phaser.Physics.Arcade.Group> = new Map();

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  // ---------- Group management ----------

  /** Create or retrieve a named physics group. */
  makeGroup(name: PhysicsGroup): Phaser.Physics.Arcade.Group {
    const existing = this.groups.get(name);
    if (existing) return existing;

    const group = this.scene.physics.add.group();
    this.groups.set(name, group);
    return group;
  }

  /** Get an existing group by name. Returns undefined if not created yet. */
  getGroup(name: PhysicsGroup): Phaser.Physics.Arcade.Group | undefined {
    return this.groups.get(name);
  }

  // ---------- Collision & overlap ----------

  /**
   * Register a collider between two targets.
   * Targets can be: Sprite, Group, or any Arcade physics body.
   */
  addCollider(
    a: Phaser.Types.Physics.Arcade.ArcadeColliderType,
    b: Phaser.Types.Physics.Arcade.ArcadeColliderType,
    callback?: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback,
  ): Phaser.Physics.Arcade.Collider {
    return this.scene.physics.add.collider(a, b, callback ?? (() => {}));
  }

  /**
   * Register an overlap detector between two targets.
   * Fires callback when they overlap (no physical collision).
   */
  addOverlap(
    a: Phaser.Types.Physics.Arcade.ArcadeColliderType,
    b: Phaser.Types.Physics.Arcade.ArcadeColliderType,
    callback?: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback,
  ): Phaser.Physics.Arcade.Collider {
    return this.scene.physics.add.overlap(a, b, callback ?? (() => {}));
  }

  // ---------- Velocity helpers ----------

  /** Set velocity on a physics-enabled sprite or body. */
  setVelocity(
    target: Phaser.Physics.Arcade.Sprite | Phaser.Physics.Arcade.Body,
    vx: number,
    vy: number,
  ): void {
    if (target instanceof Phaser.Physics.Arcade.Body) {
      target.setVelocity(vx, vy);
    } else {
      target.setVelocity(vx, vy);
    }
  }

  /** Enable Arcade Physics on a sprite. */
  enable(sprite: Phaser.GameObjects.Sprite): void {
    this.scene.physics.add.existing(sprite);
  }

  /** Set world gravity (x, y). */
  setGravity(x: number, y: number): void {
    this.scene.physics.world.gravity.set(x, y);
  }
}
