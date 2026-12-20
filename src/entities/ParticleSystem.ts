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
  kind: 'spark' | 'smoke' | 'fire';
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

  // AAA instanced translucent rain ribbons (single draw call)
  private rainMesh: THREE.InstancedMesh;
  private rainMat: THREE.ShaderMaterial;
  private rainDrops: RainDropState[] = [];
  private rainCount = 260;

  // Ground raindrop splash ripples (single draw call)
  private splashMesh: THREE.InstancedMesh;
  private splashStates: SplashState[] = [];
  private splashCount = 44;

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

  /** Rear tire mist/dust spray reactive to rain wetness */
  emitWheelSpray(playerX: number, wheelHalfSpread: number, rearZ: number, wetness: number): void {
    if (Math.random() > (wetness > 0.35 ? 0.65 : 0.24)) return;
    const isWet = wetness > 0.35;
    for (const sx of [-1, 1]) {
      const p = this.alloc();
      if (!p) break;
      p.active = true;
      p.kind = 'smoke';
      p.x = playerX + sx * wheelHalfSpread + (Math.random() - 0.5) * 0.15;
      p.y = 0.18 + Math.random() * 0.16;
      p.z = rearZ + 0.35;
      p.vx = sx * (0.6 + Math.random() * 0.9);
      p.vy = isWet ? 0.9 + Math.random() * 1.1 : 0.5 + Math.random() * 0.6;
      p.vz = 8 + Math.random() * 5;
      p.gravity = 0.6;
      p.maxLife = isWet ? 0.38 : 0.3;
      p.life = p.maxLife;
      if (isWet) p.color.setRGB(0.68, 0.72, 0.76);
      else p.color.setRGB(0.68, 0.52, 0.36);
    }
  }

  /** Dramatic ochre desert tire dust / wet spray plumes when drifting hard */
  emitDriftDust(
    playerX: number,
    wheelHalfSpread: number,
    rearZ: number,
    driftIntensity: number,
    wetness: number
  ): void {
    if (driftIntensity < 0.25 || Math.random() > 0.78) return;
    const isWet = wetness > 0.35;
    for (const sx of [-1, 1]) {
      const p = this.alloc();
      if (!p) break;
      p.active = true;
      p.kind = 'smoke';
      p.x = playerX + sx * wheelHalfSpread + (Math.random() - 0.5) * 0.25;
      p.y = 0.16 + Math.random() * 0.2;
      p.z = rearZ + 0.25;
      p.vx = sx * (0.9 + Math.random() * 1.4) * driftIntensity;
      p.vy = (isWet ? 1.1 : 0.85) + Math.random() * 1.1;
      p.vz = 6 + Math.random() * 5;
      p.gravity = 0.3;
      p.maxLife = isWet ? 0.42 : 0.52;
      p.life = p.maxLife;
      if (isWet) p.color.setRGB(0.7, 0.74, 0.78);
      else p.color.setRGB(0.76, 0.55, 0.34);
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
    this.rainMesh.geometry.dispose();
    this.rainMat.dispose();
    this.splashMesh.geometry.dispose();
    (this.splashMesh.material as THREE.Material).dispose();
    this.ashPoints.geometry.dispose();
    (this.ashPoints.material as THREE.Material).dispose();
    for (const tr of this.tracers) {
      this.scene.remove(tr.mesh);
      tr.mesh.geometry.dispose();
      (tr.mesh.material as THREE.Material).dispose();
    }
  }
}
