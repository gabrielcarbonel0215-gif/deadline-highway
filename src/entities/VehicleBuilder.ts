import * as THREE from 'three';
import { VEHICLES } from '../core/Constants';
import type { VehicleId } from '../core/Types';
import {
  buildBeveledArmorPlate,
  buildCarWheel,
  buildCoiloverSpringGeo,
  buildFastenerInstancedMesh,
  buildFinStackGeo,
  buildHighDetailWheel,
  buildLoftedCarBody,
  buildSculptedSkull,
  buildSmoothCarBody,
  buildTubeFrameGeo,
  buildWeldBeadGeo,
  type CarStation,
  type DentSpec,
} from '../graphics/MeshSculptor';
import type { ProceduralTextureLibrary } from '../graphics/ProceduralTextures';
import { buildCompanionRig, type CompanionRig } from './CompanionBuilder';

export interface VehicleRig {
  root: THREE.Group;
  chassisPivot: THREE.Group;
  bodyGroup: THREE.Group;
  rollCenterY: number;
  companion: CompanionRig;
  wheels: THREE.Group[];
  frontWheels: THREE.Group[];
  nitroFlames: THREE.Mesh[];
  brakeLights: THREE.Mesh[];
  headlightMain: THREE.SpotLight;
  headlightTarget: THREE.Object3D;
  headlightCones: THREE.Mesh[];
  headlightLenses: THREE.Mesh[];
  supercharger?: THREE.Object3D;
  muzzleMeshLeft: THREE.Mesh;
  muzzleMeshRight: THREE.Mesh;
  muzzleMeshTop: THREE.Mesh;
  bodyMaterial: THREE.MeshPhysicalMaterial;
  setHeadlightsEnabled(enabled: boolean, strength?: number): void;
  setArmorVisual(ratio: number, braking: boolean): void;
  setSuspensionVisual(suspY: number, roll?: number, pitch?: number): void;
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
  const wheelR = id === 'titan' ? 0.5 : id === 'nomad' ? 0.46 : 0.39;
  const wheelW = id === 'titan' ? 0.38 : 0.32;
  const rearWheelR = id === 'interceptor' ? wheelR * 1.12 : wheelR;
  const rearWheelW = id === 'interceptor' ? wheelW * 1.15 : wheelW;
  const rollCenterY = wheelR;
  const underY = id === 'viper' ? 0.24 : id === 'interceptor' ? 0.3 : id === 'nomad' ? 0.41 : 0.46;

