/**
 * Fixed-timestep game loop.
 *
 * The simulation always advances in whole steps of `stepSeconds`; rendering
 * happens once per animation frame with the leftover fraction. This is what
 * makes parkour reproducible: the same input recording produces the same
 * trajectory on a 60 Hz laptop and a 144 Hz desktop.
 */

export interface LoopHooks {
  /** Deterministic simulation step. May run 0..maxSteps times per frame. */
  fixed(step: number): void;
  /** Visual update + draw. `frameDelta` is wall-clock seconds since last frame. */
  render(alpha: number, frameDelta: number): void;
}

export class FixedLoop {
  private readonly step: number;
  private readonly maxSteps: number;
  private readonly hooks: LoopHooks;
  private accumulator = 0;
  private lastTime = 0;
  private rafId = 0;
  private running = false;

  constructor(hooks: LoopHooks, step = 1 / 120, maxSteps = 8) {
    this.hooks = hooks;
    this.step = step;
    this.maxSteps = maxSteps;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.tick);

    // Clamp: a backgrounded tab returns with a huge delta; never simulate 30s of fall.
    const frameDelta = Math.min((now - this.lastTime) / 1000, 0.25);
    this.lastTime = now;
    this.accumulator += frameDelta;

    let steps = 0;
    while (this.accumulator >= this.step && steps < this.maxSteps) {
      this.hooks.fixed(this.step);
      this.accumulator -= this.step;
      steps++;
    }
    if (steps === this.maxSteps) this.accumulator = 0; // give up on the backlog

    this.hooks.render(this.accumulator / this.step, frameDelta);
  };
}
