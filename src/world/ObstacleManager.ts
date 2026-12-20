import * as THREE from 'three';
import { DESPAWN_Z, SPAWN_Z } from '../core/Constants';
import type { ObstacleData, ObstacleType } from '../core/Types';
import type { ProceduralTextureLibrary } from '../graphics/ProceduralTextures';
import type { ObstacleBlueprint } from '../systems/AIDirector';

interface ObstacleEntry {
  data: ObstacleData;
  mesh: THREE.Group;
  beaconLight?: THREE.PointLight;
  beaconBulb?: THREE.Mesh;
  flareRing?: THREE.Mesh;
}

const SEDAN_COLORS = ['#5c646d', '#734b3c', '#3d515e', '#6f6a5b', '#44464c'];

function buildSedanGeometry(width: number, length: number): THREE.ExtrudeGeometry {
  const halfL = length * 0.5 - 0.08;
  const shape = new THREE.Shape();
  shape.moveTo(-halfL, 0.36);
  shape.lineTo(-halfL * 0.96, 0.94);
  shape.lineTo(-halfL * 0.56, 1.0);
  shape.lineTo(-halfL * 0.25, 1.44);
  shape.lineTo(halfL * 0.2, 1.44);
  shape.lineTo(halfL * 0.52, 0.96);
  shape.lineTo(halfL * 0.94, 0.86);
  shape.lineTo(halfL, 0.62);
  shape.lineTo(halfL * 0.95, 0.34);
  shape.closePath();

  const innerDepth = Math.max(0.4, width - 0.14);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -innerDepth * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export class ObstacleManager {
  private entries: ObstacleEntry[] = [];
  private nextId = 1;
  private concreteMat: THREE.MeshStandardMaterial;
  private rustMat: THREE.MeshStandardMaterial;
  private sharedSedanGeo: THREE.ExtrudeGeometry;
  private darkGlassMat: THREE.MeshStandardMaterial;
  private tireMat: THREE.MeshStandardMaterial;

  constructor(private scene: THREE.Scene, textures: ProceduralTextureLibrary) {
    this.concreteMat = new THREE.MeshStandardMaterial({
      map: textures.concrete.map,
      normalMap: textures.concrete.normalMap,
      roughnessMap: textures.concrete.roughnessMap,
      roughness: 0.92,
      metalness: 0.05,
    });
    this.rustMat = new THREE.MeshStandardMaterial({
      map: textures.rustedMetal.map,
      normalMap: textures.rustedMetal.normalMap,
      roughnessMap: textures.rustedMetal.roughnessMap,
      roughness: 0.78,
      metalness: 0.62,
    });
    this.darkGlassMat = new THREE.MeshStandardMaterial({
      color: 0x0b1017,
      roughness: 0.12,
      metalness: 0.5,
    });
    this.tireMat = new THREE.MeshStandardMaterial({
      color: 0x151517,
      roughness: 0.92,
    });
    this.sharedSedanGeo = buildSedanGeometry(2.1, 4.5);
  }

  getActiveData(): ObstacleData[] {
    return this.entries.map((e) => e.data);
  }

  spawnRow(blueprints: ObstacleBlueprint[]): void {
    for (const bp of blueprints) {
      const id = this.nextId++;
      const color = SEDAN_COLORS[id % SEDAN_COLORS.length];
      const data: ObstacleData = {
        id,
        type: bp.type,
        x: bp.x,
        z: SPAWN_Z - Math.random() * 6,
        width: bp.width,
        length: bp.length,
        height: bp.height,
        destructible: bp.destructible,
        explosive: bp.explosive,
        scrapable: bp.scrapable,
        isSupply: bp.isSupply,
        color,
        active: true,
        scrapedIds: new Set(),
        nearMissed: false,
        hit: false,
      };
      const built = this.buildObstacleMesh(data);
      built.mesh.position.set(data.x, 0, data.z);
      this.scene.add(built.mesh);
      this.entries.push({ data, ...built });
    }
  }

  private buildObstacleMesh(data: ObstacleData): {
    mesh: THREE.Group;
    beaconLight?: THREE.PointLight;
    beaconBulb?: THREE.Mesh;
    flareRing?: THREE.Mesh;
  } {
    const g = new THREE.Group();

    if (data.type === 'barricade') {
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(data.width, data.height, data.length),
        this.concreteMat
      );
      block.position.y = data.height * 0.5;
      block.castShadow = true;
      block.receiveShadow = true;
      g.add(block);

      const beaconBulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffaa22 })
      );
      beaconBulb.position.set(0, data.height + 0.2, 0);
      g.add(beaconBulb);
      return { mesh: g, beaconBulb };
    }

    if (data.type === 'barrel') {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, data.height, 14),
        new THREE.MeshStandardMaterial({ color: 0xc22b2b, roughness: 0.45, metalness: 0.55 })
      );
      body.position.y = data.height * 0.5;
      body.castShadow = true;
      g.add(body);
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.44, 0.44, 0.18, 14),
        new THREE.MeshBasicMaterial({ color: 0xffd43b })
      );
      band.position.y = data.height * 0.55;
      g.add(band);
      return { mesh: g };
    }

    if (data.type === 'supply') {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(data.width, data.height, data.length),
        new THREE.MeshStandardMaterial({ color: 0x1f6e52, roughness: 0.4, metalness: 0.35 })
      );
      crate.position.y = data.height * 0.5 + 0.15;
      crate.castShadow = true;
      g.add(crate);

      const glowMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
      const top = new THREE.Mesh(new THREE.BoxGeometry(data.width * 0.72, 0.12, data.length * 0.24), glowMat);
      top.position.y = data.height + 0.16;
      g.add(top);

      const flareRing = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.25, 22),
        new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
      );
      flareRing.rotation.x = -Math.PI / 2;
      flareRing.position.y = 0.08;
      g.add(flareRing);

      const beaconLight = new THREE.PointLight(0x34d399, 6, 12);
      beaconLight.position.y = 1.8;
      g.add(beaconLight);
      return { mesh: g, beaconLight, flareRing };
    }

    if (data.type === 'bus') {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(data.width, 2.35, data.length),
        this.rustMat
      );
      body.position.y = 1.55;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const win = new THREE.Mesh(new THREE.BoxGeometry(data.width + 0.04, 0.7, data.length * 0.88), this.darkGlassMat);
      win.position.y = 2.04;
      g.add(win);

      const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(data.width * 0.88, 0.88, 0.1), this.darkGlassMat);
      frontGlass.position.set(0, 1.98, -data.length * 0.5 - 0.01);
      g.add(frontGlass);

      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(data.width + 0.05, 0.22, data.length * 0.96),
        new THREE.MeshStandardMaterial({ color: 0x9e7a28, roughness: 0.8 })
      );
      stripe.position.y = 1.32;
      g.add(stripe);

      const rearLightMat = new THREE.MeshBasicMaterial({ color: 0xaa2020 });
      for (const sx of [-0.95, 0.95]) {
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), rearLightMat);
        tl.position.set(sx, 0.96, data.length * 0.5 + 0.01);
        g.add(tl);
      }

      for (const sx of [-1, 1]) {
        for (const wz of [-3.2, 2.8]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.34, 14), this.tireMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(sx * (data.width * 0.5), 0.52, wz);
          g.add(w);
        }
      }
      return { mesh: g };
    }

    // Sculpted Sedan / Police / Burning Car using shared beveled ExtrudeGeometry
    const bodyColor =
      data.type === 'burning_car' ? '#241c1a' : data.type === 'police' ? '#1c222a' : data.color;
    const carMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(bodyColor),
      roughness: data.type === 'burning_car' ? 0.92 : 0.44,
      metalness: data.type === 'burning_car' ? 0.22 : 0.6,
      clearcoat: data.type === 'burning_car' ? 0.0 : 0.65,
    });

    const hull = new THREE.Mesh(this.sharedSedanGeo, carMat);
    hull.castShadow = true;
    hull.receiveShadow = true;
    g.add(hull);

    // Recessed dark glass band across cabin
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(data.width * 0.96, 0.34, 1.85), this.darkGlassMat);
    winBand.position.set(0, 1.24, 0.05);
    g.add(winBand);

    // Rear dim taillight strip so parked wrecks read crisply at night/storm
    const tlMat = new THREE.MeshBasicMaterial({ color: data.type === 'burning_car' ? 0x661a08 : 0xcc2929 });
    for (const sx of [-0.68, 0.68]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.06), tlMat);
      tl.position.set(sx, 0.72, 2.24);
      g.add(tl);
    }

    for (const sx of [-1, 1]) {
      for (const wz of [-1.42, 1.42]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12), this.tireMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(sx * (data.width * 0.49), 0.36, wz);
        g.add(w);
      }
    }

    if (data.type === 'police') {
      // White tactical roof cap + lightbar
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(data.width * 0.78, 0.08, 1.45),
        new THREE.MeshStandardMaterial({ color: 0xe2e6eb, roughness: 0.35 })
      );
      roof.position.set(0, 1.49, 0.05);
      g.add(roof);

      const redBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, 0.12, 0.2),
        new THREE.MeshBasicMaterial({ color: 0xff2233 })
      );
      redBar.position.set(-0.3, 1.59, 0.1);
      g.add(redBar);
      const blueBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, 0.12, 0.2),
        new THREE.MeshBasicMaterial({ color: 0x3b82f6 })
      );
      blueBar.position.set(0.3, 1.59, 0.1);
      g.add(blueBar);
      return { mesh: g, beaconBulb: redBar };
    }

    if (data.type === 'burning_car') {
      const fireMesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.8, 1.75, 10),
        new THREE.MeshBasicMaterial({
          color: 0xff6a1a,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      fireMesh.position.set(0, 1.72, -0.5);
      g.add(fireMesh);

      const pl = new THREE.PointLight(0xff6a1a, 14, 18, 1.5);
      pl.position.set(0, 2.4, -0.5);
      g.add(pl);
      return { mesh: g, beaconLight: pl, beaconBulb: fireMesh };
    }

    g.rotation.y = ((data.id % 5) - 2) * 0.045;
    return { mesh: g };
  }

  update(dt: number, speed: number, time: number, emitFireSmoke?: (x: number, y: number, z: number) => void): void {
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const entry = this.entries[i];
      if (!entry.data.active) {
        this.removeEntry(i);
        continue;
      }

      entry.data.z += speed * dt;
      entry.mesh.position.z = entry.data.z;

      if (entry.data.type === 'supply' && entry.flareRing) {
        entry.mesh.children[0].rotation.y = time * 1.4;
        const pulse = 1 + Math.sin(time * 5) * 0.18;
        entry.flareRing.scale.setScalar(pulse);
      } else if (entry.data.type === 'barricade' && entry.beaconBulb) {
        const on = Math.sin(time * 7 + entry.data.id) > 0;
        (entry.beaconBulb.material as THREE.MeshBasicMaterial).color.setHex(on ? 0xffbb22 : 0x3b2204);
      } else if (entry.data.type === 'police' && entry.beaconBulb) {
        const on = Math.sin(time * 12 + entry.data.id) > 0;
        (entry.beaconBulb.material as THREE.MeshBasicMaterial).color.setHex(on ? 0xff2233 : 0x22080a);
      } else if (entry.data.type === 'burning_car') {
        if (entry.beaconLight) {
          entry.beaconLight.intensity = 10 + Math.sin(time * 19 + entry.data.id) * 4;
        }
        if (entry.beaconBulb) {
          entry.beaconBulb.scale.y = 0.85 + Math.sin(time * 16 + entry.data.id) * 0.25;
        }
        if (emitFireSmoke && Math.random() < dt * 8 && entry.data.z > -95 && entry.data.z < 12) {
          emitFireSmoke(entry.data.x, 1.8, entry.data.z - 0.5);
        }
      }

      if (entry.data.z > DESPAWN_Z) {
        this.removeEntry(i);
      }
    }
  }

  private removeEntry(idx: number): void {
    const e = this.entries[idx];
    this.scene.remove(e.mesh);
    e.mesh.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry !== this.sharedSedanGeo) {
        obj.geometry.dispose();
      }
    });
    this.entries.splice(idx, 1);
  }

  clear(): void {
    for (let i = this.entries.length - 1; i >= 0; i--) {
      this.removeEntry(i);
    }
  }

  getTypeLabel(type: ObstacleType): string {
    return type;
  }

  dispose(): void {
    this.clear();
    this.sharedSedanGeo.dispose();
    this.concreteMat.dispose();
    this.rustMat.dispose();
    this.darkGlassMat.dispose();
    this.tireMat.dispose();
  }
}
