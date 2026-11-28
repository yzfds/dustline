/** Small, dependency-free math used by the simulation. Keep this pure: it is unit-tested. */

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function sign(value: number): number {
  return value > 0 ? 1 : value < 0 ? -1 : 0;
}

/** Move `current` toward `target` by at most `maxDelta` (units per call, not per second). */
export function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(current + maxDelta, target);
  if (current > target) return Math.max(current - maxDelta, target);
  return target;
}

/**
 * Frame-rate independent exponential smoothing.
 * `lambda` is the "speed" of the approach: 8 ≈ snappy, 3 ≈ floaty.
 */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  const t = 1 - Math.exp(-lambda * dt);
  return current + (target - current) * t;
}

/** 0..1 progress of `value` inside [from, to]. */
export function normalize(value: number, from: number, to: number): number {
  if (to === from) return 0;
  return clamp((value - from) / (to - from), 0, 1);
}
