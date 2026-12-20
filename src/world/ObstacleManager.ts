import * as THREE from 'three';
import { DESPAWN_Z, SPAWN_Z } from '../core/Constants';
import type { ObstacleData, ObstacleType } from '../core/Types';
import {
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
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.translate(0, 0, -innerL * 0.5);
  geo.computeVertexNormals();
  return geo;
}

export class ObstacleManager {
  private entries: ObstacleEntry[] = [];
  private nextId = 1;
  private sharedGeos: THREE.BufferGeometry[] = [];
  private sharedMats: THREE.Material[] = [];

  private concreteMat: THREE.MeshStandardMaterial;
  private rustMat: THREE.MeshStandardMaterial;
  private darkGlassMat: THREE.MeshStandardMaterial;
  private sharedTrimMat: THREE.MeshStandardMaterial;
  private sharedShadowMat: THREE.MeshBasicMaterial;
  private sharedTireMat: THREE.MeshStandardMaterial;
  private sharedRimMat: THREE.MeshStandardMaterial;
  private sharedBarrelMat: THREE.MeshStandardMaterial;
  private sharedBarrelBandMat: THREE.MeshStandardMaterial;
  private sharedRepairEmblemMat: THREE.MeshStandardMaterial;
  private sharedRepairSideMat: THREE.MeshStandardMaterial;
  private sharedSupplyCrateMat: THREE.MeshStandardMaterial;
  private sharedSupplyStrapMat: THREE.MeshStandardMaterial;
  private sharedSupplyChuteMat: THREE.MeshStandardMaterial;
  private sharedBusStripeMat: THREE.MeshStandardMaterial;
  private sharedSedanMats = new Map<string, THREE.MeshStandardMaterial>();
  private sharedTlMat: THREE.MeshStandardMaterial;
  private sharedBurningTlMat: THREE.MeshStandardMaterial;
  private sharedPoliceCapMat: THREE.MeshStandardMaterial;
  private sharedPoliceBlueMat: THREE.MeshBasicMaterial;
  private sharedFireMat: THREE.MeshBasicMaterial;

  private sharedSedanGeo: THREE.BufferGeometry;
  private sharedBusGeo: THREE.ExtrudeGeometry;
  private sharedJerseyGeo: THREE.ExtrudeGeometry;
  private sharedBarrelGeo: THREE.LatheGeometry;
  private sharedBarrelBandGeo: THREE.CylinderGeometry;
  private sharedCarShadowGeo: THREE.PlaneGeometry;
  private sharedBusShadowGeo: THREE.PlaneGeometry;
  private sharedBarricadeShadowGeo: THREE.PlaneGeometry;
  private sharedGlowGeo: THREE.PlaneGeometry;
  private sharedSedanTireGeo: THREE.CylinderGeometry;
  private sharedSedanRimGeo: THREE.CylinderGeometry;
  private sharedBusTireGeo: THREE.CylinderGeometry;
  private sharedBusRimGeo: THREE.CylinderGeometry;
  private sharedPostGeo: THREE.CylinderGeometry;
  private sharedSmallSphereGeo: THREE.SphereGeometry;
  private sharedRepairCrateGeo: THREE.BoxGeometry;
  private sharedRepairTrimGeo: THREE.BoxGeometry;
  private sharedSupplyCrateGeo: THREE.BoxGeometry;
  private sharedSupplyStrapGeo: THREE.BoxGeometry;
  private sharedChuteGeo: THREE.SphereGeometry;
  private sharedBusStripeGeo: THREE.BoxGeometry;
  private sharedBusPaneGeo: THREE.PlaneGeometry;
  private sharedBusFrontWinGeo: THREE.PlaneGeometry;
  private sharedBusBumperGeo: THREE.BoxGeometry;
  private sharedWsGeo: THREE.PlaneGeometry;
  private sharedRwGeo: THREE.PlaneGeometry;
  private sharedSwGeo: THREE.PlaneGeometry;
  private sharedTlGeo: THREE.PlaneGeometry;
  private sharedPoliceCapGeo: THREE.PlaneGeometry;
  private sharedPoliceBaseGeo: THREE.BoxGeometry;
  private sharedPoliceBarGeo: THREE.BoxGeometry;
  private sharedFireGeo: THREE.ConeGeometry;

