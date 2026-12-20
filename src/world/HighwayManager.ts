import * as THREE from 'three';
import { ROAD_HALF_WIDTH, ROAD_WIDTH, SEGMENT_COUNT, SEGMENT_LENGTH } from '../core/Constants';
import { buildJerseyBarrierGeo } from '../graphics/MeshSculptor';
import type { ProceduralTextureLibrary } from '../graphics/ProceduralTextures';

interface RoadSegment {
  group: THREE.Group;
  lampBulbs: THREE.Mesh[];
  lampLights: THREE.PointLight[];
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
  const cSand = new THREE.Color('#8c7459');
  const cRock = new THREE.Color('#6b523e');
  const cCrest = new THREE.Color('#4d3e34');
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
  g.add(new THREE.Mesh(new THREE.TubeGeometry(trunk, 10, 0.14, 7, false), mat));

  for (let b = 0; b < 3; b++) {
    const startT = 0.45 + b * 0.2;
    const base = trunk.getPoint(startT);
    const dir = (b % 2 === 0 ? 1 : -1) * (0.9 + (seed % 3) * 0.25);
    const branch = new THREE.CatmullRomCurve3([
      base,
      new THREE.Vector3(base.x + dir * 0.8, base.y + 0.75, base.z + (b - 1) * 0.45),
      new THREE.Vector3(base.x + dir * 1.5, base.y + 1.15, base.z + (b - 1) * 0.85),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(branch, 6, 0.055, 5, false), mat));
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
  private sharedEdgeBarrierGeo: THREE.ExtrudeGeometry;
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
      color: 0x8f8a82,
      normalMap: textures.concrete.normalMap,
      roughnessMap: textures.concrete.roughnessMap,
      roughness: 0.94,
      metalness: 0.03,
    });

    this.railMat = new THREE.MeshStandardMaterial({
      map: textures.rustedMetal.map,
      normalMap: textures.rustedMetal.normalMap,
      roughnessMap: textures.rustedMetal.roughnessMap,
      roughness: 0.78,
      metalness: 0.68,
    });

    this.poleMat = new THREE.MeshStandardMaterial({
      color: 0x33373d,
      roughness: 0.58,
      metalness: 0.78,
    });

    this.deadWoodMat = new THREE.MeshStandardMaterial({
      color: 0x3f3328,
      roughness: 0.95,
      metalness: 0.02,
    });

    this.sharedEdgeBarrierGeo = buildJerseyBarrierGeo(SEGMENT_LENGTH, 0.96, 0.62);
    this.sharedEdgeBarrierGeo.rotateY(Math.PI / 2);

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
    const lampLights: THREE.PointLight[] = [];
    const startZ = -index * SEGMENT_LENGTH;

    // Main drivable asphalt slab
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_WIDTH, SEGMENT_LENGTH),
      this.roadMat
    );
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    group.add(road);

    // Continuous sculpted FBM desert/canyon terrain on both sides
    for (const sx of [-1, 1]) {
      const stripGeo = buildTerrainStrip(sx, startZ);
      const strip = new THREE.Mesh(stripGeo, this.terrainMat);
      strip.position.set(sx * (ROAD_HALF_WIDTH + 38), 0, 0);
      strip.receiveShadow = true;
      group.add(strip);

      // Sloped New Jersey shoulder barrier
      const barrier = new THREE.Mesh(this.sharedEdgeBarrierGeo, this.concreteMat);
      barrier.position.set(sx * (ROAD_HALF_WIDTH + 0.32), 0, 0);
      barrier.castShadow = true;
      barrier.receiveShadow = true;
      group.add(barrier);

      // Steel guardrail W-beam above barrier on outer rim
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, SEGMENT_LENGTH), this.railMat);
      rail.position.set(sx * (ROAD_HALF_WIDTH + 0.38), 1.08, 0);
      group.add(rail);

      // Days Gone-style Pacific Northwest pine clusters & dead scrub trees
      if ((index + (sx > 0 ? 1 : 0)) % 2 === 0) {
        const tree = buildDeadTree(sx, index * 3 + (sx > 0 ? 1 : 0), this.deadWoodMat);
        tree.position.set(sx * (ROAD_HALF_WIDTH + 5.2 + (index % 3) * 1.4), -0.05, (index % 2 === 0 ? -7 : 8));
        group.add(tree);
      }
      // Tall layered evergreen pines further up the canyon slopes
      for (let p = 0; p < 2; p++) {
        const pine = new THREE.Group();
        const scale = 0.85 + (((index * 7 + p * 3 + (sx > 0 ? 2 : 0)) % 5) * 0.14);
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.24, 3.2, 6),
          this.deadWoodMat
        );
        trunk.position.y = 1.6;
        pine.add(trunk);
        const needleMat = new THREE.MeshStandardMaterial({
          color: (index + p) % 2 === 0 ? 0x2a3b2c : 0x233329,
          roughness: 0.94,
          metalness: 0.02,
        });
        for (let tier = 0; tier < 4; tier++) {
          const r = (2.1 - tier * 0.42) * scale;
          const h = (2.8 - tier * 0.35) * scale;
          const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), needleMat);
          cone.position.y = 2.8 + tier * 1.55 * scale;
          cone.rotation.y = (tier + index) * 0.8;
          pine.add(cone);
        }
        const pOut = ROAD_HALF_WIDTH + 10.5 + ((index * 11 + p * 9) % 14);
        const pz = p === 0 ? -9 : 9;
        pine.position.set(sx * pOut, 0.9 + p * 1.2, pz);
        group.add(pine);
      }

      // Utility poles every segment + continuous sagging catenary power lines on right flank
      if (sx > 0) {
        const poleX = ROAD_HALF_WIDTH + 6.4;
        const wireMat = new THREE.MeshBasicMaterial({ color: 0x1b1d20 });
        for (const wx of [-1.05, 1.05]) {
          const wireCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(poleX + wx, 8.65, -SEGMENT_LENGTH * 0.5),
            new THREE.Vector3(poleX + wx, 7.65, 0),
            new THREE.Vector3(poleX + wx, 8.65, SEGMENT_LENGTH * 0.5),
          ]);
          group.add(new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 10, 0.028, 4, false), wireMat));
        }
        if (index % 2 === 0) {
          const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 9.6, 8), this.deadWoodMat);
          uPole.position.set(poleX, 4.6, -SEGMENT_LENGTH * 0.5);
          uPole.rotation.z = 0.04;
          group.add(uPole);
          const cross = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.14), this.deadWoodMat);
          cross.position.set(poleX - 0.15, 8.65, -SEGMENT_LENGTH * 0.5);
          group.add(cross);
        }
      }
    }

    // Subtle reflective cat's-eye road studs along double yellow line
    const studMat = new THREE.MeshBasicMaterial({ color: 0xb88628 });
    for (let sz = -SEGMENT_LENGTH * 0.45; sz <= SEGMENT_LENGTH * 0.45; sz += 8) {
      const stud = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.18), studMat);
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
    const poleMesh = new THREE.Mesh(new THREE.TubeGeometry(poleCurve, 14, 0.1, 7, false), this.poleMat);
    poleMesh.castShadow = true;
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

    if (index % 2 === 0) {
      const pl = new THREE.PointLight(0xffb066, 0, 26, 1.6);
      pl.position.set(side * (ROAD_HALF_WIDTH - 1.8), 8.2, 0);
      group.add(pl);
      lampLights.push(pl);
    }

    // Highway gantry sign every 5 segments
    let signPanel: THREE.Mesh | null = null;
    if (index % 5 === 2) {
      const gantryG = new THREE.Group();
      for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 7.6, 8), this.poleMat);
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
        emissiveIntensity: 0.28,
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
        for (const pl of seg.lampLights) pl.intensity = 0;
        for (const bulb of seg.lampBulbs) {
          (bulb.material as THREE.MeshBasicMaterial).color.setHex(0x3a3d42);
        }
        continue;
      }

      const flicker = i % 5 === 3 ? (Math.sin(time * 20 + i) > 0.65 ? 0.2 : 1.0) : 1.0;
      for (const pl of seg.lampLights) {
        pl.intensity = streetLightIntensity * flicker * 10;
      }
      for (const bulb of seg.lampBulbs) {
        (bulb.material as THREE.MeshBasicMaterial).color.setHex(flicker < 0.5 ? 0x4b3b2c : 0xffbd75);
      }
    }
  }

  dispose(): void {
    for (const seg of this.segments) {
      this.scene.remove(seg.group);
      seg.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.geometry !== this.sharedEdgeBarrierGeo) {
          obj.geometry.dispose();
        }
      });
    }
    this.sharedEdgeBarrierGeo.dispose();
    this.roadMat.dispose();
    this.terrainMat.dispose();
    this.concreteMat.dispose();
    this.railMat.dispose();
    this.poleMat.dispose();
    this.deadWoodMat.dispose();
  }
}
