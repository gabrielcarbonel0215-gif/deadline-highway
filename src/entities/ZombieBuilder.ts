import * as THREE from 'three';
import { ZOMBIES } from '../core/Constants';
import type { ZombieArchetype, ZombieData } from '../core/Types';
import {
  buildOrganicLimb,
  buildSculptedSkull,
  buildSculptedTorso,
} from '../graphics/MeshSculptor';
import type { ProceduralTextureLibrary } from '../graphics/ProceduralTextures';

export interface ZombieRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Mesh;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  skinMat: THREE.MeshStandardMaterial;
  clothMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshBasicMaterial;
  shadowDisc: THREE.Mesh;
  dispose(): void;
}

interface CachedZombieGeos {
  shoulderW: number;
  waistW: number;
  torsoH: number;
  upperArmLen: number;
  foreArmLen: number;
  thighLen: number;
  shinLen: number;
  hipGeo: THREE.BufferGeometry;
  torsoGeo: THREE.BufferGeometry;
  neckGeo: THREE.BufferGeometry;
  skullGeo: THREE.BufferGeometry;
  jawGeo: THREE.BufferGeometry;
  eyeGeo: THREE.BufferGeometry;
  upperArmGeo: THREE.BufferGeometry;
  foreArmGeo: THREE.BufferGeometry;
  handGeo: THREE.BufferGeometry;
  thighGeo: THREE.BufferGeometry;
  shinGeo: THREE.BufferGeometry;
  bootGeo: THREE.BufferGeometry;
  vestGeo?: THREE.BufferGeometry;
  sacGeos?: THREE.BufferGeometry[];
  padGeo?: THREE.BufferGeometry;
  helmetGeo?: THREE.BufferGeometry;
  visorGeo?: THREE.BufferGeometry;
}

const geoCache = new Map<ZombieArchetype, CachedZombieGeos>();
let sharedShadowGeo: THREE.PlaneGeometry | null = null;
let sharedShadowMat: THREE.MeshBasicMaterial | null = null;
let sharedBootMat: THREE.MeshStandardMaterial | null = null;
let sharedVestMat: THREE.MeshStandardMaterial | null = null;
let sharedSacMat: THREE.MeshStandardMaterial | null = null;
let sharedHelmetMat: THREE.MeshStandardMaterial | null = null;
let sharedVisorMat: THREE.MeshPhysicalMaterial | null = null;

