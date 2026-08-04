// ============================================================
// Tower Dash — Player state machine & tower management
//
// 【v3.2 Slot Mechanic】
// - Auto-regen when tower=0 (3 layers/s → cap at 5)
// - DASH_STACK auto-stop when tower exceeds gate+window
// - Slot-aware addTower with truncation option
// ============================================================
import { PlayerState } from '../types';
import {
  SLIDE_SPEED,
  DASH_SPEED,
  DASH_BURST_DURATION,
  STACK_RATE as DEFAULT_STACK_RATE,
  MAX_TOWER as DEFAULT_MAX_TOWER,
  INITIAL_TOWER,
  SPEED_LERP_FACTOR,
  TOWER_AUTO_REGEN_RATE,
  TOWER_AUTO_REGEN_CAP,
  DASH_STACK_STOP_MARGIN,
} from './constants';

export class Player {
  state: PlayerState = PlayerState.SLIDE;
  towerHeight: number = INITIAL_TOWER;
  speed: number = SLIDE_SPEED;
  combo: number = 0;
  isHolding: boolean = false;
  isDashing: boolean = false;

  private targetSpeed: number = SLIDE_SPEED;

  // ---- v3: Dynamic caps (updated per-frame by GameScene) ----
  private _maxTower: number = DEFAULT_MAX_TOWER;
  private _stackRate: number = DEFAULT_STACK_RATE;

  // ---- v3.2: Slot-aware state ----
  /** Next gate's height (0 if no gate ahead). Used for DASH_STACK auto-stop. */
  private _nextGateHeight: number = 0;
  /** Current slot window. Used for DASH_STACK auto-stop. */
  private _slotWindow: number = 3;
  /** Whether DASH_STACK auto-stop is active (tower exceeded slot upper bound). */
  dashStackBlocked: boolean = false;

  /** v3.3: seconds of full-speed dash remaining after a release. When it
   *  reaches 0 the player eases back to SLIDE_SPEED, giving time to rebuild
   *  the tower before the next gate. */
  private dashBurstRemaining: number = 0;

  /** v3.4: base dash burst duration (seconds). Can be overridden by character skills. */
  private _dashBurstDuration: number = DASH_BURST_DURATION;

  /** v3.5: global movement speed multiplier that ramps up with distance.
   *  Difficulty comes from speed (harder timing) while gate spacing stays
   *  generous — never from cramped gates. */
  private _speedRamp: number = 1;

  // ---- Public API ----

  /** Call every frame with delta in seconds. Grows tower if holding. */
  update(dt: number): void {
    // Smooth speed transition (GDD 8.3: smooth, not instant)
    this.speed += (this.targetSpeed - this.speed) * Math.min(SPEED_LERP_FACTOR * dt, 1);

    // ---- v3.3: dash burst expiry — ease back to slide for rebuild room ----
    if (this.state === PlayerState.DASH || this.state === PlayerState.DASH_STACK) {
      if (this.dashBurstRemaining > 0) {
        this.dashBurstRemaining -= dt;
        if (this.dashBurstRemaining <= 0) {
          this.dashBurstRemaining = 0;
          this.targetSpeed = this.slideSpeed;
        }
      }
    }

    // ---- v3.2: DASH_STACK auto-stop check ----
    this.dashStackBlocked = false;
    if (this.state === PlayerState.DASH_STACK && this._nextGateHeight > 0) {
      const slotUpperBound = this._nextGateHeight + this._slotWindow + DASH_STACK_STOP_MARGIN;
      if (this.towerHeight >= slotUpperBound) {
        this.dashStackBlocked = true;
      }
    }

    // Grow tower if holding (v3: uses dynamic stackRate + maxTower)
    // v3.2: DASH_STACK auto-stop prevents growth when tower exceeds slot upper bound
    if (this.isHolding && !this.dashStackBlocked) {
      this.towerHeight = Math.min(this.towerHeight + this._stackRate * dt, this._maxTower);
    }

    // ---- v3.2: Auto-regen when tower=0 in SLIDE ----
    if (!this.isHolding && this.towerHeight <= 0 && this.state === PlayerState.SLIDE) {
      this.towerHeight = Math.min(
        this.towerHeight + TOWER_AUTO_REGEN_RATE * dt,
        TOWER_AUTO_REGEN_CAP,
      );
    }

    // Auto-transition: if dashing with no tower, return to SLIDE
    if (this.towerHeight <= 0 && this.isDashing) {
      this.towerHeight = 0;
      this.isDashing = false;
      this.isHolding = false;
      this.state = PlayerState.SLIDE;
      this.targetSpeed = this.slideSpeed;
    }
  }

  // ---- v3: Dynamic cap setters (call each frame or on upgrade change) ----

  /** Set the current max tower cap (from getMaxTower). */
  setMaxTower(value: number): void {
    this._maxTower = value;
  }