  const chassisPivot = new THREE.Group();
  chassisPivot.position.y = rollCenterY;
  root.add(chassisPivot);

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = -rollCenterY;
  chassisPivot.add(bodyGroup);

  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(cfg.bodyColor),
    map: textures.carBody.map,
    normalMap: textures.carBody.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.carBody.roughnessMap,
    metalness: 0.58,
    roughness: 0.58,
    clearcoat: 0.28,
    clearcoatRoughness: 0.38,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c1f,
    roughness: 0.6,
    metalness: 0.72,
  });

  const rustPlateMat = new THREE.MeshStandardMaterial({
    color: 0x5c3622,
    normalMap: textures.rustedMetal.normalMap,
    roughnessMap: textures.rustedMetal.roughnessMap,
    roughness: 0.86,
    metalness: 0.48,
  });

  const bareSteelMat = new THREE.MeshStandardMaterial({
    color: 0x7b8086,
    roughness: 0.42,
    metalness: 0.82,
  });

  const redValMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.35,
    metalness: 0.25,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    map: textures.carbonFiber,
    roughness: 0.48,
    metalness: 0.38,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.accentColor),
    roughness: 0.46,
    metalness: 0.42,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d151e,
    roughness: 0.12,
    metalness: 0.28,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xaab2bc,
    roughness: 0.28,
    metalness: 0.9,
  });

  const w = cfg.width;
  const l = cfg.length;
  const halfL = l * 0.5;
  const wheelZFront = -l * 0.31;
  const wheelZRear = l * 0.31;
  const wheelX = w * 0.49;

  // Main lofted aerodynamic body shell (high-poly Catmull-Rom sculpted hull for hero Interceptor)
  const hullGeo =
    id === 'interceptor'
      ? buildSmoothCarBody(
          getVehicleStations(id),
          72,
          52,
          [
            { center: new THREE.Vector3(0.98, 0.72, -1.15), radius: 0.32, depth: 0.032, sharp: 2.4 },
            { center: new THREE.Vector3(-1.0, 0.68, 0.28), radius: 0.38, depth: 0.028, sharp: 2.0 },
            { center: new THREE.Vector3(0.96, 0.84, 1.32), radius: 0.28, depth: 0.024, sharp: 2.5 },
            { center: new THREE.Vector3(-0.92, 0.74, -1.62), radius: 0.26, depth: 0.026, sharp: 2.2 },
            { center: new THREE.Vector3(0.32, 0.96, -1.78), radius: 0.24, depth: 0.02, sharp: 2.0 },
          ] as DentSpec[],
          0.0035
        )
      : buildLoftedCarBody(getVehicleStations(id));
  const hull = new THREE.Mesh(hullGeo, bodyMaterial);
  hull.castShadow = true;
  hull.receiveShadow = true;
  bodyGroup.add(hull);

  // Sealed matte-black underbody belly pan & longitudinal frame rails (eliminates hollow sky gaps)
  const underbodyMat = new THREE.MeshStandardMaterial({
    color: 0x090a0d,
    roughness: 0.95,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  const bellyPan = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 0.14, l * 0.84), underbodyMat);
  bellyPan.position.set(0, underY + 0.04, 0);
  bodyGroup.add(bellyPan);

  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, l * 0.86), trimMat);
    rail.position.set(sx * w * 0.31, underY + 0.02, 0);
    bodyGroup.add(rail);
  }

  // Wheel arch flare lips & recessed semicircular inner wheel-well housings (true per-axle radii)
  const frontArchGeo = new THREE.TorusGeometry(wheelR + 0.08, 0.052, 8, 16, Math.PI);
  frontArchGeo.rotateY(Math.PI / 2);
  const rearArchGeo =
    rearWheelR === wheelR
      ? frontArchGeo
      : (() => {
          const g = new THREE.TorusGeometry(rearWheelR + 0.08, 0.052, 8, 16, Math.PI);
          g.rotateY(Math.PI / 2);
          return g;
        })();

  const frontWellGeo = new THREE.CylinderGeometry(wheelR + 0.075, wheelR + 0.075, wheelW * 1.08, 14, 1, true, 0, Math.PI);
  frontWellGeo.rotateZ(Math.PI / 2);
  const rearWellGeo =
    rearWheelR === wheelR && rearWheelW === wheelW
      ? frontWellGeo
      : (() => {
          const g = new THREE.CylinderGeometry(rearWheelR + 0.075, rearWheelR + 0.075, rearWheelW * 1.08, 14, 1, true, 0, Math.PI);
          g.rotateZ(Math.PI / 2);
          return g;
        })();

  const frontBackGeo = new THREE.CircleGeometry(wheelR + 0.075, 14, 0, Math.PI);
  const rearBackGeo =
    rearWheelR === wheelR
      ? frontBackGeo
      : new THREE.CircleGeometry(rearWheelR + 0.075, 14, 0, Math.PI);

  for (const sx of [-1, 1]) {
    for (const [wz, r, ww, archGeo, wellGeo, backGeo] of [
      [wheelZFront, wheelR, wheelW, frontArchGeo, frontWellGeo, frontBackGeo],
      [wheelZRear, rearWheelR, rearWheelW, rearArchGeo, rearWellGeo, rearBackGeo],
    ] as [number, number, number, THREE.TorusGeometry, THREE.CylinderGeometry, THREE.CircleGeometry][]) {
      const arch = new THREE.Mesh(archGeo, trimMat);
      arch.position.set(sx * (w * 0.49), r + 0.02, wz);
      arch.castShadow = true;
      bodyGroup.add(arch);

      const well = new THREE.Mesh(wellGeo, underbodyMat);
      well.position.set(sx * (wheelX - ww * 0.12), r + 0.02, wz);
      bodyGroup.add(well);

      // Inboard dark wheel-well inner wall strictly behind the tire so spokes are never occluded
      const innerWall = new THREE.Mesh(backGeo, underbodyMat);
      innerWall.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      innerWall.position.set(sx * (wheelX - ww * 0.58), r + 0.02, wz);
      bodyGroup.add(innerWall);
    }
  }

  // Dark recessed front radiator grille
  const grilleY = id === 'titan' ? 0.96 : id === 'nomad' ? 0.88 : id === 'viper' ? 0.52 : 0.66;
  const grille = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, id === 'titan' ? 0.42 : 0.24, 0.09), new THREE.MeshStandardMaterial({ color: 0x101215, roughness: 0.85, metalness: 0.3 }));
  grille.position.set(0, grilleY, -halfL + 0.04);
  bodyGroup.add(grille);

  // Hero attachments & nitro flames registry (side zoomies, rear pipes & titan smokestacks)
  const nitroFlames: THREE.Mesh[] = [];
  const flameGeo = new THREE.ConeGeometry(0.14, 1.5, 10);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.75);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xff8a2a,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  let supercharger: THREE.Object3D | undefined;

  // Welded spiked ramming bullbar / bumper (all vehicles)
  const bullCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-w * 0.48, grilleY - 0.16, -halfL - 0.08),
    new THREE.Vector3(-w * 0.36, grilleY + 0.2, -halfL - 0.22),
    new THREE.Vector3(w * 0.36, grilleY + 0.2, -halfL - 0.22),
    new THREE.Vector3(w * 0.48, grilleY - 0.16, -halfL - 0.08),
  ]);
  bodyGroup.add(new THREE.Mesh(new THREE.TubeGeometry(bullCurve, 14, 0.052, 7, false), bareSteelMat));
  const spikeGeo = new THREE.ConeGeometry(0.055, 0.34, 6);
  spikeGeo.rotateX(-Math.PI / 2);
  const spikeCount = id === 'titan' ? 7 : 5;
  for (let s = 0; s < spikeCount; s++) {
    const t = s / (spikeCount - 1);
    const sx = (t - 0.5) * w * 0.78;
    const spike = new THREE.Mesh(spikeGeo, bareSteelMat);
    spike.position.set(sx, grilleY - 0.04, -halfL - 0.3);
    bodyGroup.add(spike);
  }
  const plowPlate = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.26, 0.1), rustPlateMat);
  plowPlate.position.set(0, grilleY - 0.18, -halfL - 0.14);
  plowPlate.rotation.x = 0.36;
  bodyGroup.add(plowPlate);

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

  // Welded steel windshield cage slats (classic wasteland armor)
  for (const bx of [-0.42, 0.42]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.035, wsLen * 0.9, 0.025), bareSteelMat);
    slat.position.set(bx, roofY - 0.175, wsZ - 0.02);
    slat.rotation.x = wsRot;
    bodyGroup.add(slat);
  }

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

  // Subtle weathered racing / war-paint hood stripe
  const hoodZ = id === 'titan' ? -1.9 : -1.48;
  const hoodY = id === 'viper' ? 0.8 : id === 'titan' ? 1.38 : id === 'nomad' ? 1.24 : 1.0;
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.18), accentMat);
  stripe.rotation.x = -Math.PI / 2 + 0.08;
  stripe.position.set(0, hoodY + 0.025, hoodZ);
  bodyGroup.add(stripe);

  // Hero archetype attachments
  if (id === 'interceptor') {
    // Iconic Mad Max Weiand V8 Supercharger blower protruding through hood cutout
    const scGroup = new THREE.Group();
    scGroup.position.set(0, 1.04, -1.36);

    // Jagged bare-steel hood cutout collar around the blower
    const cutoutCollar = new THREE.Mesh(
      buildBeveledArmorPlate(
        [
          [-0.36, -0.44],
          [0.36, -0.44],
          [0.4, -0.1],
          [0.34, 0.44],
          [-0.34, 0.44],
          [-0.4, -0.1],
        ],
        0.04,
        0.015,
        0.015,
        2
      ),
      bareSteelMat
    );
    cutoutCollar.rotation.x = Math.PI / 2;
    cutoutCollar.position.set(0, -0.02, 0);
    scGroup.add(cutoutCollar);

    // Finned blower housing + upper intake scoop
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.3, 0.68), bareSteelMat);
    housing.position.y = 0.12;
    scGroup.add(housing);
    const finStack = new THREE.Mesh(buildFinStackGeo(9, 0.62, 0.66, 0.016, 0.032), chromeMat);
    finStack.position.set(0, 0.13, 0);
    scGroup.add(finStack);

    const scoopGeo = buildBeveledArmorPlate(
      [
        [-0.25, -0.28],
        [0.25, -0.28],
        [0.23, 0.28],
        [-0.23, 0.28],
      ],
      0.16,
      0.022,
      0.022,
      3
    );
    scoopGeo.rotateX(Math.PI / 2);
    const scoop = new THREE.Mesh(scoopGeo, chromeMat);
    scoop.position.set(0, 0.34, -0.02);
    scGroup.add(scoop);

    // 3 red butterfly intake valves with beveled bezels & linkage rod
    const valveGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.052, 20);
    valveGeo.rotateX(Math.PI / 2);
    const bezelGeo = new THREE.TorusGeometry(0.072, 0.01, 8, 20);
    for (const vx of [-0.15, 0, 0.15]) {
      const valve = new THREE.Mesh(valveGeo, redValMat);
      valve.position.set(vx, 0.34, -0.32);
      scGroup.add(valve);
      const bezel = new THREE.Mesh(bezelGeo, chromeMat);
      bezel.position.set(vx, 0.34, -0.345);
      scGroup.add(bezel);
    }
    const linkage = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.42, 8), bareSteelMat);
    linkage.rotation.z = Math.PI / 2;
    linkage.position.set(0, 0.39, -0.33);
    scGroup.add(linkage);

    // Grooved twin front pulleys & serpentine drive belt
    const pulleyGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.065, 24);
    pulleyGeo.rotateX(Math.PI / 2);
    const grooveGeo = new THREE.TorusGeometry(0.09, 0.012, 8, 24);
    for (const py of [0.06, 0.24]) {
      const pulley = new THREE.Mesh(pulleyGeo, trimMat);
      pulley.position.set(0, py, -0.38);
      scGroup.add(pulley);
      const gr = new THREE.Mesh(grooveGeo, bareSteelMat);
      gr.position.set(0, py, -0.38);
      scGroup.add(gr);
    }
    const beltGeo = buildTubeFrameGeo(
      [
        new THREE.Vector3(-0.088, 0.06, -0.38),
        new THREE.Vector3(-0.088, 0.24, -0.38),
        new THREE.Vector3(0, 0.33, -0.38),
        new THREE.Vector3(0.088, 0.24, -0.38),
        new THREE.Vector3(0.088, 0.06, -0.38),
        new THREE.Vector3(0, -0.028, -0.38),
        new THREE.Vector3(-0.088, 0.06, -0.38),
      ],
      0.016,
      28,
      8
    );
    scGroup.add(new THREE.Mesh(beltGeo, trimMat));

    // Exposed V8 exhaust headers curving out of the hood cutout
    for (const sx of [-1, 1]) {
      for (let h = 0; h < 4; h++) {
        const zOff = -0.24 + h * 0.16;
        const header = new THREE.Mesh(
          buildTubeFrameGeo(
            [
              new THREE.Vector3(sx * 0.26, 0.04, zOff),
              new THREE.Vector3(sx * 0.42, 0.08, zOff + 0.04),
              new THREE.Vector3(sx * 0.48, -0.06, zOff + 0.08),
            ],
            0.024,
            12,
            8
          ),
          rustPlateMat
        );
        scGroup.add(header);
      }
    }

    // Sculpted chrome skull hood ornament on vertical riser (Magnum Opus signature!)
    const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 0.16, 12), chromeMat);
    riser.position.set(0, 0.44, -0.08);
    scGroup.add(riser);
    const skullMesh = new THREE.Mesh(buildSculptedSkull(), chromeMat);
    skullMesh.position.set(0, 0.56, -0.08);
    skullMesh.rotation.y = Math.PI;
    skullMesh.scale.set(0.95, 0.95, 0.95);
    scGroup.add(skullMesh);

    bodyGroup.add(scGroup);
    supercharger = scGroup;

    // Magnum Opus 4-blade vertical beveled front ramming tusks + heavy D-ring shackles
    const tuskShape: [number, number][] = [
      [0, -0.34],
      [0.09, -0.18],
      [0.14, 0.28],
      [-0.08, 0.36],
      [-0.12, -0.06],
    ];
    const tuskGeo = buildBeveledArmorPlate(tuskShape, 0.048, 0.014, 0.014, 2);
    tuskGeo.rotateY(Math.PI / 2);
    for (const tx of [-0.66, -0.22, 0.22, 0.66]) {
      const tusk = new THREE.Mesh(tuskGeo, bareSteelMat);
      tusk.position.set(tx, 0.6, -halfL - 0.3);
      tusk.rotation.x = -0.22;
      bodyGroup.add(tusk);
    }
    const shackleGeo = new THREE.TorusGeometry(0.062, 0.018, 10, 18);
    for (const sx of [-0.82, 0.82]) {
      const shackle = new THREE.Mesh(shackleGeo, bareSteelMat);
      shackle.position.set(sx, grilleY - 0.16, -halfL - 0.24);
      shackle.rotation.y = Math.PI / 2;
      bodyGroup.add(shackle);
    }

    // Welded beveled side armor plates along flanks & rocker skirts
    const sidePlateGeo = buildBeveledArmorPlate(
      [
        [-0.72, -0.2],
        [0.72, -0.18],
        [0.68, 0.18],
        [-0.66, 0.16],
      ],
      0.026,
      0.012,
      0.012,
      2
    );
    const rivetMatrices: THREE.Matrix4[] = [];
    const _dummy = new THREE.Object3D();

    for (const sx of [-1, 1]) {
      const plate = new THREE.Mesh(sidePlateGeo, rustPlateMat);
      plate.rotation.y = sx * Math.PI * 0.5;
      plate.position.set(sx * 1.015, 0.66, 0.12);
      bodyGroup.add(plate);

      // Continuous undulating weld beads along armor plate top/bottom seams
      const weldTop = new THREE.Mesh(
        buildWeldBeadGeo(
          [
            new THREE.Vector3(sx * 1.022, 0.84, -0.54),
            new THREE.Vector3(sx * 1.028, 0.845, 0.12),
            new THREE.Vector3(sx * 1.022, 0.835, 0.8),
          ],
          0.011,
          28,
          6,
          sx > 0 ? 3 : 9
        ),
        rustPlateMat
      );
      bodyGroup.add(weldTop);
      const weldBot = new THREE.Mesh(
        buildWeldBeadGeo(
          [
            new THREE.Vector3(sx * 1.015, 0.48, -0.54),
            new THREE.Vector3(sx * 1.02, 0.485, 0.12),
            new THREE.Vector3(sx * 1.015, 0.475, 0.8),
          ],
          0.011,
          28,
          6,
          sx > 0 ? 5 : 11
        ),
        rustPlateMat
      );
      bodyGroup.add(weldBot);

      // Rivet rows along both flanks, hood, roof, and rear quarters
      for (let i = 0; i < 16; i++) {
        const rz = -0.52 + i * 0.088;
        for (const ry of [0.51, 0.81]) {
          _dummy.position.set(sx * 1.032, ry, rz);
          _dummy.rotation.set(0, 0, sx * -Math.PI * 0.5);
          _dummy.updateMatrix();
          rivetMatrices.push(_dummy.matrix.clone());
        }
      }
      for (let i = 0; i < 12; i++) {
        const rz = -1.9 + i * 0.12;
        _dummy.position.set(sx * 0.52, 0.96, rz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.updateMatrix();
        rivetMatrices.push(_dummy.matrix.clone());
      }
    }

    const rivetGeo = new THREE.CylinderGeometry(0.014, 0.016, 0.016, 6);
    const rivetsMesh = buildFastenerInstancedMesh(rivetGeo, bareSteelMat, rivetMatrices);
    bodyGroup.add(rivetsMesh);

    // Bristling forged side armor spikes with base collars
    const sideSpikeGeo = new THREE.ConeGeometry(0.042, 0.36, 8);
    const collarGeo = new THREE.CylinderGeometry(0.056, 0.068, 0.045, 10);
    for (const sx of [-1, 1]) {
      for (const sz of [-1.72, -1.25, -0.82, 0.88, 1.38]) {
        const sy = sz < 0 ? 0.88 : 0.96;
        const sp = new THREE.Mesh(sideSpikeGeo, bareSteelMat);
        sp.rotation.z = sx * -1.18;
        sp.rotation.x = -0.18;
        sp.position.set(sx * 1.12, sy, sz);
        bodyGroup.add(sp);

        const col = new THREE.Mesh(collarGeo, rustPlateMat);
        col.rotation.z = sx * -1.18;
        col.rotation.x = -0.18;
        col.position.set(sx * 0.99, sy - 0.02, sz);
        bodyGroup.add(col);
      }
      // Twin tall vertical smokestack exhaust pipes with heat shields & clamp rings
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 1.18, 20), chromeMat);
      stack.position.set(sx * 0.96, 1.28, 0.48);
      bodyGroup.add(stack);
      const heatShield = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.072, 0.62, 16, 1, true, 0, Math.PI * 1.2),
        rustPlateMat
      );
      heatShield.position.set(sx * 0.96, 1.2, 0.48);
      heatShield.rotation.y = sx > 0 ? Math.PI * 0.4 : -Math.PI * 0.4;
      bodyGroup.add(heatShield);
      for (const ry of [0.88, 1.18, 1.48]) {
        const stackRing = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.048, 16), bareSteelMat);
        stackRing.position.set(sx * 0.96, ry, 0.48);
        bodyGroup.add(stackRing);
      }
      const stackFlame = new THREE.Mesh(flameGeo, flameMat.clone());
      stackFlame.scale.set(0.55, 0.55, 0.65);
      stackFlame.rotation.x = -Math.PI / 2;
      stackFlame.position.set(sx * 0.96, 1.88, 0.48);
      stackFlame.visible = false;
      bodyGroup.add(stackFlame);
      nitroFlames.push(stackFlame);
    }

    // Quad curved side-exit zoomie exhaust pipes behind EACH front wheel arch + side nitro flames!
    for (const sx of [-1, 1]) {
      for (let e = 0; e < 4; e++) {
        const zoomie = new THREE.Mesh(
          buildTubeFrameGeo(
            [
              new THREE.Vector3(sx * 0.86, 0.44 + e * 0.055, -0.78 + e * 0.14),
              new THREE.Vector3(sx * 1.04, 0.48 + e * 0.055, -0.68 + e * 0.16),
              new THREE.Vector3(sx * 1.18, 0.54 + e * 0.055, -0.52 + e * 0.16),
            ],
            0.036,
            14,
            10
          ),
          rustPlateMat
        );
        bodyGroup.add(zoomie);
      }
      const sideFlame = new THREE.Mesh(flameGeo, flameMat.clone());
      sideFlame.scale.set(0.55, 0.55, 0.48);
      sideFlame.rotation.y = sx * 0.9;
      sideFlame.position.set(sx * 1.18, 0.56, -0.38);
      sideFlame.visible = false;
      bodyGroup.add(sideFlame);
      nitroFlames.push(sideFlame);
    }

    // Twin cylindrical wasteland fuel tanks framing the mechanic's central rear saddle ([0, 1.05, 1.46] clear!)
    for (const sx of [-0.52, 0.52]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.88, 20), rustPlateMat);
      tank.rotation.x = Math.PI / 2;
      tank.position.set(sx, 1.13, 1.48);
      bodyGroup.add(tank);
      for (const sz of [1.22, 1.74]) {
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.014, 8, 20), bareSteelMat);
        strap.position.set(sx, 1.13, sz);
        bodyGroup.add(strap);
      }
    }

    // Armored fastback louvers
    for (let i = 0; i < 4; i++) {
      const lv = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.032, 0.14), rustPlateMat);
      lv.position.set(0, 1.34 - i * 0.075, 0.68 + i * 0.2);
      lv.rotation.x = -0.34;
      bodyGroup.add(lv);
    }

    // Welded steel rear ducktail spoiler
    const spoilerGeo = buildBeveledArmorPlate(
      [
        [-0.9, -0.13],
        [0.9, -0.13],
        [0.88, 0.13],
        [-0.88, 0.13],
      ],
      0.045,
      0.012,
      0.012,
      2
    );
    spoilerGeo.rotateX(Math.PI / 2);
    const spoiler = new THREE.Mesh(spoilerGeo, bareSteelMat);
    spoiler.position.set(0, 1.07, 2.08);
    spoiler.rotation.x = -0.34;
    bodyGroup.add(spoiler);

    // Tubular exterior roll-cage rails with cross-bars & collar joints
    for (const sx of [-0.72, 0.72]) {
      const railGeo = buildTubeFrameGeo(
        [
          new THREE.Vector3(sx, 1.0, -0.66),
          new THREE.Vector3(sx * 0.94, 1.44, -0.14),
          new THREE.Vector3(sx * 0.94, 1.42, 0.56),
          new THREE.Vector3(sx * 1.02, 1.04, 1.62),
        ],
        0.032,
        24,
        10
      );
      bodyGroup.add(new THREE.Mesh(railGeo, bareSteelMat));
      for (const jz of [-0.14, 0.56]) {
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.01, 8, 12), rustPlateMat);
        collar.position.set(sx * 0.94, 1.43, jz);
        bodyGroup.add(collar);
      }
    }
    for (const bz of [-0.14, 0.56]) {
      const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.36, 12), bareSteelMat);
      crossBar.rotation.z = Math.PI / 2;
      crossBar.position.set(0, 1.43, bz);
      bodyGroup.add(crossBar);
    }

    // Interior cabin details: bucket seats, dashboard + gauges, steering wheel, shifter, handbrake, cowl
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.92, metalness: 0.08 });
    for (const sx of [-0.34, 0.34]) {
      const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.44), seatMat);
      seatBase.position.set(sx, 0.56, 0.18);
      bodyGroup.add(seatBase);
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.1), seatMat);
      seatBack.position.set(sx, 0.84, 0.38);
      seatBack.rotation.x = -0.22;
      bodyGroup.add(seatBack);
    }
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.24, 0.32), trimMat);
    dash.position.set(0, 0.92, -0.34);
    bodyGroup.add(dash);
    const gaugeGeo = new THREE.TorusGeometry(0.045, 0.008, 8, 16);
    for (const gx of [-0.42, -0.3, -0.18]) {
      const g = new THREE.Mesh(gaugeGeo, chromeMat);
      g.position.set(gx, 0.96, -0.175);
      bodyGroup.add(g);
    }
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 10, 24), trimMat);
    wheelRim.position.set(-0.34, 0.96, -0.1);
    wheelRim.rotation.x = 0.35;
    bodyGroup.add(wheelRim);
    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.13, 0.014), bareSteelMat);
      spoke.position.set(-0.34, 0.96, -0.1);
      spoke.rotation.x = 0.35;
      spoke.rotation.z = (i * Math.PI * 2) / 3;
      bodyGroup.add(spoke);
    }
    const shifter = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.26, 8), chromeMat);
    shifter.position.set(0, 0.72, -0.05);
    shifter.rotation.x = 0.18;
    bodyGroup.add(shifter);
    const handbrake = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.22, 8), redValMat);
    handbrake.position.set(0.06, 0.66, 0.18);
    handbrake.rotation.x = 1.1;
    bodyGroup.add(handbrake);
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.045, 0.18), bareSteelMat);
    cowl.position.set(0, 1.02, -0.58);
    bodyGroup.add(cowl);
  } else if (id === 'nomad') {
    // Classic rear tailgate spare tire (keeps roof-rack basket clear for mechanic!) & twin jerrycans
    const spare = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 8, 14), trimMat);
    spare.rotation.x = 0;
    spare.position.set(0, 1.32, 2.38);
    bodyGroup.add(spare);
    for (const sx of [-0.52, 0.52]) {
      const can = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.38), redValMat);
      can.position.set(sx, 1.98, 0.55);
      bodyGroup.add(can);
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 2.4), rustPlateMat);
      skirt.position.set(sx * 2.15, 0.62, 0.1);
      bodyGroup.add(skirt);
    }
    for (const sx of [-0.68, 0.68]) {
      const rCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, 1.84, -0.2),
        new THREE.Vector3(sx, 1.96, 0.05),
        new THREE.Vector3(sx, 1.96, 1.62),
        new THREE.Vector3(sx, 1.82, 1.84),
      ]);
      bodyGroup.add(new THREE.Mesh(new THREE.TubeGeometry(rCurve, 12, 0.034, 6, false), bareSteelMat));
    }
  } else if (id === 'viper') {
    // Exposed twin-turbo hood vents & jagged steel splitter/wing
    for (const sx of [-0.36, 0.36]) {
      const turbo = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.34, 10), chromeMat);
      turbo.rotation.x = Math.PI / 2;
      turbo.position.set(sx, 0.88, -1.28);
      bodyGroup.add(turbo);
    }
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.055, 0.36), bareSteelMat);
    wing.position.set(0, 1.18, 2.02);
    bodyGroup.add(wing);
    for (const sx of [-0.58, 0.58]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.2), rustPlateMat);
      pylon.position.set(sx, 1.0, 1.98);
      bodyGroup.add(pylon);
    }
  } else if (id === 'titan') {
    // Sloped Furiosa-style spiked cowcatcher dozer wedge
    const wedge = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.72, 0.46), rustPlateMat);
    wedge.position.set(0, 0.72, -halfL - 0.14);
    wedge.rotation.x = 0.48;
    bodyGroup.add(wedge);
    const hazard = new THREE.Mesh(
      new THREE.PlaneGeometry(2.28, 0.15),
      new THREE.MeshStandardMaterial({ map: textures.hazardStripe, roughness: 0.65 })
    );
    hazard.position.set(0, 0.78, -halfL - 0.36);
    hazard.rotation.x = -0.46;
    bodyGroup.add(hazard);
    // Twin vertical chrome smokestack exhausts behind the cab with flame cones!
    for (const sx of [-1.06, 1.06]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 1.85, 10), chromeMat);
      stack.position.set(sx, 1.72, 0.52);
      bodyGroup.add(stack);
      const stackFlame = new THREE.Mesh(flameGeo, flameMat.clone());
      stackFlame.scale.set(0.65, 0.65, 0.7);
      stackFlame.rotation.x = -Math.PI / 2;
      stackFlame.position.set(sx, 2.66, 0.52);
      stackFlame.visible = false;
      bodyGroup.add(stackFlame);
      nitroFlames.push(stackFlame);
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.68, 2.2), bareSteelMat);
      shield.position.set(sx * 1.12, 1.0, 1.1);
      bodyGroup.add(shield);
    }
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

  const headlightMain = new THREE.SpotLight(0xffe7c2, 0, 58, Math.PI / 4.2, 0.65, 1.5);
  headlightMain.position.set(0, hlY + 0.08, hlZ);
  headlightMain.target = headlightTarget;
  bodyGroup.add(headlightMain);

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

  // Dual steel rear exhaust pipes + nitro flames
  for (const sx of [-0.46, 0.46]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.28, 10), bareSteelMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(sx, 0.44, halfL + 0.05);
    bodyGroup.add(pipe);

    const flame = new THREE.Mesh(flameGeo, flameMat.clone());
    flame.position.set(sx, 0.44, halfL + 0.14);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);
  }

  // Muzzle flashes (additive meshes only — zero PointLights!)
  const flashGeo = new THREE.SphereGeometry(0.24, 8, 6);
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

  // Detailed LatheGeometry wheels with Mad Max muscle rake stance & spiked steel hubs
  const wheels: THREE.Group[] = [];
  const frontWheels: THREE.Group[] = [];
  const rimCol = id === 'viper' ? 0xb5bbc2 : 0x5c6066;
  const hubSpikeGeo = new THREE.ConeGeometry(0.052, 0.16, 6);

  // Connected suspension hardware (stays bolted to wheels and articulates dynamically with chassisPivot)
  const axleLen = wheelX * 2 - wheelW * 0.45;
  const frontAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, axleLen, 8), trimMat);
  frontAxle.rotation.z = Math.PI / 2;
  frontAxle.position.set(0, wheelR, wheelZFront);
  root.add(frontAxle);

  const rearAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, axleLen, 8), trimMat);
  rearAxle.rotation.z = Math.PI / 2;
  rearAxle.position.set(0, rearWheelR, wheelZRear);
  root.add(rearAxle);

  const rearDiff = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 8), trimMat);
  rearDiff.position.set(0, rearWheelR, wheelZRear);
  root.add(rearDiff);

  const coilMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.42,
    metalness: 0.45,
  });
  const damperGeo = new THREE.CylinderGeometry(0.032, 0.028, 1, id === 'interceptor' ? 14 : 7);
  const coilGeo =
    id === 'interceptor'
      ? buildCoiloverSpringGeo(0.056, 0.48, 6.5, 0.011, 72)
      : new THREE.CylinderGeometry(0.052, 0.052, 0.52, 7);
  const armGeo = new THREE.BoxGeometry(0.068, 1, 0.075);

  interface SuspCorner {
    sx: number;
    wz: number;
    r: number;
    ww: number;
    strutGroup: THREE.Group;
    armMesh: THREE.Mesh;
  }
  const suspCorners: SuspCorner[] = [];

  for (const [wx, wz, isFront] of [
    [-wheelX, wheelZFront, true],
    [wheelX, wheelZFront, true],
    [-wheelX, wheelZRear, false],
    [wheelX, wheelZRear, false],
  ] as [number, number, boolean][]) {
    const r = isFront ? wheelR : rearWheelR;
    const ww = isFront ? wheelW : rearWheelW;
    const wh = id === 'interceptor' ? buildHighDetailWheel(r, ww, rimCol, true) : buildCarWheel(r, ww, rimCol, true);
    wh.position.set(wx, r, wz);
    // Outward-facing spiked steel wheel hub
    const side = Math.sign(wx);
    const hub = new THREE.Mesh(hubSpikeGeo, bareSteelMat);
    hub.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    hub.position.x = side * (ww * 0.52 + 0.05);
    wh.add(hub);
    root.add(wh);
    wheels.push(wh);
    if (isFront) frontWheels.push(wh);

    const strutGroup = new THREE.Group();
    const damper = new THREE.Mesh(damperGeo, bareSteelMat);
    const coil = new THREE.Mesh(coilGeo, coilMat);
    strutGroup.add(damper, coil);
    root.add(strutGroup);

    const armMesh = new THREE.Mesh(armGeo, trimMat);
    root.add(armMesh);

    suspCorners.push({ sx: side, wz, r, ww, strutGroup, armMesh });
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
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xc9b99b, roughness: 0.65, metalness: 0.35 });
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
    headlightMain.intensity = enabled ? 28 * strength : 0;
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

  // Preallocated vectors for zero-allocation suspension linkage updates
  const _pA = new THREE.Vector3();
  const _pB = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);

  const setSuspensionVisual = (suspY: number, roll = 0, pitch = 0) => {
    const clampedSusp = Math.max(-0.12, Math.min(0.055, suspY));
    const sc = Math.max(0.88, Math.min(1.12, 1 + clampedSusp * 0.45));
    shadowPlane.scale.set(sc, sc, 1);
    const mat = shadowPlane.material as THREE.MeshBasicMaterial;
    mat.opacity = Math.max(0.62, Math.min(0.95, 0.85 - clampedSusp * 0.9));

    const cosR = Math.cos(roll);
    const sinR = Math.sin(roll);
    const sinP = Math.sin(pitch);

    for (let i = 0; i < suspCorners.length; i++) {
      const c = suspCorners[i];
      // Coilover strut linking wheel hub inner collar to upper chassis shock tower
      _pA.set(c.sx * (wheelX - c.ww * 0.36), c.r + 0.02, c.wz);
      const slx = c.sx * w * 0.34;
      const sly = 0.28;
      _pB.set(
        slx * cosR - sly * sinR,
        rollCenterY + clampedSusp + slx * sinR + sly * cosR - c.wz * sinP,
        c.wz
      );
      _dir.subVectors(_pB, _pA);
      const strutLen = Math.max(0.05, _dir.length());
      c.strutGroup.position.addVectors(_pA, _pB).multiplyScalar(0.5);
      c.strutGroup.scale.set(1, strutLen, 1);
      _dir.divideScalar(strutLen);
      c.strutGroup.quaternion.setFromUnitVectors(_up, _dir);

      // Lower control arm linking wheel knuckle to inner frame rail
      _pA.set(c.sx * (wheelX - c.ww * 0.28), c.r - 0.03, c.wz);
      const alx = c.sx * w * 0.2;
      const aly = underY - rollCenterY;
      _pB.set(
        alx * cosR - aly * sinR,
        rollCenterY + clampedSusp + alx * sinR + aly * cosR - c.wz * sinP,
        c.wz
      );
      _dir.subVectors(_pB, _pA);
      const armLen = Math.max(0.05, _dir.length());
      c.armMesh.position.addVectors(_pA, _pB).multiplyScalar(0.5);
      c.armMesh.scale.set(1, armLen, 1);
      _dir.divideScalar(armLen);
      c.armMesh.quaternion.setFromUnitVectors(_up, _dir);
    }
  };

  setSuspensionVisual(0, 0, 0);

  // Sculpted Mad Max-style wasteland mechanic companion perched on the rear deck
  const companion = buildCompanionRig(id, textures);
  bodyGroup.add(companion.root);

  return {
    root,
    chassisPivot,
    bodyGroup,
    rollCenterY,
    companion,
    wheels,
    frontWheels,
    nitroFlames,
    brakeLights,
    headlightMain,
    headlightTarget,
    headlightCones,
    headlightLenses,
    supercharger,
    muzzleMeshLeft,
    muzzleMeshRight,
    muzzleMeshTop,
    bodyMaterial,
    setHeadlightsEnabled,
    setArmorVisual,
    setSuspensionVisual,
    dispose() {
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          geos.add(obj.geometry);
          if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
          else mats.add(obj.material);
        }
      });
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
