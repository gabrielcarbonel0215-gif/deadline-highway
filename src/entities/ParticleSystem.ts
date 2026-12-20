import * as THREE from 'three';
import type { ProceduralTextureLibrary } from '../graphics/ProceduralTextures';

interface ParticleItem {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  color: THREE.Color;
  kind: 'spark' | 'smoke' | 'fire' | 'water';
}

interface TracerBeam {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface RainDropState {
  x: number;
  y: number;
  z: number;
  speed: number;
  scaleY: number;
}

interface SplashState {
  x: number;
  z: number;
  life: number;
  maxLife: number;
}

interface TrackMarkState {
  x: number;
  z: number;
  yaw: number;
  scaleX: number;
  scaleZ: number;
  active: boolean;
}

const RAIN_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vDistFade;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    float d = -mvPos.z;
    vDistFade = smoothstep(54.0, 8.0, d) * smoothstep(0.6, 2.5, d);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const RAIN_FRAG = /* glsl */ `
  uniform float uOpacity;
  varying vec2 vUv;
  varying float vDistFade;
  void main() {
    // Taper smoothly across ribbon width and tail->head length (zero thick sticks!)
    float across = pow(sin(vUv.x * 3.14159265), 1.6);
    float along = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
    float alpha = across * along * uOpacity * vDistFade;
    // Neutral silver-gray translucent rain reacting to sky light (NO neon blue sticks)
    vec3 col = mix(vec3(0.68, 0.72, 0.76), vec3(0.92, 0.94, 0.96), vUv.y);
    gl_FragColor = vec4(col, alpha);
  }
`;

export class ParticleSystem {
  private pool: ParticleItem[] = [];
  private sparkPoints: THREE.Points;
  private sparkGeo: THREE.BufferGeometry;
  private sparkPos: Float32Array;
  private sparkCol: Float32Array;

  private smokePoints: THREE.Points;
  private smokeGeo: THREE.BufferGeometry;
  private smokePos: Float32Array;
  private smokeCol: Float32Array;

  private waterPoints: THREE.Points;
  private waterGeo: THREE.BufferGeometry;
  private waterPos: Float32Array;
  private waterCol: Float32Array;
  private prevWaterCount = 0;

  // AAA instanced translucent rain ribbons (single draw call)
  private rainMesh: THREE.InstancedMesh;
  private rainMat: THREE.ShaderMaterial;
  private rainDrops: RainDropState[] = [];
  private rainCount = 260;

  // Ground raindrop splash ripples (single draw call)
  private splashMesh: THREE.InstancedMesh;
  private splashStates: SplashState[] = [];
  private splashCount = 44;

  // Persistent scrolling asphalt tire skid marks / wet rain wakes (single draw call)
  private trackMesh: THREE.InstancedMesh;
  private tracks: TrackMarkState[] = [];
  private trackCount = 180;
  private trackCursor = 0;
  private trackTimer = 0;
  private trackDirty = false;

  private dummy = new THREE.Object3D();

  // Floating ash / desert dust motes
  private ashPoints: THREE.Points;
  private ashPositions: Float32Array;
  private ashCount = 60;

  private tracers: TracerBeam[] = [];
  private maxParticles = 240;
  private prevSparkCount = 0;
  private prevSmokeCount = 0;

