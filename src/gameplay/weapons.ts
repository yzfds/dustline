/**
 * Weapons — data, not code.
 *
 * A weapon is a list of swing timings plus optional projectile stats. Adding a
 * fourth weapon must not require touching the player: it is one object appended
 * to `WEAPONS`. Combo timing lives here because it *is* the feel of the weapon.
 */

export type WeaponId = 'katana' | 'greatblade' | 'shuriken';

export interface MeleeHit {
  /** Total swing time. */
  duration: number;
  /** Seconds into the swing when the hitbox is live. */
  activeFrom: number;
  activeTo: number;
  reach: number;
  halfWidth: number;
  halfHeight: number;
  damage: number;
  knockback: number;
}

export interface ProjectileSpec {
  speed: number;
  damage: number;
  life: number;
  halfWidth: number;
  halfHeight: number;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  nameEn: string;
  /** Chain of hits; index = combo step - 1. */
  hits: MeleeHit[];
  /** Seconds after a chain ends during which the next press continues it. */
  comboWindow: number;
  /** Horizontal control multiplier while swinging. */
  moveScale: number;
  /** Ranged weapons throw instead of swinging. */
  projectile?: ProjectileSpec;
}

const katana: WeaponSpec = {
  id: 'katana',
  name: '武士刀',
  nameEn: 'KATANA',
  comboWindow: 0.4,
  moveScale: 0.5,
  hits: [
    { duration: 0.24, activeFrom: 0.05, activeTo: 0.12, reach: 0.78, halfWidth: 0.62, halfHeight: 0.7, damage: 1, knockback: 9 },
    { duration: 0.22, activeFrom: 0.04, activeTo: 0.11, reach: 0.74, halfWidth: 0.6, halfHeight: 0.66, damage: 1, knockback: 9 },
    { duration: 0.3, activeFrom: 0.07, activeTo: 0.16, reach: 0.92, halfWidth: 0.72, halfHeight: 0.78, damage: 2, knockback: 15 },
  ],
};

const greatblade: WeaponSpec = {
  id: 'greatblade',
  name: '重刃',
  nameEn: 'GREATBLADE',
  comboWindow: 0.55,
  moveScale: 0.28,
  hits: [
    { duration: 0.42, activeFrom: 0.13, activeTo: 0.23, reach: 1.05, halfWidth: 0.85, halfHeight: 0.85, damage: 2, knockback: 17 },
    { duration: 0.5, activeFrom: 0.17, activeTo: 0.29, reach: 1.15, halfWidth: 0.92, halfHeight: 0.9, damage: 3, knockback: 24 },
  ],
};

const shuriken: WeaponSpec = {
  id: 'shuriken',
  name: '手里剑',
  nameEn: 'SHURIKEN',
  comboWindow: 0.18,
  moveScale: 0.85,
  projectile: { speed: 21, damage: 1, life: 1.1, halfWidth: 0.22, halfHeight: 0.22 },
  hits: [{ duration: 0.16, activeFrom: 0.04, activeTo: 0.08, reach: 0, halfWidth: 0, halfHeight: 0, damage: 0, knockback: 0 }],
};

export const WEAPONS: readonly WeaponSpec[] = [katana, greatblade, shuriken];

export function weaponAt(index: number): WeaponSpec {
  const weapon = WEAPONS[((index % WEAPONS.length) + WEAPONS.length) % WEAPONS.length];
  if (!weapon) throw new Error('no weapon at index');
  return weapon;
}

/** Hit spec for a given combo step (1-based), clamped to the chain length. */
export function hitFor(weapon: WeaponSpec, comboStep: number): MeleeHit {
  const index = Math.min(Math.max(comboStep, 1), weapon.hits.length) - 1;
  const hit = weapon.hits[index];
  if (!hit) throw new Error('no hit for combo step');
  return hit;
}
