import { describe, expect, it } from 'vitest';
import { boxFromCenter, overlaps } from '@/gameplay/combat';

describe('boxFromCenter', () => {
  it('builds a min-corner box from a centre and half extents', () => {
    const box = boxFromCenter(10, 5, 2, 1);
    expect(box).toEqual({ x: 8, y: 4, w: 4, h: 2 });
  });
});

describe('overlaps', () => {
  const a = { x: 0, y: 0, w: 2, h: 2 };

  it('detects intersection', () => {
    expect(overlaps(a, { x: 1, y: 1, w: 2, h: 2 })).toBe(true);
    expect(overlaps(a, { x: -1, y: -1, w: 2, h: 2 })).toBe(true);
  });

  it('treats touching edges as a miss (no phantom hits at exactly 0 distance)', () => {
    expect(overlaps(a, { x: 2, y: 0, w: 2, h: 2 })).toBe(false);
    expect(overlaps(a, { x: 0, y: 2, w: 2, h: 2 })).toBe(false);
  });

  it('rejects boxes that only share a corner point', () => {
    expect(overlaps(a, { x: 2, y: 2, w: 1, h: 1 })).toBe(false);
  });

  it('is symmetric', () => {
    const b = { x: 0.5, y: 0.5, w: 1, h: 1 };
    expect(overlaps(a, b)).toBe(overlaps(b, a));
  });

  it('misses when vertically separated, even if horizontally aligned', () => {
    // Player standing on a platform above an enemy: same x, different y.
    const player = boxFromCenter(0, 3, 0.34, 0.8);
    const enemy = boxFromCenter(0, 0.75, 0.4, 0.75);
    expect(overlaps(player, enemy)).toBe(false);
  });
});
