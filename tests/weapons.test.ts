import { describe, expect, it } from 'vitest';
import { WEAPONS, hitFor, weaponAt } from '@/gameplay/weapons';

describe('weapon table', () => {
  it('ships three weapons with distinct identities', () => {
    expect(WEAPONS.map((w) => w.id)).toEqual(['katana', 'greatblade', 'shuriken']);
  });

  it('gives every weapon at least one hit, and a positive duration', () => {
    for (const weapon of WEAPONS) {
      expect(weapon.hits.length).toBeGreaterThan(0);
      for (const hit of weapon.hits) {
        expect(hit.duration).toBeGreaterThan(0);
        expect(hit.activeFrom).toBeGreaterThanOrEqual(0);
        // Active window must sit inside the swing, or the hitbox never exists.
        expect(hit.activeTo).toBeGreaterThan(hit.activeFrom);
        expect(hit.activeTo).toBeLessThanOrEqual(hit.duration);
      }
    }
  });

  it('marks exactly the ranged weapon with projectile stats', () => {
    for (const weapon of WEAPONS) {
      expect(Boolean(weapon.projectile)).toBe(weapon.id === 'shuriken');
    }
  });
});

describe('weaponAt', () => {
  it('wraps around in both directions', () => {
    expect(weaponAt(0).id).toBe('katana');
    expect(weaponAt(WEAPONS.length).id).toBe('katana');
    expect(weaponAt(-1).id).toBe('shuriken');
  });
});

describe('hitFor', () => {
  it('clamps the combo step to the chain length', () => {
    const katana = weaponAt(0);
    expect(hitFor(katana, 1)).toBe(katana.hits[0]);
    expect(hitFor(katana, 3)).toBe(katana.hits[2]);
    expect(hitFor(katana, 9)).toBe(katana.hits[2]);
    expect(hitFor(katana, 0)).toBe(katana.hits[0]);
  });
});
