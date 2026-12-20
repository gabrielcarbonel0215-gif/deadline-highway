import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { QualityPreset } from '../core/Types';

const CINEMATIC_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0 },
    uNitro: { value: 0 },
    uDamage: { value: 0 },
    uStability: { value: 0 },
    uRain: { value: 0 },
    uSharpness: { value: 0.38 },
    uGrain: { value: 0.012 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uNitro;
    uniform float uDamage;
    uniform float uStability;
    uniform float uRain;
    uniform float uSharpness;
    uniform float uGrain;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    vec3 sampleCAS(vec2 uv) {
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec3 c = texture2D(tDiffuse, uv).rgb;
      if (uSharpness <= 0.001) return c;

      vec3 n = texture2D(tDiffuse, uv + vec2(0.0, texel.y)).rgb;
      vec3 s = texture2D(tDiffuse, uv - vec2(0.0, texel.y)).rgb;
      vec3 e = texture2D(tDiffuse, uv + vec2(texel.x, 0.0)).rgb;
      vec3 w = texture2D(tDiffuse, uv - vec2(texel.x, 0.0)).rgb;

      // AMD FidelityFX CAS-inspired contrast-adaptive sharpening
      vec3 mn = min(min(min(n, s), min(e, w)), c);
      vec3 mx = max(max(max(n, s), max(e, w)), c);
      vec3 amp = clamp(min(mn, 1.0 - mx) / max(mx, vec3(0.0001)), 0.0, 1.0);
      amp = sqrt(amp);
      float peak = -1.0 / mix(8.0, 5.0, clamp(uSharpness, 0.0, 1.0));
      vec3 wt = amp * peak;
      vec3 res = (c + (n + s + e + w) * wt) / (1.0 + 4.0 * wt);
      return max(res, 0.0);
    }

    void main() {
      vec2 uv = vUv;
      vec2 center = uv - 0.5;
      float dist = length(center);

      // Subtle rain droplets clinging to outer lens edges during storms
      if (uRain > 0.25 && dist > 0.28) {
        vec2 grid = uv * vec2(18.0, 11.0);
        grid.y += uTime * 0.45;
        vec2 cell = floor(grid);
        vec2 local = fract(grid) - 0.5;
        float seed = rand(cell);
        if (seed > 0.78) {
          float dLen = length(local * vec2(1.0, 1.45));
          float drop = smoothstep(0.24, 0.06, dLen);
          float edgeGate = smoothstep(0.26, 0.58, dist);
          uv += local * drop * edgeGate * 0.018 * uRain;
        }
      }

      // Reactive chromatic aberration on Nitro / impacts only
      float ca = (uNitro * 0.0028 + uDamage * 0.0065) * dist;
      vec3 col;
      if (ca > 0.0002) {
        col.r = sampleCAS(uv + center * ca).r;
        col.g = sampleCAS(uv).g;
        col.b = sampleCAS(uv - center * ca).b;
      } else {
        col = sampleCAS(uv);
      }

      // Filmic color grading (Days Gone / GTA IV split-tone: cool slate shadows, warm highlights)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.95, 0.99, 1.05);
      vec3 highTint = vec3(1.04, 1.01, 0.96);
      col *= mix(shadowTint, highTint, smoothstep(0.08, 0.72, luma));
      // Gentle S-curve contrast without crushing shadow detail
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.14);
      // Natural slightly desaturated gritty tone
      float finalLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(finalLuma), col, 1.06);

      // Clean subtle vignette
      float vigStrength = 0.34 + uNitro * 0.14 + abs(uStability) * 0.16;
      float vig = smoothstep(0.98, 0.28, dist * (1.0 + vigStrength * 0.55));
      col *= mix(1.0 - vigStrength, 1.0, vig);

      // Red damage edge pulse
      float edgeMask = smoothstep(0.24, 0.8, dist);
      col = mix(col, col + vec3(0.88, 0.09, 0.07), uDamage * edgeMask * 0.6);

      // Rollover amber warning tilt vignette
      float rollWarn = max(0.0, abs(uStability) - 0.58) * 1.5;
      if (rollWarn > 0.0) {
        float sideHit = uStability < 0.0 ? smoothstep(0.45, 0.0, vUv.x) : smoothstep(0.55, 1.0, vUv.x);
        col += vec3(0.75, 0.28, 0.04) * rollWarn * sideHit * 0.32;
      }

      // Subtle cool boost lift during nitro
      col += vec3(0.015, 0.045, 0.09) * uNitro * edgeMask;

      // Subtle fine film grain
      float g = (rand(vUv + vec2(uTime * 0.17, uTime * 0.11)) - 0.5) * uGrain;
      col += g;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

