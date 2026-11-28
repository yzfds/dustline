/**
 * A blue volume. Entering it is what flips the world between dimensions.
 *
 * Deliberately *not* a physics sensor: a Box3 test against the feet position is
 * exact for a cuboid trigger, costs nothing, and stays readable while the MVP is
 * still a prototype. Swap in a Rapier sensor collider the day triggers need to be
 * non-box shapes.
 */

import {
  Box3,
  BoxGeometry,
  DoubleSide,
  EdgesGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
} from 'three';
import type { Vector3 } from 'three';

export type TriggerEvent = 'enter' | 'exit';

export class TriggerZone {
  readonly bounds: Box3;
  readonly object: Mesh;
  private readonly glow: MeshBasicMaterial;
  private readonly outline: LineSegments;
  private inside = false;
  private clock = 0;

  constructor(center: Vector3, half: Vector3) {
    this.bounds = new Box3(center.clone().sub(half), center.clone().add(half));

    const geometry = new BoxGeometry(half.x * 2, half.y * 2, half.z * 2);
    this.glow = new MeshBasicMaterial({
      color: 0x4fc6ff,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
    });
    this.object = new Mesh(geometry, this.glow);
    this.object.position.copy(center);

    this.outline = new LineSegments(
      new EdgesGeometry(geometry),
      new LineBasicMaterial({
        color: 0x8fe6ff,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.object.add(this.outline);
  }

  /** Edge-triggered: returns 'enter'/'exit' only on the step the state changes. */
  poll(point: Vector3): TriggerEvent | null {
    const nowInside = this.bounds.containsPoint(point);
    if (nowInside === this.inside) return null;
    this.inside = nowInside;
    return nowInside ? 'enter' : 'exit';
  }

  get isPlayerInside(): boolean {
    return this.inside;
  }

  /** Forget the current overlap state (respawn). */
  reset(): void {
    this.inside = false;
  }

  update(dt: number): void {
    this.clock += dt;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
    this.glow.opacity = 0.1 + pulse * 0.1;
    this.outline.scale.setScalar(1 + pulse * 0.01);
  }
}
