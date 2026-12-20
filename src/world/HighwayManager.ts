import * as THREE from 'three';
import { ROAD_HALF_WIDTH, ROAD_WIDTH, SEGMENT_COUNT, SEGMENT_LENGTH } from '../core/Constants';
import { buildJerseyBarrierGeo } from '../graphics/MeshSculptor';
import type { ProceduralTextureLibrary } from '../graphics/ProceduralTextures';

interface RoadSegment {
  group: THREE.Group;
  lampBulbs: THREE.Mesh[];
  lampLights: THREE.Mesh[];
  signPanel: THREE.Mesh | null;
}

/**
 * Seamless periodic terrain height function so adjacent highway segments
 * stitch cleanly along Z without any cracks or step seams.
 */
function sampleTerrainHeight(absDistFromRoad: number, globalZ: number, side: number): number {
  const flatShoulder = 5.5;
  if (absDistFromRoad <= flatShoulder) return -0.05;

  const t = Math.min(1, (absDistFromRoad - flatShoulder) / 48);
  const rise = Math.pow(t, 1.48) * 18.0;

  // Periodic harmonics along total highway loop length for seamless tiling
  const L = SEGMENT_COUNT * SEGMENT_LENGTH;
  const k1 = (Math.PI * 2) / L;
  const phase = side > 0 ? 1.8 : 0.0;
  const n1 = Math.sin(globalZ * k1 * 4 + phase) * Math.cos(absDistFromRoad * 0.065);
  const n2 = Math.sin(globalZ * k1 * 9 + absDistFromRoad * 0.09 + phase * 1.4) * 0.52;
  const n3 = Math.cos(globalZ * k1 * 17 - absDistFromRoad * 0.14 + phase * 0.7) * 0.28;

  // Stratified mesa step softening
  const raw = Math.max(0, rise + (n1 + n2 + n3) * 5.2 * Math.sqrt(t));
  const terraced = raw - Math.sin(raw * 0.55) * 0.65;
  return -0.05 + Math.max(0, terraced);
}

function buildTerrainStrip(side: number, segStartGlobalZ: number): THREE.BufferGeometry {
  const width = 76;
  const segX = 20;
  const segZ = 10;
  const geo = new THREE.PlaneGeometry(width, SEGMENT_LENGTH, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cSand = new THREE.Color('#a87c52');
  const cRock = new THREE.Color('#7e4d32');
  const cCrest = new THREE.Color('#523325');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const localX = pos.getX(i); // -width/2 .. +width/2
    const localZ = pos.getZ(i); // -SEGMENT_LENGTH/2 .. +SEGMENT_LENGTH/2
    const distFromEdge = side > 0 ? localX + width * 0.5 : width * 0.5 - localX;
    const globalZ = segStartGlobalZ + localZ;
    const h = sampleTerrainHeight(distFromEdge, globalZ, side);
    pos.setY(i, h);

    // Stratified elevation color blending + subtle crevice AO
    if (h < 2.2) {
      tmp.copy(cSand).lerp(cRock, Math.max(0, h / 2.2) * 0.45);
    } else if (h < 9.0) {
      tmp.copy(cRock).lerp(cCrest, (h - 2.2) / 6.8);
    } else {
      tmp.copy(cCrest);
    }
    const strataMod = 0.92 + Math.sin(h * 1.45) * 0.08;
    colors[i * 3] = tmp.r * strataMod;
    colors[i * 3 + 1] = tmp.g * strataMod;
    colors[i * 3 + 2] = tmp.b * strataMod;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildDeadTree(side: number, seed: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const h = 3.8 + (seed % 3) * 0.9;
  const lean = side * (0.14 + (seed % 4) * 0.06);
  const trunk = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(lean * 1.5, h * 0.42, (seed % 2 ? 0.2 : -0.2)),
    new THREE.Vector3(lean * 2.8, h * 0.86, 0.1),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(trunk, 8, 0.14, 6, false), mat));

  for (let b = 0; b < 2; b++) {
    const startT = 0.48 + b * 0.22;
    const base = trunk.getPoint(startT);
    const dir = (b % 2 === 0 ? 1 : -1) * (0.9 + (seed % 3) * 0.25);
    const branch = new THREE.CatmullRomCurve3([
      base,
      new THREE.Vector3(base.x + dir * 0.8, base.y + 0.75, base.z + (b - 0.5) * 0.45),
      new THREE.Vector3(base.x + dir * 1.45, base.y + 1.15, base.z + (b - 0.5) * 0.85),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(branch, 5, 0.055, 5, false), mat));
  }
  return g;
}

