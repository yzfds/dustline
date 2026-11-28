/**
 * Projectiles — the ranged half of the weapon system.
 *
 * Plain data + AABB test against enemies each step. A dozen shurikens in flight do
 * not justify a physics body: they move on a straight line, ignore walls (they die
 * on world contact via a cheap bounds check), and are recycled to avoid GC spikes.
 */

import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Camera, type Texture } from 'three';
import { boxFromCenter, overlaps, type Box } from '@/gameplay/combat';
import type { ProjectileSpec } from '@/gameplay/weapons';

interface Shot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  life: number;
  damage: number;
  halfW: number;
  halfH: number;
  mesh: Mesh;
  spin: number;
}

const MAX_SHOTS = 24;

export class Projectiles {
  readonly object = new Group();
  private readonly shots: Shot[] = [];

  constructor(texture: Texture) {
    const geometry = new PlaneGeometry(0.42, 0.42);
    const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });

    for (let i = 0; i < MAX_SHOTS; i++) {
      const mesh = new Mesh(geometry, material);
      mesh.visible = false;
      this.object.add(mesh);
      this.shots.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        life: 0,
        damage: 0,
        halfW: 0,
        halfH: 0,
        mesh,
        spin: 0,
      });
    }
  }

  spawn(x: number, y: number, dir: number, spec: ProjectileSpec): void {
    const shot = this.shots.find((s) => !s.active);
    if (!shot) return;
    shot.active = true;
    shot.x = x;
    shot.y = y;
    shot.vx = dir * spec.speed;
    shot.life = spec.life;
    shot.damage = spec.damage;
    shot.halfW = spec.halfWidth;
    shot.halfH = spec.halfHeight;
    shot.spin = 0;
    shot.mesh.visible = true;
  }

  get box(): Box[] {
    return this.shots.filter((s) => s.active).map((s) => boxFromCenter(s.x, s.y, s.halfW, s.halfH));
  }

  /** Step the shots and report every hit so the caller can apply damage. */
  update(dt: number): Array<{ index: number; damage: number; x: number }> {
    const hits: Array<{ index: number; damage: number; x: number }> = [];
    for (let i = 0; i < this.shots.length; i++) {
      const shot = this.shots[i];
      if (!shot || !shot.active) continue;

      shot.life -= dt;
      shot.x += shot.vx * dt;
      shot.spin += dt * 22;
      if (shot.life <= 0) {
        this.retire(shot);
        continue;
      }
      shot.mesh.position.set(shot.x, shot.y, 0.2);
      shot.mesh.rotation.z = shot.spin;
      hits.push({ index: i, damage: shot.damage, x: shot.x });
    }
    return hits;
  }

  hitsEnemy(shotIndex: number, enemyBox: Box): boolean {
    const shot = this.shots[shotIndex];
    if (!shot || !shot.active) return false;
    const hit = overlaps(boxFromCenter(shot.x, shot.y, shot.halfW, shot.halfH), enemyBox);
    if (hit) this.retire(shot);
    return hit;
  }

  faceCamera(camera: Camera): void {
    for (const shot of this.shots) {
      if (!shot.active) continue;
      shot.mesh.quaternion.copy(camera.quaternion);
      // Spin is applied after the billboard on purpose: the quad stays camera-facing
      // while the blade texture rotates in screen space.
      shot.mesh.rotateZ(shot.spin);
    }
  }

  clear(): void {
    for (const shot of this.shots) this.retire(shot);
  }

  private retire(shot: Shot): void {
    shot.active = false;
    shot.mesh.visible = false;
  }
}
