/**
 * Deterministic pseudo-random numbers.
 *
 * Every procedural decision in Dustline has to be reproducible from a seed:
 * a run is `seed → level → score`, and a seed someone shares must rebuild the
 * exact same level on their machine. So: no Math.random() anywhere in world
 * generation, and no RNG shared across systems without an explicit salt.
 */

export type Rng = () => number;

/** mulberry32 — 32-bit state, fast, good enough for level layout. */
export function mulberry32(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a: turns a shareable text seed ("rust-and-rain") into 32 bits. */
export function hashSeed(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Independent stream derived from a seed + label, so systems don't disturb each other. */
export function deriveRng(seed: number, label: string): Rng {
  return mulberry32((seed ^ hashSeed(label)) >>> 0);
}

export function randInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

export function pick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new Error('pick() called with an empty list');
  const item = items[randInt(rng, 0, items.length - 1)];
  if (item === undefined) throw new Error('pick() index out of range');
  return item;
}

/** Base-36 seed label: short enough to put in a URL, long enough to be unique. */
export function formatSeed(seed: number): string {
  return seed.toString(36).padStart(7, '0');
}

export function parseSeed(label: string): number {
  const trimmed = label.trim();
  if (/^[0-9a-z]{1,7}$/i.test(trimmed)) return parseInt(trimmed, 36) >>> 0;
  return hashSeed(trimmed);
}
