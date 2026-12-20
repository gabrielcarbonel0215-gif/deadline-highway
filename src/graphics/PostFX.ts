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
    uTime: { value: 0 },
    uNitro: { value: 0 },
    uDamage: { value: 0 },
    uStability: { value: 0 },
    uGrain: { value: 0.022 },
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
    uniform float uTime;
    uniform float uNitro;
    uniform float uDamage;
    uniform float uStability;
    uniform float uGrain;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 center = vUv - 0.5;
      float dist = length(center);

      // Reactive chromatic aberration on Nitro / impacts
      float ca = (uNitro * 0.0045 + uDamage * 0.009) * dist;
      vec3 col;
      if (ca > 0.0002) {
        col.r = texture2D(tDiffuse, vUv + center * ca).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - center * ca).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Vignette (tightens during nitro / low stability)
      float vigStrength = 0.42 + uNitro * 0.16 + abs(uStability) * 0.18;
      float vig = smoothstep(0.95, 0.25, dist * (1.0 + vigStrength * 0.65));
      col *= mix(1.0 - vigStrength, 1.0, vig);

      // Red damage edge pulse
      float edgeMask = smoothstep(0.22, 0.78, dist);
      col = mix(col, col + vec3(0.92, 0.1, 0.08), uDamage * edgeMask * 0.68);

      // Rollover amber warning tilt vignette
      float rollWarn = max(0.0, abs(uStability) - 0.58) * 1.6;
      if (rollWarn > 0.0) {
        float sideHit = uStability < 0.0 ? smoothstep(0.45, 0.0, vUv.x) : smoothstep(0.55, 1.0, vUv.x);
        col += vec3(0.75, 0.28, 0.04) * rollWarn * sideHit * 0.35;
      }

      // Subtle cool contrast lift during nitro
      col += vec3(0.02, 0.06, 0.12) * uNitro * edgeMask;

      // Subtle film grain
      float g = (rand(vUv + vec2(uTime * 0.17, uTime * 0.11)) - 0.5) * uGrain;
      col += g;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

export class PostFX {
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private cinematicPass: ShaderPass;
  private enabled = true;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    quality: QualityPreset
  ) {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);

    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.42, 0.36, 0.82);
    this.composer.addPass(this.bloomPass);

    this.cinematicPass = new ShaderPass(CINEMATIC_SHADER);
    this.composer.addPass(this.cinematicPass);

    // Mandatory in Three.js r187 for proper ACESFilmicToneMapping + sRGB conversion
    this.composer.addPass(new OutputPass());

    this.setQuality(quality);
  }

  setQuality(quality: QualityPreset): void {
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const maxPR = quality === 'ULTRA' ? (isMobile ? 1.5 : 2.0) : quality === 'HIGH' ? 1.45 : 1.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPR));

    if (quality === 'PERFORMANCE') {
      this.enabled = false;
      this.bloomPass.enabled = false;
      this.cinematicPass.uniforms.uGrain.value = 0;
    } else if (quality === 'HIGH') {
      this.enabled = true;
      this.bloomPass.enabled = true;
      this.bloomPass.strength = 0.16;
      this.bloomPass.radius = 0.22;
      this.bloomPass.threshold = 1.08;
      this.cinematicPass.uniforms.uGrain.value = 0.015;
    } else {
      this.enabled = true;
      this.bloomPass.enabled = true;
      this.bloomPass.strength = 0.2;
      this.bloomPass.radius = 0.26;
      this.bloomPass.threshold = 1.02;
      this.cinematicPass.uniforms.uGrain.value = 0.02;
    }
    this.resize(window.innerWidth, window.innerHeight);
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(w, h);
  }

  render(time: number, nitro: number, damage: number, stability: number): void {
    if (!this.enabled) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const u = this.cinematicPass.uniforms;
    u.uTime.value = time;
    u.uNitro.value = nitro;
    u.uDamage.value = damage;
    u.uStability.value = stability;
    this.composer.render();
  }

  dispose(): void {
    this.bloomPass.dispose();
    this.composer.dispose();
  }
}
