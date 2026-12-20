import * as THREE from 'three';
import { VEHICLES } from '../core/Constants';
import type { VehicleId } from '../core/Types';
import { buildCarWheel, buildLoftedCarBody, type CarStation } from '../graphics/MeshSculptor';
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
  headlightCones: THREE.Mesh[];
  headlightLenses: THREE.Mesh[];
  muzzleFlashLeft: THREE.PointLight;
  muzzleFlashRight: THREE.PointLight;
  muzzleFlashTop: THREE.PointLight;
  muzzleMeshLeft: THREE.Mesh;
  muzzleMeshRight: THREE.Mesh;
  muzzleMeshTop: THREE.Mesh;
  bodyMaterial: THREE.MeshPhysicalMaterial;
  setHeadlightsEnabled(enabled: boolean, strength?: number): void;
  setArmorVisual(ratio: number, braking: boolean): void;
  dispose(): void;
}

function getVehicleStations(id: VehicleId): CarStation[] {
  if (id === 'interceptor') {
    // Sculpted 1970s/2026 fastback muscle interceptor with strong tumblehome and wide rear haunches
    return [
      { z: -2.28, halfWidthBottom: 0.78, halfWidthShoulder: 0.84, halfWidthTop: 0.78, yBottom: 0.34, yShoulder: 0.66, yTopEdge: 0.72, crown: 0.03 },
      { z: -2.1,  halfWidthBottom: 0.88, halfWidthShoulder: 0.96, halfWidthTop: 0.86, yBottom: 0.32, yShoulder: 0.84, yTopEdge: 0.9,  crown: 0.045 },
      { z: -1.65, halfWidthBottom: 0.92, halfWidthShoulder: 1.01, halfWidthTop: 0.89, yBottom: 0.31, yShoulder: 0.9,  yTopEdge: 0.96, crown: 0.05 },
      { z: -1.0,  halfWidthBottom: 0.93, halfWidthShoulder: 1.01, halfWidthTop: 0.88, yBottom: 0.31, yShoulder: 0.94, yTopEdge: 1.01, crown: 0.045 },
      { z: -0.68, halfWidthBottom: 0.94, halfWidthShoulder: 1.0,  halfWidthTop: 0.86, yBottom: 0.31, yShoulder: 0.96, yTopEdge: 1.03, crown: 0.04 },
      { z: -0.18, halfWidthBottom: 0.94, halfWidthShoulder: 1.0,  halfWidthTop: 0.71, yBottom: 0.31, yShoulder: 0.98, yTopEdge: 1.4,  crown: 0.065 },
      { z: 0.56,  halfWidthBottom: 0.94, halfWidthShoulder: 1.02, halfWidthTop: 0.7,  yBottom: 0.31, yShoulder: 1.0,  yTopEdge: 1.38, crown: 0.06 },
      { z: 1.45,  halfWidthBottom: 0.94, halfWidthShoulder: 1.04, halfWidthTop: 0.84, yBottom: 0.32, yShoulder: 1.01, yTopEdge: 1.06, crown: 0.04 },
      { z: 2.02,  halfWidthBottom: 0.9,  halfWidthShoulder: 0.98, halfWidthTop: 0.86, yBottom: 0.35, yShoulder: 0.96, yTopEdge: 1.02, crown: 0.03 },
      { z: 2.26,  halfWidthBottom: 0.82, halfWidthShoulder: 0.89, halfWidthTop: 0.82, yBottom: 0.4,  yShoulder: 0.88, yTopEdge: 0.94, crown: 0.02 },
    ];
  }
  if (id === 'nomad') {
    // Tactical armored 4x4 SUV with sculpted wide fenders & tapered cabin
    return [
      { z: -2.4,  halfWidthBottom: 0.84, halfWidthShoulder: 0.94, halfWidthTop: 0.86, yBottom: 0.48, yShoulder: 0.98, yTopEdge: 1.06, crown: 0.04 },
      { z: -2.18, halfWidthBottom: 0.98, halfWidthShoulder: 1.08, halfWidthTop: 0.98, yBottom: 0.44, yShoulder: 1.12, yTopEdge: 1.18, crown: 0.05 },
      { z: -1.45, halfWidthBottom: 1.02, halfWidthShoulder: 1.12, halfWidthTop: 1.0,  yBottom: 0.42, yShoulder: 1.18, yTopEdge: 1.24, crown: 0.055 },
      { z: -0.92, halfWidthBottom: 1.02, halfWidthShoulder: 1.11, halfWidthTop: 0.98, yBottom: 0.42, yShoulder: 1.22, yTopEdge: 1.28, crown: 0.045 },
      { z: -0.35, halfWidthBottom: 1.02, halfWidthShoulder: 1.11, halfWidthTop: 0.82, yBottom: 0.42, yShoulder: 1.24, yTopEdge: 1.82, crown: 0.06 },
      { z: 1.72,  halfWidthBottom: 1.02, halfWidthShoulder: 1.12, halfWidthTop: 0.82, yBottom: 0.42, yShoulder: 1.24, yTopEdge: 1.82, crown: 0.06 },
      { z: 2.18,  halfWidthBottom: 0.96, halfWidthShoulder: 1.06, halfWidthTop: 0.78, yBottom: 0.46, yShoulder: 1.2,  yTopEdge: 1.72, crown: 0.045 },
      { z: 2.4,   halfWidthBottom: 0.88, halfWidthShoulder: 0.96, halfWidthTop: 0.76, yBottom: 0.52, yShoulder: 1.08, yTopEdge: 1.18, crown: 0.02 },
    ];
  }
  if (id === 'viper') {
    // Low aggressive 2026 wedge hyper-interceptor
    return [
      { z: -2.26, halfWidthBottom: 0.78, halfWidthShoulder: 0.86, halfWidthTop: 0.72, yBottom: 0.24, yShoulder: 0.48, yTopEdge: 0.54, crown: 0.03 },
      { z: -1.96, halfWidthBottom: 0.94, halfWidthShoulder: 1.02, halfWidthTop: 0.88, yBottom: 0.24, yShoulder: 0.68, yTopEdge: 0.73, crown: 0.04 },
      { z: -1.3,  halfWidthBottom: 0.96, halfWidthShoulder: 1.04, halfWidthTop: 0.88, yBottom: 0.24, yShoulder: 0.76, yTopEdge: 0.82, crown: 0.04 },
      { z: -0.78, halfWidthBottom: 0.96, halfWidthShoulder: 1.02, halfWidthTop: 0.85, yBottom: 0.24, yShoulder: 0.8,  yTopEdge: 0.86, crown: 0.035 },
      { z: -0.1,  halfWidthBottom: 0.96, halfWidthShoulder: 1.03, halfWidthTop: 0.66, yBottom: 0.24, yShoulder: 0.84, yTopEdge: 1.2,  crown: 0.06 },
      { z: 0.68,  halfWidthBottom: 0.98, halfWidthShoulder: 1.06, halfWidthTop: 0.64, yBottom: 0.24, yShoulder: 0.88, yTopEdge: 1.18, crown: 0.05 },
      { z: 1.56,  halfWidthBottom: 0.98, halfWidthShoulder: 1.06, halfWidthTop: 0.88, yBottom: 0.26, yShoulder: 0.9,  yTopEdge: 0.95, crown: 0.035 },
      { z: 2.1,   halfWidthBottom: 0.92, halfWidthShoulder: 1.0,  halfWidthTop: 0.86, yBottom: 0.28, yShoulder: 0.84, yTopEdge: 0.89, crown: 0.025 },
      { z: 2.25,  halfWidthBottom: 0.84, halfWidthShoulder: 0.92, halfWidthTop: 0.82, yBottom: 0.32, yShoulder: 0.76, yTopEdge: 0.82, crown: 0.02 },
    ];
  }
  // titan: heavy armored military war-rig
  return [
    { z: -2.72, halfWidthBottom: 0.92, halfWidthShoulder: 1.06, halfWidthTop: 0.96, yBottom: 0.5,  yShoulder: 1.12, yTopEdge: 1.22, crown: 0.04 },
    { z: -2.4,  halfWidthBottom: 1.06, halfWidthShoulder: 1.18, halfWidthTop: 1.04, yBottom: 0.48, yShoulder: 1.28, yTopEdge: 1.36, crown: 0.05 },
    { z: -1.45, halfWidthBottom: 1.1,  halfWidthShoulder: 1.2,  halfWidthTop: 1.04, yBottom: 0.48, yShoulder: 1.32, yTopEdge: 1.4,  crown: 0.05 },
    { z: -1.08, halfWidthBottom: 1.1,  halfWidthShoulder: 1.2,  halfWidthTop: 0.9,  yBottom: 0.48, yShoulder: 1.38, yTopEdge: 2.02, crown: 0.06 },
    { z: 0.42,  halfWidthBottom: 1.1,  halfWidthShoulder: 1.2,  halfWidthTop: 0.9,  yBottom: 0.48, yShoulder: 1.38, yTopEdge: 2.02, crown: 0.06 },
    { z: 0.54,  halfWidthBottom: 1.1,  halfWidthShoulder: 1.2,  halfWidthTop: 1.06, yBottom: 0.48, yShoulder: 1.42, yTopEdge: 1.5,  crown: 0.03 },
    { z: 2.48,  halfWidthBottom: 1.08, halfWidthShoulder: 1.18, halfWidthTop: 1.04, yBottom: 0.48, yShoulder: 1.42, yTopEdge: 1.48, crown: 0.025 },
    { z: 2.7,   halfWidthBottom: 1.0,  halfWidthShoulder: 1.08, halfWidthTop: 0.98, yBottom: 0.54, yShoulder: 1.28, yTopEdge: 1.34, crown: 0.02 },
  ];
}

