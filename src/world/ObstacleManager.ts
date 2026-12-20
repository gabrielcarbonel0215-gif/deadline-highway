import * as THREE from 'three';
import { DESPAWN_Z, SPAWN_Z } from '../core/Constants';
import type { ObstacleData, ObstacleType } from '../core/Types';
import {
  buildCarWheel,
  buildJerseyBarrierGeo,
  buildLoftedCarBody,
  buildRibbedBarrelGeo,
  type CarStation,
} from '../graphics/MeshSculptor';
import type { ProceduralTextureLibrary } from '../graphics/ProceduralTextures';
import type { ObstacleBlueprint } from '../systems/AIDirector';

interface ObstacleEntry {
  data: ObstacleData;
  mesh: THREE.Group;
  beaconGlow?: THREE.Mesh;
  beaconBulb?: THREE.Mesh;
}

const SEDAN_COLORS = ['#606970', '#735042', '#445562', '#6e695c', '#4c4e54'];

const SEDAN_STATIONS: CarStation[] = [
  { z: -2.2,  halfWidthBottom: 0.78, halfWidthShoulder: 0.86, halfWidthTop: 0.78, yBottom: 0.34, yShoulder: 0.68, yTopEdge: 0.74, crown: 0.03 },
  { z: -1.96, halfWidthBottom: 0.9,  halfWidthShoulder: 0.98, halfWidthTop: 0.88, yBottom: 0.32, yShoulder: 0.86, yTopEdge: 0.92, crown: 0.04 },
  { z: -1.0,  halfWidthBottom: 0.92, halfWidthShoulder: 1.0,  halfWidthTop: 0.88, yBottom: 0.32, yShoulder: 0.96, yTopEdge: 1.02, crown: 0.04 },
  { z: -0.45, halfWidthBottom: 0.92, halfWidthShoulder: 1.0,  halfWidthTop: 0.72, yBottom: 0.32, yShoulder: 0.98, yTopEdge: 1.44, crown: 0.055 },
  { z: 0.72,  halfWidthBottom: 0.92, halfWidthShoulder: 1.0,  halfWidthTop: 0.72, yBottom: 0.32, yShoulder: 0.98, yTopEdge: 1.42, crown: 0.055 },
  { z: 1.38,  halfWidthBottom: 0.92, halfWidthShoulder: 1.0,  halfWidthTop: 0.86, yBottom: 0.32, yShoulder: 0.98, yTopEdge: 1.04, crown: 0.035 },
  { z: 2.1,   halfWidthBottom: 0.86, halfWidthShoulder: 0.94, halfWidthTop: 0.84, yBottom: 0.36, yShoulder: 0.9,  yTopEdge: 0.96, crown: 0.03 },
  { z: 2.24,  halfWidthBottom: 0.78, halfWidthShoulder: 0.85, halfWidthTop: 0.78, yBottom: 0.4,  yShoulder: 0.82, yTopEdge: 0.88, crown: 0.02 },
];

function buildVaultedBusGeo(width: number, length: number): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0.48);
  shape.lineTo(hw, 0.48);
  shape.lineTo(hw, 2.38);
  shape.quadraticCurveTo(hw, 2.92, hw * 0.55, 2.95);
  shape.lineTo(-hw * 0.55, 2.95);
  shape.quadraticCurveTo(-hw, 2.92, -hw, 2.38);
  shape.closePath();

  const innerL = length - 0.32;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerL,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.05,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.translate(0, 0, -innerL * 0.5);
  geo.computeVertexNormals();
  return geo;
}

export class ObstacleManager {
  private entries: ObstacleEntry[] = [];
  private nextId = 1;
  private concreteMat: THREE.MeshStandardMaterial;
  private rustMat: THREE.MeshStandardMaterial;
  private carBodyTex: ProceduralTextureLibrary['carBody'];
  private darkGlassMat: THREE.MeshPhysicalMaterial;
  private sharedSedanGeo: THREE.BufferGeometry;
  private sharedBusGeo: THREE.ExtrudeGeometry;
  private sharedJerseyGeo: THREE.ExtrudeGeometry;
  private sharedBarrelGeo: THREE.LatheGeometry;
  private sharedTrimMat: THREE.MeshStandardMaterial;
  private sharedShadowMat: THREE.MeshBasicMaterial;
  private sharedCarShadowGeo: THREE.PlaneGeometry;
  private sharedBusShadowGeo: THREE.PlaneGeometry;
  private sharedBarricadeShadowGeo: THREE.PlaneGeometry;
  private sharedGlowGeo: THREE.PlaneGeometry;
  private repairCrossTex: THREE.CanvasTexture;
  private softGlowTex: THREE.CanvasTexture;

