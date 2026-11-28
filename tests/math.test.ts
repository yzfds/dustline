import { describe, expect, it } from 'vitest';
import { approach, clamp, damp, normalize } from '@/core/math';

describe('clamp', () => {
  it('bounds on both sides', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(0.5, 0, 1)).toBe(0.5);
  });
});

describe('approach', () => {
  it('moves at most maxDelta and never overshoots', () => {
    expect(approach(0, 10, 3)).toBe(3);
    expect(approach(9, 10, 3)).toBe(10);
    expect(approach(10, 0, 3)).toBe(7);
    expect(approach(0, 0, 3)).toBe(0);
  });
});

describe('damp', () => {
  it('converges toward the target without overshooting', () => {
    let value = 0;
    for (let i = 0; i < 120; i++) value = damp(value, 10, 8, 1 / 60);
    expect(value).toBeGreaterThan(9.9);
    expect(value).toBeLessThanOrEqual(10);
  });

  it('is frame-rate independent in the limit', () => {
    let slow = 0;
    for (let i = 0; i < 60; i++) slow = damp(slow, 1, 8, 1 / 60);
    let fast = 0;
    for (let i = 0; i < 120; i++) fast = damp(fast, 1, 8, 1 / 120);
    expect(Math.abs(slow - fast)).toBeLessThan(0.01);
  });
});

describe('normalize', () => {
  it('maps and clamps into 0..1', () => {
    expect(normalize(5, 0, 10)).toBeCloseTo(0.5);
    expect(normalize(-1, 0, 10)).toBe(0);
    expect(normalize(11, 0, 10)).toBe(1);
  });
});
