import * as THREE from 'three';
import type { VehicleId } from '../core/Types';
import {
  buildOrganicLimb,
  buildSculptedSkull,
  buildSculptedTorso,
} from '../graphics/MeshSculptor';
import type { ProceduralTextureLibrary } from '../graphics/ProceduralTextures';
import type { CompanionMode } from '../systems/CompanionSystem';

export interface CompanionAnimInput {
  time: number;
  dt: number;
  mode: CompanionMode;
  steer: number;
  speed: number;
  suspY: number;
  aimYaw: number;
}

export interface CompanionRig {
  root: THREE.Group;
  wrenchSparkAnchor: THREE.Object3D;
  muzzleAnchor: THREE.Object3D;
  update(input: CompanionAnimInput): void;
  dispose(): void;
}

function getPerchPosition(id: VehicleId): [number, number, number] {
  if (id === 'interceptor') return [0, 1.05, 1.46];
  if (id === 'nomad') return [0, 1.82, 1.18];
  if (id === 'viper') return [0, 0.96, 1.34];
  return [0, 1.48, 1.28]; // titan war-rig cargo bed
}

/**
 * Builds the sculpted Mad Max-style hunchbacked mechanic companion ("El Mecánico")
 * perched on the vehicle's rear deck inside a welded steel grab-bar saddle.
 * Zero cubes for anatomy, zero dynamic PointLights.
 */