  constructor(private scene: THREE.Scene, textures: ProceduralTextureLibrary) {
    for (let i = 0; i < this.maxParticles; i++) {
      this.pool.push({
        active: false,
        life: 0,
        maxLife: 1,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 0,
        color: new THREE.Color(1, 1, 1),
        kind: 'spark',
      });
    }

    // Crisp sparks / embers
    this.sparkPos = new Float32Array(this.maxParticles * 3);
    this.sparkCol = new Float32Array(this.maxParticles * 3);
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.sparkCol, 3));
    const sparkMat = new THREE.PointsMaterial({
      size: 0.28,
      map: textures.sparkStreak,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(this.sparkGeo, sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.scene.add(this.sparkPoints);

    // Smoke / spray puffs
    this.smokePos = new Float32Array(this.maxParticles * 3);
    this.smokeCol = new Float32Array(this.maxParticles * 3);
    this.smokeGeo = new THREE.BufferGeometry();
    this.smokeGeo.setAttribute('position', new THREE.BufferAttribute(this.smokePos, 3));
    this.smokeGeo.setAttribute('color', new THREE.BufferAttribute(this.smokeCol, 3));
    const smokeMat = new THREE.PointsMaterial({
      size: 2.0,
      map: textures.smokePuff,
      vertexColors: true,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.smokePoints = new THREE.Points(this.smokeGeo, smokeMat);
    this.smokePoints.frustumCulled = false;
    this.scene.add(this.smokePoints);

    // Cool translucent silver-white rain splash droplets (uses neutral smokePuff, never orange sparkStreak)
    this.waterPos = new Float32Array(this.maxParticles * 3);
    this.waterCol = new Float32Array(this.maxParticles * 3);
    this.waterGeo = new THREE.BufferGeometry();
    this.waterGeo.setAttribute('position', new THREE.BufferAttribute(this.waterPos, 3));
    this.waterGeo.setAttribute('color', new THREE.BufferAttribute(this.waterCol, 3));
    const waterMat = new THREE.PointsMaterial({
      size: 0.34,
      map: textures.smokePuff,
      vertexColors: true,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.waterPoints = new THREE.Points(this.waterGeo, waterMat);
    this.waterPoints.frustumCulled = false;
    this.scene.add(this.waterPoints);

    // Ultrafine translucent silver rain ribbons
    const rainGeo = new THREE.PlaneGeometry(0.019, 0.92);
    this.rainMat = new THREE.ShaderMaterial({
      vertexShader: RAIN_VERT,
      fragmentShader: RAIN_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uOpacity: { value: 0.34 } },
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, this.rainMat, this.rainCount);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    for (let i = 0; i < this.rainCount; i++) {
      this.rainDrops.push({
        x: (Math.random() - 0.5) * 34,
        y: Math.random() * 18,
        z: -Math.random() * 52 + 8,
        speed: 24 + Math.random() * 10,
        scaleY: 0.75 + Math.random() * 0.7,
      });
    }
    this.scene.add(this.rainMesh);

    // Ground wet-asphalt splash ripples (delicate thin rings)
    const splashGeo = new THREE.RingGeometry(0.105, 0.122, 16);
    splashGeo.rotateX(-Math.PI / 2);
    const splashMat = new THREE.MeshBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
    });
    this.splashMesh = new THREE.InstancedMesh(splashGeo, splashMat, this.splashCount);
    this.splashMesh.frustumCulled = false;
    this.splashMesh.visible = false;
    for (let i = 0; i < this.splashCount; i++) {
      this.splashStates.push({
        x: (Math.random() - 0.5) * 14,
        z: -Math.random() * 44 + 6,
        life: Math.random() * 0.35,
        maxLife: 0.28 + Math.random() * 0.2,
      });
    }
    this.scene.add(this.splashMesh);

    // Persistent scrolling asphalt tire skid marks / wet rain wakes
    const trackGeo = new THREE.PlaneGeometry(0.36, 1.45);
    trackGeo.rotateX(-Math.PI / 2);
    const trackMat = new THREE.MeshBasicMaterial({
      color: 0x07080a,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    this.trackMesh = new THREE.InstancedMesh(trackGeo, trackMat, this.trackCount);
    this.trackMesh.frustumCulled = false;
    this.dummy.position.set(0, -100, 0);
    this.dummy.scale.set(0.001, 0.001, 0.001);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.trackCount; i++) {
      this.tracks.push({ x: 0, z: 999, yaw: 0, scaleX: 1, scaleZ: 1, active: false });
      this.trackMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.trackMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.trackMesh);

    // Subtle atmospheric dust/ash motes
    this.ashPositions = new Float32Array(this.ashCount * 3);
    for (let i = 0; i < this.ashCount; i++) {
      this.ashPositions[i * 3] = (Math.random() - 0.5) * 36;
      this.ashPositions[i * 3 + 1] = 0.5 + Math.random() * 12;
      this.ashPositions[i * 3 + 2] = -Math.random() * 72 + 8;
    }
    const ashGeo = new THREE.BufferGeometry();
    ashGeo.setAttribute('position', new THREE.BufferAttribute(this.ashPositions, 3));
    const ashMat = new THREE.PointsMaterial({
      size: 0.16,
      color: 0xd6cab8,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.ashPoints = new THREE.Points(ashGeo, ashMat);
    this.ashPoints.frustumCulled = false;
    this.scene.add(this.ashPoints);
  }

  private alloc(): ParticleItem | null {
    for (const p of this.pool) {
      if (!p.active) return p;
    }
    return this.pool[0];
  }

  emitSparks(x: number, y: number, z: number, count: number, sideDir = 0, colorHex = 0xffbb44): void {
    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      if (!p) break;
      p.active = true;
      p.kind = 'spark';
      p.x = x + (Math.random() - 0.5) * 0.35;
      p.y = y + (Math.random() - 0.5) * 0.3;
      p.z = z + (Math.random() - 0.5) * 0.5;
      p.vx = sideDir * (3 + Math.random() * 5) + (Math.random() - 0.5) * 6;
      p.vy = 2 + Math.random() * 5.5;
      p.vz = 6 + Math.random() * 12;
      p.gravity = 18;
      p.maxLife = 0.25 + Math.random() * 0.3;
      p.life = p.maxLife;
      p.color.setHex(colorHex);
    }
  }

  emitSmoke(x: number, y: number, z: number, count: number, dark = false): void {
    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      if (!p) break;
      p.active = true;
      p.kind = 'smoke';
      p.x = x + (Math.random() - 0.5) * 0.5;
      p.y = y + Math.random() * 0.35;
      p.z = z + (Math.random() - 0.5) * 0.5;
      p.vx = (Math.random() - 0.5) * 1.8;
      p.vy = 1.2 + Math.random() * 2.2;
      p.vz = 4 + Math.random() * 6;
      p.gravity = -0.8;
      p.maxLife = 0.5 + Math.random() * 0.55;
      p.life = p.maxLife;
      const v = dark ? 0.16 + Math.random() * 0.1 : 0.58 + Math.random() * 0.18;
      p.color.setRGB(v, v * 0.98, v * 0.96);
    }
  }

  clearTracks(): void {
    this.dummy.position.set(0, -100, 0);
    this.dummy.scale.set(0.001, 0.001, 0.001);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.trackCount; i++) {
      this.tracks[i].active = false;
      this.tracks[i].z = 999;
      this.trackMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.trackMesh.instanceMatrix.needsUpdate = true;
    this.trackCursor = 0;
    this.trackTimer = 0;
    this.trackDirty = false;
  }

  /**
   * Emits persistent asphalt skid marks / wet rain wakes behind both yaw-rotated rear tires.
   */
  emitTireTracks(
    playerX: number,
    yaw: number,
    wheelHalfSpread: number,
    rearZ: number,
    driftAngle: number,
    wetness: number,
    braking: boolean,
    nitro: boolean,
    speed: number,
    dt: number
  ): void {
    const isWet = wetness > 0.35;
    if (!isWet && driftAngle <= 0.2 && !braking && !nitro) {
      this.trackTimer = 0;
      return;
    }
    this.trackTimer += dt;
    const interval = 0.026;
    if (this.trackTimer < interval) return;
    this.trackTimer -= interval;

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const scaleX = isWet ? 1.05 + driftAngle * 0.45 : 0.72 + driftAngle * 0.65;
    const scaleZ = Math.max(0.85, speed * 0.042);

    for (const sx of [-1, 1]) {
      const lx = sx * wheelHalfSpread;
      const wx = playerX + lx * cosY + rearZ * sinY;
      const wz = rearZ * cosY - lx * sinY;
      const t = this.tracks[this.trackCursor];
      t.x = wx;
      t.z = wz;
      t.yaw = yaw;
      t.scaleX = scaleX;
      t.scaleZ = scaleZ;
      t.active = true;
      this.trackCursor = (this.trackCursor + 1) % this.trackCount;
    }
    this.trackDirty = true;
  }

  /** Rear tire mist/dust spray reactive to rain wetness, yaw & steering */
  emitWheelSpray(
    playerX: number,
    wheelHalfSpread: number,
    rearZ: number,
    wetness: number,
    yaw = 0,
    steer = 0
  ): void {
    const isWet = wetness > 0.35;
    const turnMag = Math.abs(steer);
    const chance = isWet ? 0.76 + turnMag * 0.2 : 0.26 + turnMag * 0.25;
    if (Math.random() > chance) return;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    for (const sx of [-1, 1]) {
      const p = this.alloc();
      if (!p) break;
      const lx = sx * wheelHalfSpread;
      const wx = playerX + lx * cosY + rearZ * sinY;
      const wz = rearZ * cosY - lx * sinY;
      p.active = true;
      p.kind = 'smoke';
      p.x = wx + (Math.random() - 0.5) * 0.16;
      p.y = 0.16 + Math.random() * 0.18;
      p.z = wz + 0.32;
      p.vx = sx * (0.7 + Math.random() * 1.1) - steer * 1.4;
      p.vy = isWet ? 1.15 + Math.random() * 1.35 : 0.5 + Math.random() * 0.65;
      p.vz = 8.5 + Math.random() * 5.5;
      p.gravity = isWet ? 1.2 : 0.55;
      p.maxLife = isWet ? 0.44 : 0.32;
      p.life = p.maxLife;
      if (isWet) p.color.setRGB(0.76, 0.81, 0.86);
      else p.color.setRGB(0.7, 0.53, 0.36);
    }
  }

  /** Dramatic ochre desert tire dust & dynamic wet turning water splash curtains */
  emitDriftDust(
    playerX: number,
    wheelHalfSpread: number,
    rearZ: number,
    driftIntensity: number,
    wetness: number,
    yaw = 0,
    steer = 0
  ): void {
    const isWet = wetness > 0.35;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    // Dynamic outward-arcing silver-white water splash curtain during wet turns!
    if (isWet && (driftIntensity > 0.14 || Math.abs(steer) > 0.25)) {
      const loadedSide = steer > 0.08 ? -1 : steer < -0.08 ? 1 : 0;
      const splashSides = loadedSide !== 0 ? [loadedSide, -loadedSide] : [-1, 1];
      for (const sx of splashSides) {
        const count = sx === loadedSide ? 3 : 1;
        const lx = sx * (wheelHalfSpread + 0.12);
        const wx = playerX + lx * cosY + rearZ * sinY;
        const wz = rearZ * cosY - lx * sinY;
        for (let k = 0; k < count; k++) {
          const p = this.alloc();
          if (!p) break;
          p.active = true;
          p.kind = 'water';
          p.x = wx + (Math.random() - 0.5) * 0.2;
          p.y = 0.12 + Math.random() * 0.16;
          p.z = wz + (Math.random() - 0.5) * 0.35;
          p.vx = sx * (2.6 + Math.random() * 2.8) * (0.6 + driftIntensity);
          p.vy = 2.0 + Math.random() * 2.4;
          p.vz = 6.5 + Math.random() * 5.0;
          p.gravity = 15.0;
          p.maxLife = 0.28 + Math.random() * 0.2;
          p.life = p.maxLife;
          p.color.setHex(0xdbeafe);
        }
      }
    }

    if (driftIntensity < 0.2 || Math.random() > 0.82) return;
    for (const sx of [-1, 1]) {
      const p = this.alloc();
      if (!p) break;
      const lx = sx * wheelHalfSpread;
      const wx = playerX + lx * cosY + rearZ * sinY;
      const wz = rearZ * cosY - lx * sinY;
      p.active = true;
      p.kind = 'smoke';
      p.x = wx + (Math.random() - 0.5) * 0.24;
      p.y = 0.16 + Math.random() * 0.22;
      p.z = wz + 0.22;
      p.vx = sx * (1.0 + Math.random() * 1.6) * driftIntensity;
      p.vy = (isWet ? 1.35 : 0.95) + Math.random() * 1.15;
      p.vz = 6.5 + Math.random() * 5.0;
      p.gravity = isWet ? 0.6 : 0.25;
      p.maxLife = isWet ? 0.45 : 0.56;
      p.life = p.maxLife;
      if (isWet) p.color.setRGB(0.75, 0.8, 0.85);
      else p.color.setRGB(0.78, 0.56, 0.34);
    }
  }

  emitExplosion(x: number, y: number, z: number, colorHex = 0xff6a1a): void {
    this.emitSparks(x, y + 0.5, z, 36, 0, colorHex);
    this.emitSparks(x, y + 0.8, z, 18, 0, 0xfff0a0);
    this.emitSmoke(x, y + 0.6, z, 22, true);
  }

  emitBloodBurst(x: number, y: number, z: number, count = 12): void {
    this.emitSparks(x, y, z, count, 0, 0x8f1d1d);
  }

  emitRepairBurst(x: number, y: number, z: number): void {
    this.emitSparks(x, y, z, 24, 0, 0x34d399);
    this.emitSparks(x, y + 0.2, z, 10, 0, 0xfff2a8);
  }

  emitTracer(origin: [number, number, number], target: [number, number, number], colorHex: number): void {
    const start = new THREE.Vector3(...origin);
    const end = new THREE.Vector3(...target);
    const dist = start.distanceTo(end);
    const geo = new THREE.CylinderGeometry(0.028, 0.028, dist, 6);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.08, maxLife: 0.08 });
  }

  update(dt: number, roadSpeed: number, rainIntensity: number, ashIntensity: number): void {
    let sCount = 0;
    let mCount = 0;
    let wCount = 0;

    for (const p of this.pool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.05 && p.kind === 'spark') {
        p.y = 0.05;
        p.vy = -p.vy * 0.35;
      }
      const fade = p.life / p.maxLife;
      if (p.kind === 'spark' || p.kind === 'fire') {
        const i3 = sCount * 3;
        this.sparkPos[i3] = p.x;
        this.sparkPos[i3 + 1] = p.y;
        this.sparkPos[i3 + 2] = p.z;
        this.sparkCol[i3] = p.color.r * fade;
        this.sparkCol[i3 + 1] = p.color.g * fade;
        this.sparkCol[i3 + 2] = p.color.b * fade;
        sCount++;
      } else if (p.kind === 'water') {
        const i3 = wCount * 3;
        this.waterPos[i3] = p.x;
        this.waterPos[i3 + 1] = p.y;
        this.waterPos[i3 + 2] = p.z;
        this.waterCol[i3] = p.color.r * fade;
        this.waterCol[i3 + 1] = p.color.g * fade;
        this.waterCol[i3 + 2] = p.color.b * fade;
        wCount++;
      } else {
        const i3 = mCount * 3;
        this.smokePos[i3] = p.x;
        this.smokePos[i3 + 1] = p.y;
        this.smokePos[i3 + 2] = p.z;
        this.smokeCol[i3] = p.color.r * fade;
        this.smokeCol[i3 + 1] = p.color.g * fade;
        this.smokeCol[i3 + 2] = p.color.b * fade;
        mCount++;
      }
    }

    if (sCount > 0 || this.prevSparkCount > 0) {
      for (let i = sCount; i < this.maxParticles; i++) this.sparkPos[i * 3 + 1] = -999;
      this.sparkGeo.attributes.position.needsUpdate = true;
      this.sparkGeo.attributes.color.needsUpdate = true;
      this.prevSparkCount = sCount;
    }
    if (mCount > 0 || this.prevSmokeCount > 0) {
      for (let i = mCount; i < this.maxParticles; i++) this.smokePos[i * 3 + 1] = -999;
      this.smokeGeo.attributes.position.needsUpdate = true;
      this.smokeGeo.attributes.color.needsUpdate = true;
      this.prevSmokeCount = mCount;
    }
    if (wCount > 0 || this.prevWaterCount > 0) {
      for (let i = wCount; i < this.maxParticles; i++) this.waterPos[i * 3 + 1] = -999;
      this.waterGeo.attributes.position.needsUpdate = true;
      this.waterGeo.attributes.color.needsUpdate = true;
      this.prevWaterCount = wCount;
    }

    // Instanced realistic translucent rain ribbons
    const rainActive = rainIntensity > 0.04;
    this.rainMesh.visible = rainActive;
    if (rainActive) {
      this.rainMat.uniforms.uOpacity.value = Math.min(0.42, 0.14 + rainIntensity * 0.28);
      const tiltX = Math.min(0.48, 0.12 + roadSpeed * 0.0085);
      const speedZ = roadSpeed * 0.65 + 8;

      for (let i = 0; i < this.rainCount; i++) {
        const d = this.rainDrops[i];
        d.y -= d.speed * dt;
        d.z += speedZ * dt;
        if (d.y < 0.1 || d.z > 12) {
          d.x = (Math.random() - 0.5) * 32;
          d.y = 14 + Math.random() * 10;
          d.z = -Math.random() * 52;
        }
        this.dummy.position.set(d.x, d.y, d.z);
        this.dummy.rotation.set(tiltX, 0, -0.05);
        this.dummy.scale.set(1, d.scaleY * (0.85 + roadSpeed * 0.015), 1);
        this.dummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }

    // Wet road raindrop splash ripples
    const splashActive = rainIntensity > 0.15;
    this.splashMesh.visible = splashActive;
    if (splashActive) {
      for (let i = 0; i < this.splashCount; i++) {
        const s = this.splashStates[i];
        s.life += dt;
        s.z += roadSpeed * dt;
        if (s.life >= s.maxLife || s.z > 14) {
          s.x = (Math.random() - 0.5) * 13.4;
          s.z = -Math.random() * 44;
          s.life = 0;
          s.maxLife = 0.24 + Math.random() * 0.18;
        }
        const t = s.life / s.maxLife;
        const sc = 0.35 + t * 1.45;
        this.dummy.position.set(s.x, 0.032, s.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(sc, sc, sc);
        this.dummy.updateMatrix();
        this.splashMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.splashMesh.instanceMatrix.needsUpdate = true;
    }

    // Subtle atmospheric dust/ash motes
    this.ashPoints.visible = ashIntensity > 0.04;
    if (this.ashPoints.visible) {
      (this.ashPoints.material as THREE.PointsMaterial).opacity = Math.min(0.32, ashIntensity * 0.3);
      for (let i = 0; i < this.ashCount; i++) {
        const i3 = i * 3;
        this.ashPositions[i3] += Math.sin(i + this.ashPositions[i3 + 2] * 0.1) * dt * 1.1;
        this.ashPositions[i3 + 1] -= dt * 0.45;
        this.ashPositions[i3 + 2] += (roadSpeed * 0.55 + 3) * dt;
        if (this.ashPositions[i3 + 2] > 10 || this.ashPositions[i3 + 1] < 0.2) {
          this.ashPositions[i3] = (Math.random() - 0.5) * 34;
          this.ashPositions[i3 + 1] = 2.5 + Math.random() * 10;
          this.ashPositions[i3 + 2] = -58 - Math.random() * 18;
        }
      }
      this.ashPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Scroll persistent asphalt tire skid marks / wet rain wakes
    let anyTrack = false;
    for (let i = 0; i < this.trackCount; i++) {
      const t = this.tracks[i];
      if (!t.active) continue;
      t.z += roadSpeed * dt;
      if (t.z > 14) {
        t.active = false;
        this.dummy.position.set(0, -100, 0);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(0.001, 0.001, 0.001);
        this.dummy.updateMatrix();
        this.trackMesh.setMatrixAt(i, this.dummy.matrix);
        this.trackDirty = true;
      } else {
        anyTrack = true;
        this.dummy.position.set(t.x, 0.018, t.z);
        this.dummy.rotation.set(0, t.yaw, 0);
        this.dummy.scale.set(t.scaleX, 1, t.scaleZ);
        this.dummy.updateMatrix();
        this.trackMesh.setMatrixAt(i, this.dummy.matrix);
      }
    }
    if (anyTrack || this.trackDirty) {
      this.trackMesh.instanceMatrix.needsUpdate = true;
      this.trackDirty = false;
    }

    // Tracers update
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.mesh);
        tr.mesh.geometry.dispose();
        (tr.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (tr.mesh.material as THREE.MeshBasicMaterial).opacity = tr.life / tr.maxLife;
      }
    }
  }

  dispose(): void {
    this.sparkGeo.dispose();
    (this.sparkPoints.material as THREE.Material).dispose();
    this.smokeGeo.dispose();
    (this.smokePoints.material as THREE.Material).dispose();
    this.waterGeo.dispose();
    (this.waterPoints.material as THREE.Material).dispose();
    this.rainMesh.geometry.dispose();
    this.rainMat.dispose();
    this.splashMesh.geometry.dispose();
    (this.splashMesh.material as THREE.Material).dispose();
    this.trackMesh.geometry.dispose();
    (this.trackMesh.material as THREE.Material).dispose();
    this.ashPoints.geometry.dispose();
    (this.ashPoints.material as THREE.Material).dispose();
    for (const tr of this.tracers) {
      this.scene.remove(tr.mesh);
      tr.mesh.geometry.dispose();
      (tr.mesh.material as THREE.Material).dispose();
    }
  }
}
