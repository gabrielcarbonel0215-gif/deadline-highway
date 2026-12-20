import * as THREE from 'three';
import { BIOMES } from '../core/Constants';
import type { BiomeConfig, QualityPreset } from '../core/Types';

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uBottomColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uLightning;
  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 2; i++) {
      v += a * noise(p);
      p = p * 2.04 + vec2(3.1, 1.7);
      a *= 0.45;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = dir.y;
    vec3 col;
    if (h >= 0.0) {
      float t = pow(clamp(h, 0.0, 1.0), 0.58);
      col = mix(uHorizonColor, uTopColor, t);
    } else {
      float t = pow(clamp(-h, 0.0, 1.0), 0.6);
      col = mix(uHorizonColor, uBottomColor, t);
    }

    // Soft natural sun glow (no harsh neon disc)
    vec3 sDir = normalize(uSunDir);
    float sunAmt = max(dot(dir, sDir), 0.0);
    col += uSunColor * pow(sunAmt, 12.0) * 0.24;
    col += uSunColor * pow(sunAmt, 140.0) * 0.62;

    // Single-pass procedural FBM desert haze clouds above horizon
    if (h > 0.015) {
      vec2 cuv = dir.xz / (h + 0.18) * 1.15;
      float c1 = fbm(cuv);
      float cloudMask = smoothstep(0.42, 0.78, c1);
      float horizonFade = smoothstep(0.015, 0.16, h);
      vec3 cloudDark = mix(uTopColor * 0.68, uHorizonColor * 0.55, 0.4);
      vec3 cloudLit = mix(uHorizonColor, uSunColor, 0.28 + pow(sunAmt, 5.0) * 0.45);
      vec3 cloudCol = mix(cloudDark, cloudLit, smoothstep(0.32, 0.85, c1 + pow(sunAmt, 3.0) * 0.35));
      col = mix(col, cloudCol, cloudMask * horizonFade * 0.64);
    }

    // Subtle atmospheric horizon haze band
    float haze = exp(-abs(h) * 10.0);
    col += uHorizonColor * haze * 0.18;

    // Storm lightning flash
    col += vec3(0.62, 0.78, 1.0) * uLightning;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class EnvironmentLighting {
  readonly skyMesh: THREE.Mesh;
  readonly skyMaterial: THREE.ShaderMaterial;
  readonly sunLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly fog: THREE.FogExp2;

  private pmrem: THREE.PMREMGenerator;
  private envScene: THREE.Scene;
  private envSkyMat: THREE.ShaderMaterial;
  private currentEnvRT: THREE.WebGLRenderTarget | null = null;
  private lastEnvUpdateBiome = -1;

  private cTop = new THREE.Color();
  private cHorizon = new THREE.Color();
  private cBottom = new THREE.Color();
  private cSun = new THREE.Color();
  private cHemiSky = new THREE.Color();
  private cHemiGround = new THREE.Color();
  private cFog = new THREE.Color();
  private sunDir = new THREE.Vector3();

  private lightningTimer = 5.0;
  private lightningFlash = 0;

  constructor(private scene: THREE.Scene, renderer: THREE.WebGLRenderer, quality: QualityPreset) {
    const initial = BIOMES[0];

    this.skyMaterial = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(initial.skyTop) },
        uHorizonColor: { value: new THREE.Color(initial.skyHorizon) },
        uBottomColor: { value: new THREE.Color(initial.skyBottom) },
        uSunColor: { value: new THREE.Color(initial.sunColor) },
        uSunDir: { value: new THREE.Vector3(...initial.sunDir).normalize() },
        uLightning: { value: 0 },
      },
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(280, 24, 16), this.skyMaterial);
    this.skyMesh.renderOrder = -10;
    this.scene.add(this.skyMesh);

    // Directional key light with tight fast shadow frustum centered around player
    this.sunLight = new THREE.DirectionalLight(initial.sunColor, initial.sunIntensity);
    this.sunLight.position.set(...initial.sunDir);
    this.sunLight.castShadow = quality !== 'PERFORMANCE';
    const shadowSize = quality === 'ULTRA' ? 1024 : 512;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 140;
    const frust = 22;
    this.sunLight.shadow.camera.left = -frust;
    this.sunLight.shadow.camera.right = frust;
    this.sunLight.shadow.camera.top = frust;
    this.sunLight.shadow.camera.bottom = -frust;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
    this.sunLight.target.position.set(0, 0, -14);

    // Hemisphere sky/ground fill
    this.hemiLight = new THREE.HemisphereLight(initial.hemiSky, initial.hemiGround, initial.hemiIntensity);
    this.scene.add(this.hemiLight);

    // Atmospheric exponential fog
    this.fog = new THREE.FogExp2(initial.fogColor, initial.fogDensity);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(initial.fogColor);

    // Offscreen sky scene for PMREM reflections on clearcoat cars and wet puddles
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    this.envScene = new THREE.Scene();
    this.envSkyMat = this.skyMaterial.clone();
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 14, 10), this.envSkyMat));

    this.bakeEnvironment(initial, 0);
  }

  setQuality(quality: QualityPreset): void {
    const size = quality === 'ULTRA' ? 1024 : 512;
    if (this.sunLight.shadow.mapSize.x !== size) {
      this.sunLight.shadow.mapSize.set(size, size);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.sunLight.castShadow = quality !== 'PERFORMANCE';
  }

  update(dt: number, biome: BiomeConfig, biomeIndex: number, onLightning?: (intensity: number) => void): void {
    const lerpSpeed = Math.min(1, dt * 0.75);

    this.cTop.set(biome.skyTop);
    this.cHorizon.set(biome.skyHorizon);
    this.cBottom.set(biome.skyBottom);
    this.cSun.set(biome.sunColor);
    this.cHemiSky.set(biome.hemiSky);
    this.cHemiGround.set(biome.hemiGround);
    this.cFog.set(biome.fogColor);
    this.sunDir.set(...biome.sunDir).normalize();

    const u = this.skyMaterial.uniforms;
    u.uTopColor.value.lerp(this.cTop, lerpSpeed);
    u.uHorizonColor.value.lerp(this.cHorizon, lerpSpeed);
    u.uBottomColor.value.lerp(this.cBottom, lerpSpeed);
    u.uSunColor.value.lerp(this.cSun, lerpSpeed);
    u.uSunDir.value.lerp(this.sunDir, lerpSpeed).normalize();

    this.hemiLight.color.lerp(this.cHemiSky, lerpSpeed);
    this.hemiLight.groundColor.lerp(this.cHemiGround, lerpSpeed);
    this.hemiLight.intensity += (biome.hemiIntensity - this.hemiLight.intensity) * lerpSpeed;

    this.fog.color.lerp(this.cFog, lerpSpeed);
    this.fog.density += (biome.fogDensity - this.fog.density) * lerpSpeed;
    (this.scene.background as THREE.Color).lerp(this.cFog, lerpSpeed);

    // Dynamic storm lightning
    if (biome.hasLightning) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 0.85 + Math.random() * 0.35;
        this.lightningTimer = 4.5 + Math.random() * 6.5;
        onLightning?.(this.lightningFlash);
      }
    }
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
    }

    u.uLightning.value = this.lightningFlash * 0.85;
    this.sunLight.color.lerp(this.cSun, lerpSpeed);
    this.sunLight.intensity = biome.sunIntensity + this.lightningFlash * 4.5;
    this.sunLight.position.set(...biome.sunDir);

    // Avoid calling PMREMGenerator.fromScene() mid-run on biome changes, which can corrupt the
    // active WebGL render state/environment texture and black out the canvas on some GPUs/browsers.
    this.lastEnvUpdateBiome = biomeIndex;
  }

  private bakeEnvironment(biome: BiomeConfig, biomeIndex: number): void {
    this.lastEnvUpdateBiome = biomeIndex;
    const eu = this.envSkyMat.uniforms;
    eu.uTopColor.value.set(biome.skyTop);
    eu.uHorizonColor.value.set(biome.skyHorizon);
    eu.uBottomColor.value.set(biome.skyBottom);
    eu.uSunColor.value.set(biome.sunColor);
    eu.uSunDir.value.set(...biome.sunDir).normalize();
    eu.uLightning.value = 0;

    const rt = this.pmrem.fromScene(this.envScene, 0.04);
    if (this.currentEnvRT) this.currentEnvRT.dispose();
    this.currentEnvRT = rt;
    this.scene.environment = rt.texture;
  }

  dispose(): void {
    this.skyMesh.geometry.dispose();
    this.skyMaterial.dispose();
    this.envSkyMat.dispose();
    if (this.currentEnvRT) this.currentEnvRT.dispose();
    this.pmrem.dispose();
  }
}