export class PostFX {
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cinematicPass: ShaderPass | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private enabled = false;
  private currentPR = 1;
  private currentQuality: QualityPreset = 'HIGH';

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    quality: QualityPreset
  ) {
    this.setQuality(quality);
  }

  private ensureComposer(): void {
    if (this.composer) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);

    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    const maxSamples = isWebGL2
      ? ((this.renderer.capabilities as { maxSamples?: number }).maxSamples ?? 0)
      : 0;
    this.renderTarget = new THREE.WebGLRenderTarget(w, h, {
      type: isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType,
      samples: isWebGL2 ? Math.min(2, maxSamples) : 0,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });

    this.composer = new EffectComposer(this.renderer, this.renderTarget);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, w * 0.5), Math.max(1, h * 0.5)),
      0.16,
      0.24,
      1.05
    );
    this.composer.addPass(this.bloomPass);

    this.cinematicPass = new ShaderPass(CINEMATIC_SHADER);
    this.composer.addPass(this.cinematicPass);

    // Mandatory in Three.js r187 for ACESFilmicToneMapping + sRGB output
    this.composer.addPass(new OutputPass());
  }

  setQuality(quality: QualityPreset): void {
    this.currentQuality = quality;
    const rawDPR = window.devicePixelRatio || 1;
    const isMobile =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    const maxPR =
      quality === 'ULTRA'
        ? isMobile
          ? 1.5
          : 2.0
        : quality === 'HIGH'
          ? isMobile
            ? 1.3
            : 1.75
          : 1.15;
    this.currentPR = Math.min(rawDPR, maxPR);
    this.renderer.setPixelRatio(this.currentPR);

    if (quality === 'ULTRA') {
      // Lazy-create heavy post-processing stack only on ULTRA preset
      this.ensureComposer();
      this.composer!.setPixelRatio(this.currentPR);
      this.enabled = true;
      this.bloomPass!.enabled = true;
      this.bloomPass!.strength = 0.16;
      this.bloomPass!.radius = 0.24;
      this.bloomPass!.threshold = 1.05;
      this.cinematicPass!.uniforms.uSharpness.value = 0.42;
      this.cinematicPass!.uniforms.uGrain.value = 0.012;
    } else {
      // HIGH & PERFORMANCE use direct hardware-MSAA rendering -> zero offscreen FBO overhead!
      this.enabled = false;
      if (this.bloomPass) this.bloomPass.enabled = false;
      if (this.cinematicPass) {
        this.cinematicPass.uniforms.uSharpness.value = 0;
        this.cinematicPass.uniforms.uGrain.value = 0;
      }
    }
    this.resize(window.innerWidth, window.innerHeight);
  }

  /**
   * Adaptive FPS safeguard: steps internal render pixel ratio down rapidly when a device dips < 36 FPS.
   */
  stepDownResolution(aggressive = false): boolean {
    if (this.currentQuality === 'ULTRA') {
      this.setQuality('HIGH');
      return true;
    }
    const delta = aggressive ? 0.35 : 0.25;
    const nextPR = Math.max(0.85, this.currentPR - delta);
    if (nextPR < this.currentPR - 0.05) {
      this.currentPR = nextPR;
      this.renderer.setPixelRatio(this.currentPR);
      this.resize(window.innerWidth, window.innerHeight);
      return true;
    }
    return false;
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    if (this.composer && this.bloomPass && this.cinematicPass) {
      this.composer.setPixelRatio(this.currentPR);
      this.composer.setSize(w, h);
      this.bloomPass.resolution.set(w * this.currentPR * 0.5, h * this.currentPR * 0.5);
      this.cinematicPass.uniforms.uResolution.value.set(w * this.currentPR, h * this.currentPR);
    }
  }

  render(time: number, nitro: number, damage: number, stability: number, rainIntensity = 0): void {
    if (!this.enabled || !this.composer || !this.cinematicPass) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const u = this.cinematicPass.uniforms;
    u.uTime.value = time;
    u.uNitro.value = nitro;
    u.uDamage.value = damage;
    u.uStability.value = stability;
    u.uRain.value = rainIntensity;
    this.composer.render();
  }

  dispose(): void {
    this.bloomPass?.dispose();
    this.renderTarget?.dispose();
    this.composer?.dispose();
  }
}
