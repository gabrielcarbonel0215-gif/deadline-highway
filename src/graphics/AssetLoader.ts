import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { VehicleId, ZombieArchetype } from '../core/Types';

export interface LoadedModelAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const loader = new GLTFLoader();
const vehicleCache = new Map<VehicleId, LoadedModelAsset | null>();
const zombieCache = new Map<ZombieArchetype, LoadedModelAsset | null>();

async function tryLoadGLB(relativePath: string): Promise<GLTF | null> {
  try {
    const res = await fetch(relativePath, { method: 'HEAD' });
    if (!res.ok) return null;
    return await loader.loadAsync(relativePath);
  } catch {
    return null;
  }
}

function normalizeModel(root: THREE.Group, targetLength?: number, targetHeight?: number): void {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);

  // If a vehicle GLB was authored sideways along X instead of Z, rotate front (-X) to face forward (-Z)
  if (targetLength && size.x > size.z * 1.15) {
    root.rotation.y = -Math.PI / 2;
    root.updateMatrixWorld(true);
    box.setFromObject(root);
    box.getSize(size);
  }

  let scale = 1;
  if (targetLength && size.z > 0.01) {
    scale = targetLength / size.z;
  } else if (targetHeight && size.y > 0.01) {
    scale = targetHeight / size.y;
  }
  root.scale.multiplyScalar(scale);
  root.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(root);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  root.position.x -= scaledCenter.x;
  root.position.z -= scaledCenter.z;
  root.position.y -= scaledBox.min.y;

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

/**
 * Attempts to load an external sculpted GLB vehicle from `./models/vehicles/<id>.glb`.
 * Returns `null` if the file is not present so the game seamlessly uses the procedural rig.
 */
export async function loadVehicleGLB(id: VehicleId, targetLength = 4.55): Promise<LoadedModelAsset | null> {
  if (vehicleCache.has(id)) return vehicleCache.get(id) ?? null;
  const gltf = await tryLoadGLB(`./models/vehicles/${id}.glb`);
  if (!gltf) {
    vehicleCache.set(id, null);
    return null;
  }
  normalizeModel(gltf.scene, targetLength, undefined);
  const asset: LoadedModelAsset = { scene: gltf.scene, animations: gltf.animations };
  vehicleCache.set(id, asset);
  return asset;
}

/**
 * Attempts to load an external rigged GLB zombie from `./models/zombies/<archetype>.glb`.
 * Returns `null` if the file is not present so the game seamlessly uses the procedural rig.
 */
export async function loadZombieGLB(archetype: ZombieArchetype, targetHeight = 1.78): Promise<LoadedModelAsset | null> {
  if (zombieCache.has(archetype)) return zombieCache.get(archetype) ?? null;
  const gltf = await tryLoadGLB(`./models/zombies/${archetype}.glb`);
  if (!gltf) {
    zombieCache.set(archetype, null);
    return null;
  }
  normalizeModel(gltf.scene, undefined, targetHeight);
  const asset: LoadedModelAsset = { scene: gltf.scene, animations: gltf.animations };
  zombieCache.set(archetype, asset);
  return asset;
}

export function getCachedZombieGLB(archetype: ZombieArchetype): LoadedModelAsset | null {
  return zombieCache.get(archetype) ?? null;
}

const obstacleCache = new Map<string, LoadedModelAsset | null>();

export async function loadObstacleGLB(
  name: string,
  targetLength?: number,
  targetHeight?: number
): Promise<LoadedModelAsset | null> {
  if (obstacleCache.has(name)) return obstacleCache.get(name) ?? null;
  const gltf = await tryLoadGLB(`./models/obstacles/${name}.glb`);
  if (!gltf) {
    obstacleCache.set(name, null);
    return null;
  }
  normalizeModel(gltf.scene, targetLength, targetHeight);
  const asset: LoadedModelAsset = { scene: gltf.scene, animations: gltf.animations };
  obstacleCache.set(name, asset);
  return asset;
}

export function getCachedObstacleGLB(name: string): LoadedModelAsset | null {
  return obstacleCache.get(name) ?? null;
}

/**
 * Preloads any available GLB assets without blocking startup or throwing on missing files.
 */
export async function preloadOptionalGLBAssets(vehicleId: VehicleId): Promise<void> {
  await Promise.allSettled([
    loadVehicleGLB(vehicleId),
    loadZombieGLB('runner'),
    loadZombieGLB('brute'),
    loadZombieGLB('leaper'),
    loadZombieGLB('volatile'),
    loadZombieGLB('riot'),
    loadObstacleGLB('civilian_cars', 4.6),
    loadObstacleGLB('beans_can', undefined, 0.95),
  ]);
}
