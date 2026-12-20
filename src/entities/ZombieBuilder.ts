import * as THREE from 'three';
import { ZOMBIES } from '../core/Constants';
import type { ZombieArchetype, ZombieData } from '../core/Types';
import type { ProceduralTextureLibrary } from '../graphics/ProceduralTextures';

export interface ZombieRig {
  root: THREE.Group;
  torso: THREE.Group;
  head: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  skinMat: THREE.MeshStandardMaterial;
  clothMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshBasicMaterial;
  dispose(): void;
}

export function buildZombieRig(
  archetype: ZombieArchetype,
  textures: ProceduralTextureLibrary
): ZombieRig {
  const cfg = ZOMBIES[archetype];
  const root = new THREE.Group();
  root.scale.setScalar(cfg.scale);

  const skinMat = new THREE.MeshStandardMaterial({
    color: cfg.skinColor,
    map: textures.zombieSkin,
    roughness: 0.78,
    metalness: 0.05,
  });

  const clothMat = new THREE.MeshStandardMaterial({
    color: cfg.clothColor,
    roughness: 0.9,
    metalness: archetype === 'riot' ? 0.55 : 0.08,
  });

  const eyeMat = new THREE.MeshBasicMaterial({
    color: cfg.eyeColor,
  });

  // Torso group
  const torso = new THREE.Group();
  torso.position.y = 1.05;
  root.add(torso);

  const chestW = archetype === 'brute' ? 0.68 : archetype === 'riot' ? 0.56 : 0.46;
  const chest = new THREE.Mesh(new THREE.BoxGeometry(chestW, 0.64, 0.3), clothMat);
  chest.castShadow = true;
  torso.add(chest);

  // Archetype silhouettes
  if (archetype === 'riot') {
    const vestMat = new THREE.MeshStandardMaterial({ color: 0x202730, roughness: 0.4, metalness: 0.7 });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(chestW + 0.06, 0.52, 0.36), vestMat);
    plate.position.y = 0.04;
    torso.add(plate);
  } else if (archetype === 'volatile') {
    // Glowing toxic blister sacs
    const sacMat = new THREE.MeshBasicMaterial({ color: 0xa3e635 });
    for (const [sx, sy, sz] of [
      [-0.14, 0.1, 0.16],
      [0.16, -0.05, 0.15],
      [0.0, 0.18, -0.17],
    ]) {
      const sac = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), sacMat);
      sac.position.set(sx, sy, sz);
      torso.add(sac);
    }
  } else if (archetype === 'brute') {
    const padGeo = new THREE.BoxGeometry(0.28, 0.24, 0.32);
    for (const sx of [-0.42, 0.42]) {
      const pad = new THREE.Mesh(padGeo, clothMat);
      pad.position.set(sx, 0.22, 0);
      torso.add(pad);
    }
  }

  // Head + glowing eyes (reads crisply in night/storm biomes)
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), skinMat);
  head.position.set(0, 0.5, 0.03);
  head.castShadow = true;
  torso.add(head);

  if (archetype === 'riot') {
    const helmetMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.3, metalness: 0.75 });
    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.38), helmetMat);
    helmet.position.set(0, 0.08, 0);
    head.add(helmet);
  }

  for (const ex of [-0.075, 0.075]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.04), eyeMat);
    eye.position.set(ex, 0.04, 0.16);
    head.add(eye);
  }

  // Arms
  const armGeo = new THREE.BoxGeometry(archetype === 'brute' ? 0.22 : 0.15, 0.62, 0.16);
  armGeo.translate(0, -0.25, 0);
  const leftArm = new THREE.Mesh(armGeo, skinMat);
  leftArm.position.set(-chestW * 0.5 - 0.09, 0.24, 0);
  leftArm.castShadow = true;
  torso.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, skinMat);
  rightArm.position.set(chestW * 0.5 + 0.09, 0.24, 0);
  rightArm.castShadow = true;
  torso.add(rightArm);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.18, 0.72, 0.18);
  legGeo.translate(0, -0.36, 0);
  const leftLeg = new THREE.Mesh(legGeo, clothMat);
  leftLeg.position.set(-0.14, 0.74, 0);
  leftLeg.castShadow = true;
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, clothMat);
  rightLeg.position.set(0.14, 0.74, 0);
  rightLeg.castShadow = true;
  root.add(rightLeg);

  return {
    root,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    skinMat,
    clothMat,
    eyeMat,
    dispose() {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    },
  };
}

export function animateZombieRig(rig: ZombieRig, data: ZombieData, time: number, playerRoll: number): void {
  const phase = time * 11 + data.animPhase;
  rig.root.position.set(data.x, data.y, data.z);

  if (data.hitFlash > 0) {
    rig.skinMat.emissive.setHex(0xff5533);
    rig.skinMat.emissiveIntensity = data.hitFlash * 1.6;
  } else if (data.stunTimer > 0) {
    rig.skinMat.emissive.setHex(0x38bdf8);
    rig.skinMat.emissiveIntensity = 0.85;
  } else {
    rig.skinMat.emissive.setHex(0x000000);
    rig.skinMat.emissiveIntensity = 0;
  }

  if (data.state === 'SPRINTING') {
    rig.root.rotation.set(0.28, 0, Math.sin(phase * 0.5) * 0.08);
    rig.leftLeg.rotation.x = Math.sin(phase) * 0.85;
    rig.rightLeg.rotation.x = -Math.sin(phase) * 0.85;
    rig.leftArm.rotation.x = -1.1 + Math.sin(phase) * 0.4;
    rig.rightArm.rotation.x = -1.1 - Math.sin(phase) * 0.4;
    rig.torso.position.y = 1.05 + Math.abs(Math.sin(phase)) * 0.09;
    rig.head.rotation.x = -0.15;
  } else if (data.state === 'LEAPING') {
    rig.root.rotation.set(0.95, 0, 0);
    rig.leftArm.rotation.x = -2.2;
    rig.rightArm.rotation.x = -2.2;
    rig.leftLeg.rotation.x = 0.7;
    rig.rightLeg.rotation.x = 0.5;
  } else if (data.state === 'CLINGING') {
    const thrash = Math.sin(phase * 1.35);
    const faceY = data.side === 'left' ? Math.PI * 0.5 : data.side === 'right' ? -Math.PI * 0.5 : Math.PI;
    rig.root.rotation.set(0, faceY, playerRoll * 0.4 + thrash * 0.08);
    rig.torso.position.y = 0.92 + Math.abs(thrash) * 0.06;
    rig.leftArm.rotation.x = -1.65 + thrash * 0.55;
    rig.rightArm.rotation.x = -1.65 - thrash * 0.55;
    rig.leftLeg.rotation.x = 0.35 + thrash * 0.28;
    rig.rightLeg.rotation.x = 0.35 - thrash * 0.28;
    rig.head.rotation.x = 0.15 + thrash * 0.18;
  } else if (data.state === 'RAGDOLL_LAUNCHED') {
    rig.root.rotation.x += 0.24;
    rig.root.rotation.z += 0.18;
    rig.leftArm.rotation.x = -2.4;
    rig.rightArm.rotation.x = -1.9;
  }
}