  private softGlowTex: THREE.CanvasTexture;

  constructor(private scene: THREE.Scene, textures: ProceduralTextureLibrary) {
    this.softGlowTex = textures.softGlow;

    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.sharedGeos.push(g);
      return g;
    };
    const regMat = <T extends THREE.Material>(m: T): T => {
      this.sharedMats.push(m);
      return m;
    };

    // Shared fast MeshStandardMaterials (no per-car MeshPhysicalMaterial shader compile spikes!)
    this.concreteMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.concrete.map,
        normalMap: textures.concrete.normalMap,
        roughnessMap: textures.concrete.roughnessMap,
        roughness: 0.94,
        metalness: 0.03,
      })
    );
    this.rustMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c5850,
        normalMap: textures.rustedMetal.normalMap,
        roughnessMap: textures.rustedMetal.roughnessMap,
        roughness: 0.84,
        metalness: 0.48,
      })
    );
    this.darkGlassMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x0b1118,
        roughness: 0.14,
        metalness: 0.65,
      })
    );
    this.sharedTrimMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x1f2329,
        roughness: 0.62,
        metalness: 0.65,
      })
    );
    this.sharedShadowMat = regMat(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    this.sharedTireMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x17181b,
        roughness: 0.92,
        metalness: 0.06,
      })
    );
    this.sharedRimMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x626870,
        roughness: 0.34,
        metalness: 0.82,
      })
    );
    this.sharedBarrelMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x9c2824,
        map: textures.carBody.map,
        roughness: 0.56,
        metalness: 0.45,
      })
    );
    this.sharedBarrelBandMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0xd4a428, roughness: 0.65, side: THREE.DoubleSide })
    );
    this.sharedRepairEmblemMat = regMat(
      new THREE.MeshStandardMaterial({ map: textures.repairCross, roughness: 0.42, metalness: 0.25 })
    );
    this.sharedRepairSideMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xedeae2,
        map: textures.carBody.map,
        roughness: 0.48,
        metalness: 0.22,
      })
    );
    this.sharedSupplyCrateMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x2f5443,
        map: textures.carBody.map,
        roughness: 0.62,
        metalness: 0.35,
      })
    );
    this.sharedSupplyStrapMat = regMat(new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.85 }));
    this.sharedSupplyChuteMat = regMat(new THREE.MeshStandardMaterial({ color: 0xb7a98a, roughness: 0.96 }));
    this.sharedBusStripeMat = regMat(new THREE.MeshStandardMaterial({ color: 0x9b7a2c, roughness: 0.86 }));
    this.sharedTlMat = regMat(new THREE.MeshStandardMaterial({ color: 0x7a1c1c, roughness: 0.4 }));
    this.sharedBurningTlMat = regMat(new THREE.MeshStandardMaterial({ color: 0x3b1b12, roughness: 0.6 }));
    this.sharedPoliceCapMat = regMat(new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.48 }));
    this.sharedPoliceBlueMat = regMat(new THREE.MeshBasicMaterial({ color: 0x2f6ed9 }));
    this.sharedFireMat = regMat(
      new THREE.MeshBasicMaterial({
        color: 0xff6a1a,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    // Pre-cache all sedan/police/burning paint materials
    for (const hex of SEDAN_COLORS) {
      this.sharedSedanMats.set(
        hex,
        regMat(
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(hex),
            map: textures.carBody.map,
            normalMap: textures.carBody.normalMap,
            normalScale: new THREE.Vector2(0.35, 0.35),
            roughnessMap: textures.carBody.roughnessMap,
            roughness: 0.5,
            metalness: 0.54,
          })
        )
      );
    }
    this.sharedSedanMats.set(
      'police',
      regMat(
        new THREE.MeshStandardMaterial({
          color: 0x1f252c,
          map: textures.carBody.map,
          normalMap: textures.carBody.normalMap,
          normalScale: new THREE.Vector2(0.35, 0.35),
          roughnessMap: textures.carBody.roughnessMap,
          roughness: 0.48,
          metalness: 0.56,
        })
      )
    );
    this.sharedSedanMats.set(
      'burning_car',
      regMat(
        new THREE.MeshStandardMaterial({
          color: 0x2c2320,
          map: textures.carBody.map,
          normalMap: textures.carBody.normalMap,
          normalScale: new THREE.Vector2(0.35, 0.35),
          roughnessMap: textures.carBody.roughnessMap,
          roughness: 0.92,
          metalness: 0.2,
        })
      )
    );

    // Shared geometries (allocated ONCE at boot)
    this.sharedCarShadowGeo = regGeo(new THREE.PlaneGeometry(3.2, 5.8));
    this.sharedCarShadowGeo.rotateX(-Math.PI / 2);
    this.sharedBusShadowGeo = regGeo(new THREE.PlaneGeometry(3.9, 11.4));
    this.sharedBusShadowGeo.rotateX(-Math.PI / 2);
    this.sharedBarricadeShadowGeo = regGeo(new THREE.PlaneGeometry(3.5, 2.0));
    this.sharedBarricadeShadowGeo.rotateX(-Math.PI / 2);
    this.sharedGlowGeo = regGeo(new THREE.PlaneGeometry(5.6, 5.6));
    this.sharedGlowGeo.rotateX(-Math.PI / 2);

    this.sharedSedanGeo = regGeo(buildLoftedCarBody(SEDAN_STATIONS));
    this.sharedBusGeo = regGeo(buildVaultedBusGeo(2.5, 9.8));
    this.sharedJerseyGeo = regGeo(buildJerseyBarrierGeo(2.7, 1.12, 0.72));
    this.sharedBarrelGeo = regGeo(buildRibbedBarrelGeo(0.38, 1.1));
    this.sharedBarrelBandGeo = regGeo(new THREE.CylinderGeometry(0.405, 0.405, 0.16, 14, 1, true));

    // Lightweight 2-mesh shared wheels (replaces 15-mesh buildCarWheel on every parked car/bus!)
    this.sharedSedanTireGeo = regGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.27, 12));
    this.sharedSedanTireGeo.rotateZ(Math.PI / 2);
    this.sharedSedanRimGeo = regGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.29, 10));
    this.sharedSedanRimGeo.rotateZ(Math.PI / 2);
    this.sharedBusTireGeo = regGeo(new THREE.CylinderGeometry(0.52, 0.52, 0.34, 12));
    this.sharedBusTireGeo.rotateZ(Math.PI / 2);
    this.sharedBusRimGeo = regGeo(new THREE.CylinderGeometry(0.31, 0.31, 0.36, 10));
    this.sharedBusRimGeo.rotateZ(Math.PI / 2);

    this.sharedPostGeo = regGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 6));
    this.sharedSmallSphereGeo = regGeo(new THREE.SphereGeometry(0.09, 8, 6));
    this.sharedRepairCrateGeo = regGeo(new THREE.BoxGeometry(1.35, 0.95 * 0.78, 1.15));
    this.sharedRepairTrimGeo = regGeo(new THREE.BoxGeometry(1.41, 0.09, 1.21));
    this.sharedSupplyCrateGeo = regGeo(new THREE.BoxGeometry(1.45, 1.05 * 0.78, 1.45));
    this.sharedSupplyStrapGeo = regGeo(new THREE.BoxGeometry(0.08, 1.05 * 0.82, 1.49));
    this.sharedChuteGeo = regGeo(new THREE.SphereGeometry(0.55, 10, 7));
    this.sharedBusStripeGeo = regGeo(new THREE.BoxGeometry(2.63, 0.22, 9.2));
    this.sharedBusPaneGeo = regGeo(new THREE.PlaneGeometry(1.06, 0.66));
    this.sharedBusFrontWinGeo = regGeo(new THREE.PlaneGeometry(2.15, 0.92));
    this.sharedBusBumperGeo = regGeo(new THREE.BoxGeometry(2.59, 0.26, 0.16));
    this.sharedWsGeo = regGeo(new THREE.PlaneGeometry(1.48, 0.72));
    this.sharedRwGeo = regGeo(new THREE.PlaneGeometry(1.44, 0.72));
    this.sharedSwGeo = regGeo(new THREE.PlaneGeometry(1.32, 0.34));
    this.sharedTlGeo = regGeo(new THREE.PlaneGeometry(0.38, 0.1));
    this.sharedPoliceCapGeo = regGeo(new THREE.PlaneGeometry(1.42, 1.16));
    this.sharedPoliceBaseGeo = regGeo(new THREE.BoxGeometry(1.18, 0.05, 0.24));
    this.sharedPoliceBarGeo = regGeo(new THREE.BoxGeometry(0.46, 0.08, 0.18));
    this.sharedFireGeo = regGeo(new THREE.ConeGeometry(0.68, 1.5, 8));
  }

  getActiveData(): ObstacleData[] {
    return this.entries.map((e) => e.data);
  }

  private createFastWheel(isBus: boolean): THREE.Group {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(
      isBus ? this.sharedBusTireGeo : this.sharedSedanTireGeo,
      this.sharedTireMat
    );
    const rim = new THREE.Mesh(
      isBus ? this.sharedBusRimGeo : this.sharedSedanRimGeo,
      this.sharedRimMat
    );
    wg.add(tire, rim);
    return wg;
  }

  spawnRow(blueprints: ObstacleBlueprint[], zOverride?: number): void {
    for (const bp of blueprints) {
      const id = this.nextId++;
      const color = SEDAN_COLORS[id % SEDAN_COLORS.length];
      const data: ObstacleData = {
        id,
        type: bp.type,
        x: bp.x,
        z: (zOverride ?? SPAWN_Z) - Math.random() * 6,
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

  /**
   * Builds a tiny offscreen warmup group containing every obstacle shader variant
   * so renderer.compile() compiles all programs before gameplay starts.
   */
  createWarmupGroup(): THREE.Group {
    const grp = new THREE.Group();
    const samples: ObstacleType[] = ['barricade', 'barrel', 'repair_kit', 'supply', 'bus', 'sedan', 'police', 'burning_car'];
    for (let i = 0; i < samples.length; i++) {
      const t = samples[i];
      const dummy: ObstacleData = {
        id: -1 - i,
        type: t,
        x: 0,
        z: 0,
        width: 2.1,
        length: 4.5,
        height: 1.0,
        destructible: false,
        explosive: false,
        scrapable: false,
        isSupply: t === 'supply',
        isRepair: t === 'repair_kit',
        color: SEDAN_COLORS[0],
        active: true,
        scrapedIds: new Set(),
        nearMissed: false,
        hit: false,
      };
      grp.add(this.buildObstacleMesh(dummy).mesh);
    }
    return grp;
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

      const post = new THREE.Mesh(this.sharedPostGeo, this.sharedTrimMat);
      post.position.set(0, 1.2, 0);
      g.add(post);
      const beaconBulb = new THREE.Mesh(
        this.sharedSmallSphereGeo,
        new THREE.MeshBasicMaterial({ color: 0xcc8822 })
      );
      beaconBulb.scale.setScalar(0.84);
      beaconBulb.position.set(0, 1.32, 0);
      g.add(beaconBulb);
      return { mesh: g, beaconBulb };
    }

    if (data.type === 'barrel') {
      const drum = new THREE.Mesh(this.sharedBarrelGeo, this.sharedBarrelMat);
      drum.castShadow = true;
      drum.receiveShadow = true;
      g.add(drum);

      const band = new THREE.Mesh(this.sharedBarrelBandGeo, this.sharedBarrelBandMat);
      band.position.y = 0.5;
      g.add(band);
      return { mesh: g };
    }

    if (data.type === 'repair_kit') {
      const sh = new THREE.Mesh(this.sharedBarricadeShadowGeo, this.sharedShadowMat);
      sh.scale.set(0.6, 1, 0.9);
      sh.position.y = 0.02;
      g.add(sh);

      const crate = new THREE.Mesh(this.sharedRepairCrateGeo, [
        this.sharedRepairSideMat,
        this.sharedRepairSideMat,
        this.sharedRepairEmblemMat,
        this.sharedRepairSideMat,
        this.sharedRepairEmblemMat,
        this.sharedRepairEmblemMat,
      ]);
      crate.position.y = data.height * 0.39 + 0.04;
      crate.castShadow = true;
      crate.receiveShadow = true;
      g.add(crate);

      const trim = new THREE.Mesh(this.sharedRepairTrimGeo, this.sharedTrimMat);
      trim.position.y = data.height * 0.16;
      g.add(trim);

      const beaconBulb = new THREE.Mesh(
        this.sharedSmallSphereGeo,
        new THREE.MeshBasicMaterial({ color: 0x22c55e })
      );
      beaconBulb.scale.setScalar(1.22);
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
      const crate = new THREE.Mesh(this.sharedSupplyCrateGeo, this.sharedSupplyCrateMat);
      crate.position.y = data.height * 0.39;
      crate.castShadow = true;
      crate.receiveShadow = true;
      g.add(crate);

      for (const sx of [-0.42, 0.42]) {
        const strap = new THREE.Mesh(this.sharedSupplyStrapGeo, this.sharedSupplyStrapMat);
        strap.position.set(sx, data.height * 0.41, 0);
        g.add(strap);
      }
      const chute = new THREE.Mesh(this.sharedChuteGeo, this.sharedSupplyChuteMat);
      chute.scale.set(1.1, 0.4, 0.95);
      chute.position.set(0.05, data.height * 0.82, 0);
      g.add(chute);

      const beaconBulb = new THREE.Mesh(
        this.sharedSmallSphereGeo,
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

      const stripe = new THREE.Mesh(this.sharedBusStripeGeo, this.sharedBusStripeMat);
      stripe.position.y = 1.38;
      g.add(stripe);

      for (const sx of [-1, 1]) {
        for (let wz = -3.4; wz <= 3.4; wz += 1.35) {
          const pane = new THREE.Mesh(this.sharedBusPaneGeo, this.darkGlassMat);
          pane.position.set(sx * (data.width * 0.5 + 0.055), 2.04, wz);
          pane.rotation.y = sx * Math.PI * 0.5;
          g.add(pane);
        }
      }

      const frontWin = new THREE.Mesh(this.sharedBusFrontWinGeo, this.darkGlassMat);
      frontWin.position.set(0, 2.0, -4.96);
      frontWin.rotation.y = Math.PI;
      g.add(frontWin);

      // Rear window + twin red taillights so bus looks finished from chase camera
      const rearWin = new THREE.Mesh(this.sharedBusFrontWinGeo, this.darkGlassMat);
      rearWin.position.set(0, 2.05, 4.96);
      rearWin.scale.set(0.84, 0.72, 1);
      g.add(rearWin);
      const busTlMat = new THREE.MeshBasicMaterial({ color: 0xcc2233 });
      for (const tx of [-0.92, 0.92]) {
        const tl = new THREE.Mesh(this.sharedTlGeo, busTlMat);
        tl.position.set(tx, 0.98, 4.97);
        tl.scale.set(1.25, 1.3, 1);
        g.add(tl);
      }

      for (const sx of [-1, 1]) {
        for (const wz of [-3.1, 2.75]) {
          const wh = this.createFastWheel(true);
          wh.position.set(sx * (data.width * 0.48), 0.52, wz);
          g.add(wh);
        }
      }

      for (const bz of [-4.98, 4.98]) {
        const bumper = new THREE.Mesh(this.sharedBusBumperGeo, this.sharedTrimMat);
        bumper.position.set(0, 0.56, bz);
        g.add(bumper);
      }
      return { mesh: g };
    }

    // Lofted realistic Sedan / Police / Burning Car (properly grounded to hitbox & asphalt)
    const carShadow = new THREE.Mesh(this.sharedCarShadowGeo, this.sharedShadowMat);
    carShadow.position.y = 0.02;
    g.add(carShadow);

    const matKey = data.type === 'burning_car' ? 'burning_car' : data.type === 'police' ? 'police' : data.color;
    const carMat = this.sharedSedanMats.get(matKey) ?? this.sharedSedanMats.get(SEDAN_COLORS[0])!;

    const hull = new THREE.Mesh(this.sharedSedanGeo, carMat);
    hull.castShadow = true;
    hull.receiveShadow = true;
    g.add(hull);

    const ws = new THREE.Mesh(this.sharedWsGeo, this.darkGlassMat);
    ws.position.set(0, 1.24, -0.74);
    ws.rotation.x = -0.82;
    g.add(ws);

    const rw = new THREE.Mesh(this.sharedRwGeo, this.darkGlassMat);
    rw.position.set(0, 1.22, 1.05);
    rw.rotation.x = 0.88;
    g.add(rw);

    for (const sx of [-1, 1]) {
      const sw = new THREE.Mesh(this.sharedSwGeo, this.darkGlassMat);
      sw.position.set(sx * 0.87, 1.18, 0.14);
      sw.rotation.order = 'YXZ';
      sw.rotation.y = sx * Math.PI * 0.5;
      sw.rotation.x = sx * 0.36;
      g.add(sw);
    }

    const tlMat = data.type === 'burning_car' ? this.sharedBurningTlMat : this.sharedTlMat;
    for (const sx of [-0.66, 0.66]) {
      const tl = new THREE.Mesh(this.sharedTlGeo, tlMat);
      tl.position.set(sx, 0.74, 2.27);
      g.add(tl);
    }

    for (const sx of [-1, 1]) {
      for (const wz of [-1.4, 1.38]) {
        const w = this.createFastWheel(false);
        w.position.set(sx * 0.96, 0.36, wz);
        g.add(w);
      }
    }

    if (data.type === 'police') {
      const roofCap = new THREE.Mesh(this.sharedPoliceCapGeo, this.sharedPoliceCapMat);
      roofCap.rotation.x = -Math.PI / 2;
      roofCap.position.set(0, 1.495, 0.14);
      g.add(roofCap);

      const barBase = new THREE.Mesh(this.sharedPoliceBaseGeo, this.sharedTrimMat);
      barBase.position.set(0, 1.52, 0.14);
      g.add(barBase);
      const redBar = new THREE.Mesh(
        this.sharedPoliceBarGeo,
        new THREE.MeshBasicMaterial({ color: 0xcc2233 })
      );
      redBar.position.set(-0.3, 1.57, 0.14);
      g.add(redBar);
      const blueBar = new THREE.Mesh(this.sharedPoliceBarGeo, this.sharedPoliceBlueMat);
      blueBar.position.set(0.3, 1.57, 0.14);
      g.add(blueBar);
      return { mesh: g, beaconBulb: redBar };
    }

    if (data.type === 'burning_car') {
      const fireMesh = new THREE.Mesh(this.sharedFireGeo, this.sharedFireMat);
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

      const d = entry.data;
      if (d.knocked) {
        const vx = d.vx ?? 0;
        let vy = (d.vy ?? 0) - 19 * dt;
        const vz = d.vz ?? 0;
        d.x += vx * dt;
        d.y = (d.y ?? 0) + vy * dt;
        d.z += (speed + vz) * dt;
        if (d.y <= 0) {
          d.y = 0;
          if (Math.abs(vy) > 1.2) {
            vy = -vy * 0.34;
          } else {
            vy = 0;
          }
          d.vx = vx * 0.96;
          d.spinVel = (d.spinVel ?? 0) * 0.95;
          d.tumbleVel = (d.tumbleVel ?? 0) * 0.85;
        }
        d.vy = vy;
        d.rotY = (d.rotY ?? 0) + (d.spinVel ?? 0) * dt;
        d.rotX = (d.rotX ?? 0) + (d.tumbleVel ?? 0) * dt;
        entry.mesh.position.set(d.x, d.y, d.z);
        entry.mesh.rotation.set(d.rotX, d.rotY, d.rotZ ?? 0);
        if (emitFireSmoke && Math.random() < dt * 10 && d.z > -95 && d.z < 18) {
          emitFireSmoke(d.x, d.y + 0.75, d.z);
        }
        if (Math.abs(d.x) > 22 || d.z > DESPAWN_Z) {
          this.removeEntry(i);
        }
        continue;
      }

      d.z += speed * dt;
      entry.mesh.position.z = d.z;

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
    // Only dispose per-instance animated beacon materials; all geometries & base mats are shared
    if (e.beaconBulb && e.beaconBulb.material !== this.sharedFireMat) {
      (e.beaconBulb.material as THREE.Material).dispose();
    }
    if (e.beaconGlow) (e.beaconGlow.material as THREE.Material).dispose();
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
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
