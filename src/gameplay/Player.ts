/**
 * Player 鈥?2D parkour body with a weapon-driven melee/ranged kit.
 *
 * Movement borrows Ghostrunner's vocabulary, flattened to a side view: wall run,
 * wall slide, wall jump, air dash, and a grapple line to marked anchors. Combat is
 * data-driven 鈥?every timing comes from `weapons.ts`, so a new weapon is a new
 * object, never a new branch in the controller.
 *
 * The dimensional shift never touches this class: the camera moves, the rules don't.
 */

import { Group, Vector3, type Camera, type Texture } from 'three';
import type { Command } from '@/core/input';
import { approach } from '@/core/math';
import { COMBAT, boxFromCenter, type Box } from '@/gameplay/combat';
import { hitFor, weaponAt, type MeleeHit, type WeaponSpec } from '@/gameplay/weapons';
import type { PhysicsWorld, CharacterHandle } from '@/physics/PhysicsWorld';
import type { Billboard } from '@/render/billboard';
import { createBillboard } from '@/render/billboard';
import type { PlayerTextures } from '@/render/pixelTexture';

export const PLAYER_TUNING = {
  speed: 7.4,
  groundAccel: 95,
  airAccel: 48,
  friction: 90,
  gravity: 58,
  maxFall: 34,
  jump: 15.6,
  doubleJump: 13,
  jumpCutGravity: 1.9,
  coyote: 0.1,
  buffer: 0.12,
  dashSpeed: 23,
  dashTime: 0.12,
  dashCooldown: 0.45,
  /** Wall run is short and loud: it is a verb, not a mode. */
  wallRunTime: 0.8,
  wallRunGravity: 0.12,
  wallSlideFall: 3.6,
  wallJumpUp: 14.6,
  wallJumpOut: 8.8,
  wallJumpLock: 0.14,
  /** After a wall jump you may dash and air-jump again. */
  grappleRange: 7.5,
  grappleSpeed: 24,
  grappleTime: 0.36,
} as const;

const HEIGHT = 1.75;

export type DamageResult = 'hit' | 'dead' | 'ignored';
export interface ThrowRequest {
  x: number;
  y: number;
  dir: number;
  weapon: WeaponSpec;
}

export class Player {
  readonly object = new Group();
  readonly position = new Vector3();
  readonly velocity = new Vector3();

  hp: number = COMBAT.player.maxHp;
  readonly maxHp: number = COMBAT.player.maxHp;
  alive = true;
  /** Increments once per swing so a single attack can only hit each enemy once. */
  swingId = 0;
  weapon: WeaponSpec = weaponAt(0);
  /** Non-null while the grapple line is attached, for the renderer. */
  grappleTarget: Vector3 | null = null;

  private readonly textures: PlayerTextures;
  private readonly billboard: Billboard;
  private body: CharacterHandle | null = null;
  private grounded = false;
  private coyote = 0;
  private jumpBuffer = 0;
  private airJumps = 1;
  private dashCharges = 1;
  private dashTime = 0;
  private dashCooldown = 0;
  private dashDir = 1;
  private facing = 1;
  private attackTime = 0;
  private attackHit: MeleeHit | null = null;
  private comboTimer = 0;
  private comboStep = 0;
  private iframes = 0;
  private wallDir = 0;
  private wallRunLeft = 0;
  private wallJumpLock = 0;
  private grappleTime = 0;
  private pendingThrow: ThrowRequest | null = null;
  private animClock = 0;
  private frame = 0;
  private readonly spawn = new Vector3();

  constructor(textures: PlayerTextures, spawn: Vector3) {
    this.textures = textures;
    this.billboard = createBillboard(textures.idle, HEIGHT);
    this.object.add(this.billboard.mesh);
    this.spawn.copy(spawn);
    this.position.copy(spawn);
    this.object.position.copy(spawn);
  }

  get facingDirection(): number {
    return this.facing;
  }

  get isAttacking(): boolean {
    return this.attackTime > 0;
  }

  get isInvulnerable(): boolean {
    return this.iframes > 0;
  }

  get combo(): number {
    return this.comboStep;
  }

  get onWall(): boolean {
    return this.wallDir !== 0;
  }

  attach(physics: PhysicsWorld): void {
    if (!this.body) this.body = physics.createCharacter(this.position);
  }