export class HighwayManager {
  private segments: RoadSegment[] = [];
  private roadMat: THREE.MeshStandardMaterial;
  private terrainMat: THREE.MeshStandardMaterial;
  private concreteMat: THREE.MeshStandardMaterial;
  private railMat: THREE.MeshStandardMaterial;
  private poleMat: THREE.MeshStandardMaterial;
  private deadWoodMat: THREE.MeshStandardMaterial;
  private rockMat: THREE.MeshStandardMaterial;
  private wireMat: THREE.MeshBasicMaterial;
  private studMat: THREE.MeshBasicMaterial;
  private lightPoolMat: THREE.MeshBasicMaterial;
  private sharedEdgeBarrierGeo: THREE.ExtrudeGeometry;
  private sharedRoadGeo: THREE.PlaneGeometry;
  private sharedRailGeo: THREE.BoxGeometry;
  private sharedSpireGeo: THREE.DodecahedronGeometry;
  private sharedBoulderGeo: THREE.DodecahedronGeometry;
  private sharedStudGeo: THREE.BoxGeometry;
  private sharedUtilityPoleGeo: THREE.CylinderGeometry;
  private sharedCrossarmGeo: THREE.BoxGeometry;
  private sharedLightPoolGeo: THREE.PlaneGeometry;
  private totalLength = SEGMENT_COUNT * SEGMENT_LENGTH;
  private segmentCounter = 0;

