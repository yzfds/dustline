/**
 * A pixel-art quad that behaves like a 2D sprite but is still part of the lighting
 * pipeline: it receives the scene's lights, casts an alpha-tested shadow, and is
 * fogged like any other mesh.
 *
 * THREE.Sprite cannot do any of that (no lighting, no shadow-map pass), which is
 * why every character here is a Mesh — see docs/DESIGN.md §4.
 */

import {
  DoubleSide,
  Mesh,
  MeshDepthMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RGBADepthPacking,
  type Texture,
} from 'three';

export interface Billboard {
  mesh: Mesh;
  material: MeshStandardMaterial;
  /** Swap the frame; keeps the shadow silhouette in sync. */
  setTexture(texture: Texture): void;
}

export function createBillboard(texture: Texture, worldHeight: number): Billboard {
  const image = texture.image as { width?: number; height?: number } | undefined;
  const ratio = image?.width && image.height ? image.width / image.height : 0.75;
  const width = worldHeight * ratio;

  const geometry = new PlaneGeometry(width, worldHeight);
  // Pivot at the feet: gameplay positions are ground points.
  geometry.translate(0, worldHeight / 2, 0);

  const material = new MeshStandardMaterial({
    map: texture,
    alphaTest: 0.5,
    transparent: false, // transparent objects don't write depth and skip shadow maps
    side: DoubleSide,
    roughness: 0.85,
    metalness: 0,
  });

  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const depthMaterial = new MeshDepthMaterial({
    depthPacking: RGBADepthPacking,
    map: texture,
    alphaTest: 0.5,
  });
  mesh.customDepthMaterial = depthMaterial;

  return {
    mesh,
    material,
    setTexture(next: Texture) {
      material.map = next;
      depthMaterial.map = next;
      material.needsUpdate = true;
    },
  };
}
