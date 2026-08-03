// ============================================================
// Tower Dash — Player state machine & tower management
// ============================================================
import { PlayerState } from '../types';
import {
  SLIDE_SPEED,
  DASH_SPEED,
  STACK_RATE,
  MAX_TOWER,
  INITIAL_TOWER,
  SPEED_LERP_FACTOR,
} from './constants';

export class Player {
  state: PlayerState = PlayerState.SLIDE;
  towerHeight: number = INITIAL_TOWER;
  speed: number = SLIDE_SPEED;
  combo: number = 0;
  isHolding: boolean = false;
  isDashing: boolean = false;

  private targetSpeed: number = SLIDE_SPEED;

  // ---- Public API ----

  /** Call every frame with delta in seconds. Grows tower if holding. */
  update(dt: number): void {
    // Smooth speed transition (GDD 8.3: smooth, not instant)
    this.speed += (this.targetSpeed - this.speed) * Math.min(SPEED_LERP_FACTOR * dt, 1);

    // Grow tower if holding
    if (this.isHolding) {
      this.towerHeight = Math.min(this.towerHeight + STACK_RATE * dt, MAX_TOWER);
    }

    // Auto-transition: if dashing with no tower, return to SLIDE
    if (this.towerHeight <= 0 && this.isDashing) {
      this.towerHeight = 0;
      this.isDashing = false;
      this.isHolding = false;
      this.state = PlayerState.SLIDE;
      this.targetSpeed = SLIDE_SPEED;
    }
  }

  /** Handle pointer down — transition state machine */
  onPointerDown(): void {
    switch (this.state) {
      case PlayerState.SLIDE:
        this.state = PlayerState.STACK;
        this.isHolding = true;
        this.isDashing = false;
        this.targetSpeed = SLIDE_SPEED;
        break;
      case PlayerState.DASH:
        this.state = PlayerState.DASH_STACK;
        this.isHolding = true;
        this.isDashing = true;
        this.targetSpeed = DASH_SPEED;
        break;
      // STACK / DASH_STACK: holding already, no transition
    }
  }

  /** Handle pointer up — transition state machine */
  onPointerUp(): void {
    switch (this.state) {
      case PlayerState.STACK:
        this.state = PlayerState.DASH;
        this.isHolding = false;
        this.isDashing = true;
        this.targetSpeed = DASH_SPEED;
        break;
      case PlayerState.DASH_STACK:
        this.state = PlayerState.DASH;
        this.isHolding = false;
        this.isDashing = true;
        this.targetSpeed = DASH_SPEED;
        break;
      // SLIDE / DASH: not holding, no transition
    }
  }

  /** Consume tower layers (gate passage). Returns actual amount consumed. */
  consumeTower(amount: number): void {
    this.towerHeight = Math.max(0, this.towerHeight - amount);
  }

  /** Add tower layers (collectible pickup). Capped at MAX_TOWER. */
  addTower(amount: number): void {
    this.towerHeight = Math.min(this.towerHeight + amount, MAX_TOWER);
  }

  /** Reset combo counter */
  resetCombo(): void {
    this.combo = 0;
  }

  /** Increment combo */
  incrementCombo(): void {
    this.combo += 1;
  }

  /** Reset player to initial state for new game */
  reset(): void {
    this.state = PlayerState.SLIDE;
    this.towerHeight = INITIAL_TOWER;
    this.speed = SLIDE_SPEED;
    this.targetSpeed = SLIDE_SPEED;
    this.isHolding = false;
    this.isDashing = false;
    this.combo = 0;
  }

  /** Get the current tower height as integer layers (floor) for visual display */
  get displayedLayers(): number {
    return Math.floor(this.towerHeight);
  }
}