  constructor(private scene: THREE.Scene, private textures: ProceduralTextureLibrary) {
    this.roadMat = new THREE.MeshStandardMaterial({
      map: textures.road.map,
      normalMap: textures.road.normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: textures.road.roughnessMap,
      roughness: 1.0,
      metalness: 0.08,
    });

    this.terrainMat = new THREE.MeshStandardMaterial({
      map: textures.canyonRock.map,
      normalMap: textures.canyonRock.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: textures.canyonRock.roughnessMap,
      roughness: 0.96,
      metalness: 0.02,
      vertexColors: true,
    });

    this.concreteMat = new THREE.MeshStandardMaterial({
      color: 0x9b866e,
      normalMap: textures.concrete.normalMap,
      roughnessMap: textures.concrete.roughnessMap,
      roughness: 0.94,
      metalness: 0.03,
    });

    this.railMat = new THREE.MeshStandardMaterial({
      map: textures.rustedMetal.map,
      normalMap: textures.rustedMetal.normalMap,
      roughnessMap: textures.rustedMetal.roughnessMap,
      roughness: 0.8,
      metalness: 0.65,
    });

    this.poleMat = new THREE.MeshStandardMaterial({
      color: 0x3a322c,
      roughness: 0.62,
      metalness: 0.72,
    });

    this.deadWoodMat = new THREE.MeshStandardMaterial({
      color: 0x453324,
      roughness: 0.96,
      metalness: 0.02,
    });

    this.rockMat = new THREE.MeshStandardMaterial({
      color: 0x8a5b3c,
      normalMap: textures.canyonRock.normalMap,
      roughness: 0.94,
      metalness: 0.03,
    });

    this.wireMat = new THREE.MeshBasicMaterial({ color: 0x1b1917 });
    this.studMat = new THREE.MeshBasicMaterial({ color: 0xc48b28 });
    this.lightPoolMat = new THREE.MeshBasicMaterial({
      map: textures.softGlow,
      color: 0xffb366,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.sharedEdgeBarrierGeo = buildJerseyBarrierGeo(SEGMENT_LENGTH, 0.96, 0.62);
    this.sharedEdgeBarrierGeo.rotateY(Math.PI / 2);
    this.sharedRoadGeo = new THREE.PlaneGeometry(ROAD_WIDTH, SEGMENT_LENGTH);
    this.sharedRoadGeo.rotateX(-Math.PI / 2);
    this.sharedRailGeo = new THREE.BoxGeometry(0.14, 0.2, SEGMENT_LENGTH);
    this.sharedSpireGeo = new THREE.DodecahedronGeometry(2.6, 0);
    this.sharedBoulderGeo = new THREE.DodecahedronGeometry(1.75, 0);
    this.sharedStudGeo = new THREE.BoxGeometry(0.12, 0.025, 0.18);
    this.sharedUtilityPoleGeo = new THREE.CylinderGeometry(0.11, 0.16, 9.6, 6);
    this.sharedCrossarmGeo = new THREE.BoxGeometry(2.8, 0.14, 0.14);
    this.sharedLightPoolGeo = new THREE.PlaneGeometry(14, 18);
    this.sharedLightPoolGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < SEGMENT_COUNT; i++) {
      const seg = this.createSegment(i);
      seg.group.position.z = 24 - i * SEGMENT_LENGTH;
      this.scene.add(seg.group);
      this.segments.push(seg);
    }
  }

  private createSegment(index: number): RoadSegment {
    const group = new THREE.Group();
    const lampBulbs: THREE.Mesh[] = [];
    const lampLights: THREE.Mesh[] = [];
    const startZ = -index * SEGMENT_LENGTH;

    // Main drivable asphalt slab
    const road = new THREE.Mesh(this.sharedRoadGeo, this.roadMat);
    road.receiveShadow = true;
    group.add(road);

    // Continuous sculpted FBM desert/canyon terrain on both sides
    for (const sx of [-1, 1]) {
      const stripGeo = buildTerrainStrip(sx, startZ);
      const strip = new THREE.Mesh(stripGeo, this.terrainMat);
      strip.position.set(sx * (ROAD_HALF_WIDTH + 38), 0, 0);
      strip.receiveShadow = true;
      group.add(strip);

      // Sloped New Jersey shoulder barrier (no castShadow for mobile FPS)
      const barrier = new THREE.Mesh(this.sharedEdgeBarrierGeo, this.concreteMat);
      barrier.position.set(sx * (ROAD_HALF_WIDTH + 0.32), 0, 0);
      barrier.receiveShadow = true;
      group.add(barrier);

      // Steel guardrail W-beam above barrier on outer rim
      const rail = new THREE.Mesh(this.sharedRailGeo, this.railMat);
      rail.position.set(sx * (ROAD_HALF_WIDTH + 0.38), 1.08, 0);
      group.add(rail);

      // Mad Max desert sandstone spires & mesa boulders (shared geometry/materials!)
      for (let r = 0; r < 2; r++) {
        const isSpire = (index + r + (sx > 0 ? 1 : 0)) % 2 === 0;
        const rock = new THREE.Mesh(isSpire ? this.sharedSpireGeo : this.sharedBoulderGeo, this.rockMat);
        const sScale = 0.75 + (((index * 7 + r * 5 + (sx > 0 ? 2 : 0)) % 5) * 0.22);
        rock.scale.set(
          sScale * (isSpire ? 0.85 : 1.35),
          sScale * (isSpire ? 2.1 : 0.75),
          sScale * (isSpire ? 0.95 : 1.15)
        );
        const rOut = ROAD_HALF_WIDTH + 8.5 + ((index * 11 + r * 13) % 16);
        rock.position.set(sx * rOut, isSpire ? 2.4 * sScale : 0.45 * sScale, r === 0 ? -9 : 8);
        rock.rotation.set(0.15 * r, (index + r) * 1.1, sx * 0.08);
        group.add(rock);
      }

      // Sparse gnarled dead desert scrub tree
      if ((index + (sx > 0 ? 1 : 0)) % 3 === 0) {
        const tree = buildDeadTree(sx, index * 3 + (sx > 0 ? 1 : 0), this.deadWoodMat);
        tree.position.set(sx * (ROAD_HALF_WIDTH + 5.2 + (index % 3) * 1.4), -0.05, (index % 2 === 0 ? -7 : 8));
        group.add(tree);
      }

      // Utility poles every 2 segments + continuous sagging catenary power lines on right flank
      if (sx > 0) {
        const poleX = ROAD_HALF_WIDTH + 6.4;
        for (const wx of [-1.05, 1.05]) {
          const wireCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(poleX + wx, 8.65, -SEGMENT_LENGTH * 0.5),
            new THREE.Vector3(poleX + wx, 7.65, 0),
            new THREE.Vector3(poleX + wx, 8.65, SEGMENT_LENGTH * 0.5),
          ]);
          group.add(new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 8, 0.028, 4, false), this.wireMat));
        }
        if (index % 2 === 0) {
          const uPole = new THREE.Mesh(this.sharedUtilityPoleGeo, this.deadWoodMat);
          uPole.position.set(poleX, 4.6, -SEGMENT_LENGTH * 0.5);
          uPole.rotation.z = 0.04;
          group.add(uPole);
          const cross = new THREE.Mesh(this.sharedCrossarmGeo, this.deadWoodMat);
          cross.position.set(poleX - 0.15, 8.65, -SEGMENT_LENGTH * 0.5);
          group.add(cross);
        }
      }
    }

    // Subtle reflective cat's-eye road studs along double yellow line (shared geo/mat)
    for (let sz = -SEGMENT_LENGTH * 0.45; sz <= SEGMENT_LENGTH * 0.45; sz += 8) {
      const stud = new THREE.Mesh(this.sharedStudGeo, this.studMat);
      stud.position.set(0, 0.015, sz);
      group.add(stud);
    }

    // Alternating highway gooseneck streetlights (OFF in daylight, warm sodium glow in storm/night)
    const side = index % 2 === 0 ? -1 : 1;
    const poleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * (ROAD_HALF_WIDTH + 1.05), 0, 0),
      new THREE.Vector3(side * (ROAD_HALF_WIDTH + 1.05), 7.2, 0),
      new THREE.Vector3(side * (ROAD_HALF_WIDTH + 0.65), 8.6, 0),
      new THREE.Vector3(side * (ROAD_HALF_WIDTH - 1.5), 8.95, 0),
    ]);
    const poleMesh = new THREE.Mesh(new THREE.TubeGeometry(poleCurve, 12, 0.1, 6, false), this.poleMat);
    group.add(poleMesh);

    const fixture = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.42), this.poleMat);
    fixture.position.set(side * (ROAD_HALF_WIDTH - 1.75), 8.95, 0);
    group.add(fixture);

    const bulb = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 0.28),
      new THREE.MeshBasicMaterial({ color: 0x3b3d40 })
    );
    bulb.rotation.x = Math.PI / 2;
    bulb.position.set(side * (ROAD_HALF_WIDTH - 1.75), 8.86, 0);
    group.add(bulb);
    lampBulbs.push(bulb);

    // Lightweight additive warm road-pool decal (zero PointLight shader cost!)
    if (index % 2 === 0) {
      const pool = new THREE.Mesh(this.sharedLightPoolGeo, this.lightPoolMat);
      pool.position.set(side * (ROAD_HALF_WIDTH - 2.2), 0.022, 0);
      pool.visible = false;
      group.add(pool);
      lampLights.push(pool);
    }

    // Highway gantry sign every 4 segments
    let signPanel: THREE.Mesh | null = null;
    if (index % 4 === 2) {
      const gantryG = new THREE.Group();
      for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 7.6, 7), this.poleMat);
        leg.position.set(sx * (ROAD_HALF_WIDTH + 0.9), 3.8, 0);
        gantryG.add(leg);
      }
      const truss = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 2.2, 0.36, 0.38), this.poleMat);
      truss.position.set(0, 7.25, 0);
      gantryG.add(truss);

      const signTex = index === 2 ? this.textures.signQuarantine : this.textures.signHighway;
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: signTex,
        emissiveIntensity: 0.3,
        roughness: 0.65,
        metalness: 0.2,
      });
      signPanel = new THREE.Mesh(new THREE.BoxGeometry(10.6, 2.4, 0.14), signMat);
      signPanel.position.set(0, 7.4, 0.28);
      gantryG.add(signPanel);
      group.add(gantryG);
    }

    return { group, lampBulbs, lampLights, signPanel };
  }

  update(dt: number, speed: number, roadWetness: number, streetLightIntensity: number, time: number): void {
    this.roadMat.metalness = 0.04 + roadWetness * 0.28;
    this.roadMat.envMapIntensity = 0.5 + roadWetness * 1.1;

    const lightsOn = streetLightIntensity > 0.05;
    this.lightPoolMat.opacity = lightsOn ? Math.min(0.26, streetLightIntensity * 0.08) : 0;

    for (let i = 0; i < this.segments.length; i++) {
      const seg = this.segments[i];
      seg.group.position.z += speed * dt;
      if (seg.group.position.z > 32 + SEGMENT_LENGTH * 0.5) {
        seg.group.position.z -= this.totalLength;
        this.segmentCounter++;
        if (seg.signPanel) {
          const mat = seg.signPanel.material as THREE.MeshStandardMaterial;
          const nextTex = this.segmentCounter % 2 === 0 ? this.textures.signQuarantine : this.textures.signHighway;
          mat.map = nextTex;
          mat.emissiveMap = nextTex;
        }
      }

      if (!lightsOn) {
        for (const pool of seg.lampLights) pool.visible = false;
        for (const bulb of seg.lampBulbs) {
          (bulb.material as THREE.MeshBasicMaterial).color.setHex(0x3a3d42);
        }
        continue;
      }

      const flicker = i % 5 === 3 ? (Math.sin(time * 20 + i) > 0.65 ? 0.2 : 1.0) : 1.0;
      for (const pool of seg.lampLights) {
        pool.visible = flicker >= 0.5;
      }
      for (const bulb of seg.lampBulbs) {
        (bulb.material as THREE.MeshBasicMaterial).color.setHex(flicker < 0.5 ? 0x4b3b2c : 0xffbd75);
      }
    }
  }

  dispose(): void {
    const sharedGeos = new Set<THREE.BufferGeometry>([
      this.sharedEdgeBarrierGeo,
      this.sharedRoadGeo,
      this.sharedRailGeo,
      this.sharedSpireGeo,
      this.sharedBoulderGeo,
      this.sharedStudGeo,
      this.sharedUtilityPoleGeo,
      this.sharedCrossarmGeo,
      this.sharedLightPoolGeo,
    ]);
    for (const seg of this.segments) {
      this.scene.remove(seg.group);
      seg.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !sharedGeos.has(obj.geometry)) {
          obj.geometry.dispose();
        }
      });
    }
    sharedGeos.forEach((g) => g.dispose());
    this.roadMat.dispose();
    this.terrainMat.dispose();
    this.concreteMat.dispose();
    this.railMat.dispose();
    this.poleMat.dispose();
    this.deadWoodMat.dispose();
    this.rockMat.dispose();
    this.wireMat.dispose();
    this.studMat.dispose();
    this.lightPoolMat.dispose();
  }
}
