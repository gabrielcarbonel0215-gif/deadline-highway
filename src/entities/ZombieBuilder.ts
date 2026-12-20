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

export function buildZombieRig(
  archetype: ZombieArchetype,
  textures: ProceduralTextureLibrary
): ZombieRig {
  const cfg = ZOMBIES[archetype];
  const root = new THREE.Group();
  root.scale.setScalar(cfg.scale);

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

  const darkBootMat = new THREE.MeshStandardMaterial({
    color: 0x1d1a18,
    roughness: 0.88,
    metalness: 0.1,
  });

  const eyeMat = new THREE.MeshBasicMaterial({
    color: cfg.eyeColor,
  });

  const isBrute = archetype === 'brute';
  const isLeaper = archetype === 'leaper';
  const isRiot = archetype === 'riot';
  const isVolatile = archetype === 'volatile';

  const shoulderW = isBrute ? 0.31 : isRiot ? 0.25 : 0.22;
  const waistW = isBrute ? 0.22 : 0.155;
  const torsoH = isBrute ? 0.62 : 0.56;
  const torsoD = isBrute ? 0.2 : 0.15;

  // Pelvis root
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.84;
  root.add(pelvis);

  const hipGeo = new THREE.SphereGeometry(waistW * 0.95, 12, 10);
  hipGeo.scale(1.12, 0.72, 0.9);
  const hipMesh = new THREE.Mesh(hipGeo, clothMat);
  hipMesh.castShadow = true;
  pelvis.add(hipMesh);

  // Sculpted hunched torso
  const torso = new THREE.Group();
  torso.position.y = 0.3;
  pelvis.add(torso);

  const torsoGeo = buildSculptedTorso(torsoH, shoulderW, waistW, torsoD, isLeaper ? 0.095 : 0.06);
  const torsoMesh = new THREE.Mesh(torsoGeo, clothMat);
  torsoMesh.castShadow = true;
  torso.add(torsoMesh);

  // Archetype organic silhouette details (zero cubes!)
  if (isRiot) {
    const vestMat = new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 0.48, metalness: 0.55 });
    const vestGeo = new THREE.SphereGeometry(shoulderW * 0.96, 14, 10, 0, Math.PI * 2, 0.35, 1.5);
    vestGeo.scale(1.06, 1.12, 0.78);
    const vest = new THREE.Mesh(vestGeo, vestMat);
    vest.position.set(0, 0.04, 0.03);
    torso.add(vest);
  } else if (isVolatile) {
    // Organic asymmetric glowing pustule sacs (controlled intensity, no neon blowout)
    const sacMat = new THREE.MeshStandardMaterial({
      color: 0x7da42b,
      emissive: 0x65a30d,
      emissiveIntensity: 0.65,
      roughness: 0.35,
    });
    for (const [sx, sy, sz, sr] of [
      [-0.12, 0.1, 0.14, 0.08],
      [0.14, -0.02, 0.13, 0.07],
      [0.02, 0.18, -0.14, 0.095],
      [-0.1, -0.08, -0.13, 0.065],
    ]) {
      const sac = new THREE.Mesh(new THREE.SphereGeometry(sr, 10, 8), sacMat);
      sac.scale.set(1.15, 0.85, 0.9);
      sac.position.set(sx, sy, sz);
      torso.add(sac);
    }
  } else if (isBrute) {
    // Rounded sculpted shoulder muscles/pads
    const padGeo = new THREE.SphereGeometry(0.16, 12, 10);
    padGeo.scale(1.15, 0.82, 0.95);
    for (const sx of [-1, 1]) {
      const pad = new THREE.Mesh(padGeo, skinMat);
      pad.position.set(sx * (shoulderW + 0.04), 0.16, 0.02);
      torso.add(pad);
    }
  }

  // Neck + sculpted head + articulated jaw
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.075, 0.12, 10), skinMat);
  neck.position.set(0, torsoH * 0.5 + 0.02, 0.05);
  neck.rotation.x = 0.25;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.set(0, torsoH * 0.5 + 0.16, 0.09);
  torso.add(head);

  const skullMesh = new THREE.Mesh(buildSculptedSkull(), skinMat);
  skullMesh.castShadow = true;
  head.add(skullMesh);

  // Articulated lower jaw (creepy open-mouth snarl)
  const jawGeo = new THREE.SphereGeometry(0.095, 12, 8);
  jawGeo.scale(0.88, 0.52, 1.08);
  const jaw = new THREE.Mesh(jawGeo, skinMat);
  jaw.position.set(0, -0.1, 0.065);
  jaw.rotation.x = 0.32;
  head.add(jaw);

  // Recessed sunken glowing irises inside sockets (small, realistic)
  for (const ex of [-0.048, 0.048]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), eyeMat);
    eye.position.set(ex, 0.015, 0.118);
    head.add(eye);
  }

  if (isRiot) {
    const helmetMat = new THREE.MeshStandardMaterial({ color: 0x192028, roughness: 0.32, metalness: 0.68 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), helmetMat);
    dome.position.set(0, 0.03, 0);
    head.add(dome);
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.155, 0.11, 14, 1, true, -Math.PI * 0.35, Math.PI * 0.7),
      new THREE.MeshPhysicalMaterial({ color: 0x0a1017, roughness: 0.08, clearcoat: 1.0, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    visor.position.set(0, 0.01, 0.015);
    head.add(visor);
  }

  // Arms: upper arm + forearm + tapered hand
  const upperArmLen = isLeaper ? 0.36 : isBrute ? 0.38 : 0.31;
  const foreArmLen = isLeaper ? 0.34 : isBrute ? 0.35 : 0.29;
  const armR = isBrute ? 0.088 : 0.056;
  const upperArmGeo = buildOrganicLimb(upperArmLen, armR * 1.15, armR, armR * 0.78);
  const foreArmGeo = buildOrganicLimb(foreArmLen, armR * 0.84, armR * 0.72, armR * 0.56);
  const handGeo = new THREE.SphereGeometry(armR * 0.78, 8, 6);
  handGeo.scale(0.8, 1.35, 0.55);

  const buildArm = (sx: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * (shoulderW + 0.025), torsoH * 0.34, 0.03);
    torso.add(shoulder);

    const upper = new THREE.Mesh(upperArmGeo, clothMat);
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -upperArmLen + 0.02;
    shoulder.add(elbow);

    const fore = new THREE.Mesh(foreArmGeo, skinMat);
    fore.castShadow = true;
    elbow.add(fore);

    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -foreArmLen - 0.03;
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const lArm = buildArm(-1);
  const rArm = buildArm(1);

  // Legs: thigh + calf + sculpted boot
  const thighLen = isBrute ? 0.43 : 0.4;
  const shinLen = isBrute ? 0.42 : 0.4;
  const legR = isBrute ? 0.105 : 0.074;
  const thighGeo = buildOrganicLimb(thighLen, legR * 1.18, legR, legR * 0.76);
  const shinGeo = buildOrganicLimb(shinLen, legR * 0.78, legR * 0.84, legR * 0.62);
  const bootGeo = new THREE.SphereGeometry(0.088, 10, 8);
  bootGeo.scale(0.82, 0.62, 1.65);

  const buildLeg = (sx: number) => {
    const hip = new THREE.Group();
    hip.position.set(sx * (waistW * 0.72), -0.02, 0);
    pelvis.add(hip);

    const thigh = new THREE.Mesh(thighGeo, clothMat);
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -thighLen + 0.02;
    hip.add(knee);

    const shin = new THREE.Mesh(shinGeo, clothMat);
    shin.castShadow = true;
    knee.add(shin);

    const boot = new THREE.Mesh(bootGeo, darkBootMat);
    boot.position.set(0, -shinLen, 0.045);
    knee.add(boot);

    return { hip, knee };
  };

  const lLeg = buildLeg(-1);
  const rLeg = buildLeg(1);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.92),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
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

  // Hit flash / EMP stun tint
  if (data.hitFlash > 0) {
    rig.skinMat.emissive.setHex(0xb82b18);
    rig.skinMat.emissiveIntensity = data.hitFlash * 1.1;
  } else if (data.stunTimer > 0) {
    rig.skinMat.emissive.setHex(0x38bdf8);
    rig.skinMat.emissiveIntensity = 0.55;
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
    // Parented directly to vehicleRig.bodyGroup: rotates/rolls perfectly with the car!
    const pound = Math.sin(phase * 1.45);
    const faceY = data.side === 'left' ? Math.PI * 0.5 : data.side === 'right' ? -Math.PI * 0.5 : Math.PI;
    rig.root.rotation.set(0, faceY, 0);
    rig.pelvis.position.y = 0.56 + Math.abs(pound) * 0.04;
    rig.torso.rotation.set(0.26, pound * 0.14, pound * 0.08);
    rig.head.rotation.set(-0.08 + pound * 0.12, 0, pound * 0.09);
    rig.jaw.rotation.x = 0.35 + Math.abs(pound) * 0.26;

    // Hands grabbing window frame / hood edge with bent elbows
    rig.leftShoulder.rotation.set(-1.6 + pound * 0.4, 0, -0.28);
    rig.leftElbow.rotation.x = -0.95;
    rig.rightShoulder.rotation.set(-1.6 - pound * 0.4, 0, 0.28);
    rig.rightElbow.rotation.x = -0.95;

    // Legs braced/dangling against door panel
    rig.leftHip.rotation.x = 0.32 + pound * 0.18;
    rig.leftKnee.rotation.x = 0.85;
    rig.rightHip.rotation.x = 0.22 - pound * 0.18;
    rig.rightKnee.rotation.x = 0.95;
  } else if (data.state === 'RAGDOLL_LAUNCHED') {
    rig.root.rotation.x += 0.22;
    rig.root.rotation.z += 0.17;
    rig.leftShoulder.rotation.x = -2.2;
    rig.rightShoulder.rotation.x = -1.6;
    rig.leftHip.rotation.x = 0.6;
    rig.leftKnee.rotation.x = 0.9;
    rig.rightHip.rotation.x = -0.4;
    rig.rightKnee.rotation.x = 1.1;
  }
}