  teleport(physics: PhysicsWorld, feet: Vector3): void {
    this.spawn.copy(feet);
    this.respawnAt(feet);
    if (this.body) physics.teleport(this.body, this.position);
  }

  respawnAt(feet: Vector3): void {
    this.position.copy(feet);
    this.velocity.set(0, 0, 0);
    this.hp = this.maxHp;
    this.alive = true;
    this.iframes = 0;
    this.attackTime = 0;
    this.dashTime = 0;
    this.wallDir = 0;
    this.wallRunLeft = 0;
    this.grappleTarget = null;
    this.grappleTime = 0;
    this.pendingThrow = null;
    this.object.visible = true;
  }

  respawn(physics: PhysicsWorld): void {
    this.respawnAt(this.spawn.clone());
    if (this.body) physics.teleport(this.body, this.position);
  }

  switchWeapon(index: number): void {
    const next = weaponAt(index);
    if (next === this.weapon) return;
    this.weapon = next;
    // Swapping mid-swing would let players cancel a slow recovery: disallow it.
    this.attackTime = 0;
    this.comboStep = 0;
    this.comboTimer = 0;
  }

  cycleWeapon(): void {
    const index = WEAPON_INDEX.get(this.weapon.id) ?? 0;
    this.switchWeapon(index + 1);
  }

  takeThrow(): ThrowRequest | null {
    const request = this.pendingThrow;
    this.pendingThrow = null;
    return request;
  }

  /** Live hitbox for the current swing, or null when the active frames are over. */
  get attackBox(): Box | null {
    if (this.attackTime <= 0 || !this.attackHit) return null;
    const elapsed = this.attackHit.duration - this.attackTime;
    if (elapsed < this.attackHit.activeFrom || elapsed > this.attackHit.activeTo) return null;
    if (this.attackHit.halfWidth <= 0) return null;
    return boxFromCenter(
      this.position.x + this.facing * this.attackHit.reach,
      this.position.y + 0.95,
      this.attackHit.halfWidth,
      this.attackHit.halfHeight,
    );
  }

  get hurtBox(): Box {
    return boxFromCenter(
      this.position.x,
      this.position.y + COMBAT.player.hurtHalfHeight,
      COMBAT.player.hurtHalfWidth,
      COMBAT.player.hurtHalfHeight,
    );
  }

  update(dt: number, cmd: Command, physics: PhysicsWorld, anchors: readonly Vector3[] = []): void {
    if (!this.alive) return;

    this.tickTimers(dt, cmd);
    this.tryStartGrapple(cmd, anchors);

    if (this.grappleTarget) {
      this.stepGrapple(dt, physics);
      this.animate(dt);
      return;
    }

    this.probeWalls(physics);
    this.handleAttack(cmd);
    this.handleDash(cmd);
    this.handleHorizontal(dt, cmd);
    this.handleJump();
    this.handleGravity(dt, cmd);

    if (this.body) {
      const move = physics.moveCharacter(
        this.body,
        new Vector3(this.velocity.x * dt, this.velocity.y * dt, 0),
      );
      this.position.set(move.position.x, move.position.y, 0);
      this.grounded = move.grounded && this.velocity.y <= 0;
      if (this.grounded) {
        this.velocity.y = 0;
        this.airJumps = 1;
        this.dashCharges = 1;
        this.wallDir = 0;
        this.wallRunLeft = PLAYER_TUNING.wallRunTime;
      }
    }

    this.animate(dt);
  }

  damage(amount: number, fromX: number): DamageResult {
    if (!this.alive) return 'ignored';
    if (this.iframes > 0) return 'ignored';

    this.hp = Math.max(0, this.hp - amount);
    this.iframes = COMBAT.player.iframes;
    const dir = Math.sign(this.position.x - fromX) || 1;
    this.velocity.x = dir * COMBAT.player.knockback;
    this.velocity.y = 6.5;

    if (this.hp === 0) {
      this.alive = false;
      this.object.visible = false;
      return 'dead';
    }
    return 'hit';
  }

  /** Full billboard: keeps pixel proportions identical in both camera modes. */
  faceCamera(camera: Camera): void {
    this.billboard.mesh.quaternion.copy(camera.quaternion);
  }

