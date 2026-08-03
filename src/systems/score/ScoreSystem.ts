import Phaser from 'phaser';
import { GameEvents, ScorePayload, GameState } from '../../types';

const LS_KEY = 'hypercasual_game_state';

/**
 * ScoreSystem — manages score, high score, and persistence.
 *
 * How gameplay code consumes it:
 *   const score = this.scene.get('GameScene').scoreSystem;
 *   score.addScore(10);
 *
 * How UI reacts:
 *   this.game.events.on(GameEvents.SCORE_CHANGED, (p: ScorePayload) => { ... });
 *
 * Contract:
 *   - `addScore(n)` fires 'score-changed' on the global game event bus.
 *   - High score is auto-persisted to localStorage.
 *   - `reset()` clears only the current session score; high score is untouched.
 */
export class ScoreSystem {
  private score = 0;
  private highScore = 0;
  private game: Phaser.Game;

  constructor(game: Phaser.Game) {
    this.game = game;
    this.loadState();
  }

  // ---------- Public API ----------

  /** Add points to the current score. Fires SCORE_CHANGED. */
  addScore(points: number): void {
    this.score += points;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.saveState();
    }
    this.emit();
  }

  /** Get the current session score. */
  getScore(): number {
    return this.score;
  }

  /** Get the all-time high score. */
  getHighScore(): number {
    return this.highScore;
  }

  /** Reset current score to 0 (game restart). High score is preserved. */
  reset(): void {
    this.score = 0;
    this.emit();
  }

  // ---------- Persistence ----------

  private loadState(): void {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const state: GameState = JSON.parse(raw);
        this.highScore = state.highScore ?? 0;
      }
    } catch {
      // corrupted state — ignore
    }
  }

  private saveState(): void {
    try {
      const state: GameState = {
        highScore: this.highScore,
        soundEnabled: true,
        musicEnabled: true,
        sfxVolume: 1,
        bgmVolume: 1,
      };
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch {
      // localStorage unavailable — silently ignore
    }
  }

  private emit(): void {
    const payload: ScorePayload = {
      score: this.score,
      highScore: this.highScore,
      delta: 0, // set by the caller if needed, default 0 for direct emits
    };
    this.game.events.emit(GameEvents.SCORE_CHANGED, payload);
  }
}
