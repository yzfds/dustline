import { describe, expect, it } from 'vitest';
import { formatSeed, hashSeed, mulberry32, parseSeed } from '@/core/rng';

describe('mulberry32', () => {
  it('is deterministic for a given seed', () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    const left = Array.from({ length: 16 }, () => a());
    const right = Array.from({ length: 16 }, () => b());
    expect(left).toEqual(right);
  });

  it('produces different streams for different seeds', () => {
    const a = mulberry32(1);
    const b = mulberry32(2);
    expect(a()).not.toBe(b());
  });

  it('stays inside [0, 1)', () => {
    const rng = mulberry32(0);
    for (let i = 0; i < 2000; i++) {
      const value = rng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('seed labels', () => {
  it('hashes text stably', () => {
    expect(hashSeed('rust-and-rain')).toBe(hashSeed('rust-and-rain'));
    expect(hashSeed('rust-and-rain')).not.toBe(hashSeed('rust-and-rain '));
  });

  it('round-trips a numeric seed through the shareable label', () => {
    for (const seed of [0, 1, 42, 0xffffffff, 0x1a2b3c4d]) {
      expect(parseSeed(formatSeed(seed))).toBe(seed >>> 0);
    }
  });
});
