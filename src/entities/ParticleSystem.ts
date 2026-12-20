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
  size: number;
  grow: number;
  color: THREE.Color;
  kind: 'spark' | 'smoke' | 'fire';
}

interface TracerBeam {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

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

  // 3D Rain streaks
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private rainCount = 420;

  // Floating ash / dust embers
  private ashPoints: THREE.Points;
  private ashPositions: Float32Array;
  private ashCount = 120;

  // Tracers
  private tracers: TracerBeam[] = [];
  private maxParticles = 260;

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
        size: 1,
        grow: 0,
        color: new THREE.Color(1, 1, 1),
        kind: 'spark',
      });
    }

    // Sparks / Fire buffer
    this.sparkPos = new Float32Array(this.maxParticles * 3);
    this.sparkCol = new Float32Array(this.maxParticles * 3);
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.sparkCol, 3));
    const sparkMat = new THREE.PointsMaterial({
      size: 0.34,
      map: textures.sparkStreak,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(this.sparkGeo, sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.scene.add(this.sparkPoints);

    // Smoke buffer
    this.smokePos = new Float32Array(this.maxParticles * 3);
    this.smokeCol = new Float32Array(this.maxParticles * 3);
    this.smokeGeo = new THREE.BufferGeometry();
    this.smokeGeo.setAttribute('position', new THREE.BufferAttribute(this.smokePos, 3));
    this.smokeGeo.setAttribute('color', new THREE.BufferAttribute(this.smokeCol, 3));
    const smokeMat = new THREE.PointsMaterial({
      size: 2.3,
      map: textures.smokePuff,
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.smokePoints = new THREE.Points(this.smokeGeo, smokeMat);
    this.smokePoints.frustumCulled = false;
    this.scene.add(this.smokePoints);

    // Rain streaks
    this.rainPositions = new Float32Array(this.rainCount * 2 * 3);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 34;
      const ry = Math.random() * 20;
      const rz = -Math.random() * 56 + 10;
      this.setRainSegment(i, rx, ry, rz);
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xaad4f5,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);

    // Atmospheric ash / ember motes
    this.ashPositions = new Float32Array(this.ashCount * 3);
    for (let i = 0; i < this.ashCount; i++) {
      this.ashPositions[i * 3] = (Math.random() - 0.5) * 36;
      this.ashPositions[i * 3 + 1] = 0.5 + Math.random() * 14;
      this.ashPositions[i * 3 + 2] = -Math.random() * 75 + 8;
    }
    const ashGeo = new THREE.BufferGeometry();
    ashGeo.setAttribute('position', new THREE.BufferAttribute(this.ashPositions, 3));
    const ashMat = new THREE.PointsMaterial({
      size: 0.24,
      color: 0xffa855,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ashPoints = new THREE.Points(ashGeo, ashMat);
    this.ashPoints.frustumCulled = false;
    this.scene.add(this.ashPoints);
  }

  private setRainSegment(i: number, x: number, y: number, z: number): void {
    const idx = i * 6;
    this.rainPositions[idx] = x;
    this.rainPositions[idx + 1] = y;
    this.rainPositions[idx + 2] = z;
    this.rainPositions[idx + 3] = x - 0.08;
    this.rainPositions[idx + 4] = y - 1.35;
    this.rainPositions[idx + 5] = z + 1.85;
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
      p.x = x + (Math.random() - 0.5) * 0.4;
      p.y = y + (Math.random() - 0.5) * 0.35;
      p.z = z + (Math.random() - 0.5) * 0.6;
      p.vx = sideDir * (3 + Math.random() * 5) + (Math.random() - 0.5) * 7;
      p.vy = 2 + Math.random() * 6;
      p.vz = 6 + Math.random() * 14;
      p.gravity = 18;
      p.maxLife = 0.28 + Math.random() * 0.35;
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
      p.x = x + (Math.random() - 0.5) * 0.6;
      p.y = y + Math.random() * 0.4;
      p.z = z + (Math.random() - 0.5) * 0.6;
      p.vx = (Math.random() - 0.5) * 2.2;
      p.vy = 1.8 + Math.random() * 2.8;
      p.vz = 4 + Math.random() * 6;
      p.gravity = -1.2;
      p.maxLife = 0.6 + Math.random() * 0.65;
      p.life = p.maxLife;
      const v = dark ? 0.18 + Math.random() * 0.12 : 0.48 + Math.random() * 0.2;
      p.color.setRGB(v, v * 0.96, v * 0.92);
    }
  }

  emitExplosion(x: number, y: number, z: number, colorHex = 0xff6a1a): void {
    this.emitSparks(x, y + 0.5, z, 36, 0, colorHex);
    this.emitSparks(x, y + 0.8, z, 20, 0, 0xfff0a0);
    this.emitSmoke(x, y + 0.6, z, 22, true);
  }

  emitBloodBurst(x: number, y: number, z: number, count = 12): void {
    this.emitSparks(x, y, z, count, 0, 0x991b1b);
  }

  emitTracer(origin: [number, number, number], target: [number, number, number], colorHex: number): void {
    const start = new THREE.Vector3(...origin);
    const end = new THREE.Vector3(...target);
    const dist = start.distanceTo(end);
    const geo = new THREE.CylinderGeometry(0.035, 0.035, dist, 6);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.09, maxLife: 0.09 });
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

    // Hide unused vertices off-camera
    for (let i = sCount; i < this.maxParticles; i++) {
      this.sparkPos[i * 3 + 1] = -999;
    }
    for (let i = mCount; i < this.maxParticles; i++) {
      this.smokePos[i * 3 + 1] = -999;
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
    this.sparkGeo.attributes.color.needsUpdate = true;
    this.smokeGeo.attributes.position.needsUpdate = true;
    this.smokeGeo.attributes.color.needsUpdate = true;

    // Rain update
    this.rainLines.visible = rainIntensity > 0.02;
    if (this.rainLines.visible) {
      (this.rainLines.material as THREE.LineBasicMaterial).opacity = Math.min(0.45, rainIntensity * 0.42);
      const speedZ = roadSpeed * 0.95 + 14;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        let x = this.rainPositions[idx];
        let y = this.rainPositions[idx + 1] - 28 * dt;
        let z = this.rainPositions[idx + 2] + speedZ * dt;
        if (y < 0 || z > 12) {
          x = (Math.random() - 0.5) * 34;
          y = 14 + Math.random() * 10;
          z = -Math.random() * 56;
        }
        this.setRainSegment(i, x, y, z);
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // Ash / embers update
    this.ashPoints.visible = ashIntensity > 0.04;
    if (this.ashPoints.visible) {
      (this.ashPoints.material as THREE.PointsMaterial).opacity = Math.min(0.65, ashIntensity * 0.6);
      for (let i = 0; i < this.ashCount; i++) {
        const i3 = i * 3;
        this.ashPositions[i3] += Math.sin(i + this.ashPositions[i3 + 2] * 0.1) * dt * 1.4;
        this.ashPositions[i3 + 1] -= dt * 0.6;
        this.ashPositions[i3 + 2] += (roadSpeed * 0.55 + 4) * dt;
        if (this.ashPositions[i3 + 2] > 10 || this.ashPositions[i3 + 1] < 0.2) {
          this.ashPositions[i3] = (Math.random() - 0.5) * 36;
          this.ashPositions[i3 + 1] = 3 + Math.random() * 12;
          this.ashPositions[i3 + 2] = -60 - Math.random() * 20;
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
    this.rainLines.geometry.dispose();
    (this.rainLines.material as THREE.Material).dispose();
    this.ashPoints.geometry.dispose();
    (this.ashPoints.material as THREE.Material).dispose();
    for (const tr of this.tracers) {
      this.scene.remove(tr.mesh);
      tr.mesh.geometry.dispose();
      (tr.mesh.material as THREE.Material).dispose();
    }
  }
}
