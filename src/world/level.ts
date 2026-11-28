/**
 * Level data 鈥?plain data, no Three.js objects.
 *
 * Side-view layout: the play plane is XY at z = 0, so "the level" is a sequence of
 * platforms with gaps. Depth only exists visually: a back wall, and props that are
 * hidden in the flat view and revealed when the camera swings into the hall.
 *
 * `depthProps` are the trick that makes the 3D set-piece read: they would clutter
 * the 2D side view (they sit behind the play plane, so they'd overlap the action),
 * so they only become visible past the halfway point of the camera cross-fade.
 */

import { Vector3 } from 'three';

export interface SolidBox {
  center: Vector3;
  half: Vector3;
  color: number;
}

export interface LevelDefinition {
  name: string;
  spawn: Vector3;
  /** Blue "oblique" volume: walking into it swings the camera into 3D. */
  trigger: { center: Vector3; half: Vector3 };
  enemySpawns: Vector3[];
  /** Grapple anchors. Press E near one to zip to it. */
  anchors: Vector3[];
  /** Fall below this and you die. */
  killY: number;
  /** Reaching this x clears the prototype. */
  goalX: number;
  boxes: SolidBox[];
  depthProps: SolidBox[];
}

const COLORS = {
  ground: 0x6f5a43,
  ledge: 0x7d6549,
  wall: 0x7d6a56,
  pillar: 0x8a6a4a,
  pillarDark: 0x6f543a,
  rust: 0x8f5b34,
  rubble: 0x5f5346,
} as const;

function solid(
  x: number,
  top: number,
  width: number,
  height: number,
  depth: number,
  color: number,
  z = 0,
): SolidBox {
  return {
    center: new Vector3(x + width / 2, top - height / 2, z),
    half: new Vector3(width / 2, height / 2, depth / 2),
    color,
  };
}

export function createGrayboxLevel(): LevelDefinition {
  const boxes: SolidBox[] = [
    // --- platform chain ---------------------------------------------------
    solid(-6, 0, 20, 2, 8, COLORS.ground),
    solid(17, 0, 12, 2, 8, COLORS.ground),
    solid(22, 3.2, 5, 0.4, 4, COLORS.ledge),
    solid(31, 1.4, 15, 3.4, 8, COLORS.ground),
    solid(46, 1.4, 24, 3.4, 10, COLORS.ground),
    solid(73, 1.4, 9, 3.4, 8, COLORS.ground),

    // --- back wall: fills the frame behind the action ---------------------
    solid(-8, 14, 92, 14, 1.2, COLORS.wall, -6),
    // Horizontal beams read as structure instead of a flat backdrop.
    solid(-8, 5.4, 92, 0.45, 0.4, COLORS.pillarDark, -5.4),
    solid(-8, 9.8, 92, 0.4, 0.4, COLORS.pillarDark, -5.4),

    // --- broken cover on the walkable plane -------------------------------
    solid(6, 0, 1.6, 1.6, 2.4, COLORS.rubble),
    solid(38, 1.4, 1.6, 2.2, 2.4, COLORS.rust),

    // --- walls to run on --------------------------------------------------
    // Tall enough that a single jump is not enough: wall run / wall jump /
    // grapple are the intended answers.
    solid(34.4, 4.6, 1.2, 3.2, 3, COLORS.pillarDark),
    solid(62, 4.6, 1.2, 3.2, 3, COLORS.pillarDark),
  ];

  return {
    name: 'rust-yard',
    spawn: new Vector3(0, 0.2, 0),
    trigger: { center: new Vector3(48, 2.6, 0), half: new Vector3(1.5, 1.6, 2) },
    enemySpawns: [
      new Vector3(11, 0.2, 0),
      new Vector3(23.5, 3.6, 0),
      new Vector3(39, 1.6, 0),
      new Vector3(52, 1.6, 0),
      new Vector3(60, 1.6, 0),
      new Vector3(67, 1.6, 0),
      new Vector3(77, 1.6, 0),
    ],
    anchors: [
      new Vector3(16, 4.8, 0),
      new Vector3(29.5, 5.4, 0),
      new Vector3(34.4, 6.4, 0),
      new Vector3(62, 6.4, 0),
      new Vector3(71, 5.6, 0),
    ],
    killY: -12,
    goalX: 80,
    boxes,
    depthProps: [
      // Colonnade inside the 3D hall. Only visible in the oblique view.
      { center: new Vector3(51, 4, -3.5), half: new Vector3(0.8, 8, 0.8), color: COLORS.pillar },
      { center: new Vector3(57, 4, -5), half: new Vector3(0.7, 8, 0.7), color: COLORS.pillarDark },
      { center: new Vector3(63, 4, -3), half: new Vector3(0.8, 8, 0.8), color: COLORS.pillar },
      { center: new Vector3(69, 4, -5.5), half: new Vector3(0.7, 8, 0.7), color: COLORS.pillarDark },
      { center: new Vector3(55, 1.2, -7), half: new Vector3(6, 0.6, 1.6), color: COLORS.rubble },
    ],
  };
}