  /** Set the current stack rate (from getStackRate). */
  setStackRate(value: number): void {
    this._stackRate = value;
  }

  /** v3.4: Set dash burst duration (character skill override). */
  setDashBurstDuration(value: number): void {
    this._dashBurstDuration = value;
  }

  /** v3.5: Set the global movement speed multiplier (ramps with distance). */
  setSpeedRamp(mult: number): void {
    this._speedRamp = Math.max(1, mult);
  }

  /** Current effective slide speed (base × ramp). */
  get slideSpeed(): number {
    return SLIDE_SPEED * this._speedRamp;
  }

  /** Current effective dash speed (base × ramp). */
  get dashSpeed(): number {
    return DASH_SPEED * this._speedRamp;
  }

  /** v3.5: End the dash burst early and settle to slide speed. Called right
   *  after a successful gate pass so the post-pass dash does not carry the
   *  player straight into the next gate with zero rebuild time. Also drops
   *  the state to SLIDE/STACK — otherwise holding after a pass would re-enter
   *  DASH_STACK (18 u/s) and eat the rebuild window all over again. */
  endDashBurst(): void {
    this.dashBurstRemaining = 0;
    this.targetSpeed = this.slideSpeed;
    if (this.state === PlayerState.DASH || this.state === PlayerState.DASH_STACK) {
      this.isDashing = false;
      this.state = this.isHolding ? PlayerState.STACK : PlayerState.SLIDE;
    }
  }

  /** Read current max tower cap. */
  get maxTower(): number {
    return this._maxTower;
  }

  /** Read current stack rate. */
  get stackRate(): number {
    return this._stackRate;
  }

  // ---- v3.2: Slot-aware methods ----

  /**
   * Set next gate info for DASH_STACK auto-stop.
   * Call whenever the next gate changes or the slot window is recomputed.
   */
  setNextGateSlot(gateHeight: number, slotWindow: number): void {
    this._nextGateHeight = gateHeight;
    this._slotWindow = slotWindow;
  }

  /**
   * Add tower layers with optional slot-aware truncation.
   * When `respectSlot` is true and a next gate is set, the tower
   * will be capped at gateHeight+slotWindow to prevent collectibles
   * from causing crash_high.
   *
   * @param amount       Layers to add.
   * @param respectSlot  If true, cap at slot upper bound.
   */
  addTower(amount: number, respectSlot: boolean = false): void {
    let cap = this._maxTower;
    if (respectSlot && this._nextGateHeight > 0) {
      const slotCap = this._nextGateHeight + this._slotWindow;
      cap = Math.min(cap, slotCap);
    }
    this.towerHeight = Math.min(this.towerHeight + amount, cap);
  }

  /** Handle pointer down — transition state machine */
  onPointerDown(): void {
    switch (this.state) {
      case PlayerState.SLIDE:
        this.state = PlayerState.STACK;
        this.isHolding = true;
        this.isDashing = false;
        this.targetSpeed = this.slideSpeed;
        break;
      case PlayerState.DASH:
        this.state = PlayerState.DASH_STACK;
        this.isHolding = true;
        this.isDashing = true;
        this.targetSpeed = this.dashSpeed;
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
        this.targetSpeed = this.dashSpeed;
        this.dashBurstRemaining = this._dashBurstDuration;
        break;
      case PlayerState.DASH_STACK:
        this.state = PlayerState.DASH;
        this.isHolding = false;
        this.isDashing = true;
        this.targetSpeed = this.dashSpeed;
        this.dashBurstRemaining = this._dashBurstDuration;
        break;
      // SLIDE / DASH: not holding, no transition
    }
  }

  /** Consume tower layers (gate passage). Returns actual amount consumed. */
  consumeTower(amount: number): void {
    this.towerHeight = Math.max(0, this.towerHeight - amount);
  }

  /** Reset combo counter */
  resetCombo(): void {
    this.combo = 0;
    this._speedRamp = 1;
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
    this.targetSpeed = this.slideSpeed;
    this.isHolding = false;
    this.isDashing = false;
    this.combo = 0;
    // Reset to v2 defaults (integration layer will override after reset)
    this._maxTower = DEFAULT_MAX_TOWER;
    this._stackRate = DEFAULT_STACK_RATE;
    // v3.2: Reset slot-aware state
    this._nextGateHeight = 0;
    this._slotWindow = 3;
    this.dashStackBlocked = false;
    // v3.3: Reset dash burst
    this.dashBurstRemaining = 0;
    // v3.4: Reset dash burst duration to default
    this._dashBurstDuration = DASH_BURST_DURATION;
  }

  /** Get the current tower height as integer layers (floor) for visual display */
  get displayedLayers(): number {
    return Math.floor(this.towerHeight);
  }
}