export function buildCompanionRig(
  vehicleId: VehicleId,
  textures: ProceduralTextureLibrary
): CompanionRig {
  const root = new THREE.Group();
  const [px, py, pz] = getPerchPosition(vehicleId);
  root.position.set(px, py, pz);

  // Materials matching the gritty post-apocalyptic PBR palette
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x9e8b76,
    map: textures.zombieSkin.map,
    normalMap: textures.zombieSkin.normalMap,
    roughnessMap: textures.zombieSkin.roughnessMap,
    roughness: 0.84,
    metalness: 0.05,
  });

  const vestMat = new THREE.MeshStandardMaterial({
    color: 0x3b2a1e,
    map: textures.zombieCloth,
    roughness: 0.88,
    metalness: 0.08,
  });

  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x26211c,
    map: textures.zombieCloth,
    roughness: 0.92,
    metalness: 0.04,
  });

  const scarfMat = new THREE.MeshStandardMaterial({
    color: 0x8f291c,
    roughness: 0.9,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x1f1a17,
    roughness: 0.72,
    metalness: 0.14,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb48636,
    roughness: 0.36,
    metalness: 0.82,
  });

  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0x92400e,
    emissiveIntensity: 0.35,
    roughness: 0.16,
    metalness: 0.55,
  });

  const bareSteelMat = new THREE.MeshStandardMaterial({
    color: 0x8c929a,
    roughness: 0.38,
    metalness: 0.84,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c1f,
    roughness: 0.62,
    metalness: 0.72,
  });

  // Welded steel saddle & side grab-bars anchored onto the car deck
  const saddleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.06, 12), trimMat);
  saddleBase.position.set(0, 0.03, 0);
  root.add(saddleBase);

  const footBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.58, 8), bareSteelMat);
  footBar.rotation.z = Math.PI / 2;
  footBar.position.set(0, 0.07, -0.24);
  root.add(footBar);

  for (const sx of [-1, 1]) {
    const grabCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.28, 0.02, 0.14),
      new THREE.Vector3(sx * 0.29, 0.24, -0.02),
      new THREE.Vector3(sx * 0.26, 0.3, -0.26),
      new THREE.Vector3(sx * 0.24, 0.04, -0.26),
    ]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(grabCurve, 10, 0.02, 6, false), bareSteelMat));
  }

  // Character pivot rotated PI so local +Z faces forward (-Z highway) and hunchback/scarf face camera!
  const characterPivot = new THREE.Group();
  characterPivot.rotation.y = Math.PI;
  characterPivot.scale.setScalar(0.84);
  root.add(characterPivot);

  // Pelvis seated tightly on the welded saddle
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.24, -0.02);
  characterPivot.add(pelvis);

  const hipGeo = new THREE.SphereGeometry(0.16, 10, 8);
  hipGeo.scale(1.12, 0.72, 0.92);
  const hipMesh = new THREE.Mesh(hipGeo, pantsMat);
  hipMesh.castShadow = true;
  pelvis.add(hipMesh);

  // Crouched organic legs gripping the deck footbar
  const thighGeo = buildOrganicLimb(0.32, 0.082, 0.074, 0.06, 10);
  const calfGeo = buildOrganicLimb(0.3, 0.06, 0.052, 0.046, 10);
  const bootGeo = new THREE.SphereGeometry(0.068, 8, 6);
  bootGeo.scale(0.82, 0.62, 1.45);

  for (const sx of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.14, -0.02, 0.02);
    hip.rotation.set(-1.32, sx * -0.24, sx * 0.16);
    pelvis.add(hip);

    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.3, 0);
    knee.rotation.x = 1.48;
    hip.add(knee);

    const calf = new THREE.Mesh(calfGeo, pantsMat);
    knee.add(calf);

    const boot = new THREE.Mesh(bootGeo, leatherMat);
    boot.position.set(0, -0.3, 0.045);
    knee.add(boot);
  }

  // Upper body pivot (yaw tracks harpoon target, lean reacts to steering G-forces)
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.06, 0.0);
  pelvis.add(upperBody);

  // Sculpted hunched torso (strong forward hunch = 0.11)
  const torso = new THREE.Group();
  torso.position.set(0, 0.24, 0.05);
  torso.rotation.x = 0.32;
  upperBody.add(torso);

  const torsoGeo = buildSculptedTorso(0.5, 0.21, 0.145, 0.14, 0.11);
  const torsoMesh = new THREE.Mesh(torsoGeo, vestMat);
  torsoMesh.castShadow = true;
  torso.add(torsoMesh);

  // Iconic asymmetric Mad Max hunchback hump visible clearly from the rear chase camera!
  const humpGeo = new THREE.SphereGeometry(0.148, 12, 10);
  humpGeo.scale(1.05, 1.16, 0.96);
  const hump = new THREE.Mesh(humpGeo, vestMat);
  hump.position.set(-0.04, 0.11, -0.11);
  hump.castShadow = true;
  torso.add(hump);

  // Diagonal leather mechanic bandolier strap across his back & chest
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.022, 6, 16), leatherMat);
  strap.rotation.set(0.25, 0.35, -0.78);
  strap.scale.set(0.88, 1.18, 0.85);
  strap.position.set(0.01, 0.04, -0.02);
  torso.add(strap);

  // Head + skullcap + brass welding goggles + fluttering crimson scarf
  const head = new THREE.Group();
  head.position.set(0, 0.34, 0.14);
  head.rotation.x = -0.2;
  torso.add(head);

  const skull = new THREE.Mesh(buildSculptedSkull(), skinMat);
  skull.scale.setScalar(0.95);
  skull.castShadow = true;
  head.add(skull);

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.148, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    leatherMat
  );
  cap.position.set(0, 0.035, -0.01);
  cap.rotation.x = -0.14;
  head.add(cap);

  // Twin brass welding goggles facing forward (+Z local -> -Z highway)
  const goggleRingGeo = new THREE.TorusGeometry(0.042, 0.012, 6, 12);
  const goggleLensGeo = new THREE.CircleGeometry(0.038, 10);
  for (const ex of [-0.048, 0.048]) {
    const ring = new THREE.Mesh(goggleRingGeo, brassMat);
    ring.position.set(ex, 0.015, 0.132);
    head.add(ring);

    const lens = new THREE.Mesh(goggleLensGeo, lensMat);
    lens.position.set(ex, 0.015, 0.136);
    head.add(lens);
  }

  // Crimson wasteland scarf collar + 2-segment fluttering tail facing rear camera (-Z local)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.032, 6, 12), scarfMat);
  collar.rotation.x = Math.PI / 2 - 0.18;
  collar.position.set(0, 0.23, 0.06);
  torso.add(collar);

  const scarfSeg1 = new THREE.Group();
  scarfSeg1.position.set(0.05, 0.22, -0.08);
  const s1Mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.34), scarfMat);
  s1Mesh.position.set(0, -0.14, 0);
  scarfSeg1.add(s1Mesh);
  scarfSeg1.rotation.x = -1.18;
  torso.add(scarfSeg1);

  const scarfSeg2 = new THREE.Group();
  scarfSeg2.position.set(0, -0.29, 0);
  const s2Mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.095, 0.32), scarfMat);
  s2Mesh.position.set(0, -0.14, 0);
  scarfSeg2.add(s2Mesh);
  scarfSeg1.add(scarfSeg2);

  // Arms geometry
  const upperArmGeo = buildOrganicLimb(0.26, 0.056, 0.05, 0.044, 10);
  const foreArmGeo = buildOrganicLimb(0.25, 0.044, 0.04, 0.035, 10);

  // RIGHT ARM: Forged steel pipe-wrench & welding tip (local -X is right side when facing +Z)
  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(-0.22, 0.15, 0.06);
  torso.add(rightShoulder);
  rightShoulder.add(new THREE.Mesh(upperArmGeo, skinMat));

  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.25, 0);
  rightShoulder.add(rightElbow);
  rightElbow.add(new THREE.Mesh(foreArmGeo, skinMat));

  // Pipe wrench held in right hand
  const wrenchGroup = new THREE.Group();
  wrenchGroup.position.set(0, -0.24, 0.04);
  wrenchGroup.rotation.x = -1.2;
  rightElbow.add(wrenchGroup);

  const wHandle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.36, 0.036), bareSteelMat);
  wHandle.position.y = 0.14;
  wrenchGroup.add(wHandle);
  const wJaw = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.016, 6, 8, Math.PI * 1.35), brassMat);
  wJaw.position.set(0, 0.34, 0);
  wJaw.rotation.z = -0.6;
  wrenchGroup.add(wJaw);

  const weldGlowMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 8, 6),
    new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  weldGlowMesh.position.set(0, 0.36, 0.02);
  weldGlowMesh.visible = false;
  wrenchGroup.add(weldGlowMesh);

  const wrenchSparkAnchor = new THREE.Object3D();
  wrenchSparkAnchor.position.set(0, 0.36, 0.02);
  wrenchGroup.add(wrenchSparkAnchor);

  // LEFT ARM: Holds roll-cage bar while driving, aims compact scrap-harpoon launcher when shooting
  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(0.22, 0.15, 0.06);
  torso.add(leftShoulder);
  leftShoulder.add(new THREE.Mesh(upperArmGeo, skinMat));

  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.25, 0);
  leftShoulder.add(leftElbow);
  leftElbow.add(new THREE.Mesh(foreArmGeo, skinMat));

  // Compact welded steel scrap-harpoon railgun strapped to his left forearm/hand
  const harpoonGroup = new THREE.Group();
  harpoonGroup.position.set(0.02, -0.22, 0.08);
  harpoonGroup.rotation.x = Math.PI / 2;
  leftElbow.add(harpoonGroup);

  const hBody = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, 0.44, 8), trimMat);
  hBody.position.y = 0.16;
  harpoonGroup.add(hBody);
  const hRail = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.48, 0.052), bareSteelMat);
  hRail.position.set(0, 0.2, 0.035);
  harpoonGroup.add(hRail);
  const hBolt = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.16, 6), brassMat);
  hBolt.position.set(0, 0.48, 0.02);
  harpoonGroup.add(hBolt);

  const harpoonFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 6),
    new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  harpoonFlash.position.set(0, 0.5, 0.02);
  harpoonFlash.visible = false;
  harpoonGroup.add(harpoonFlash);

  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(0, 0.5, 0.02);
  harpoonGroup.add(muzzleAnchor);

  let currentYaw = 0;
  let currentLean = 0;
  let currentTorsoPitch = 0.32;
  let recoilTimer = 0;
  let prevMode: CompanionMode = 'idle';

  const update = (input: CompanionAnimInput) => {
    const { time, dt, mode, steer, speed, suspY, aimYaw } = input;
    const lerp = Math.min(1, dt * 10);

    if (mode === 'shoot' && prevMode !== 'shoot') {
      recoilTimer = 0.16;
    }
    prevMode = mode;
    recoilTimer = Math.max(0, recoilTimer - dt);

    // Subtle breathing / suspension vertical reaction
    characterPivot.position.y = suspY * 0.22 + Math.sin(time * (mode === 'idle' ? 2.4 : 6.0)) * 0.012;

    // Swivel upper body toward clinging zombies or slow garage look-around
    const targetYaw =
      mode === 'idle'
        ? Math.sin(time * 0.85) * 0.22
        : mode === 'shoot' || aimYaw !== 0
          ? aimYaw
          : -steer * 0.16;
    currentYaw += (targetYaw - currentYaw) * lerp;
    upperBody.rotation.y = currentYaw;

    // Lateral G-force counter-lean during turns
    const targetLean = -steer * 0.22;
    currentLean += (targetLean - currentLean) * lerp;
    upperBody.rotation.z = currentLean;

    // Mode-specific crouch & arm choreography
    let targetTorsoPitch = 0.34;
    let rShX = -0.6;
    let rShZ = -0.25;
    let rElX = -0.8;
    let lShX = -0.7;
    let lShZ = 0.22;
    let lElX = -0.65;
    let showWeld = false;
    let showHarpoonFlash = false;

    if (mode === 'idle') {
      targetTorsoPitch = 0.26 + Math.sin(time * 2.2) * 0.03;
      rShX = -0.42 + Math.sin(time * 3.1) * 0.09;
      rShZ = -0.24;
      rElX = -1.05 + Math.sin(time * 3.1) * 0.12;
      lShX = -0.58;
      lShZ = 0.24;
      lElX = -0.62;
      head.rotation.y = Math.sin(time * 1.1) * 0.24;
    } else if (mode === 'repair') {
      // Hunched deep forward cranking/welding the rear deck with electric blue-white glow
      targetTorsoPitch = 0.62 + Math.sin(time * 18) * 0.04;
      rShX = -1.05 + Math.sin(time * 22) * 0.28;
      rShZ = -0.14;
      rElX = -0.55 + Math.cos(time * 22) * 0.25;
      lShX = -0.82;
      lShZ = 0.26;
      lElX = -0.58;
      showWeld = Math.sin(time * 52) > -0.25;
      head.rotation.y = 0;
    } else if (mode === 'shoot') {
      // Left arm snaps up aiming scrap-harpoon launcher with kickback recoil
      targetTorsoPitch = 0.22;
      const kick = recoilTimer > 0 ? Math.sin((recoilTimer / 0.16) * Math.PI) * 0.26 : 0;
      lShX = -1.42 + kick;
      lShZ = 0.04;
      lElX = -0.14;
      rShX = -0.48;
      rShZ = -0.34;
      rElX = -0.95;
      showHarpoonFlash = recoilTimer > 0.06;
      head.rotation.y = 0;
    } else if (mode === 'nitro') {
      // Tucked low gripping both bars against high-G acceleration
      targetTorsoPitch = 0.72;
      rShX = -0.98;
      rShZ = -0.26;
      rElX = -0.48;
      lShX = -0.98;
      lShZ = 0.26;
      lElX = -0.48;
      head.rotation.y = 0;
    } else {
      // Standard braced wasteland drive stance
      targetTorsoPitch = 0.36;
      rShX = -0.55 + Math.sin(time * 4.5) * 0.06;
      rShZ = -0.28;
      rElX = -1.18;
      lShX = -0.78;
      lShZ = 0.24;
      lElX = -0.55;
      head.rotation.y = Math.sin(time * 1.4) * 0.12 - steer * 0.22;
    }

    currentTorsoPitch += (targetTorsoPitch - currentTorsoPitch) * lerp;
    torso.rotation.x = currentTorsoPitch;
    rightShoulder.rotation.set(rShX, 0, rShZ);
    rightElbow.rotation.x = rElX;
    leftShoulder.rotation.set(lShX, 0, lShZ);
    leftElbow.rotation.x = lElX;

    weldGlowMesh.visible = showWeld;
    if (showWeld) {
      const sc = 0.75 + Math.random() * 0.65;
      weldGlowMesh.scale.setScalar(sc);
    }
    harpoonFlash.visible = showHarpoonFlash;

    // Dynamic fluttering crimson scarf whipping in the highway slipstream
    const speedFactor = Math.min(1.3, speed / 34);
    const waveFreq = 3.5 + speedFactor * 16;
    const waveAmp = 0.08 + speedFactor * 0.22;
    scarfSeg1.rotation.x = -0.55 - speedFactor * 0.78 + Math.sin(time * waveFreq) * waveAmp;
    scarfSeg1.rotation.z = steer * 0.32 + Math.cos(time * waveFreq * 0.8) * (waveAmp * 0.55);
    scarfSeg2.rotation.x = Math.sin(time * waveFreq - 1.1) * (waveAmp * 1.45);
    scarfSeg2.rotation.z = Math.cos(time * waveFreq * 0.7 - 0.8) * (waveAmp * 0.9);
  };

  return {
    root,
    wrenchSparkAnchor,
    muzzleAnchor,
    update,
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