  constructor(private scene: THREE.Scene, textures: ProceduralTextureLibrary) {
    this.carBodyTex = textures.carBody;
    this.repairCrossTex = textures.repairCross;
    this.softGlowTex = textures.softGlow;
    this.concreteMat = new THREE.MeshStandardMaterial({
      map: textures.concrete.map,
      normalMap: textures.concrete.normalMap,
      roughnessMap: textures.concrete.roughnessMap,
      roughness: 0.94,
      metalness: 0.03,
    });
    this.rustMat = new THREE.MeshStandardMaterial({
      color: 0x5c5850,
      normalMap: textures.rustedMetal.normalMap,
      roughnessMap: textures.rustedMetal.roughnessMap,
      roughness: 0.84,
      metalness: 0.48,
    });
    this.darkGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1118,
      roughness: 0.1,
      metalness: 0.25,
      clearcoat: 0.9,
    });
    this.sharedTrimMat = new THREE.MeshStandardMaterial({
      color: 0x1f2329,
      roughness: 0.62,
      metalness: 0.65,
    });
    this.sharedShadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.sharedCarShadowGeo = new THREE.PlaneGeometry(3.2, 5.8);
    this.sharedCarShadowGeo.rotateX(-Math.PI / 2);
    this.sharedBusShadowGeo = new THREE.PlaneGeometry(3.9, 11.4);
    this.sharedBusShadowGeo.rotateX(-Math.PI / 2);
    this.sharedBarricadeShadowGeo = new THREE.PlaneGeometry(3.5, 2.0);
    this.sharedBarricadeShadowGeo.rotateX(-Math.PI / 2);
    this.sharedGlowGeo = new THREE.PlaneGeometry(5.6, 5.6);
    this.sharedGlowGeo.rotateX(-Math.PI / 2);
    this.sharedSedanGeo = buildLoftedCarBody(SEDAN_STATIONS);
    this.sharedBusGeo = buildVaultedBusGeo(2.5, 9.8);
    this.sharedJerseyGeo = buildJerseyBarrierGeo(2.7, 1.12, 0.72);
    this.sharedBarrelGeo = buildRibbedBarrelGeo(0.38, 1.1);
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
        isRepair: bp.isRepair,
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
    beaconGlow?: THREE.Mesh;
    beaconBulb?: THREE.Mesh;
  } {
    const g = new THREE.Group();

    if (data.type === 'barricade') {
      const sh = new THREE.Mesh(this.sharedBarricadeShadowGeo, this.sharedShadowMat);
      sh.position.y = 0.02;
      g.add(sh);

      const block = new THREE.Mesh(this.sharedJerseyGeo, this.concreteMat);
      block.castShadow = true;
      block.receiveShadow = true;
      g.add(block);

      // Subtle weathered amber construction blinker (small housing + lens)
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 8), this.sharedTrimMat);
      post.position.set(0, 1.2, 0);
      g.add(post);
      const beaconBulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xcc8822 })
      );
      beaconBulb.position.set(0, 1.32, 0);
      g.add(beaconBulb);
      return { mesh: g, beaconBulb };
    }

    if (data.type === 'barrel') {
      const drum = new THREE.Mesh(
        this.sharedBarrelGeo,
        new THREE.MeshStandardMaterial({
          color: 0x9c2824,
          map: this.carBodyTex.map,
          roughness: 0.56,
          metalness: 0.45,
        })
      );
      drum.castShadow = true;
      drum.receiveShadow = true;
      g.add(drum);

      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.405, 0.405, 0.16, 20, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xd4a428, roughness: 0.65, side: THREE.DoubleSide })
      );
      band.position.y = 0.5;
      g.add(band);
      return { mesh: g };
    }

    if (data.type === 'repair_kit') {
      const sh = new THREE.Mesh(this.sharedBarricadeShadowGeo, this.sharedShadowMat);
      sh.scale.set(0.6, 1, 0.9);
      sh.position.y = 0.02;
      g.add(sh);

      const emblemMat = new THREE.MeshStandardMaterial({
        map: this.repairCrossTex,
        roughness: 0.42,
        metalness: 0.25,
      });
      const sideMat = new THREE.MeshStandardMaterial({
        color: 0xedeae2,
        map: this.carBodyTex.map,
        roughness: 0.48,
        metalness: 0.22,
      });
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(data.width, data.height * 0.78, data.length),
        [sideMat, sideMat, emblemMat, sideMat, emblemMat, emblemMat]
      );
      crate.position.y = data.height * 0.39 + 0.04;
      crate.castShadow = true;
      crate.receiveShadow = true;
      g.add(crate);

      // Steel latch frame around the kit
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(data.width + 0.06, 0.09, data.length + 0.06),
        this.sharedTrimMat
      );
      trim.position.y = data.height * 0.16;
      g.add(trim);

      // Pulsing green repair beacon & local ground glow
      const beaconBulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0x22c55e })
      );
      beaconBulb.position.set(0, data.height + 0.28, 0);
      g.add(beaconBulb);

      const beaconGlow = new THREE.Mesh(
        this.sharedGlowGeo,
        new THREE.MeshBasicMaterial({
          map: this.softGlowTex,
          color: 0x22c55e,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      beaconGlow.scale.set(0.65, 1, 0.65);
      beaconGlow.position.y = 0.032;
      g.add(beaconGlow);
      return { mesh: g, beaconGlow, beaconBulb };
    }

    if (data.type === 'supply') {
      // Military airdrop steel supply crate + folded olive parachute pack + subtle strobe
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(data.width, data.height * 0.78, data.length),
        new THREE.MeshStandardMaterial({
          color: 0x2f5443,
          map: this.carBodyTex.map,
          roughness: 0.62,
          metalness: 0.35,
        })
      );
      crate.position.y = data.height * 0.39;
      crate.castShadow = true;
      crate.receiveShadow = true;
      g.add(crate);

      // Straps & corner reinforcements
      const strapMat = new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.85 });
      for (const sx of [-0.42, 0.42]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08, data.height * 0.82, data.length + 0.04), strapMat);
        strap.position.set(sx, data.height * 0.41, 0);
        g.add(strap);
      }
      // Folded canvas parachute mound on top
      const chute = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 12, 8),
        new THREE.MeshStandardMaterial({ color: 0xb7a98a, roughness: 0.96 })
      );
      chute.scale.set(1.1, 0.4, 0.95);
      chute.position.set(0.05, data.height * 0.82, 0);
      g.add(chute);

      // Subtle discrete green locator flare (no PointLight!)
      const beaconBulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0x34d399 })
      );
      beaconBulb.position.set(0, data.height + 0.2, 0);
      g.add(beaconBulb);

      const beaconGlow = new THREE.Mesh(
        this.sharedGlowGeo,
        new THREE.MeshBasicMaterial({
          map: this.softGlowTex,
          color: 0x34d399,
          transparent: true,
          opacity: 0.36,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      beaconGlow.scale.set(0.6, 1, 0.6);
      beaconGlow.position.y = 0.03;
      g.add(beaconGlow);
      return { mesh: g, beaconGlow, beaconBulb };
    }

    if (data.type === 'bus') {
      const sh = new THREE.Mesh(this.sharedBusShadowGeo, this.sharedShadowMat);
      sh.position.y = 0.02;
      g.add(sh);

      const body = new THREE.Mesh(this.sharedBusGeo, this.rustMat);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      // Yellow transit stripe along sides
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(data.width + 0.08, 0.22, 9.2),
        new THREE.MeshStandardMaterial({ color: 0x9b7a2c, roughness: 0.86 })
      );
      stripe.position.y = 1.38;
      g.add(stripe);

      // Individual recessed side window panes with mullions
      for (const sx of [-1, 1]) {
        for (let wz = -3.4; wz <= 3.4; wz += 1.35) {
          const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.66), this.darkGlassMat);
          pane.position.set(sx * (data.width * 0.5 + 0.055), 2.04, wz);
          pane.rotation.y = sx * Math.PI * 0.5;
          g.add(pane);
        }
      }

      // Split front windshield & rear window
      const frontWin = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 0.92), this.darkGlassMat);
      frontWin.position.set(0, 2.0, -4.96);
      frontWin.rotation.y = Math.PI;
      g.add(frontWin);

      // Realistic steel wheels (no brake calipers needed on parked bus)
      for (const sx of [-1, 1]) {
        for (const wz of [-3.1, 2.75]) {
          const wh = buildCarWheel(0.52, 0.34, 0x5c6169, false);
          wh.position.set(sx * (data.width * 0.48), 0.52, wz);
          g.add(wh);
        }
      }

      // Subtle rusty bumpers
      for (const bz of [-4.98, 4.98]) {
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(data.width + 0.04, 0.26, 0.16), this.sharedTrimMat);
        bumper.position.set(0, 0.56, bz);
        g.add(bumper);
      }
      return { mesh: g };
    }

    // Lofted realistic Sedan / Police / Burning Car
    const carShadow = new THREE.Mesh(this.sharedCarShadowGeo, this.sharedShadowMat);
    carShadow.position.y = 0.02;
    g.add(carShadow);

    const bodyColor =
      data.type === 'burning_car' ? '#2c2320' : data.type === 'police' ? '#1f252c' : data.color;
    const carMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(bodyColor),
      map: this.carBodyTex.map,
      normalMap: this.carBodyTex.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: this.carBodyTex.roughnessMap,
      roughness: data.type === 'burning_car' ? 0.92 : 0.52,
      metalness: data.type === 'burning_car' ? 0.2 : 0.52,
      clearcoat: data.type === 'burning_car' ? 0.0 : 0.45,
    });

    const hull = new THREE.Mesh(this.sharedSedanGeo, carMat);
    hull.castShadow = true;
    hull.receiveShadow = true;
    g.add(hull);

    // Flush dark windshield, rear glass, and side glass strips matching tumblehome
    const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.72), this.darkGlassMat);
    ws.position.set(0, 1.24, -0.74);
    ws.rotation.x = -0.82;
    g.add(ws);

    const rw = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.72), this.darkGlassMat);
    rw.position.set(0, 1.22, 1.05);
    rw.rotation.x = 0.88;
    g.add(rw);

    for (const sx of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.34), this.darkGlassMat);
      sw.position.set(sx * 0.87, 1.18, 0.14);
      sw.rotation.order = 'YXZ';
      sw.rotation.y = sx * Math.PI * 0.5;
      sw.rotation.x = sx * 0.36;
      g.add(sw);
    }

    // Dim weathered rear taillights
    const tlMat = new THREE.MeshStandardMaterial({
      color: data.type === 'burning_car' ? 0x3b1b12 : 0x7a1c1c,
      roughness: 0.4,
    });
    for (const sx of [-0.66, 0.66]) {
      const tl = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.1), tlMat);
      tl.position.set(sx, 0.74, 2.27);
      g.add(tl);
    }

    for (const sx of [-1, 1]) {
      for (const wz of [-1.4, 1.38]) {
        const w = buildCarWheel(0.36, 0.27, 0x626870, false);
        w.position.set(sx * 0.96, 0.36, wz);
        g.add(w);
      }
    }

    if (data.type === 'police') {
      const roofCap = new THREE.Mesh(
        new THREE.PlaneGeometry(1.42, 1.16),
        new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.48 })
      );
      roofCap.rotation.x = -Math.PI / 2;
      roofCap.position.set(0, 1.495, 0.14);
      g.add(roofCap);

      // Low-profile aerodynamic lightbar
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.05, 0.24), this.sharedTrimMat);
      barBase.position.set(0, 1.52, 0.14);
      g.add(barBase);
      const redBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.08, 0.18),
        new THREE.MeshBasicMaterial({ color: 0xcc2233 })
      );
      redBar.position.set(-0.3, 1.57, 0.14);
      g.add(redBar);
      const blueBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.08, 0.18),
        new THREE.MeshBasicMaterial({ color: 0x2f6ed9 })
      );
      blueBar.position.set(0.3, 1.57, 0.14);
      g.add(blueBar);
      return { mesh: g, beaconBulb: redBar };
    }

    if (data.type === 'burning_car') {
      const fireMesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.68, 1.5, 10),
        new THREE.MeshBasicMaterial({
          color: 0xff6a1a,
          transparent: true,
          opacity: 0.8,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      fireMesh.position.set(0, 1.55, -0.8);
      g.add(fireMesh);

      const beaconGlow = new THREE.Mesh(
        this.sharedGlowGeo,
        new THREE.MeshBasicMaterial({
          map: this.softGlowTex,
          color: 0xff6a1a,
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      beaconGlow.scale.set(1.25, 1, 1.25);
      beaconGlow.position.set(0, 0.036, -0.6);
      g.add(beaconGlow);
      return { mesh: g, beaconGlow, beaconBulb: fireMesh };
    }

    // Natural abandoned yaw & subtle flat-tire lean
    g.rotation.y = ((data.id % 5) - 2) * 0.045;
    g.rotation.z = ((data.id % 3) - 1) * 0.018;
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

      if (entry.data.type === 'supply' && entry.beaconBulb) {
        const pulse = Math.sin(time * 5) > 0.35;
        (entry.beaconBulb.material as THREE.MeshBasicMaterial).color.setHex(pulse ? 0x34d399 : 0x164e3f);
        if (entry.beaconGlow) {
          (entry.beaconGlow.material as THREE.MeshBasicMaterial).opacity = pulse ? 0.48 : 0.16;
        }
      } else if (entry.data.type === 'repair_kit' && entry.beaconBulb) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 6.5);
        (entry.beaconBulb.material as THREE.MeshBasicMaterial).color.setHex(pulse > 0.4 ? 0x4ade80 : 0x15803d);
        if (entry.beaconGlow) {
          (entry.beaconGlow.material as THREE.MeshBasicMaterial).opacity = 0.24 + pulse * 0.34;
          const sc = 0.58 + pulse * 0.18;
          entry.beaconGlow.scale.set(sc, 1, sc);
        }
        entry.mesh.position.y = Math.sin(time * 3.2 + entry.data.id) * 0.05;
      } else if (entry.data.type === 'barricade' && entry.beaconBulb) {
        const on = Math.sin(time * 5.5 + entry.data.id) > 0.1;
        (entry.beaconBulb.material as THREE.MeshBasicMaterial).color.setHex(on ? 0xe59a28 : 0x382408);
      } else if (entry.data.type === 'police' && entry.beaconBulb) {
        const on = Math.sin(time * 10 + entry.data.id) > 0;
        (entry.beaconBulb.material as THREE.MeshBasicMaterial).color.setHex(on ? 0xdc2626 : 0x2a0a0d);
      } else if (entry.data.type === 'burning_car') {
        const flick = 0.85 + Math.sin(time * 18 + entry.data.id) * 0.18;
        if (entry.beaconGlow) {
          (entry.beaconGlow.material as THREE.MeshBasicMaterial).opacity = 0.36 * flick;
          entry.beaconGlow.scale.set(1.18 * flick, 1, 1.18 * flick);
        }
        if (entry.beaconBulb) {
          entry.beaconBulb.scale.y = 0.82 + Math.sin(time * 16 + entry.data.id) * 0.22;
        }
        if (emitFireSmoke && Math.random() < dt * 6 && entry.data.z > -95 && entry.data.z < 12) {
          emitFireSmoke(entry.data.x, 1.7, entry.data.z - 0.8);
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
      if (
        obj instanceof THREE.Mesh &&
        obj.geometry !== this.sharedSedanGeo &&
        obj.geometry !== this.sharedBusGeo &&
        obj.geometry !== this.sharedJerseyGeo &&
        obj.geometry !== this.sharedBarrelGeo &&
        obj.geometry !== this.sharedCarShadowGeo &&
        obj.geometry !== this.sharedBusShadowGeo &&
        obj.geometry !== this.sharedBarricadeShadowGeo &&
        obj.geometry !== this.sharedGlowGeo
      ) {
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
    this.sharedBusGeo.dispose();
    this.sharedJerseyGeo.dispose();
    this.sharedBarrelGeo.dispose();
    this.sharedCarShadowGeo.dispose();
    this.sharedBusShadowGeo.dispose();
    this.sharedBarricadeShadowGeo.dispose();
    this.sharedGlowGeo.dispose();
    this.sharedShadowMat.dispose();
    this.concreteMat.dispose();
    this.rustMat.dispose();
    this.darkGlassMat.dispose();
    this.sharedTrimMat.dispose();
  }
}