  // --- internals ------------------------------------------------------------

  private tickTimers(dt: number, cmd: Command): void {
    this.iframes = Math.max(0, this.iframes - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.wallJumpLock = Math.max(0, this.wallJumpLock - dt);
    this.coyote = this.grounded ? PLAYER_TUNING.coyote : Math.max(0, this.coyote - dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if (cmd.jumpPressed) this.jumpBuffer = PLAYER_TUNING.buffer;

    const wasAttacking = this.attackTime > 0;
    this.attackTime = Math.max(0, this.attackTime - dt);
    if (wasAttacking && this.attackTime === 0) this.comboTimer = this.weapon.comboWindow;
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    if (this.comboTimer === 0 && this.attackTime === 0) this.comboStep = 0;
  }

  private probeWalls(physics: PhysicsWorld): void {
    if (!this.body || this.grounded) {
      this.wallDir = 0;
      return;
    }
    if (physics.probeWall(this.body, -1)) this.wallDir = -1;
    else if (physics.probeWall(this.body, 1)) this.wallDir = 1;
    else this.wallDir = 0;
  }

  private handleAttack(cmd: Command): void {
    if (cmd.attackPressed && this.attackTime <= 0) {
      this.comboStep = this.comboTimer > 0 ? (this.comboStep % this.weapon.hits.length) + 1 : 1;
      this.attackHit = hitFor(this.weapon, this.comboStep);
      this.attackTime = this.attackHit.duration;
      this.swingId++;
      if (cmd.moveX !== 0) this.facing = Math.sign(cmd.moveX);

      if (this.weapon.projectile) {
        this.pendingThrow = {
          x: this.position.x + this.facing * 0.5,
          y: this.position.y + 1.0,
          dir: this.facing,
          weapon: this.weapon,
        };
      }
    }
  }

  private handleDash(cmd: Command): void {
    const canDash = this.dashCooldown <= 0 && (this.grounded || this.dashCharges > 0 || this.wallDir !== 0);
    if (!cmd.dashPressed || !canDash) return;

    this.dashTime = PLAYER_TUNING.dashTime;
    this.dashCooldown = PLAYER_TUNING.dashCooldown + PLAYER_TUNING.dashTime;
    this.dashDir = cmd.moveX !== 0 ? Math.sign(cmd.moveX) : this.facing;
    this.facing = this.dashDir;
    this.velocity.y = 0;
    if (!this.grounded && this.wallDir === 0) this.dashCharges--;
    if (this.wallDir !== 0) this.dashCharges = 1;
  }

  private handleHorizontal(dt: number, cmd: Command): void {
    const attacking = this.attackTime > 0 && this.grounded;
    const scale = attacking ? this.weapon.moveScale : 1;
    const accel = (this.grounded ? PLAYER_TUNING.groundAccel : PLAYER_TUNING.airAccel) * dt;

    if (this.dashTime > 0) {
      this.dashTime = Math.max(0, this.dashTime - dt);
      this.velocity.x = this.dashDir * PLAYER_TUNING.dashSpeed;
      return;
    }

    if (this.wallJumpLock > 0) return;

    if (cmd.moveX !== 0) {
      this.facing = Math.sign(cmd.moveX);
      const target = cmd.moveX * PLAYER_TUNING.speed * scale;
      this.velocity.x = approach(this.velocity.x, target, accel);
    } else {
      const drag = (this.grounded ? PLAYER_TUNING.friction : PLAYER_TUNING.friction * 0.3) * dt;
      this.velocity.x = approach(this.velocity.x, 0, drag);
    }
  }

  private handleJump(): void {
    if (this.jumpBuffer <= 0 || this.dashTime > 0) return;

    // Wall jump wins over everything: it is the move players want under pressure.
    if (this.wallDir !== 0 && !this.grounded) {
      this.velocity.y = PLAYER_TUNING.wallJumpUp;
      this.velocity.x = -this.wallDir * PLAYER_TUNING.wallJumpOut;
      this.wallJumpLock = PLAYER_TUNING.wallJumpLock;
      this.wallDir = 0;
      this.airJumps = 1;
      this.dashCharges = 1;
      this.jumpBuffer = 0;
      return;
    }

    if (this.grounded || this.coyote > 0) {
      this.velocity.y = PLAYER_TUNING.jump;
      this.grounded = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.airJumps = 1;
    } else if (this.airJumps > 0) {
      this.velocity.y = PLAYER_TUNING.doubleJump;
      this.airJumps--;
      this.jumpBuffer = 0;
    }
  }

  private handleGravity(dt: number, cmd: Command): void {
    if (this.dashTime > 0) return;

    const running =
      this.wallDir !== 0 &&
      !this.grounded &&
      this.wallRunLeft > 0 &&
      Math.sign(this.velocity.x) === this.wallDir;
    if (running) {
      this.wallRunLeft = Math.max(0, this.wallRunLeft - dt);
      this.velocity.y = Math.max(this.velocity.y, 0);
      this.velocity.y -= PLAYER_TUNING.gravity * PLAYER_TUNING.wallRunGravity * dt;
      return;
    }
    this.wallRunLeft = this.grounded ? PLAYER_TUNING.wallRunTime : this.wallRunLeft;

    if (this.wallDir !== 0 && this.velocity.y < 0) {
      // Wall slide: a controlled descent, so a wall is always a plan B.
      this.velocity.y = Math.max(this.velocity.y - PLAYER_TUNING.gravity * 0.35 * dt, -PLAYER_TUNING.wallSlideFall);
      return;
    }

    const cut = this.velocity.y > 0 && !cmd.jumpHeld;
    this.velocity.y -= PLAYER_TUNING.gravity * (cut ? PLAYER_TUNING.jumpCutGravity : 1) * dt;
    this.velocity.y = Math.max(this.velocity.y, -PLAYER_TUNING.maxFall);
  }

  private tryStartGrapple(cmd: Command, anchors: readonly Vector3[]): void {
    if (!cmd.grapplePressed || this.grappleTarget) return;

    let best: Vector3 | null = null;
    let bestDist: number = PLAYER_TUNING.grappleRange;
    for (const anchor of anchors) {
      const dx = anchor.x - this.position.x;
      const dy = anchor.y - this.position.y;
      // Only forward/upward anchors: the line should always read as a swing forward.
      if (dx * this.facing < -0.5 || dy < -1.5) continue;
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        best = anchor;
        bestDist = dist;
      }
    }
    if (!best) return;
    this.grappleTarget = best.clone();
    this.grappleTime = 0;
    this.dashTime = 0;
  }

  private stepGrapple(dt: number, physics: PhysicsWorld): void {
    const target = this.grappleTarget;
    if (!target) return;

    this.grappleTime += dt;
    const dx = target.x - this.position.x;
    const dy = target.y + 0.6 - this.position.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 0.8 || this.grappleTime > PLAYER_TUNING.grappleTime) {
      // Release with momentum instead of stopping dead: that is the whole point.
      this.velocity.set((dx / (dist || 1)) * 7, 8.5, 0);
      this.grappleTarget = null;
      this.airJumps = 1;
      return;
    }

    const speed = PLAYER_TUNING.grappleSpeed;
    this.position.x += (dx / dist) * speed * dt;
    this.position.y += (dy / dist) * speed * dt;
    if (this.body) {
      physics.teleport(this.body, this.position);
    }
    this.velocity.set((dx / dist) * speed * 0.4, 0, 0);
  }

  private animate(dt: number): void {
    const speed = Math.abs(this.velocity.x);
    this.animClock += dt * (speed > 0.5 ? 8 : 2.6);

    const frame = Math.floor(this.animClock) % 2;
    if (frame !== this.frame) {
      this.frame = frame;
      const texture: Texture = frame === 0 ? this.textures.run[0] : this.textures.run[1];
      this.billboard.setTexture(texture);
    }

    this.billboard.mesh.scale.set(this.facing < 0 ? -1 : 1, 1, 1);
    const flashing = this.iframes > 0 && Math.floor(this.iframes * 20) % 2 === 0;
    this.billboard.material.emissive.setRGB(flashing ? 0.6 : 0, 0, 0);
    this.billboard.mesh.position.x = this.attackTime > 0 ? this.facing * 0.12 : 0;
    this.object.position.copy(this.position);
  }
}

const WEAPON_INDEX = new Map<string, number>([['katana', 0], ['greatblade', 1], ['shuriken', 2]]);
