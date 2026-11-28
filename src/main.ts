/**
 * Dustline — entry point.
 *
 * Wiring order matters: physics is async (Rapier WASM), so `boot()` awaits it and
 * only then starts the loop. Everything else is synchronous.
 */

import './style.css';
import {
  ACESFilmicToneMapping,
  BoxGeometry,
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';

import { CameraRig } from '@/camera/CameraRig';
import { lerp } from '@/core/math';
import { Input } from '@/core/input';
import { FixedLoop } from '@/core/loop';
import { COMBAT, overlaps } from '@/gameplay/combat';
import { Enemy } from '@/gameplay/Enemy';
import { GameMode } from '@/gameplay/GameMode';
import { Player } from '@/gameplay/Player';
import { Projectiles } from '@/gameplay/Projectiles';
import { TriggerZone } from '@/gameplay/TriggerZone';
import { PhysicsWorld } from '@/physics/PhysicsWorld';
import { PixelationPass } from '@/render/PixelationPass';
import {
  createEnemyTexture,
  createGroundTexture,
  createPlayerTextures,
  createShurikenTexture,
} from '@/render/pixelTexture';
import { Hud } from '@/ui/hud';
import { createGrayboxLevel } from '@/world/level';

const SKY = 0x8a7458;

async function boot(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#view');
  const hudRoot = document.querySelector<HTMLElement>('#hud');
  if (!canvas || !hudRoot) throw new Error('missing #view / #hud');

  // --- renderer -----------------------------------------------------------
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false, // pixel art: the low-res target is the anti-aliasing
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.32;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const scene = new Scene();
  scene.background = new Color(SKY);
  const fog = new Fog(SKY, 46, 150);
  scene.fog = fog;

  // --- lighting: low sun raking across the corridor -------------------------
  scene.add(new HemisphereLight(0xffe0b8, 0x4a3a2c, 2.2));

  const sun = new DirectionalLight(0xffd2a0, 3.4);
  sun.position.set(22, 30, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -26;
  sun.shadow.camera.right = 26;
  sun.shadow.camera.top = 24;
  sun.shadow.camera.bottom = -12;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 110;
  sun.shadow.bias = -0.0009;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  // The sun rig follows the player; otherwise the shadow frustum has to cover the
  // entire 90-unit corridor and every texel gets mushy (and outside the frustum
  // the clamped shadow lookup darkens whole regions).
  scene.add(sun.target);

  // Cool fill from the camera side: without it every front face reads as a void.
  const fill = new DirectionalLight(0xbcd2e6, 1.0);
  fill.position.set(-8, 10, 26);
  scene.add(fill);

  // --- level ---------------------------------------------------------------
  const level = createGrayboxLevel();
  const groundTexture = createGroundTexture();
  groundTexture.repeat.set(6, 2);
  groundTexture.wrapS = RepeatWrapping;
  groundTexture.wrapT = RepeatWrapping;

  const groundMaterial = new MeshStandardMaterial({ map: groundTexture, roughness: 0.95 });
  for (const box of level.boxes) {
    const isGround = box.color === 0x6f5a43 || box.color === 0x7d6549;
    const mesh = new Mesh(
      new BoxGeometry(box.half.x * 2, box.half.y * 2, box.half.z * 2),
      isGround
        ? groundMaterial
        : new MeshStandardMaterial({ color: box.color, roughness: 0.9, metalness: 0.04 }),
    );
    mesh.position.copy(box.center);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // Depth props: hidden in the side view, revealed by the camera swing.
  const depthGroup = new Group();
  depthGroup.visible = false;
  for (const prop of level.depthProps) {
    const mesh = new Mesh(
      new BoxGeometry(prop.half.x * 2, prop.half.y * 2, prop.half.z * 2),
      new MeshStandardMaterial({ color: prop.color, roughness: 0.92 }),
    );
    mesh.position.copy(prop.center);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    depthGroup.add(mesh);
  }
  scene.add(depthGroup);

  // --- physics -------------------------------------------------------------
  const physics = await PhysicsWorld.create();
  for (const box of level.boxes) physics.addStaticBox(box.center, box.half);

  // --- actors --------------------------------------------------------------
  const player = new Player(createPlayerTextures(), level.spawn);
  player.attach(physics);
  scene.add(player.object);

  const enemyTexture = createEnemyTexture();
  const enemies = level.enemySpawns.map((spawn) => new Enemy(enemyTexture, spawn));
  for (const enemy of enemies) {
    enemy.attach(physics);
    scene.add(enemy.object);
  }

  const trigger = new TriggerZone(level.trigger.center, level.trigger.half);
  scene.add(trigger.object);

  const projectiles = new Projectiles(createShurikenTexture());
  scene.add(projectiles.object);

  // --- grapple anchors: small glowing markers + the line they pull on --------
  const anchorGroup = new Group();
  for (const anchor of level.anchors) {
    const marker = new Mesh(
      new BoxGeometry(0.34, 0.34, 0.34),
      new MeshStandardMaterial({
        color: 0x8fe6ff,
        emissive: 0x2fa8c8,
        emissiveIntensity: 0.9,
        roughness: 0.4,
      }),
    );
    marker.position.copy(anchor);
    marker.rotation.set(0.6, 0.6, 0);
    anchorGroup.add(marker);
  }
  scene.add(anchorGroup);

  const grappleLine = new Line(
    new BufferGeometry().setAttribute(
      'position',
      new Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3),
    ),
    new LineBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: 0.85 }),
  );
  grappleLine.visible = false;
  scene.add(grappleLine);

  // --- camera + pixel pass --------------------------------------------------
  const rig = new CameraRig();
  rig.resize(window.innerWidth, window.innerHeight);
  rig.snapTo(level.spawn.clone().add(new Vector3(0, 0.6, 0)));

  const pixelPass = new PixelationPass(renderer);
  pixelPass.setSize(rig.pixelWidth, rig.pixelHeight);

  // --- ui + state -----------------------------------------------------------
  const hud = new Hud(hudRoot);
  const params = new URLSearchParams(window.location.search);
  // `?instant` collapses the camera transition — used for screenshots / docs.
  const mode = new GameMode(rig, params.has('instant') ? 0.001 : 1.35);
  mode.onChange((next) => hud.setMode(next));

  const input = new Input(window);
  const hitThisSwing = new Set<Enemy>();
  let lastSwing = 0;
  let hitstop = 0;

  // ?x=8 鈥?start at a given corridor position (screenshots / QA).
  const startX = Number(params.get('x'));
  if (Number.isFinite(startX) && startX !== 0) {
    player.teleport(physics, new Vector3(startX, 0.2, 0));
    rig.snapTo(new Vector3(startX, 1.4, 0));
  }

  const resetRun = (): void => {
    player.respawn(physics);
    for (const enemy of enemies) enemy.reset(physics);
    projectiles.clear();
    mode.reset();
    trigger.reset();
    rig.snapTo(player.position.clone().add(new Vector3(0, 0.6, 0)));
    hud.setHp(player.hp, player.maxHp);
    hud.setEnemies(aliveCount(enemies));
  };

  const chainCamera = (): void => {
    rig.follow(player.position.clone().add(new Vector3(0, 0.6, 0)), 1 / 60);
  };

  // --- loop -----------------------------------------------------------------
  const loop = new FixedLoop(
    {
      fixed(dt) {
        chainCamera();

        // Hitstop: freeze the simulation for a few frames so hits land.
        if (hitstop > 0) {
          hitstop -= dt;
          rig.update(dt);
          return;
        }

        const cmd = input.beginStep();
        if (cmd.resetPressed) {
          resetRun();
          return;
        }
        if (cmd.helpPressed) hud.toggleHelp();
        if (cmd.weaponIndex >= 0) {
          player.switchWeapon(cmd.weaponIndex);
          hud.setWeapon(player.weapon.name, player.weapon.nameEn);
        }
        if (cmd.cycleWeaponPressed) {
          player.cycleWeapon();
          hud.setWeapon(player.weapon.name, player.weapon.nameEn);
        }

        player.update(dt, cmd, physics, level.anchors);
        for (const enemy of enemies) enemy.update(dt, player, physics);
        physics.step(dt);

        // --- thrown weapons ---------------------------------------------------
        const thrown = player.takeThrow();
        if (thrown?.weapon.projectile) {
          projectiles.spawn(thrown.x, thrown.y, thrown.dir, thrown.weapon.projectile);
        }
        for (const shot of projectiles.update(dt)) {
          for (const enemy of enemies) {
            if (!enemy.alive) continue;
            if (!projectiles.hitsEnemy(shot.index, enemy.hurtBox)) continue;
            enemy.damage(shot.damage, shot.x - Math.sign(shot.x - player.position.x) || 1);
            rig.shake = Math.max(rig.shake, 0.22);
            break;
          }
        }

        // --- player attack — enemies ---------------------------------------
        if (player.swingId !== lastSwing) {
          lastSwing = player.swingId;
          hitThisSwing.clear();
        }
        const attack = player.attackBox;
        if (attack) {
          for (const enemy of enemies) {
            if (!enemy.alive || hitThisSwing.has(enemy)) continue;
            if (!overlaps(attack, enemy.hurtBox)) continue;
            hitThisSwing.add(enemy);
            enemy.damage(COMBAT.attack.damage, player.position.x);
            hitstop = COMBAT.hitstop;
            rig.shake = Math.max(rig.shake, 0.35);
          }
        }

        // --- enemy contact — player ----------------------------------------
        for (const enemy of enemies) {
          if (!enemy.canHitPlayer) continue;
          if (Math.abs(enemy.position.y - player.position.y) > 1.6) continue;
          if (!overlaps(enemy.hurtBox, player.hurtBox)) continue;

          enemy.markContact();
          const result = player.damage(1, enemy.position.x);
          if (result !== 'ignored') {
            rig.shake = Math.max(rig.shake, 0.6);
            hitstop = 0.08;
            hud.setHp(player.hp, player.maxHp);
            hud.flashDamage();
          }
          if (result === 'dead') {
            hud.setDead(true);
            window.setTimeout(() => {
              resetRun();
              hud.setDead(false);
            }, 900);
          }
        }

        // Player falling out of the level is death too.
        if (player.position.y < level.killY && player.alive) {
          hud.setDead(true);
          window.setTimeout(() => {
            resetRun();
            hud.setDead(false);
          }, 600);
        }

        // --- dimension trigger ---------------------------------------------
        const event = trigger.poll(player.position);
        if (event === 'enter') {
          if (!mode.tilt()) mode.untilt();
        }
        trigger.update(dt);

        hud.setEnemies(aliveCount(enemies));
        hud.setCombo(player.combo);
        rig.update(dt);
      },

      render() {
        const t = rig.blend.value;
        const camera = t < 0.5 ? rig.ortho : rig.persp;
        player.faceCamera(camera);
        for (const enemy of enemies) enemy.faceCamera(camera);
        projectiles.faceCamera(camera);

        if (player.grappleTarget) {
          const attr = grappleLine.geometry.getAttribute('position');
          attr.setXYZ(0, player.position.x, player.position.y + 0.9, 0.1);
          attr.setXYZ(1, player.grappleTarget.x, player.grappleTarget.y, 0.1);
          attr.needsUpdate = true;
          grappleLine.visible = true;
        } else {
          grappleLine.visible = false;
        }

        sun.position.set(player.position.x + 22, player.position.y + 30, 16);
        sun.target.position.set(player.position.x, player.position.y, 0);

        // Fog is distance-based and the cameras sit at very different distances.
        fog.near = lerp(46, 16, t);
        fog.far = lerp(150, 62, t);

        // Reveal the hall's depth exactly when the two images are half-blended,
        // where a visibility pop is invisible.
        depthGroup.visible = t > 0.5;

        pixelPass.render(scene, { a: rig.ortho, b: rig.persp }, t);
      },
    },
    1 / 60,
    5,
  );

  const onResize = (): void => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    rig.resize(window.innerWidth, window.innerHeight);
    pixelPass.setSize(rig.pixelWidth, rig.pixelHeight);
  };
  window.addEventListener('resize', onResize);

  // Keep the tab from simulating while hidden.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) loop.stop();
    else loop.start();
  });

  hud.setHp(player.hp, player.maxHp);
  hud.setEnemies(aliveCount(enemies));
  hud.setWeapon(player.weapon.name, player.weapon.nameEn);
  loop.start();
  hud.toggleHelp(params.has('help'));

  // ?start=3d — boot straight into the oblique view (trailers / screenshots).
  if (params.get('start') === '3d') {
    window.setTimeout(() => mode.tilt(), 400);
  }
}

function aliveCount(enemies: readonly Enemy[]): number {
  let count = 0;
  for (const enemy of enemies) if (enemy.alive) count++;
  return count;
}

boot().catch((error: unknown) => {
  console.error(error);
  const root = document.querySelector('#hud');
  if (root) {
    root.innerHTML = `<div class="fatal"><h1>启动失败 · BOOT FAILED</h1><pre>${String(error)}</pre>
      <p>检查 WebGL 与 WASM 是否被浏览器策略禁用。</p></div>`;
  }
});
