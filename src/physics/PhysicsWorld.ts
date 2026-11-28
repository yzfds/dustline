/**
 * PhysicsWorld — Rapier bootstrap and kinematic character bodies.
 *
 * Design notes:
 * · One world, one shared KinematicCharacterController, N characters (player and
 *   enemies). `computeColliderMovement` takes the collider explicitly, so a single
 *   controller can resolve several bodies in a frame — that is the cheap way to
 *   give enemies the same wall/step/slope behaviour as the player without N
 *   controllers.
 * · Characters are kinematic: the solver never pushes them, so movement is fully
 *   deterministic — the thing combat timing lives on.
 * · Positions handed to the rest of the game are "feet" positions (y = 0 on the
 *   floor). Capsule centre offsets stay inside this module.
 */

import { Quaternion, Vector3 } from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

export interface CharacterHandle {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  /** Distance from feet to capsule centre. */
  centerOffset: number;
}

export interface CharacterMove {
  /** New feet position. */
  position: Vector3;
  grounded: boolean;
}

export class PhysicsWorld {
  static async create(gravityY = -58): Promise<PhysicsWorld> {
    await RAPIER.init();
    return new PhysicsWorld(new RAPIER.World({ x: 0, y: gravityY, z: 0 }));
  }

  readonly world: RAPIER.World;
  private readonly controller: RAPIER.KinematicCharacterController;

  private constructor(world: RAPIER.World) {
    this.world = world;
    this.world.timestep = 1 / 60;

    const controller = this.world.createCharacterController(0.02);
    controller.enableAutostep(0.35, 0.2, true);
    controller.enableSnapToGround(0.35);
    controller.setSlideEnabled(true);
    controller.setApplyImpulsesToDynamicBodies(true);
    controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((40 * Math.PI) / 180);
    this.controller = controller;
  }

  addStaticBox(center: Vector3, half: Vector3, rotationY = 0): void {
    const desc = RAPIER.RigidBodyDesc.fixed().setTranslation(center.x, center.y, center.z);
    if (rotationY !== 0) {
      const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), rotationY);
      desc.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
    const body = this.world.createRigidBody(desc);
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z), body);
  }

  createCharacter(feet: Vector3, radius = 0.32, halfHeight = 0.48): CharacterHandle {
    const centerOffset = radius + halfHeight;
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        feet.x,
        feet.y + centerOffset,
        feet.z,
      ),
    );
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(halfHeight, radius),
      body,
    );
    return { body, collider, centerOffset };
  }

  teleport(character: CharacterHandle, feet: Vector3): void {
    character.body.setTranslation(
      { x: feet.x, y: feet.y + character.centerOffset, z: feet.z },
      true,
    );
  }

  /** Move by `desired` world units this step, stopping at walls. Returns feet position. */
  moveCharacter(character: CharacterHandle, desired: Vector3): CharacterMove {
    this.controller.computeColliderMovement(character.collider, {
      x: desired.x,
      y: desired.y,
      z: desired.z,
    });
    const movement = this.controller.computedMovement();
    const current = character.body.translation();
    const next = {
      x: current.x + movement.x,
      y: current.y + movement.y,
      z: current.z + movement.z,
    };
    character.body.setTranslation(next, true);

    return {
      position: new Vector3(next.x, next.y - character.centerOffset, next.z),
      grounded: this.controller.computedGrounded(),
    };
  }

  /**
   * Is there a wall within `distance` on this side? Uses the same controller as
   * movement, so "wall" here means exactly what would stop the character.
   * Does not move anything: `computeColliderMovement` only computes.
   */
  probeWall(character: CharacterHandle, dir: number, distance = 0.2): boolean {
    if (dir === 0) return false;
    this.controller.computeColliderMovement(character.collider, {
      x: dir * distance,
      y: 0,
      z: 0,
    });
    const movement = this.controller.computedMovement();
    return Math.abs(movement.x) < distance * 0.6;
  }

  /** Is there floor within `distance` below the feet? */
  probeGround(character: CharacterHandle, distance = 0.12): boolean {
    this.controller.computeColliderMovement(character.collider, { x: 0, y: -distance, z: 0 });
    return this.controller.computedGrounded();
  }

  step(dt: number): void {
    this.world.timestep = dt;
    this.world.step();
  }

  dispose(): void {
    this.world.free();
  }
}
