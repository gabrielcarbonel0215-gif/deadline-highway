import * as THREE from 'three';
import { ROAD_HALF_WIDTH, ROAD_WIDTH, SEGMENT_COUNT, SEGMENT_LENGTH } from '../core/Constants';
import type { ProceduralTextureLibrary } from '../graphics/ProceduralTextures';

interface RoadSegment {
  group: THREE.Group;
  lampBulbs: THREE.Mesh[];
  lampLights: THREE.PointLight[];
  signPanel: THREE.Mesh | null;
}

export class HighwayManager {
  private segments: RoadSegment[] = [];
  private roadMat: THREE.MeshStandardMaterial;
  private shoulderMat: THREE.MeshStandardMaterial;
  private railMat: THREE.MeshStandardMaterial;
  private poleMat: THREE.MeshStandardMaterial;
  private rockMat: THREE.MeshStandardMaterial;
  private totalLength = SEGMENT_COUNT * SEGMENT_LENGTH;
  private segmentCounter = 0;

  constructor(private scene: THREE.Scene, private textures: ProceduralTextureLibrary) {
    this.roadMat = new THREE.MeshStandardMaterial({
      map: textures.road.map,
      normalMap: textures.road.normalMap,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughnessMap: textures.road.roughnessMap,
      roughness: 1.0,
      metalness: 0.14,
    });

    this.shoulderMat = new THREE.MeshStandardMaterial({
      map: textures.shoulder.map,
      normalMap: textures.shoulder.normalMap,
      roughnessMap: textures.shoulder.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    });

    this.railMat = new THREE.MeshStandardMaterial({
      map: textures.rustedMetal.map,
      normalMap: textures.rustedMetal.normalMap,
      roughnessMap: textures.rustedMetal.roughnessMap,
      roughness: 0.82,
      metalness: 0.72,
    });

    this.poleMat = new THREE.MeshStandardMaterial({
      color: 0x2c3035,
      roughness: 0.58,
      metalness: 0.8,
    });

    this.rockMat = new THREE.MeshStandardMaterial({
      color: 0x45352c,
      roughness: 0.96,
      metalness: 0.04,
      flatShading: true,
    });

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

    // Main drivable asphalt slab
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_WIDTH, SEGMENT_LENGTH),
      this.roadMat
    );
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    group.add(road);

    // Wide desert/wasteland ground flanks
    const flankW = 58;
    for (const sx of [-1, 1]) {
      const flank = new THREE.Mesh(new THREE.PlaneGeometry(flankW, SEGMENT_LENGTH), this.shoulderMat);
      flank.rotation.x = -Math.PI / 2;
      flank.position.set(sx * (ROAD_HALF_WIDTH + flankW * 0.5), -0.04, 0);
      flank.receiveShadow = true;
      group.add(flank);

      // Concrete Jersey-style shoulder curb + rusted steel guardrail
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.52, SEGMENT_LENGTH),
        this.railMat
      );
      curb.position.set(sx * (ROAD_HALF_WIDTH + 0.35), 0.26, 0);
      curb.castShadow = true;
      curb.receiveShadow = true;
      group.add(curb);

      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.24, SEGMENT_LENGTH),
        this.railMat
      );
      rail.position.set(sx * (ROAD_HALF_WIDTH + 0.32), 0.88, 0);
      group.add(rail);

      for (let pz = -SEGMENT_LENGTH * 0.4; pz <= SEGMENT_LENGTH * 0.4; pz += 6.4) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 0.18), this.poleMat);
        post.position.set(sx * (ROAD_HALF_WIDTH + 0.42), 0.5, pz);
        group.add(post);
      }

      // Layered flat-top canyon mesas & rusted utility silhouettes off-road
      if (index % 2 === 0 || sx > 0) {
        const distOut = ROAD_HALF_WIDTH + 14 + ((index * 19 + (sx > 0 ? 7 : 0)) % 22);
        const mesaH = 6 + ((index * 11 + (sx > 0 ? 5 : 2)) % 14);
        const baseR = 5.5 + ((index * 7) % 7);
        const lowerTier = new THREE.Mesh(
          new THREE.CylinderGeometry(baseR * 0.78, baseR * 1.15, mesaH * 0.55, 7),
          this.rockMat
        );
        lowerTier.position.set(sx * distOut, mesaH * 0.27, -2);
        lowerTier.rotation.y = index * 0.7;
        group.add(lowerTier);

        const topTier = new THREE.Mesh(
          new THREE.CylinderGeometry(baseR * 0.52, baseR * 0.72, mesaH * 0.45, 7),
          this.rockMat
        );
        topTier.position.set(sx * (distOut + 0.8), mesaH * 0.72, -1.2);
        topTier.rotation.y = index * 1.1;
        group.add(topTier);
      }

      if (index % 3 === 1) {
        const towerX = sx * (ROAD_HALF_WIDTH + 7.5);
        const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 10.5, 6), this.poleMat);
        uPole.position.set(towerX, 5.2, 6);
        uPole.rotation.z = sx * 0.04;
        group.add(uPole);
        const crossArm = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 0.18), this.poleMat);
        crossArm.position.set(towerX, 9.6, 6);
        group.add(crossArm);
      }
    }

    // Alternating highway streetlights (real PointLight on select poles for wet puddle reflections!)
    const side = index % 2 === 0 ? -1 : 1;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 8.6, 8), this.poleMat);
    pole.position.set(side * (ROAD_HALF_WIDTH + 1.1), 4.3, 0);
    pole.castShadow = true;
    group.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 0.16), this.poleMat);
    arm.position.set(side * (ROAD_HALF_WIDTH - 0.5), 8.5, 0);
    group.add(arm);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffb366 });
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.14, 0.36), bulbMat);
    bulb.position.set(side * (ROAD_HALF_WIDTH - 1.9), 8.38, 0);
    group.add(bulb);
    lampBulbs.push(bulb);

    // Keep real point lights limited (every 2nd segment) for blazing 60 FPS mobile performance
    if (index % 2 === 0) {
      const pl = new THREE.PointLight(0xffa454, 1.4, 30, 1.5);
      pl.position.set(side * (ROAD_HALF_WIDTH - 2.0), 7.8, 0);
      group.add(pl);
      lampLights.push(pl);
    }

    // Iconic overhead highway gantry sign every 4 segments
    let signPanel: THREE.Mesh | null = null;
    if (index % 4 === 2) {
      const gantryG = new THREE.Group();
      for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.6, 0.45), this.poleMat);
        leg.position.set(sx * (ROAD_HALF_WIDTH + 0.9), 3.8, 0);
        gantryG.add(leg);
      }
      const truss = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 2.4, 0.48, 0.48), this.poleMat);
      truss.position.set(0, 7.2, 0);
      gantryG.add(truss);

      const signMat = new THREE.MeshStandardMaterial({
        map: index % 8 === 2 ? this.textures.signQuarantine : this.textures.signHighway,
        roughness: 0.55,
        metalness: 0.25,
      });
      signPanel = new THREE.Mesh(new THREE.BoxGeometry(10.8, 2.5, 0.16), signMat);
      signPanel.position.set(0, 7.45, 0.32);
      gantryG.add(signPanel);
      group.add(gantryG);
    }

    return { group, lampBulbs, lampLights, signPanel };
  }

  update(dt: number, speed: number, roadWetness: number, streetLightIntensity: number, time: number): void {
    // Dynamically adjust asphalt reflectivity per biome (dry sunset -> mirror-wet storm!)
    this.roadMat.metalness = 0.08 + roadWetness * 0.32;
    this.roadMat.envMapIntensity = 0.65 + roadWetness * 1.15;

    for (let i = 0; i < this.segments.length; i++) {
      const seg = this.segments[i];
      seg.group.position.z += speed * dt;
      if (seg.group.position.z > 32 + SEGMENT_LENGTH * 0.5) {
        seg.group.position.z -= this.totalLength;
        this.segmentCounter++;
        // Slight visual swap on recycled gantry signs
        if (seg.signPanel) {
          const mat = seg.signPanel.material as THREE.MeshStandardMaterial;
          mat.map = this.segmentCounter % 2 === 0 ? this.textures.signQuarantine : this.textures.signHighway;
        }
      }

      // Subtle atmospheric flicker on select broken streetlamps
      const flicker = i % 5 === 3 ? (Math.sin(time * 22 + i) > 0.65 ? 0.25 : 1.0) : 1.0;
      for (const pl of seg.lampLights) {
        pl.intensity = streetLightIntensity * flicker * 14;
      }
      for (const bulb of seg.lampBulbs) {
        const bm = bulb.material as THREE.MeshBasicMaterial;
        bm.color.setHex(flicker < 0.5 ? 0x554030 : 0xffbe73);
      }
    }
  }

  dispose(): void {
    for (const seg of this.segments) {
      this.scene.remove(seg.group);
      seg.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
      });
    }
    this.roadMat.dispose();
    this.shoulderMat.dispose();
    this.railMat.dispose();
    this.poleMat.dispose();
    this.rockMat.dispose();
  }
}