function ensureSharedMats(textures: ProceduralTextureLibrary): void {
  if (!sharedShadowGeo) {
    sharedShadowGeo = new THREE.PlaneGeometry(1.15, 1.15);
    sharedShadowGeo.rotateX(-Math.PI / 2);
  }
  if (!sharedShadowMat) {
    sharedShadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
  }
  if (!sharedBootMat) {
    sharedBootMat = new THREE.MeshStandardMaterial({
      color: 0x1d1a18,
      roughness: 0.88,
      metalness: 0.1,
    });
  }
  if (!sharedVestMat) {
    sharedVestMat = new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 0.48, metalness: 0.55 });
  }
  if (!sharedSacMat) {
    sharedSacMat = new THREE.MeshStandardMaterial({
      color: 0x7da42b,
      emissive: 0x65a30d,
      emissiveIntensity: 0.65,
      roughness: 0.35,
    });
  }
  if (!sharedHelmetMat) {
    sharedHelmetMat = new THREE.MeshStandardMaterial({ color: 0x192028, roughness: 0.32, metalness: 0.68 });
  }
  if (!sharedVisorMat) {
    sharedVisorMat = new THREE.MeshPhysicalMaterial({
      color: 0x0a1017,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
  }
}

function getCachedGeos(archetype: ZombieArchetype): CachedZombieGeos {
  const existing = geoCache.get(archetype);
  if (existing) return existing;

  const isBrute = archetype === 'brute';
  const isLeaper = archetype === 'leaper';
  const isRiot = archetype === 'riot';
  const isVolatile = archetype === 'volatile';

  const shoulderW = isBrute ? 0.34 : isRiot ? 0.27 : isLeaper ? 0.21 : 0.235;
  const waistW = isBrute ? 0.23 : isLeaper ? 0.14 : 0.155;
  const torsoH = isBrute ? 0.64 : isLeaper ? 0.56 : 0.59;
  const torsoD = isBrute ? 0.22 : isLeaper ? 0.14 : 0.155;

  const hipGeo = new THREE.SphereGeometry(waistW * 0.92, 10, 8);
  hipGeo.scale(1.1, 0.7, 0.88);
  const torsoGeo = buildSculptedTorso(torsoH, shoulderW, waistW, torsoD, isLeaper ? 0.11 : 0.055);
  const neckGeo = new THREE.CylinderGeometry(0.052, 0.068, 0.13, 8);
  const skullGeo = buildSculptedSkull();
  skullGeo.scale(0.88, 0.94, 0.9);
  const jawGeo = new THREE.SphereGeometry(0.082, 10, 7);
  jawGeo.scale(0.86, 0.5, 1.04);
  const eyeGeo = new THREE.SphereGeometry(0.016, 6, 5);

  const upperArmLen = isLeaper ? 0.4 : isBrute ? 0.41 : 0.34;
  const foreArmLen = isLeaper ? 0.38 : isBrute ? 0.37 : 0.31;
  const armR = isBrute ? 0.094 : isLeaper ? 0.048 : 0.054;
  const upperArmGeo = buildOrganicLimb(upperArmLen, armR * 1.16, armR, armR * 0.76, 9);
  const foreArmGeo = buildOrganicLimb(foreArmLen, armR * 0.82, armR * 0.7, armR * 0.54, 9);
  const handGeo = new THREE.SphereGeometry(armR * 0.74, 7, 5);
  handGeo.scale(0.78, 1.38, 0.52);

  const thighLen = isBrute ? 0.46 : isLeaper ? 0.45 : 0.44;
  const shinLen = isBrute ? 0.45 : isLeaper ? 0.44 : 0.43;
  const legR = isBrute ? 0.11 : isLeaper ? 0.064 : 0.072;
  const thighGeo = buildOrganicLimb(thighLen, legR * 1.2, legR, legR * 0.74, 9);
  const shinGeo = buildOrganicLimb(shinLen, legR * 0.76, legR * 0.84, legR * 0.6, 9);
  const bootGeo = new THREE.SphereGeometry(0.084, 8, 6);
  bootGeo.scale(0.8, 0.6, 1.68);

  const entry: CachedZombieGeos = {
    shoulderW,
    waistW,
    torsoH,
    upperArmLen,
    foreArmLen,
    thighLen,
    shinLen,
    hipGeo,
    torsoGeo,
    neckGeo,
    skullGeo,
    jawGeo,
    eyeGeo,
    upperArmGeo,
    foreArmGeo,
    handGeo,
    thighGeo,
    shinGeo,
    bootGeo,
  };

  if (isRiot) {
    const vestGeo = new THREE.SphereGeometry(shoulderW * 0.96, 12, 8, 0, Math.PI * 2, 0.35, 1.5);
    vestGeo.scale(1.06, 1.12, 0.78);
    entry.vestGeo = vestGeo;
    entry.helmetGeo = new THREE.SphereGeometry(0.165, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
    entry.visorGeo = new THREE.CylinderGeometry(0.16, 0.155, 0.11, 12, 1, true, -Math.PI * 0.35, Math.PI * 0.7);
  } else if (isVolatile) {
    entry.sacGeos = [0.08, 0.07, 0.095, 0.065].map((sr) => {
      const g = new THREE.SphereGeometry(sr, 8, 6);
      g.scale(1.15, 0.85, 0.9);
      return g;
    });
  } else if (isBrute) {
    const padGeo = new THREE.SphereGeometry(0.16, 10, 8);
    padGeo.scale(1.15, 0.82, 0.95);
    entry.padGeo = padGeo;
  }

  geoCache.set(archetype, entry);
  return entry;
}

/**
 * Pre-generates all sculpted zombie geometry caches & shared materials at startup
 * so spawning zombies mid-run causes zero vertex-generation spikes.
 */
export function prewarmZombieCache(textures: ProceduralTextureLibrary): void {
  ensureSharedMats(textures);
  const archetypes = Object.keys(ZOMBIES) as ZombieArchetype[];
  for (const a of archetypes) getCachedGeos(a);
}

export function buildZombieRig(
  archetype: ZombieArchetype,
  textures: ProceduralTextureLibrary
): ZombieRig {
  ensureSharedMats(textures);
  const g = getCachedGeos(archetype);
  const cfg = ZOMBIES[archetype];
  const root = new THREE.Group();
  root.scale.setScalar(cfg.scale);

  // Only skin, cloth, and eye materials are per-instance (for hit-flash / EMP tinting)
  const skinMat = new THREE.MeshStandardMaterial({
    color: cfg.skinColor,
    map: textures.zombieSkin.map,
    normalMap: textures.zombieSkin.normalMap,
    roughnessMap: textures.zombieSkin.roughnessMap,
    roughness: 0.85,
    metalness: 0.04,
  });

  const clothMat = new THREE.MeshStandardMaterial({
    color: cfg.clothColor,
    map: textures.zombieCloth,
    roughness: 0.92,
    metalness: archetype === 'riot' ? 0.35 : 0.05,
  });

  const eyeMat = new THREE.MeshBasicMaterial({
    color: cfg.eyeColor,
  });

  // Pelvis root
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.9;
  root.add(pelvis);

  const hipMesh = new THREE.Mesh(g.hipGeo, clothMat);
  hipMesh.castShadow = true;
  pelvis.add(hipMesh);

  // Sculpted hunched torso
  const torso = new THREE.Group();
  torso.position.y = 0.32;
  pelvis.add(torso);

  const torsoMesh = new THREE.Mesh(g.torsoGeo, clothMat);
  torsoMesh.castShadow = true;
  torso.add(torsoMesh);

  // Archetype organic silhouette details (cached geometries & shared materials)
  if (archetype === 'riot' && g.vestGeo) {
    const vest = new THREE.Mesh(g.vestGeo, sharedVestMat!);
    vest.position.set(0, 0.04, 0.03);
    torso.add(vest);
  } else if (archetype === 'volatile' && g.sacGeos) {
    const positions: [number, number, number][] = [
      [-0.12, 0.1, 0.14],
      [0.14, -0.02, 0.13],
      [0.02, 0.18, -0.14],
      [-0.1, -0.08, -0.13],
    ];
    for (let i = 0; i < positions.length; i++) {
      const [sx, sy, sz] = positions[i];
      const sac = new THREE.Mesh(g.sacGeos[i], sharedSacMat!);
      sac.position.set(sx, sy, sz);
      torso.add(sac);
    }
  } else if (archetype === 'brute' && g.padGeo) {
    for (const sx of [-1, 1]) {
      const pad = new THREE.Mesh(g.padGeo, skinMat);
      pad.position.set(sx * (g.shoulderW + 0.04), 0.16, 0.02);
      torso.add(pad);
    }
  }

  // Neck + sculpted head + articulated jaw
  const neck = new THREE.Mesh(g.neckGeo, skinMat);
  neck.position.set(0, g.torsoH * 0.5 + 0.02, 0.05);
  neck.rotation.x = 0.25;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.set(0, g.torsoH * 0.5 + 0.16, 0.09);
  torso.add(head);

  const skullMesh = new THREE.Mesh(g.skullGeo, skinMat);
  skullMesh.castShadow = true;
  head.add(skullMesh);

  // Articulated lower jaw (creepy open-mouth snarl)
  const jaw = new THREE.Mesh(g.jawGeo, skinMat);
  jaw.position.set(0, -0.1, 0.065);
  jaw.rotation.x = 0.32;
  head.add(jaw);

  // Recessed sunken glowing irises inside sockets (small, realistic)
  for (const ex of [-0.048, 0.048]) {
    const eye = new THREE.Mesh(g.eyeGeo, eyeMat);
    eye.position.set(ex, 0.015, 0.118);
    head.add(eye);
  }

  if (archetype === 'riot' && g.helmetGeo && g.visorGeo) {
    const dome = new THREE.Mesh(g.helmetGeo, sharedHelmetMat!);
    dome.position.set(0, 0.03, 0);
    head.add(dome);
    const visor = new THREE.Mesh(g.visorGeo, sharedVisorMat!);
    visor.position.set(0, 0.01, 0.015);
    head.add(visor);
  }

  const buildArm = (sx: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * (g.shoulderW + 0.025), g.torsoH * 0.34, 0.03);
    torso.add(shoulder);

    const upper = new THREE.Mesh(g.upperArmGeo, clothMat);
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -g.upperArmLen + 0.02;
    shoulder.add(elbow);

    const fore = new THREE.Mesh(g.foreArmGeo, skinMat);
    fore.castShadow = true;
    elbow.add(fore);

    const hand = new THREE.Mesh(g.handGeo, skinMat);
    hand.position.y = -g.foreArmLen - 0.03;
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const lArm = buildArm(-1);
  const rArm = buildArm(1);

  const buildLeg = (sx: number) => {
    const hip = new THREE.Group();
    hip.position.set(sx * (g.waistW * 0.72), -0.02, 0);
    pelvis.add(hip);

    const thigh = new THREE.Mesh(g.thighGeo, clothMat);
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -g.thighLen + 0.02;
    hip.add(knee);

    const shin = new THREE.Mesh(g.shinGeo, clothMat);
    shin.castShadow = true;
    knee.add(shin);

    const boot = new THREE.Mesh(g.bootGeo, sharedBootMat!);
    boot.position.set(0, -g.shinLen, 0.045);
    knee.add(boot);

    return { hip, knee };
  };

  const lLeg = buildLeg(-1);
  const rLeg = buildLeg(1);

  const shadowDisc = new THREE.Mesh(sharedShadowGeo!, sharedShadowMat!);
  shadowDisc.position.set(0, 0.028, 0);
  root.add(shadowDisc);

  return {
    root,
    pelvis,
    torso,
    head,
    jaw,
    leftShoulder: lArm.shoulder,
    leftElbow: lArm.elbow,
    rightShoulder: rArm.shoulder,
    rightElbow: rArm.elbow,
    leftHip: lLeg.hip,
    leftKnee: lLeg.knee,
    rightHip: rLeg.hip,
    rightKnee: rLeg.knee,
    skinMat,
    clothMat,
    eyeMat,
    shadowDisc,
    dispose() {
      // Only dispose per-instance materials; geometries & shared materials live in module cache
      skinMat.dispose();
      clothMat.dispose();
      eyeMat.dispose();
    },
  };
}

export function animateZombieRig(
  rig: ZombieRig,
  data: ZombieData,
  time: number,
  inVehicleLocalSpace: boolean
): void {
  const phase = time * 11.5 + data.animPhase;
  if (!inVehicleLocalSpace) {
    rig.root.position.set(data.x, data.y, data.z);
    // Keep AO shadow pinned on road surface directly beneath leaping zombie!
    rig.shadowDisc.visible = true;
    rig.shadowDisc.position.y = Math.max(-data.y + 0.028, -3.5);
    const heightScale = Math.max(0.45, 1.0 - data.y * 0.22);
    rig.shadowDisc.scale.setScalar(heightScale);
  } else {
    rig.shadowDisc.visible = false;
  }

  // Hit flash / stun tint matched to warm desert palette (no flat neon cyan!)
  if (data.hitFlash > 0) {
    rig.skinMat.emissive.setHex(0xb82b18);
    rig.skinMat.emissiveIntensity = data.hitFlash * 0.95;
  } else if (data.stunTimer > 0) {
    rig.skinMat.emissive.setHex(0xd97706);
    rig.skinMat.emissiveIntensity = 0.26;
  } else {
    rig.skinMat.emissive.setHex(0x000000);
    rig.skinMat.emissiveIntensity = 0;
  }

  if (data.state === 'SPRINTING') {
    const stride = Math.sin(phase);
    rig.root.rotation.set(0, data.facingYaw, 0);
    rig.pelvis.position.y = 0.8 + Math.abs(Math.cos(phase)) * 0.08;
    rig.torso.rotation.set(0.36, stride * 0.14, stride * 0.08);
    rig.head.rotation.set(-0.28 + Math.sin(phase * 0.5) * 0.08, -stride * 0.12, 0);
    rig.jaw.rotation.x = 0.25 + Math.abs(Math.sin(phase * 1.2)) * 0.3;

    rig.leftHip.rotation.x = -stride * 0.82;
    rig.leftKnee.rotation.x = Math.max(0.15, stride * 0.95);
    rig.rightHip.rotation.x = stride * 0.82;
    rig.rightKnee.rotation.x = Math.max(0.15, -stride * 0.95);

    rig.leftShoulder.rotation.set(-0.95 + stride * 0.45, 0, -0.18);
    rig.leftElbow.rotation.x = -0.65;
    rig.rightShoulder.rotation.set(-0.95 - stride * 0.45, 0, 0.18);
    rig.rightElbow.rotation.x = -0.65;
  } else if (data.state === 'CROUCHING') {
    // Visible spring-loaded anticipation before leap!
    rig.root.rotation.set(0, data.facingYaw, 0);
    rig.pelvis.position.y = 0.54;
    rig.torso.rotation.set(0.62, 0, 0);
    rig.head.rotation.set(-0.55, 0, 0);
    rig.jaw.rotation.x = 0.55;

    rig.leftHip.rotation.x = -1.15;
    rig.leftKnee.rotation.x = 1.65;
    rig.rightHip.rotation.x = -1.15;
    rig.rightKnee.rotation.x = 1.65;

    rig.leftShoulder.rotation.set(0.65, 0, -0.35);
    rig.leftElbow.rotation.x = -0.5;
    rig.rightShoulder.rotation.set(0.65, 0, 0.35);
    rig.rightElbow.rotation.x = -0.5;
  } else if (data.state === 'LEAPING') {
    // Stretched dive aligned along parabolic leap arc
    const u = Math.min(1, data.leapElapsed / Math.max(0.05, data.leapDuration));
    const pitchAlongArc = THREE.MathUtils.lerp(0.65, 1.38, u);
    rig.root.rotation.set(0, data.facingYaw, 0);
    rig.pelvis.position.y = 0.84;
    rig.torso.rotation.set(pitchAlongArc, 0, 0);
    rig.head.rotation.set(-0.6, 0, 0);
    rig.jaw.rotation.x = 0.58;

    rig.leftShoulder.rotation.set(-2.3, 0, -0.22);
    rig.leftElbow.rotation.x = -0.25;
    rig.rightShoulder.rotation.set(-2.3, 0, 0.22);
    rig.rightElbow.rotation.x = -0.25;

    rig.leftHip.rotation.x = 0.55;
    rig.leftKnee.rotation.x = 0.45;
    rig.rightHip.rotation.x = 0.3;
    rig.rightKnee.rotation.x = 0.65;
  } else if (data.state === 'CLINGING') {
    // Parented directly to vehicleRig.bodyGroup: wind-swept, hunched grip against frame
    const pound = Math.sin(phase * 1.5);
    const windWhip = Math.sin(phase * 2.4) * 0.1;
    const faceY = data.side === 'left' ? Math.PI * 0.5 : data.side === 'right' ? -Math.PI * 0.5 : Math.PI;
    const windLean = data.side === 'left' ? 0.24 : data.side === 'right' ? -0.24 : 0;
    rig.root.rotation.set(0, faceY, windLean * 0.45);
    rig.pelvis.position.y = 0.5 + Math.abs(pound) * 0.04;
    rig.torso.rotation.set(0.46, pound * 0.16, windLean + windWhip);
    rig.head.rotation.set(-0.18 + pound * 0.14, 0, pound * 0.1);
    rig.jaw.rotation.x = 0.35 + Math.abs(pound) * 0.28;

    // Hands grabbing window frame / hood edge with bent elbows
    rig.leftShoulder.rotation.set(-1.75 + pound * 0.32, 0, -0.32);
    rig.leftElbow.rotation.x = -1.05;
    rig.rightShoulder.rotation.set(-1.75 - pound * 0.32, 0, 0.32);
    rig.rightElbow.rotation.x = -1.05;

    // Legs trailing back from highway wind
    rig.leftHip.rotation.x = 0.62 + pound * 0.2;
    rig.leftKnee.rotation.x = 0.92;
    rig.rightHip.rotation.x = 0.48 - pound * 0.2;
    rig.rightKnee.rotation.x = 1.05;
  } else if (data.state === 'RAGDOLL_LAUNCHED') {
    // Dynamic multi-axis tumble with flailing limbs (no frozen plastic statue!)
    const flail = Math.sin(phase * 2.2);
    rig.root.rotation.x += 0.28;
    rig.root.rotation.z += 0.21;
    rig.root.rotation.y += 0.14;
    rig.torso.rotation.set(flail * 0.35, 0, flail * 0.22);
    rig.leftShoulder.rotation.set(-2.2 + flail * 0.8, 0, -0.4);
    rig.rightShoulder.rotation.set(-1.6 - flail * 0.8, 0, 0.4);
    rig.leftHip.rotation.x = 0.6 + flail * 0.65;
    rig.leftKnee.rotation.x = 0.9;
    rig.rightHip.rotation.x = -0.4 - flail * 0.65;
    rig.rightKnee.rotation.x = 1.1;
  }
}
