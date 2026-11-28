/**
 * Combat primitives: boxes, overlap, and the tuning numbers that define "feel".
 *
 * Kept free of Three.js and Rapier so hit resolution can be unit-tested with plain
 * objects — combat bugs are the kind that only show up as "it feels wrong", and a
 * test is the only cheap way to pin them down.
 */

export interface Box {
  /** Minimum corner. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export function boxFromCenter(cx: number, cy: number, halfW: number, halfH: number): Box {
  return { x: cx - halfW, y: cy - halfH, w: halfW * 2, h: halfH * 2 };
}

export function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export const COMBAT = {
  /** The player's three-hit chain. */
  attack: {
    duration: 0.26,
    /** Seconds after the swing starts that the hitbox is live. */
    activeFrom: 0.05,
    activeTo: 0.13,
    reach: 0.75,
    halfWidth: 0.62,
    halfHeight: 0.7,
    damage: 1,
    knockback: 9,
    /** Chain window after the swing ends. */
    comboWindow: 0.4,
  },
  player: {
    maxHp: 5,
    /** Invulnerability after taking a hit. */
    iframes: 1.1,
    hurtHalfWidth: 0.34,
    hurtHalfHeight: 0.8,
    knockback: 7,
  },
  enemy: {
    maxHp: 2,
    speed: 3.1,
    /** Stops and swipes at this range. */
    attackRange: 1.05,
    contactCooldown: 0.9,
    hurtHalfWidth: 0.4,
    hurtHalfHeight: 0.75,
    stun: 0.32,
  },
  /** Freeze the simulation for a few frames on connect — the cheapest "impact". */
  hitstop: 0.055,
} as const;
