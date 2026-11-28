/**
 * PixelationPass — the whole pixel pipeline, in one place.
 *
 * Why not a screen-space shader that quantises UVs of a full-res frame?
 * Because that leaves sub-pixel geometry and lighting *in* the image; it only
 * looks pixelated, it doesn't behave pixelated. Here the scene is rasterised at
 * 480×270 (270p) into a NearestFilter render target, then blown up with point
 * sampling. The result is real texel-level pixel art — consistent in 2D and 3D,
 * and it is *cheaper* than a full-res pass.
 *
 * The same pass owns the dual-camera cross-dissolve: during a dimension switch it
 * draws the ortho frame into A, the perspective frame into B, and mixes them.
 */

import {
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  LinearSRGBColorSpace,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type WebGLRenderer,
} from 'three';

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D tA;
  uniform sampler2D tB;
  uniform float uBlend;
  uniform float uUseB;
  varying vec2 vUv;

  // Three always writes *working* (linear) colour into a render target, so the
  // final image must re-encode to sRGB here — this pass is the display stage.
  vec3 linearToSRGB(vec3 c) {
    vec3 low = c * 12.92;
    vec3 high = 1.055 * pow(max(c, vec3(0.0)), vec3(0.4166667)) - 0.055;
    return mix(low, high, step(vec3(0.0031308), c));
  }

  void main() {
    vec3 a = texture2D(tA, vUv).rgb;
    vec3 color = a;
    if (uUseB > 0.5) {
      vec3 b = texture2D(tB, vUv).rgb;
      color = mix(a, b, uBlend);
    }
    gl_FragColor = vec4(linearToSRGB(color), 1.0);
  }
`;

export class PixelationPass {
  /** Low-res surfaces. Both cameras render into these. */
  private readonly targetA: WebGLRenderTarget;
  private readonly targetB: WebGLRenderTarget;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: ShaderMaterial;
  private readonly quad: Mesh;
  private width = 480;
  private height = 270;

  constructor(private readonly renderer: WebGLRenderer) {
    const options = {
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: true,
      stencilBuffer: false,
    } as const;
    this.targetA = new WebGLRenderTarget(this.width, this.height, options);
    this.targetB = new WebGLRenderTarget(this.width, this.height, options);

    // Values inside the target are linear; the present shader encodes to sRGB.
    this.targetA.texture.colorSpace = LinearSRGBColorSpace;
    this.targetB.texture.colorSpace = LinearSRGBColorSpace;

    this.material = new ShaderMaterial({
      uniforms: {
        tA: { value: this.targetA.texture },
        tB: { value: this.targetB.texture },
        uBlend: { value: 0 },
        uUseB: { value: 0 },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });

    this.quad = new Mesh(new PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  setSize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.targetA.setSize(w, h);
    this.targetB.setSize(w, h);
  }

  /**
   * @param blend 0 = 2D frame only, 1 = 3D frame only, in between = dissolve.
   */
  render(scene: Scene, cameras: { a: Camera; b: Camera }, blend: number): void {
    const clamped = Math.min(1, Math.max(0, blend));
    const useB = clamped > 0.0001;
    const useA = clamped < 0.9999;

    if (useA) {
      this.renderer.setRenderTarget(this.targetA);
      this.renderer.clear();
      this.renderer.render(scene, cameras.a);
    }
    if (useB) {
      this.renderer.setRenderTarget(this.targetB);
      this.renderer.clear();
      this.renderer.render(scene, cameras.b);
    }

    this.material.uniforms.tA!.value = this.targetA.texture;
    this.material.uniforms.tB!.value = this.targetB.texture;
    this.material.uniforms.uBlend!.value = clamped;
    this.material.uniforms.uUseB!.value = useB ? 1 : 0;

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
  }

  /** Screen-space size of one virtual pixel, e.g. for DOM-aligned overlays. */
  get pixelSize(): Vector2 {
    return new Vector2(1 / this.width, 1 / this.height);
  }

  dispose(): void {
    this.targetA.dispose();
    this.targetB.dispose();
    this.quad.geometry.dispose();
    this.material.dispose();
  }
}
