/**
 * Enemy — a scavenger that walks toward the player and swipes.
 *
 * Deliberately dumb: one state (chase / stun / dead), no pathfinding, no ranged
 * attacks. In a room this small, "walk at the player and hit them" is enough to
 * make spacing and i-frames matter, which is what the combat prototype has to
 * prove before anything else is worth building.
 */

import { Group, Vector3, type Camera } from 'three';
import { approach } from '@/core/math';
import { COMBAT, boxFromCenter, type Box } from '@/gameplay/combat';
import type { CharacterHandle, PhysicsWorld } from '@/physics/PhysicsWorld';
import type { Billboard } from '@/render/billboard';
import { createBillboard } from '@/render/billboard';
import type { Texture } from 'three';

const HEIGHT = 1.55;
const GRAVITY = 58;
const MAX_FALL = 32;

export class Enemy {
  readonly object = new Group();
  readonly position = new Vector3();
  readonly velocity = new Vector3();

  hp = COMBAT.enemy.maxHp;
  alive = true;

  private readonly billboard: Billboard;
  private readonly spawn = new Vector3();
  private body: CharacterHandle | null = null;
  private stun = 0;
  private contactCooldown = 0;
  private facing = -1;
  private grounded = false;
  private clock = 0;

  constructor(texture: Texture, spawn: Vector3) {
    this.billboard = createBillboard(texture, HEIGHT);
    this.object.add(this.billboard.mesh);
    this.spawn.copy(spawn);
    this.position.copy(spawn);
    this.object.position.copy(spawn);
  }

  attach(physics: PhysicsWorld): void {
    if (!this.body) this.body = physics.createCharacter(this.position, 0.36, 0.42);
  }

  reset(physics: PhysicsWorld): void {
    this.hp = COMBAT.enemy.maxHp;
    this.alive = true;
    this.stun = 0;
    this.contactCooldown = 0;
    this.velocity.set(0, 0, 0);
    this.position.copy(this.spawn);
    this.object.position.copy(this.spawn);
    this.object.visible = true;
    this.billboard.mesh.scale.set(1, 1, 1);
    if (this.body) physics.teleport(this.body, this.position);
  }

  get hurtBox(): Box {
    return boxFromCenter(
      this.position.x,
      this.position.y + COMBAT.enemy.hurtHalfHeight,
      COMBAT.enemy.hurtHalfWidth,
      COMBAT.enemy.hurtHalfHeight,
    );
  }

  /** True when the enemy is allowed to deal contact damage this frame. */
  get canHitPlayer(): boolean {
    return this.alive && this.stun <= 0 && this.contactCooldown <= 0;
  }

  /** Damage from the player. Returns true when this hit killed the enemy. */
  damage(amount: number, fromX: number): boolean {
    if (!this.alive) return false;
    this.hp -= amount;
    this.contactCooldown = 0.25;
    const dir = Math.sign(this.position.x - fromX) || 1;
    this.velocity.x = dir * COMBAT.attack.knockback;
    this.velocity.y = 4.5;
    this.stun = COMBAT.enemy.stun;

    if (this.hp <= 0) {
      this.alive = false;
      return true;
    }
    return false;
  }

  markContact(): void {
    this.contactCooldown = COMBAT.enemy.contactCooldown;
  }

  update(
    dt: number,
    target: { position: Vector3; alive: boolean },
    physics: PhysicsWorld,
  ): void {
    this.clock += dt;
    this.contactCooldown = Math.max(0, this.contactCooldown - dt);

    if (!this.alive) {
      // Death squash, then hide. Cheap and readable.
      const scale = Math.max(0, this.billboard.mesh.scale.y - dt * 6);
      this.billboard.mesh.scale.y = scale;
      if (scale <= 0.01) this.object.visible = false;
      return;
    }

    this.stun = Math.max(0, this.stun - dt);

    if (this.stun <= 0 && target.alive) {
      const dx = target.position.x - this.position.x;
      const dy = Math.abs(target.position.y - this.position.y);
      if (dy < 2.2 && Math.abs(dx) > COMBAT.enemy.attackRange) {
        this.facing = Math.sign(dx) || this.facing;
        this.velocity.x = approach(
          this.velocity.x,
          this.facing * COMBAT.enemy.speed,
          30 * dt,
        );
      } else {
        this.velocity.x = approach(this.velocity.x, 0, 40 * dt);
      }
    } else {
      this.velocity.x = approach(this.velocity.x, 0, 12 * dt);
    }

    this.velocity.y = Math.max(this.velocity.y - GRAVITY * dt, -MAX_FALL);

    if (this.body) {
      const move = physics.moveCharacter(
        this.body,
        new Vector3(this.velocity.x * dt, this.velocity.y * dt, 0),
      );
      this.position.set(move.position.x, move.position.y, 0);
      this.grounded = move.grounded && this.velocity.y <= 0;
      if (this.grounded) this.velocity.y = 0;
    }

    this.billboard.mesh.scale.set(this.facing < 0 ? -1 : 1, 1, 1);
    // Breathing bob so a standing enemy never looks frozen.
    this.billboard.mesh.position.y = Math.sin(this.clock * 6) * 0.02;
    this.object.position.copy(this.position);
  }

  faceCamera(camera: Camera): void {
    this.billboard.mesh.quaternion.copy(camera.quaternion);
  }
}
