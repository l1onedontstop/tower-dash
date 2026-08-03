import Phaser from 'phaser';
import { SwipeDirection, SwipePayload, TapPayload, HoldPayload } from '../../types';

/**
 * InputSystem — the only touch/pointer input source gameplay code should consume.
 *
 * How gameplay code consumes it:
 *   const input = this.scene.get('GameScene').inputSystem;
 *   input.onTap((p) => { ... });
 *   input.onSwipe((p) => { ... });
 *
 * Contract:
 *   - All callbacks are registered via `on*` methods and receive typed payloads.
 *   - Only ONE active pointer is tracked (hypercasual single-touch).
 *   - Swipe detection: min 30px distance, max 500ms duration.
 */
export class InputSystem {
  private scene: Phaser.Scene;

  // State
  private pointerDown = false;
  private pointerX = 0;
  private pointerY = 0;
  private downTime = 0;
  private downX = 0;
  private downY = 0;
  private holdTimer?: Phaser.Time.TimerEvent;

  // Callback lists
  private tapCallbacks: Array<(p: TapPayload) => void> = [];
  private swipeCallbacks: Array<(p: SwipePayload) => void> = [];
  private holdCallbacks: Array<(p: HoldPayload) => void> = [];

  // Swipe detection threshold
  private readonly SWIPE_MIN_DISTANCE = 30;
  private readonly SWIPE_MAX_DURATION = 500;
  private readonly HOLD_DURATION = 400;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.setupListeners();
  }

  // ---------- Public read-only state ----------

  isPointerDown(): boolean {
    return this.pointerDown;
  }

  getPointerX(): number {
    return this.pointerX;
  }

  getPointerY(): number {
    return this.pointerY;
  }

  // ---------- Callback registration ----------

  onTap(callback: (payload: TapPayload) => void): void {
    this.tapCallbacks.push(callback);
  }

  onSwipe(callback: (payload: SwipePayload) => void): void {
    this.swipeCallbacks.push(callback);
  }

  onHold(callback: (payload: HoldPayload) => void): void {
    this.holdCallbacks.push(callback);
  }

  // ---------- Internal ----------

  private setupListeners(): void {
    this.scene.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.pointerDown = true;
      this.downTime = this.scene.time.now;
      this.downX = pointer.x;
      this.downY = pointer.y;
      this.pointerX = pointer.x;
      this.pointerY = pointer.y;

      // Start hold timer
      this.holdTimer = this.scene.time.delayedCall(this.HOLD_DURATION, () => {
        this.fireHold({ x: this.downX, y: this.downY, duration: this.HOLD_DURATION });
      });
    });

    this.scene.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.pointerDown) return;
      this.pointerX = pointer.x;
      this.pointerY = pointer.y;
    });

    this.scene.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      this.pointerDown = false;
      this.pointerX = pointer.x;
      this.pointerY = pointer.y;

      // Cancel hold
      this.holdTimer?.remove(false);

      const dt = this.scene.time.now - this.downTime;
      const dx = pointer.x - this.downX;
      const dy = pointer.y - this.downY;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < this.SWIPE_MIN_DISTANCE) {
        // It's a tap
        this.fireTap({ x: pointer.x, y: pointer.y, timestamp: this.scene.time.now });
      } else if (dt <= this.SWIPE_MAX_DURATION) {
        // It's a swipe
        this.fireSwipe({
          direction: this.classifySwipe(dx, dy),
          distance: dist,
          duration: dt,
          startX: this.downX,
          startY: this.downY,
          endX: pointer.x,
          endY: pointer.y,
        });
      }
      // else: long drag — ignore for hypercasual
    });
  }

  private classifySwipe(dx: number, dy: number): SwipeDirection {
    if (Math.abs(dx) > Math.abs(dy)) {
      return dx > 0 ? 'right' : 'left';
    }
    return dy > 0 ? 'down' : 'up';
  }

  private fireTap(payload: TapPayload): void {
    for (const cb of this.tapCallbacks) cb(payload);
  }

  private fireSwipe(payload: SwipePayload): void {
    for (const cb of this.swipeCallbacks) cb(payload);
  }

  private fireHold(payload: HoldPayload): void {
    for (const cb of this.holdCallbacks) cb(payload);
  }
}
