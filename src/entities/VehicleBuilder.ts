import * as THREE from 'three';
import { VEHICLES } from '../core/Constants';
import type { VehicleId } from '../core/Types';
import type { ProceduralTextureLibrary } from '../graphics/ProceduralTextures';

export interface VehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Group[];
  frontWheels: THREE.Group[];
  nitroFlames: THREE.Mesh[];
  brakeLights: THREE.Mesh[];
  headlightLeft: THREE.SpotLight;
  headlightRight: THREE.SpotLight;
  headlightTarget: THREE.Object3D;
  muzzleFlashLeft: THREE.PointLight;
  muzzleFlashRight: THREE.PointLight;
  muzzleFlashTop: THREE.PointLight;
  muzzleMeshLeft: THREE.Mesh;
  muzzleMeshRight: THREE.Mesh;
  muzzleMeshTop: THREE.Mesh;
  bodyMaterial: THREE.MeshPhysicalMaterial;
  dispose(): void;
}

/**
 * Extrudes a 2D side profile (u = +front/-rear, v = height above ground) into a
 * symmetric beveled 3D hull facing -Z (forward) centered around X = 0.
 */
function extrudeSideProfile(
  pts: [number, number][],
  width: number,
  bevelThickness = 0.08,
  bevelSize = 0.06
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();

  const innerDepth = Math.max(0.2, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 3,
    curveSegments: 8,
  });
  // Center extrusion thickness around Z=0, then rotate +90deg around Y so +u -> -Z (forward)
  geo.translate(0, 0, -innerDepth * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function getBodyProfile(id: VehicleId, halfL: number): [number, number][] {
  if (id === 'interceptor') {
    // Classic armored fastback muscle car: long hood, low nose, fastback slope with sharp tail
    return [
      [-halfL, 0.42],
      [-halfL * 0.96, 0.98],
      [-halfL * 0.72, 1.06],
      [-halfL * 0.12, 1.44],
      [halfL * 0.18, 1.44],
      [halfL * 0.4, 1.02],
      [halfL * 0.92, 0.9],
      [halfL, 0.72],
      [halfL * 0.96, 0.42],
    ];
  }
  if (id === 'nomad') {
    // Tactical armored 4x4 SUV
    return [
      [-halfL, 0.54],
      [-halfL * 0.96, 1.72],
      [-halfL * 0.85, 1.84],
      [halfL * 0.25, 1.84],
      [halfL * 0.48, 1.24],
      [halfL * 0.92, 1.12],
      [halfL, 0.84],
      [halfL * 0.96, 0.52],
    ];
  }
  if (id === 'viper') {
    // Low aggressive 2026 aero wedge hyper-interceptor
    return [
      [-halfL, 0.36],
      [-halfL * 0.98, 0.86],
      [-halfL * 0.6, 0.96],
      [-halfL * 0.18, 1.24],
      [halfL * 0.15, 1.22],
      [halfL * 0.48, 0.82],
      [halfL * 0.92, 0.68],
      [halfL, 0.48],
      [halfL * 0.94, 0.34],
    ];
  }
  // titan: heavy armored military war-rig
  return [
    [-halfL, 0.58],
    [-halfL * 0.98, 1.5],
    [-halfL * 0.22, 1.48],
    [-halfL * 0.18, 2.02],
    [halfL * 0.35, 2.04],
    [halfL * 0.52, 1.38],
    [halfL * 0.92, 1.26],
    [halfL, 0.92],
    [halfL * 0.96, 0.54],
  ];
}

function makeWheel(radius: number, width: number, rimColor: number): THREE.Group {
  const grp = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x141518,
    roughness: 0.92,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.25,
    metalness: 0.92,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xc2410c,
    roughness: 0.35,
    metalness: 0.6,
  });

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 22), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  grp.add(tire);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width + 0.02, 14), rimMat);
  rim.rotation.z = Math.PI / 2;
  grp.add(rim);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, width + 0.06, 10), caliperMat);
  hub.rotation.z = Math.PI / 2;
  grp.add(hub);

  const spokeGeo = new THREE.BoxGeometry(width + 0.04, radius * 1.18, 0.055);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.x = (i * Math.PI) / 5;
    grp.add(spoke);
  }
  return grp;
}