function makeLightCone(length: number, radius: number, color: number): THREE.Mesh {
  const geo = new THREE.ConeGeometry(radius, length, 24, 1, true);
  geo.translate(0, -length * 0.5, 0);
  geo.rotateX(Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: 0.12 },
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
        float edge = pow(abs(dot(normalize(vNormalV), vDir)), 2.8);
        float along = smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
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
    map: textures.carBody.map,
    normalMap: textures.carBody.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: textures.carBody.roughnessMap,
    metalness: 0.68,
    roughness: 0.46,
    clearcoat: 0.85,
    clearcoatRoughness: 0.18,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1d2025,
    roughness: 0.56,
    metalness: 0.72,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    map: textures.carbonFiber,
    roughness: 0.44,
    metalness: 0.38,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.accentColor),
    roughness: 0.38,
    metalness: 0.45,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d151e,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0x8d959f,
    roughness: 0.38,
    metalness: 0.85,
  });

  const w = cfg.width;
  const l = cfg.length;
  const halfL = l * 0.5;
  const wheelR = id === 'titan' ? 0.5 : id === 'nomad' ? 0.46 : 0.39;
  const wheelW = id === 'titan' ? 0.38 : 0.32;

  // Main lofted aerodynamic body shell
  const hullGeo = buildLoftedCarBody(getVehicleStations(id));
  const hull = new THREE.Mesh(hullGeo, bodyMaterial);
  hull.castShadow = true;
  hull.receiveShadow = true;
  bodyGroup.add(hull);

  // Wheel arch flare lips (curved TorusGeometry half-arches)
  const wheelZFront = -l * 0.31;
  const wheelZRear = l * 0.31;
  const archGeo = new THREE.TorusGeometry(wheelR + 0.09, 0.055, 8, 16, Math.PI);
  archGeo.rotateY(Math.PI / 2);
  for (const sx of [-1, 1]) {
    for (const wz of [wheelZFront, wheelZRear]) {
      const arch = new THREE.Mesh(archGeo, trimMat);
      arch.position.set(sx * (w * 0.49), wheelR + 0.03, wz);
      arch.castShadow = true;
      bodyGroup.add(arch);
    }
  }

  // Dark recessed front radiator grille
  const grilleY = id === 'titan' ? 0.96 : id === 'nomad' ? 0.88 : id === 'viper' ? 0.52 : 0.66;
  const grille = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, id === 'titan' ? 0.42 : 0.24, 0.09), new THREE.MeshStandardMaterial({ color: 0x101215, roughness: 0.85, metalness: 0.3 }));
  grille.position.set(0, grilleY, -halfL + 0.04);
  bodyGroup.add(grille);

  // Chrome/steel tubular bumpers & bullbar
  const bullCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-w * 0.46, grilleY - 0.14, -halfL - 0.08),
    new THREE.Vector3(-w * 0.34, grilleY + 0.16, -halfL - 0.16),
    new THREE.Vector3(w * 0.34, grilleY + 0.16, -halfL - 0.16),
    new THREE.Vector3(w * 0.46, grilleY - 0.14, -halfL - 0.08),
  ]);
  const bullMesh = new THREE.Mesh(new THREE.TubeGeometry(bullCurve, 18, 0.048, 8, false), trimMat);
  bullMesh.castShadow = true;
  bodyGroup.add(bullMesh);

  // Flush sloped windshield, rear glass, and side greenhouse windows
  const roofY = id === 'viper' ? 1.2 : id === 'titan' ? 2.02 : id === 'nomad' ? 1.82 : 1.4;
  const wsZ = id === 'nomad' ? -0.63 : id === 'titan' ? -1.26 : id === 'viper' ? -0.44 : -0.43;
  const wsLen = id === 'viper' ? 0.82 : id === 'titan' ? 0.72 : id === 'nomad' ? 0.82 : 0.72;
  const wsRot = id === 'viper' ? -1.04 : id === 'nomad' ? -0.78 : id === 'titan' ? -0.52 : -0.86;
  const wsW = id === 'viper' ? 1.38 : id === 'titan' ? 1.8 : id === 'nomad' ? 1.66 : 1.44;
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(wsW, wsLen), glassMat);
  ws.position.set(0, roofY - 0.18, wsZ);
  ws.rotation.x = wsRot;
  bodyGroup.add(ws);

  // Side greenhouse windows angled to match tumblehome
  const sideWinZ = id === 'nomad' ? 0.65 : id === 'titan' ? -0.32 : id === 'viper' ? 0.25 : 0.2;
  const sideWinL = id === 'nomad' ? 2.0 : id === 'titan' ? 1.26 : id === 'viper' ? 1.15 : 1.32;
  const sideWinH = id === 'viper' ? 0.28 : id === 'titan' ? 0.48 : id === 'nomad' ? 0.44 : 0.34;
  for (const sx of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(sideWinL, sideWinH), glassMat);
    sw.position.set(sx * (id === 'titan' ? 1.07 : id === 'nomad' ? 0.99 : id === 'viper' ? 0.88 : 0.87), roofY - sideWinH * 0.62, sideWinZ);
    sw.rotation.y = sx * Math.PI * 0.5;
    sw.rotation.order = 'YXZ';
    sw.rotation.x = sx * 0.36;
    bodyGroup.add(sw);

    // Side wing mirrors
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), trimMat);
    mirror.scale.set(1.25, 0.72, 1.4);
    mirror.position.set(sx * (w * 0.52), roofY - 0.36, wsZ + 0.12);
    bodyGroup.add(mirror);
  }

  // Rear glass / louver armor
  const rwZ = id === 'nomad' ? 1.98 : id === 'titan' ? 0.44 : id === 'viper' ? 0.96 : 1.0;
  const rwRot = id === 'nomad' ? 0.38 : id === 'titan' ? 0.12 : 1.15;
  const rwH = id === 'nomad' ? 0.58 : id === 'titan' ? 0.5 : 0.92;
  const rw = new THREE.Mesh(new THREE.PlaneGeometry(wsW * 0.92, rwH), glassMat);
  rw.position.set(0, roofY - 0.16, rwZ);
  rw.rotation.x = rwRot;
  bodyGroup.add(rw);

  // Subtle racing / tactical hood stripe
  const hoodZ = id === 'titan' ? -1.9 : -1.48;
  const hoodY = id === 'viper' ? 0.8 : id === 'titan' ? 1.38 : id === 'nomad' ? 1.24 : 1.0;
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.18), accentMat);
  stripe.rotation.x = -Math.PI / 2 + 0.08;
  stripe.position.set(0, hoodY + 0.025, hoodZ);
  bodyGroup.add(stripe);

  // Hero archetype attachments
  if (id === 'interceptor') {
    // Detailed supercharger blower with intake cylinders
    const blower = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.62, 12), chromeMat);
    blower.rotation.x = Math.PI / 2;
    blower.position.set(0, 1.1, -1.45);
    blower.castShadow = true;
    bodyGroup.add(blower);
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.22), trimMat);
    intake.position.set(0, 1.22, -1.68);
    bodyGroup.add(intake);

    // Armored fastback louvers
    for (let i = 0; i < 4; i++) {
      const lv = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.032, 0.14), carbonMat);
      lv.position.set(0, 1.34 - i * 0.075, 0.68 + i * 0.2);
      lv.rotation.x = -0.34;
      bodyGroup.add(lv);
    }

    // Subtle ducktail rear lip
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.06, 0.26), carbonMat);
    spoiler.position.set(0, 1.05, 2.08);
    spoiler.rotation.x = -0.32;
    bodyGroup.add(spoiler);

    // Tubular exterior roll-cage rails
    for (const sx of [-0.72, 0.72]) {
      const railCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, 1.0, -0.66),
        new THREE.Vector3(sx * 0.94, 1.44, -0.14),
        new THREE.Vector3(sx * 0.94, 1.42, 0.56),
        new THREE.Vector3(sx * 1.02, 1.04, 1.62),
      ]);
      bodyGroup.add(new THREE.Mesh(new THREE.TubeGeometry(railCurve, 18, 0.03, 8, false), trimMat));
    }
  } else if (id === 'nomad') {
    for (const sx of [-0.68, 0.68]) {
      const rCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, 1.84, -0.2),
        new THREE.Vector3(sx, 1.94, 0.05),
        new THREE.Vector3(sx, 1.94, 1.62),
        new THREE.Vector3(sx, 1.82, 1.84),
      ]);
      bodyGroup.add(new THREE.Mesh(new THREE.TubeGeometry(rCurve, 14, 0.032, 8, false), trimMat));
    }
  } else if (id === 'viper') {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.055, 0.36), carbonMat);
    wing.position.set(0, 1.18, 2.02);
    wing.castShadow = true;
    bodyGroup.add(wing);
    for (const sx of [-0.58, 0.58]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.2), trimMat);
      pylon.position.set(sx, 1.0, 1.98);
      bodyGroup.add(pylon);
    }
  } else if (id === 'titan') {
    // Sloped armored dozer wedge
    const wedge = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.66, 0.44), trimMat);
    wedge.position.set(0, 0.72, -halfL - 0.14);
    wedge.rotation.x = 0.48;
    wedge.castShadow = true;
    bodyGroup.add(wedge);
    const hazard = new THREE.Mesh(
      new THREE.PlaneGeometry(2.24, 0.14),
      new THREE.MeshStandardMaterial({ map: textures.hazardStripe, roughness: 0.65 })
    );
    hazard.position.set(0, 0.78, -halfL - 0.34);
    hazard.rotation.x = -0.46;
    bodyGroup.add(hazard);
  }

  // Roof-mounted tactical turret
  const turretZ = id === 'titan' ? -0.34 : id === 'nomad' ? 0.12 : 0.12;
  const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.11, 14), trimMat);
  turretBase.position.set(0, roofY + 0.07, turretZ);
  bodyGroup.add(turretBase);
  const turretBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.042, 0.74, 10), carbonMat);
  turretBarrel.rotation.x = Math.PI / 2;
  turretBarrel.position.set(0, roofY + 0.14, turretZ - 0.36);
  bodyGroup.add(turretBarrel);

  // Headlight projector housings (turned ON only in storm/night biomes!)
  const headlightLenses: THREE.Mesh[] = [];
  const headlightCones: THREE.Mesh[] = [];
  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, -0.4, -36);
  root.add(headlightTarget);

  const hlZ = -halfL + 0.06;
  const hlY = grilleY + 0.05;
  const hlSpread = w * 0.34;
  for (const sx of [-1, 1]) {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 14), trimMat);
    housing.rotation.x = Math.PI / 2;
    housing.position.set(sx * hlSpread, hlY, hlZ);
    bodyGroup.add(housing);

    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.105, 14),
      new THREE.MeshBasicMaterial({ color: 0x3b3d42 })
    );
    lens.position.set(sx * hlSpread, hlY, hlZ - 0.056);
    lens.rotation.y = Math.PI;
    bodyGroup.add(lens);
    headlightLenses.push(lens);

    const cone = makeLightCone(20, 3.2, 0xffe4b8);
    cone.position.set(sx * hlSpread, hlY, hlZ - 0.08);
    cone.visible = false;
    bodyGroup.add(cone);
    headlightCones.push(cone);
  }

  const headlightLeft = new THREE.SpotLight(0xffe7c2, 0, 56, Math.PI / 5.4, 0.65, 1.6);
  headlightLeft.position.set(-hlSpread, hlY, hlZ);
  headlightLeft.target = headlightTarget;
  bodyGroup.add(headlightLeft);

  const headlightRight = new THREE.SpotLight(0xffe7c2, 0, 56, Math.PI / 5.4, 0.65, 1.6);
  headlightRight.position.set(hlSpread, hlY, hlZ);
  headlightRight.target = headlightTarget;
  bodyGroup.add(headlightRight);

  // Subtle realistic rear taillight clusters
  const brakeLights: THREE.Mesh[] = [];
  const tlZ = halfL - 0.02;
  const tlY = id === 'titan' ? 1.08 : id === 'nomad' ? 1.04 : id === 'viper' ? 0.66 : 0.78;
  for (const sx of [-1, 1]) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.06), trimMat);
    bezel.position.set(sx * (w * 0.31), tlY, tlZ);
    bodyGroup.add(bezel);
    const tl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.085),
      new THREE.MeshBasicMaterial({ color: 0xcc2222 })
    );
    tl.position.set(sx * (w * 0.31), tlY, tlZ + 0.035);
    bodyGroup.add(tl);
    brakeLights.push(tl);
  }

  // Dual stainless exhaust pipes + nitro flames
  const nitroFlames: THREE.Mesh[] = [];
  const flameGeo = new THREE.ConeGeometry(0.14, 1.5, 12);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.75);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (const sx of [-0.46, 0.46]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.28, 12), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(sx, 0.44, halfL + 0.05);
    bodyGroup.add(pipe);

    const flame = new THREE.Mesh(flameGeo, flameMat.clone());
    flame.position.set(sx, 0.44, halfL + 0.14);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);
  }

  // Muzzle flashes
  const flashGeo = new THREE.SphereGeometry(0.22, 8, 6);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd27a,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const muzzleMeshLeft = new THREE.Mesh(flashGeo, flashMat.clone());
  muzzleMeshLeft.position.set(-w * 0.56, 1.04, 0.08);
  muzzleMeshLeft.visible = false;
  bodyGroup.add(muzzleMeshLeft);

  const muzzleMeshRight = new THREE.Mesh(flashGeo, flashMat.clone());
  muzzleMeshRight.position.set(w * 0.56, 1.04, 0.08);
  muzzleMeshRight.visible = false;
  bodyGroup.add(muzzleMeshRight);

  const muzzleMeshTop = new THREE.Mesh(flashGeo, flashMat.clone());
  muzzleMeshTop.position.set(0, roofY + 0.14, turretZ - 0.78);
  muzzleMeshTop.visible = false;
  bodyGroup.add(muzzleMeshTop);

  const muzzleFlashLeft = new THREE.PointLight(0xffb84d, 0, 10);
  muzzleFlashLeft.position.copy(muzzleMeshLeft.position);
  bodyGroup.add(muzzleFlashLeft);

  const muzzleFlashRight = new THREE.PointLight(0xffb84d, 0, 10);
  muzzleFlashRight.position.copy(muzzleMeshRight.position);
  bodyGroup.add(muzzleFlashRight);

  const muzzleFlashTop = new THREE.PointLight(0xffb84d, 0, 12);
  muzzleFlashTop.position.copy(muzzleMeshTop.position);
  bodyGroup.add(muzzleFlashTop);

  // Detailed LatheGeometry wheels with alloy spokes & brake calipers
  const wheels: THREE.Group[] = [];
  const frontWheels: THREE.Group[] = [];
  const wheelX = w * 0.49;
  const rimCol = id === 'viper' ? 0xd8dce2 : 0x7a808a;

  for (const [wx, wz, isFront] of [
    [-wheelX, wheelZFront, true],
    [wheelX, wheelZFront, true],
    [-wheelX, wheelZRear, false],
    [wheelX, wheelZRear, false],
  ] as [number, number, boolean][]) {
    const wh = buildCarWheel(wheelR, wheelW, rimCol, true);
    wh.position.set(wx, wheelR, wz);
    root.add(wh);
    wheels.push(wh);
    if (isFront) frontWheels.push(wh);
  }

  // Grounded AO contact shadow underneath vehicle (GTA V-style weight!)
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.32, l * 1.2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.025, 0);
  root.add(shadowPlane);

  // Subtle rear license plate + Dead Space-style diegetic armor integrity bar
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xd6d1c4, roughness: 0.55, metalness: 0.35 });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), plateMat);
  plate.position.set(0, tlY - 0.16, tlZ + 0.032);
  bodyGroup.add(plate);

  const armorBack = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.055, 0.04), trimMat);
  armorBack.position.set(0, tlY + 0.16, tlZ + 0.01);
  bodyGroup.add(armorBack);
  const armorBarMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  const armorBarFill = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.032), armorBarMat);
  armorBarFill.position.set(0, tlY + 0.16, tlZ + 0.034);
  bodyGroup.add(armorBarFill);

  const setHeadlightsEnabled = (enabled: boolean, strength = 1.0) => {
    const targetI = enabled ? 16 * strength : 0;
    headlightLeft.intensity = targetI;
    headlightRight.intensity = targetI;
    for (const cone of headlightCones) cone.visible = enabled;
    for (const lens of headlightLenses) {
      (lens.material as THREE.MeshBasicMaterial).color.setHex(enabled ? 0xfff0cc : 0x3b3d42);
    }
  };

  const setArmorVisual = (ratio: number, braking: boolean) => {
    const r = Math.max(0.02, Math.min(1, ratio));
    armorBarFill.scale.x = r;
    armorBarFill.position.x = -(1 - r) * 0.39;
    if (r > 0.55) armorBarMat.color.setHex(0x34d399);
    else if (r > 0.28) armorBarMat.color.setHex(0xf59e0b);
    else armorBarMat.color.setHex(Math.sin(performance.now() * 0.018) > 0 ? 0xef3340 : 0x6b1116);

    const tlHex = braking ? 0xff2222 : 0xb91c1c;
    for (const bl of brakeLights) {
      (bl.material as THREE.MeshBasicMaterial).color.setHex(tlHex);
    }
  };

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
    headlightCones,
    headlightLenses,
    muzzleFlashLeft,
    muzzleFlashRight,
    muzzleFlashTop,
    muzzleMeshLeft,
    muzzleMeshRight,
    muzzleMeshTop,
    bodyMaterial,
    setHeadlightsEnabled,
    setArmorVisual,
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
