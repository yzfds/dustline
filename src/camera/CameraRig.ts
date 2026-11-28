/**
 * CameraRig — the "dimension" camera.
 *
 * Two cameras live in the same scene and look at the same point:
 *   · ortho  — straight-on side view (OrthographicCharacter of a 2D platformer).
 *   · persp  — pulled off-axis into the room's depth, low and to the side.
 *
 * `blend` (0 → 1) is tweened by GSAP. While it moves, the renderer draws both
 * cameras and cross-dissolves the images, so the swing is continuous instead of a
 * cut: the 2D plane literally opens up into the room.
 *
 * The ortho frustum is expressed in *pixels*: one world unit is exactly
 * `PIXEL.pixelsPerUnit` texels tall, which is what makes the 270p target line up
 * with the level grid.
 */

import { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import { gsap } from 'gsap';
import { damp, lerp } from '@/core/math';

export const PIXEL = {
  /** Vertical resolution of the offscreen render target. */
  heightPx: 270,
  /** Texels per world unit. 28 makes a 1.75-unit hero read at ~18% of the screen. */
  pixelsPerUnit: 28,
} as const;

/** World units visible vertically in the side view (270 / 28 ≈ 9.64). */
export const VIEW_HEIGHT = PIXEL.heightPx / PIXEL.pixelsPerUnit;

/** Pixels are 1/28 of a unit; snapping stops sprite/ground shimmer. */
export const PIXEL_STEP = 1 / PIXEL.pixelsPerUnit;

const ORTHO_DISTANCE = 40;
const ORTHO_OFFSET = new Vector3(0, 0, ORTHO_DISTANCE);

/** Where the 3D camera sits: off to the left, above, and inside the room. */
const PERSP_OFFSET = new Vector3(-6.5, 3.4, 15);
const FOV_3D = 46;

/** At t = 0 the perspective camera must frame the same height as the ortho one. */
const FOV_2D = (2 * Math.atan(VIEW_HEIGHT / 2 / ORTHO_DISTANCE) * 180) / Math.PI;

const LOOK_HEIGHT = 0.85;

export class CameraRig {
  readonly ortho = new OrthographicCamera();
  readonly persp = new PerspectiveCamera(FOV_2D, 16 / 9, 0.1, 400);

  /** 0 = side view, 1 = oblique 3D. Tweened by GSAP. */
  readonly blend = { value: 0 };

  /** Screen-shake amplitude in world units; decays every frame. */
  shake = 0;

  private readonly focus = new Vector3(0, 2, 0);
  private readonly smooth = new Vector3(0, 2, 0);
  private readonly lookTarget = new Vector3();
  private readonly offset = new Vector3();
  private tween: ReturnType<typeof gsap.to> | null = null;
  private aspect = 16 / 9;

  constructor() {
    this.ortho.near = 0.1;
    this.ortho.far = 400;
    this.resize(window.innerWidth, window.innerHeight);
    this.applyPoses(0, 0);
  }

  get isTransitioning(): boolean {
    return this.tween !== null && this.tween.isActive();
  }

  /** Offscreen render target size, derived from the window aspect ratio. */
  get pixelWidth(): number {
    return Math.round(PIXEL.heightPx * this.aspect);
  }

  get pixelHeight(): number {
    return PIXEL.heightPx;
  }

  resize(width: number, height: number): void {
    this.aspect = Math.max(0.2, width / Math.max(1, height));
    this.ortho.left = (-VIEW_HEIGHT * this.aspect) / 2;
    this.ortho.right = (VIEW_HEIGHT * this.aspect) / 2;
    this.ortho.top = VIEW_HEIGHT / 2;
    this.ortho.bottom = -VIEW_HEIGHT / 2;
    this.ortho.updateProjectionMatrix();

    this.persp.aspect = this.aspect;
    this.persp.updateProjectionMatrix();
  }

  /** Jump straight to a point (spawn, respawn). */
  snapTo(point: Vector3): void {
    this.focus.copy(point);
    this.smooth.copy(point);
    this.applyPoses(0, 0);
  }

  follow(point: Vector3, dt: number): void {
    this.focus.copy(point);
    this.smooth.x = damp(this.smooth.x, point.x, 12, dt);
    this.smooth.y = damp(this.smooth.y, point.y + LOOK_HEIGHT, 8, dt);
  }

  /**
   * Drive `blend` toward 0 or 1. Resolves when the transition finishes.
   * Callers should guard with `isTransitioning`.
   */
  transition(to: 0 | 1, duration = 1.35): Promise<void> {
    this.tween?.kill();
    return new Promise((resolve) => {
      this.tween = gsap.to(this.blend, {
        value: to,
        duration,
        ease: 'power2.inOut',
        onUpdate: () => this.applyPoses(0, 0),
        onComplete: () => {
          this.tween = null;
          this.applyPoses(0, 0);
          resolve();
        },
      });
    });
  }

  /** `dt` drives the shake decay; call once per frame before rendering. */
  update(dt: number): void {
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const amplitude = this.shake * this.shake * 0.6;
    const sx = (Math.random() * 2 - 1) * amplitude;
    const sy = (Math.random() * 2 - 1) * amplitude;
    this.applyPoses(sx, sy);
  }

  dispose(): void {
    this.tween?.kill();
    this.tween = null;
  }

  private applyPoses(shakeX: number, shakeY: number): void {
    const t = this.blend.value;
    // 2D keeps focus on the pixel grid so the ground grid doesn't crawl.
    const fx = t > 0.5 ? this.smooth.x : Math.round(this.smooth.x / PIXEL_STEP) * PIXEL_STEP;
    const fy = t > 0.5 ? this.smooth.y : Math.round(this.smooth.y / PIXEL_STEP) * PIXEL_STEP;

    this.ortho.position.set(fx + shakeX, fy + shakeY, ORTHO_OFFSET.z);
    this.ortho.rotation.set(0, 0, 0);

    this.offset.copy(ORTHO_OFFSET).lerp(PERSP_OFFSET, t);
    this.persp.position.set(fx + this.offset.x + shakeX, fy + this.offset.y + shakeY, this.offset.z);
    this.lookTarget.set(fx, fy, 0);
    this.persp.lookAt(this.lookTarget);
    this.persp.fov = lerp(FOV_2D, FOV_3D, t);
    this.persp.updateProjectionMatrix();
  }
}