function makeLightCone(length: number, radius: number, color: number): THREE.Mesh {
  const geo = new THREE.ConeGeometry(radius, length, 28, 1, true);
  geo.translate(0, -length * 0.5, 0);
  geo.rotateX(Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: 0.14 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vec3 vDir = normalize(vViewPos);
        float edge = pow(abs(dot(normalize(vNormalV), vDir)), 2.6);
        float along = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
        float alpha = edge * along * uOpacity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

export function buildVehicle(
  id: VehicleId,
  textures: ProceduralTextureLibrary
): VehicleRig {
  const cfg = VEHICLES[id];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(cfg.bodyColor),
    metalness: 0.76,
    roughness: 0.3,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    map: textures.carbonFiber,
    roughness: 0.4,
    metalness: 0.42,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.accentColor),
    roughness: 0.28,
    metalness: 0.58,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x3b3f47,
    roughness: 0.42,
    metalness: 0.88,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b121b,
    roughness: 0.06,
    metalness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });

  const w = cfg.width;
  const l = cfg.length;
  const halfL = l * 0.5;
  const wheelR = id === 'titan' ? 0.5 : id === 'nomad' ? 0.46 : 0.39;
  const wheelW = id === 'titan' ? 0.38 : 0.32;

  // Sculpted beveled main hull
  const hullGeo = extrudeSideProfile(getBodyProfile(id, halfL - 0.08), w - 0.16, 0.08, 0.05);
  const hull = new THREE.Mesh(hullGeo, bodyMaterial);
  hull.castShadow = true;
  hull.receiveShadow = true;
  bodyGroup.add(hull);

  // Wide flared fender arches / side skirts
  const skirtY = wheelR + 0.06;
  const fenderGeo = new THREE.BoxGeometry(0.18, 0.38, l * 0.28);
  const sideSkirtGeo = new THREE.BoxGeometry(0.14, 0.2, l * 0.48);
  for (const sx of [-1, 1]) {
    const skirt = new THREE.Mesh(sideSkirtGeo, carbonMat);
    skirt.position.set(sx * (w * 0.5 - 0.02), skirtY, 0);
    bodyGroup.add(skirt);
    for (const fz of [-l * 0.31, l * 0.31]) {
      const flare = new THREE.Mesh(fenderGeo, metalMat);
      flare.position.set(sx * (w * 0.5 - 0.01), skirtY + 0.2, fz);
      bodyGroup.add(flare);
    }
  }

  // Dark flush windshield & armored rear louvers depending on vehicle
  const roofY = id === 'viper' ? 1.24 : id === 'titan' ? 2.04 : id === 'nomad' ? 1.84 : 1.44;
  const wsZ = id === 'nomad' ? -halfL * 0.37 : id === 'titan' ? -halfL * 0.44 : id === 'viper' ? -halfL * 0.32 : -halfL * 0.29;
  const wsH = id === 'titan' ? 0.62 : id === 'nomad' ? 0.58 : id === 'viper' ? 0.44 : 0.5;
  const wsAngle = id === 'viper' ? -0.78 : id === 'nomad' ? -0.34 : id === 'titan' ? -0.28 : -0.62;
  const ws = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, wsH, 0.09), glassMat);
  ws.position.set(0, roofY - wsH * 0.38, wsZ);
  ws.rotation.x = wsAngle;
  bodyGroup.add(ws);

  // Side armored window strip
  const sideWinZ = id === 'nomad' ? 0.32 : id === 'titan' ? -0.22 : 0.05;
  const sideWinL = id === 'nomad' ? l * 0.5 : id === 'titan' ? l * 0.26 : l * 0.32;
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96 + 0.02, wsH * 0.58, sideWinL), glassMat);
  sideWin.position.set(0, roofY - 0.28, sideWinZ);
  bodyGroup.add(sideWin);

  // Accent hood/roof stripe
  const stripeLen = id === 'titan' ? l * 0.34 : l * 0.5;
  const hoodY = id === 'viper' ? 0.9 : id === 'titan' ? 1.38 : id === 'nomad' ? 1.2 : 1.02;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, stripeLen), accentMat);
  stripe.position.set(0, hoodY, -halfL * 0.6);
  stripe.rotation.x = 0.08;
  bodyGroup.add(stripe);

  // Hero silhouette attachments
  if (id === 'interceptor') {
    // Exposed chrome V8 supercharger blower on the long hood
    const blower = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.78), metalMat);
    blower.position.set(0, 1.15, -halfL * 0.56);
    blower.castShadow = true;
    bodyGroup.add(blower);
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, 0.26), accentMat);
    scoop.position.set(0, 1.3, -halfL * 0.72);
    bodyGroup.add(scoop);

    // Rear window armored louvers (iconic muscle interceptor look!)
    for (let i = 0; i < 5; i++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.04, 0.18), carbonMat);
      louver.position.set(0, 1.4 - i * 0.085, 0.55 + i * 0.25);
      louver.rotation.x = -0.35;
      bodyGroup.add(louver);
    }

    // Ducktail spoiler + steel roll cage bars
    const wing = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, 0.09, 0.34), carbonMat);
    wing.position.set(0, 1.14, halfL * 0.9);
    wing.rotation.x = -0.25;
    wing.castShadow = true;
    bodyGroup.add(wing);
    for (const sx of [-w * 0.38, w * 0.38]) {
      const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.35, 8), metalMat);
      cage.rotation.x = 1.24;
      cage.position.set(sx, 1.26, 1.15);
      bodyGroup.add(cage);
    }
  } else if (id === 'nomad') {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.1, l * 0.48), metalMat);
    rack.position.set(0, roofY + 0.09, 0.48);
    bodyGroup.add(rack);
    const lightBar = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.7, 0.09, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xffe6a6 })
    );
    lightBar.position.set(0, roofY + 0.11, -0.58);
    bodyGroup.add(lightBar);
  } else if (id === 'viper') {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(w * 1.1, 0.07, 0.42), carbonMat);
    wing.position.set(0, 1.22, halfL * 0.88);
    wing.castShadow = true;
    bodyGroup.add(wing);
    for (const sx of [-0.62, 0.62]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.24), metalMat);
      pylon.position.set(sx, 1.02, halfL * 0.84);
      bodyGroup.add(pylon);
    }
  } else if (id === 'titan') {
    const wedge = new THREE.Mesh(new THREE.BoxGeometry(w * 1.08, 0.68, 0.62), metalMat);
    wedge.position.set(0, 0.78, -halfL - 0.1);
    wedge.rotation.x = 0.46;
    wedge.castShadow = true;
    bodyGroup.add(wedge);
    const stripeWedge = new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, 0.14, 0.1), accentMat);
    stripeWedge.position.set(0, 0.94, -halfL - 0.28);
    bodyGroup.add(stripeWedge);
  }

  // Front armored bullbar
  const bullbar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.34, 0.22), metalMat);
  bullbar.position.set(0, 0.64, -halfL - 0.06);
  bullbar.castShadow = true;
  bodyGroup.add(bullbar);

  // Roof-mounted tactical turret
  const turretZ = id === 'titan' ? -0.3 : id === 'nomad' ? 0.2 : 0.0;
  const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.14, 10), metalMat);
  turretBase.position.set(0, roofY + 0.08, turretZ);
  bodyGroup.add(turretBase);
  const turretBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 0.76, 8), carbonMat);
  turretBarrel.rotation.x = Math.PI / 2;
  turretBarrel.position.set(0, roofY + 0.16, turretZ - 0.38);
  bodyGroup.add(turretBarrel);

  // Headlights + smooth Fresnel volumetric cones
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff5db });
  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, -0.4, -36);
  root.add(headlightTarget);

  const hlZ = -halfL - 0.02;
  const hlY = id === 'titan' ? 1.02 : id === 'nomad' ? 0.96 : id === 'viper' ? 0.64 : 0.76;
  const hlSpread = w * 0.35;

  for (const sx of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.08), hlMat);
    lens.position.set(sx * hlSpread, hlY, hlZ);
    bodyGroup.add(lens);

    const cone = makeLightCone(22, 3.6, 0xffe4b5);
    cone.position.set(sx * hlSpread, hlY, hlZ - 0.1);
    bodyGroup.add(cone);
  }

  const headlightLeft = new THREE.SpotLight(0xffe7c2, 14, 58, Math.PI / 5.4, 0.65, 1.6);
  headlightLeft.position.set(-hlSpread, hlY, hlZ);
  headlightLeft.target = headlightTarget;
  bodyGroup.add(headlightLeft);

  const headlightRight = new THREE.SpotLight(0xffe7c2, 14, 58, Math.PI / 5.4, 0.65, 1.6);
  headlightRight.position.set(hlSpread, hlY, hlZ);
  headlightRight.target = headlightTarget;
  bodyGroup.add(headlightRight);

  // Rear LED taillight bar
  const brakeLights: THREE.Mesh[] = [];
  const tlMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const tlZ = halfL + 0.01;
  const tlY = id === 'titan' ? 1.1 : id === 'nomad' ? 1.12 : id === 'viper' ? 0.68 : 0.8;
  for (const sx of [-1, 1]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.13, 0.06), tlMat.clone());
    tl.position.set(sx * (w * 0.32), tlY, tlZ);
    bodyGroup.add(tl);
    brakeLights.push(tl);
  }
  const centerTail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.4, 0.05, 0.05), tlMat.clone());
  centerTail.position.set(0, tlY, tlZ);
  bodyGroup.add(centerTail);
  brakeLights.push(centerTail);

  // Dual Nitro exhaust flames
  const nitroFlames: THREE.Mesh[] = [];
  const flameGeo = new THREE.ConeGeometry(0.18, 1.8, 12);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.9);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (const sx of [-0.46, 0.46]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.28, 10), metalMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(sx, 0.5, halfL + 0.08);
    bodyGroup.add(pipe);

    const flame = new THREE.Mesh(flameGeo, flameMat.clone());
    flame.position.set(sx, 0.5, halfL + 0.16);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);
  }

  // Muzzle flashes
  const flashGeo = new THREE.SphereGeometry(0.24, 8, 6);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd27a,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const muzzleMeshLeft = new THREE.Mesh(flashGeo, flashMat.clone());
  muzzleMeshLeft.position.set(-w * 0.58, 1.05, 0.05);
  muzzleMeshLeft.visible = false;
  bodyGroup.add(muzzleMeshLeft);

  const muzzleMeshRight = new THREE.Mesh(flashGeo, flashMat.clone());
  muzzleMeshRight.position.set(w * 0.58, 1.05, 0.05);
  muzzleMeshRight.visible = false;
  bodyGroup.add(muzzleMeshRight);

  const muzzleMeshTop = new THREE.Mesh(flashGeo, flashMat.clone());
  muzzleMeshTop.position.set(0, roofY + 0.16, turretZ - 0.8);
  muzzleMeshTop.visible = false;
  bodyGroup.add(muzzleMeshTop);

  const muzzleFlashLeft = new THREE.PointLight(0xffb84d, 0, 12);
  muzzleFlashLeft.position.copy(muzzleMeshLeft.position);
  bodyGroup.add(muzzleFlashLeft);

  const muzzleFlashRight = new THREE.PointLight(0xffb84d, 0, 12);
  muzzleFlashRight.position.copy(muzzleMeshRight.position);
  bodyGroup.add(muzzleFlashRight);

  const muzzleFlashTop = new THREE.PointLight(0xffb84d, 0, 14);
  muzzleFlashTop.position.copy(muzzleMeshTop.position);
  bodyGroup.add(muzzleFlashTop);

  // Wheels
  const wheels: THREE.Group[] = [];
  const frontWheels: THREE.Group[] = [];
  const wheelZFront = -l * 0.31;
  const wheelZRear = l * 0.31;
  const wheelX = w * 0.5 + 0.02;
  const rimCol = id === 'viper' ? 0xe2e2ea : 0x868d96;

  for (const [wx, wz, isFront] of [
    [-wheelX, wheelZFront, true],
    [wheelX, wheelZFront, true],
    [-wheelX, wheelZRear, false],
    [wheelX, wheelZRear, false],
  ] as [number, number, boolean][]) {
    const wh = makeWheel(wheelR, wheelW, rimCol);
    wh.position.set(wx, wheelR, wz);
    root.add(wh);
    wheels.push(wh);
    if (isFront) frontWheels.push(wh);
  }

  return {
    root,
    bodyGroup,
    wheels,
    frontWheels,
    nitroFlames,
    brakeLights,
    headlightLeft,
    headlightRight,
    headlightTarget,
    muzzleFlashLeft,
    muzzleFlashRight,
    muzzleFlashTop,
    muzzleMeshLeft,
    muzzleMeshRight,
    muzzleMeshTop,
    bodyMaterial,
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
