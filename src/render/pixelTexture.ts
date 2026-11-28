/**
 * Procedural pixel textures.
 *
 * No binary assets in the repo: every sprite is drawn into a small canvas and
 * uploaded with `NearestFilter`. That keeps the art 100% ours (clean licensing
 * for an MIT project), keeps the repo diff-able, and guarantees the texels stay
 * crisp when the low-res render target is upscaled.
 */

import {
  CanvasTexture,
  NearestFilter,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';

export const SPRITE_W = 24;
export const SPRITE_H = 32;

const C = {
  outline: '#20242a',
  helmet: '#3d4a52',
  helmetTop: '#55656f',
  visor: '#7fe6ff',
  face: '#2a3138',
  scarf: '#b4462f',
  scarfDark: '#8a3324',
  coat: '#6d4530',
  coatLight: '#8a5a3d',
  belt: '#3a2a20',
  glove: '#2f2a26',
  leg: '#3a3d42',
  boot: '#23262b',
} as const;

type Ctx = CanvasRenderingContext2D;

function createCanvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function finish(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

type Part = readonly [x: number, y: number, w: number, h: number, color: string];

/**
 * One 24×32 wasteland runner, facing right.
 * `legPhase` shifts the legs so two frames read as a run cycle.
 */
function runnerParts(legPhase: 0 | 1): Part[] {
  const [frontX, backX] = legPhase === 0 ? [12, 8] : [9, 11];

  return [
    // Helmet + visor (light comes from the front-left, so the top edge is brighter).
    [8, 3, 8, 1, C.helmetTop],
    [7, 4, 10, 5, C.helmet],
    [9, 6, 6, 2, C.visor],
    [8, 9, 8, 2, C.face],

    // Scarf: the only saturated colour on the silhouette.
    [6, 11, 11, 2, C.scarf],
    [6, 11, 3, 1, C.scarfDark],

    // Coat.
    [7, 13, 10, 9, C.coat],
    [8, 14, 3, 7, C.coatLight],
    [7, 22, 10, 2, C.belt],

    // Arms.
    [5, 14, 2, 7, C.coat],
    [17, 14, 2, 7, C.coat],
    [5, 20, 2, 3, C.glove],
    [17, 20, 2, 3, C.glove],

    // Legs + boots.
    [frontX, 24, 3, 7, C.leg],
    [backX, 24, 3, 6, C.leg],
    [frontX - 1, 30, 4, 2, C.boot],
    [backX - 1, 29, 4, 2, C.boot],
  ];
}

function paint(ctx: Ctx, parts: readonly Part[], dx: number, dy: number, override?: string): void {
  for (const [x, y, w, h, color] of parts) {
    rect(ctx, x + dx, y + dy, w, h, override ?? color);
  }
}

function drawRunner(ctx: Ctx, legPhase: 0 | 1): void {
  ctx.clearRect(0, 0, SPRITE_W, SPRITE_H);
  const parts = runnerParts(legPhase);

  // 1px dark outline, dilated in four directions. Against warm dusty ground the
  // character would otherwise melt into the floor at 270p.
  paint(ctx, parts, -1, 0, C.outline);
  paint(ctx, parts, 1, 0, C.outline);
  paint(ctx, parts, 0, -1, C.outline);
  paint(ctx, parts, 0, 1, C.outline);
  paint(ctx, parts, 0, 0);

  // Contact shadow keeps the feet from floating on bright ground.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(5, 31, 15, 1);
}

export interface PlayerTextures {
  idle: Texture;
  run: [Texture, Texture];
}

export function createPlayerTextures(): PlayerTextures {
  const idle = createCanvas(SPRITE_W, SPRITE_H);
  drawRunner(idle.ctx, 0);

  const runA = createCanvas(SPRITE_W, SPRITE_H);
  drawRunner(runA.ctx, 0);
  const runB = createCanvas(SPRITE_W, SPRITE_H);
  drawRunner(runB.ctx, 1);

  return {
    idle: finish(idle.canvas),
    run: [finish(runA.canvas), finish(runB.canvas)],
  };
}

const ENEMY_W = 22;
const ENEMY_H = 30;

const E = {
  outline: '#1a191c',
  hood: '#2f2a29',
  mask: '#cbbfa4',
  maskShade: '#a99d84',
  eye: '#ff4433',
  rag: '#413934',
  ragDark: '#2f2926',
  claw: '#d8cfb8',
} as const;

function enemyParts(): Array<readonly [number, number, number, number, string]> {
  return [
    [5, 2, 12, 4, E.hood],
    [6, 4, 10, 8, E.mask],
    [6, 4, 10, 2, E.maskShade],
    [8, 7, 2, 2, E.eye],
    [13, 7, 2, 2, E.eye],
    [5, 12, 12, 10, E.rag],
    [6, 15, 4, 6, E.ragDark],
    [2, 13, 3, 8, E.rag],
    [17, 13, 3, 8, E.rag],
    [1, 20, 4, 2, E.claw],
    [17, 20, 4, 2, E.claw],
    [6, 22, 4, 6, E.ragDark],
    [12, 22, 4, 6, E.ragDark],
    [5, 28, 5, 2, E.hood],
    [12, 28, 5, 2, E.hood],
  ];
}

function drawEnemy(ctx: Ctx): void {
  ctx.clearRect(0, 0, ENEMY_W, ENEMY_H);
  const parts = enemyParts();
  paint(ctx, parts, -1, 0, E.outline);
  paint(ctx, parts, 1, 0, E.outline);
  paint(ctx, parts, 0, -1, E.outline);
  paint(ctx, parts, 0, 1, E.outline);
  paint(ctx, parts, 0, 0);
}

export function createEnemyTexture(): CanvasTexture {
  const { canvas, ctx } = createCanvas(ENEMY_W, ENEMY_H);
  drawEnemy(ctx);
  return finish(canvas);
}

/** 32×32 ground tile: dust with a darker grout line, so motion reads at low res. */
export function createGroundTexture(): CanvasTexture {
  const { canvas, ctx } = createCanvas(32, 32);

  rect(ctx, 0, 0, 32, 32, '#6d5a43');
  rect(ctx, 0, 0, 32, 1, '#5b4a37');
  rect(ctx, 0, 0, 1, 32, '#5b4a37');

  // Fixed speckle pattern (not random) so the tile repeats without seams jumping.
  const speckles: Array<[number, number, string]> = [
    [4, 6, '#77644c'],
    [11, 3, '#63513c'],
    [18, 9, '#7d6a50'],
    [24, 5, '#63513c'],
    [7, 17, '#77644c'],
    [15, 21, '#5f4e3a'],
    [22, 18, '#7d6a50'],
    [27, 25, '#77644c'],
    [3, 26, '#63513c'],
    [12, 29, '#7d6a50'],
    [20, 13, '#6a5944'],
    [29, 12, '#5f4e3a'],
  ];
  for (const [x, y, color] of speckles) rect(ctx, x, y, 1, 1, color);

  const texture = finish(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

const SHURIKEN_SIZE = 16;

/** Four-point steel star, drawn as two crossed diamonds. */
export function createShurikenTexture(): CanvasTexture {
  const { canvas, ctx } = createCanvas(SHURIKEN_SIZE, SHURIKEN_SIZE);
  const c = SHURIKEN_SIZE / 2;
  ctx.fillStyle = '#e8e2d0';
  ctx.beginPath();
  ctx.moveTo(c, 0);
  ctx.lineTo(c + 3, c - 3);
  ctx.lineTo(SHURIKEN_SIZE, c);
  ctx.lineTo(c + 3, c + 3);
  ctx.lineTo(c, SHURIKEN_SIZE);
  ctx.lineTo(c - 3, c + 3);
  ctx.lineTo(0, c);
  ctx.lineTo(c - 3, c - 3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8a8375';
  ctx.fillRect(c - 2, c - 2, 4, 4);
  return finish(canvas);
}
