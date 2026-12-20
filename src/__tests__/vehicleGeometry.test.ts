import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildVehicle } from '../entities/VehicleBuilder';
import type { PBRTextureSet, ProceduralTextureLibrary } from '../graphics/ProceduralTextures';

function makeStubPBR(): PBRTextureSet {
  const tex = new THREE.Texture() as THREE.CanvasTexture;
  return { map: tex, normalMap: tex, roughnessMap: tex };
}

function makeStubTextures(): ProceduralTextureLibrary {
  const tex = new THREE.Texture() as THREE.CanvasTexture;
  return {
    road: makeStubPBR(),
    shoulder: makeStubPBR(),
    canyonRock: makeStubPBR(),
    concrete: makeStubPBR(),
    rustedMetal: makeStubPBR(),
    carBody: makeStubPBR(),
    carbonFiber: tex,
    signQuarantine: tex,
    signHighway: tex,
    hazardStripe: tex,
    zombieSkin: makeStubPBR(),
    zombieCloth: tex,
    softGlow: tex,
    smokePuff: tex,
    sparkStreak: tex,
    contactShadow: tex,
    repairCross: tex,
    dispose: () => {},
  };
}

function getGeometryTriangles(geo: THREE.BufferGeometry): number {
  if (geo.index) return geo.index.count / 3;
  const pos = geo.attributes.position;
  return pos ? pos.count / 3 : 0;
}

describe('Interceptor high-poly geometry & VehicleRig contract', () => {
  it('builds between 20,000 and 60,000 triangles excluding companion', () => {
    const rig = buildVehicle('interceptor', makeStubTextures());
    let totalTriangles = 0;

    const companionSet = new Set<THREE.Object3D>();
    rig.companion.root.traverse((obj) => companionSet.add(obj));

    rig.root.traverse((obj) => {
      if (companionSet.has(obj)) return;
      if (obj instanceof THREE.InstancedMesh) {
        totalTriangles += getGeometryTriangles(obj.geometry) * obj.count;
      } else if (obj instanceof THREE.Mesh) {
        totalTriangles += getGeometryTriangles(obj.geometry);
      }
    });

    console.info(`[vehicleGeometry] interceptor total triangles (excl. companion): ${totalTriangles}`);
    expect(totalTriangles).toBeGreaterThanOrEqual(20_000);
    expect(totalTriangles).toBeLessThanOrEqual(60_000);

    rig.dispose();
  });

  it('preserves required VehicleRig hierarchy and contract properties', () => {
    const rig = buildVehicle('interceptor', makeStubTextures());

    expect(rig.chassisPivot.position.y).toBeCloseTo(rig.rollCenterY, 5);
    expect(rig.bodyGroup.position.y).toBeCloseTo(-rig.rollCenterY, 5);
    expect(rig.wheels).toHaveLength(4);
    expect(rig.frontWheels).toHaveLength(2);
    expect(rig.supercharger).toBeDefined();
    expect(rig.supercharger!.position.y).toBeCloseTo(1.04, 2);
    expect(rig.nitroFlames.length).toBeGreaterThanOrEqual(4);
    expect(rig.brakeLights).toHaveLength(2);
    expect(rig.headlightLenses).toHaveLength(2);
    expect(rig.headlightCones).toHaveLength(2);

    expect(() => rig.setHeadlightsEnabled(true, 1.0)).not.toThrow();
    expect(() => rig.setArmorVisual(0.75, true)).not.toThrow();
    expect(() => rig.setSuspensionVisual(-0.04, 0.05, 0.02)).not.toThrow();
    expect(() => rig.dispose()).not.toThrow();
  });
});
