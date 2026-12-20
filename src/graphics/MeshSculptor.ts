import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface CarStation {
  /** Longitudinal position: negative = front (-Z), positive = rear (+Z) */
  z: number;
  /** Half-width at rocker/bottom panel */
  halfWidthBottom: number;
  /** Half-width at sculpted beltline/shoulder over wheels */
  halfWidthShoulder: number;
  /** Half-width at roofline/greenhouse top (tumblehome < halfWidthShoulder!) */
  halfWidthTop: number;
  /** Ground clearance Y at bottom */
  yBottom: number;
  /** Beltline / fender top Y */
  yShoulder: number;
  /** Roof / hood top edge Y */
  yTopEdge: number;
  /** Extra crown arch height at center X = 0 */
  crown: number;
}

/**
 * Generates a smooth, watertight, multi-station lofted automotive body shell.
 * Cross-section wraps smoothly around rocker -> lower flank -> sculpted fender shoulder ->
 * sloped greenhouse tumblehome -> crowned hood/roof -> mirrored opposite side.
 * Eliminates boxy walls completely.
 */
export function buildLoftedCarBody(stations: CarStation[]): THREE.BufferGeometry {
  // 12-point symmetric cross-section per station (CW looking from front)
  const ringPoints = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const minZ = stations[0].z;
  const maxZ = stations[stations.length - 1].z;
  const zSpan = Math.max(0.001, maxZ - minZ);

  const buildRing = (s: CarStation): [number, number][] => {
    const yMidLower = s.yBottom + (s.yShoulder - s.yBottom) * 0.48;
    const xLower = (s.halfWidthBottom + s.halfWidthShoulder) * 0.5 + 0.03;
    const yPinch = s.yShoulder + (s.yTopEdge - s.yShoulder) * 0.35;
    const xPinch = (s.halfWidthShoulder + s.halfWidthTop) * 0.5 + 0.025;
    const crownMid = s.yTopEdge + s.crown;

    return [
      [0, s.yBottom],                        // 0: bottom center
      [s.halfWidthBottom, s.yBottom + 0.02], // 1: right rocker
      [xLower, yMidLower],                   // 2: right lower flare
      [s.halfWidthShoulder, s.yShoulder],    // 3: right shoulder / beltline
      [xPinch, yPinch],                      // 4: right greenhouse slope
      [s.halfWidthTop, s.yTopEdge],          // 5: right roof rail
      [0, crownMid],                         // 6: center roof/hood crown
      [-s.halfWidthTop, s.yTopEdge],         // 7: left roof rail
      [-xPinch, yPinch],                     // 8: left greenhouse slope
      [-s.halfWidthShoulder, s.yShoulder],   // 9: left shoulder / beltline
      [-xLower, yMidLower],                  // 10: left lower flare
      [-s.halfWidthBottom, s.yBottom + 0.02],// 11: left rocker
    ];
  };

  // Duplicate seam vertex so UVs wrap cleanly
  const cols = ringPoints + 1;

  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    const ring = buildRing(s);
    const vCoord = (s.z - minZ) / zSpan;
    for (let j = 0; j < cols; j++) {
      const p = ring[j % ringPoints];
      positions.push(p[0], p[1], s.z);
      uvs.push(j / ringPoints, vCoord);
    }
  }

  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < ringPoints; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      // Outward CCW winding when ring runs CCW around +Z (front=-Z to rear=+Z)
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  // Front cap (station 0, facing -Z)
  const frontRing = buildRing(stations[0]);
  const fCenterY = (stations[0].yBottom + stations[0].yTopEdge) * 0.52;
  const fCenterIdx = positions.length / 3;
  positions.push(0, fCenterY, stations[0].z - 0.04);
  uvs.push(0.5, 0.0);
  const fRingStart = positions.length / 3;
  for (let j = 0; j < ringPoints; j++) {
    positions.push(frontRing[j][0], frontRing[j][1], stations[0].z);
    uvs.push(0.5 + frontRing[j][0] * 0.35, 0.5 + (frontRing[j][1] - fCenterY) * 0.35);
  }
  for (let j = 0; j < ringPoints; j++) {
    const next = (j + 1) % ringPoints;
    indices.push(fCenterIdx, fRingStart + next, fRingStart + j);
  }

  // Rear cap (last station, facing +Z)
  const lastIdx = stations.length - 1;
  const rearRing = buildRing(stations[lastIdx]);
  const rCenterY = (stations[lastIdx].yBottom + stations[lastIdx].yTopEdge) * 0.52;
  const rCenterIdx = positions.length / 3;
  positions.push(0, rCenterY, stations[lastIdx].z + 0.03);
  uvs.push(0.5, 1.0);
  const rRingStart = positions.length / 3;
  for (let j = 0; j < ringPoints; j++) {
    positions.push(rearRing[j][0], rearRing[j][1], stations[lastIdx].z);
    uvs.push(0.5 + rearRing[j][0] * 0.35, 0.5 + (rearRing[j][1] - rCenterY) * 0.35);
  }
  for (let j = 0; j < ringPoints; j++) {
    const next = (j + 1) % ringPoints;
    indices.push(rCenterIdx, rRingStart + j, rRingStart + next);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved realistic tire + concave 5-spoke alloy rim + vented brake rotor + caliper.
 */
export function buildCarWheel(radius: number, width: number, rimColor: number, showBrakes = true): THREE.Group {
  const grp = new THREE.Group();
  const hw = width * 0.5;
  const innerR = radius * 0.62;

  // Lathe tire profile with rounded sidewalls and tread shoulder
  const profile = [
    new THREE.Vector2(innerR, -hw * 0.88),
    new THREE.Vector2(radius * 0.78, -hw),
    new THREE.Vector2(radius * 0.94, -hw * 0.96),
    new THREE.Vector2(radius, -hw * 0.76),
    new THREE.Vector2(radius, hw * 0.76),
    new THREE.Vector2(radius * 0.94, hw * 0.96),
    new THREE.Vector2(radius * 0.78, hw),
    new THREE.Vector2(innerR, hw * 0.88),
    new THREE.Vector2(innerR, -hw * 0.88),
  ];
  const tireGeo = new THREE.LatheGeometry(profile, 28);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x151619,
    roughness: 0.9,
    metalness: 0.04,
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  grp.add(tire);

  // Inner alloy barrel
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.28,
    metalness: 0.88,
  });
  const barrelGeo = new THREE.CylinderGeometry(innerR * 1.02, innerR * 1.02, width * 0.78, 20, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, rimMat);
  grp.add(barrel);

  // Concave lip ring on both faces
  const lipGeo = new THREE.TorusGeometry(innerR * 0.96, radius * 0.036, 8, 24);
  lipGeo.rotateY(Math.PI / 2);
  for (const sx of [-1, 1]) {
    const lip = new THREE.Mesh(lipGeo, rimMat);
    lip.position.x = sx * hw * 0.76;
    grp.add(lip);
  }

  // Sculpted tapered 5 spokes
  const spokeGeo = new THREE.BoxGeometry(width * 0.14, innerR * 1.88, radius * 0.11);
  for (let i = 0; i < 5; i++) {
    const ang = (i * Math.PI * 2) / 5;
    const s = new THREE.Mesh(spokeGeo, rimMat);
    s.scale.set(1, 0.52, 1);
    const radial = innerR * 0.44;
    s.position.set(hw * 0.42, Math.cos(ang) * radial, Math.sin(ang) * radial);
    s.rotation.x = ang;
    grp.add(s);
    const s2 = s.clone();
    s2.position.x = -hw * 0.42;
    grp.add(s2);
  }

  // Center lug cap
  const hubGeo = new THREE.CylinderGeometry(radius * 0.17, radius * 0.19, width * 0.68, 12);
  hubGeo.rotateZ(Math.PI / 2);
  grp.add(new THREE.Mesh(hubGeo, rimMat));

  if (showBrakes) {
    const rotorMat = new THREE.MeshStandardMaterial({ color: 0x62676f, roughness: 0.4, metalness: 0.85 });
    const rotorGeo = new THREE.CylinderGeometry(radius * 0.46, radius * 0.46, width * 0.14, 18);
    rotorGeo.rotateZ(Math.PI / 2);
    grp.add(new THREE.Mesh(rotorGeo, rotorMat));

    const calMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.42, metalness: 0.35 });
    const cal = new THREE.Mesh(new THREE.BoxGeometry(width * 0.28, radius * 0.28, radius * 0.18), calMat);
    cal.position.set(0, radius * 0.36, 0);
    grp.add(cal);
  }

  return grp;
}

/**
 * Organic muscular limb segment generated via LatheGeometry, pivoted at Y = 0 extending down to -length.
 */
export function buildOrganicLimb(
  length: number,
  rTop: number,
  rMid: number,
  rBot: number,
  segments = 12
): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.002, 0.015),
    new THREE.Vector2(rTop * 0.86, 0),
    new THREE.Vector2(rTop, -length * 0.14),
    new THREE.Vector2(rMid * 1.06, -length * 0.38),
    new THREE.Vector2(rMid * 0.94, -length * 0.66),
    new THREE.Vector2(rBot * 1.05, -length * 0.88),
    new THREE.Vector2(rBot * 0.82, -length),
    new THREE.Vector2(0.002, -length - 0.012),
  ];
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Vertex-sculpted organic zombie cranium with brow ridge, sunken eye sockets,
 * pronounced cheekbones, and narrowed maxilla. Zero cubes!
 */
export function buildSculptedSkull(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.145, 16, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Slightly elongated human skull
    y *= 1.18;
    z *= 1.1;
    x *= 0.9;

    // Slight taper toward chin & cheekbones
    if (y < 0) {
      const t = Math.min(1, -y / 0.16);
      x *= 1 - t * 0.28;
      if (z > 0) z += t * 0.02;
    }

    // Prominent brow ridge
    if (z > 0.06 && y > 0.02 && y < 0.09) {
      z += 0.026 * Math.exp(-Math.pow((y - 0.055) / 0.028, 2));
    }

    // Sunken eye sockets
    if (z > 0.06 && y > -0.02 && y < 0.045) {
      const lEye = Math.exp(-((x + 0.052) ** 2 + (y - 0.015) ** 2) / 0.0012);
      const rEye = Math.exp(-((x - 0.052) ** 2 + (y - 0.015) ** 2) / 0.0012);
      z -= (lEye + rEye) * 0.048;
    }

    // Subtle hollowed cheeks
    if (z > 0.02 && y < -0.01 && y > -0.09) {
      const cheek = Math.exp(-Math.pow((Math.abs(x) - 0.085) / 0.032, 2));
      x *= 1 - cheek * 0.14;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Multi-ring anatomical hunched torso geometry (10 vertical rings x 14 radial segments).
 */
export function buildSculptedTorso(
  height: number,
  shoulderW: number,
  waistW: number,
  depth: number,
  hunch = 0.055
): THREE.BufferGeometry {
  const rings = 9;
  const segs = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= rings; i++) {
    const t = i / rings; // 0 = pelvis/bottom, 1 = neck/top
    const y = (t - 0.5) * height;

    // Anatomical width curve: hips -> narrow waist -> wide ribcage/shoulders -> neck taper
    let rx: number;
    let rz: number;
    if (t < 0.25) {
      const k = t / 0.25;
      rx = THREE.MathUtils.lerp(waistW * 1.08, waistW * 0.92, k);
      rz = depth * THREE.MathUtils.lerp(0.95, 0.85, k);
    } else if (t < 0.78) {
      const k = (t - 0.25) / 0.53;
      rx = THREE.MathUtils.lerp(waistW * 0.92, shoulderW, Math.sin(k * Math.PI * 0.5));
      rz = depth * THREE.MathUtils.lerp(0.85, 1.12, Math.sin(k * Math.PI * 0.65));
    } else {
      const k = (t - 0.78) / 0.22;
      rx = THREE.MathUtils.lerp(shoulderW, shoulderW * 0.36, k * k);
      rz = depth * THREE.MathUtils.lerp(1.06, 0.55, k);
    }

    // Forward spinal hunch near upper back
    const zOffset = Math.pow(t, 1.8) * hunch;

    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      // Flatten back & slightly puff pectorals
      const sinA = Math.sin(a);
      const cosA = Math.cos(a);
      const pec = cosA > 0 && t > 0.5 && t < 0.82 ? 1.08 : 1.0;
      const x = sinA * rx;
      const z = cosA * rz * pec + zOffset;
      positions.push(x, y, z);
      uvs.push(j / segs, t);
    }
  }

  const cols = segs + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Authentic sloped concrete New Jersey highway barrier profile.
 */
export function buildJerseyBarrierGeo(width: number, height = 1.08, thickness = 0.68): THREE.ExtrudeGeometry {
  const hb = thickness * 0.5;
  const ht = thickness * 0.2;
  const shape = new THREE.Shape();
  shape.moveTo(-hb, 0);
  shape.lineTo(hb, 0);
  shape.lineTo(hb, height * 0.14);
  shape.lineTo(hb * 0.58, height * 0.36);
  shape.lineTo(ht, height);
  shape.lineTo(-ht, height);
  shape.lineTo(-hb * 0.58, height * 0.36);
  shape.lineTo(-hb, height * 0.14);
  shape.closePath();

  const inner = Math.max(0.2, width - 0.08);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: inner,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -inner * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Ribbed 55-gallon steel fuel drum via LatheGeometry.
 */
export function buildRibbedBarrelGeo(radius = 0.36, height = 1.08): THREE.LatheGeometry {
  const r = radius;
  const rib = radius * 1.065;
  const rim = radius * 1.05;
  const pts = [
    new THREE.Vector2(0.002, 0),
    new THREE.Vector2(r * 0.96, 0),
    new THREE.Vector2(rim, 0.025),
    new THREE.Vector2(r, 0.055),
    new THREE.Vector2(r, height * 0.28),
    new THREE.Vector2(rib, height * 0.31),
    new THREE.Vector2(r, height * 0.34),
    new THREE.Vector2(r, height * 0.64),
    new THREE.Vector2(rib, height * 0.67),
    new THREE.Vector2(r, height * 0.7),
    new THREE.Vector2(r, height - 0.055),
    new THREE.Vector2(rim, height - 0.025),
    new THREE.Vector2(r * 0.95, height),
    new THREE.Vector2(0.002, height),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// ADDITIVE HIGH-POLY SCULPTING HELPERS (Vehicle Hero Upgrades)
// Existing 7 exported builders above remain completely untouched.
// ============================================================================

export interface DentSpec {
  center: THREE.Vector3;
  radius: number;
  depth: number;
  sharp?: number;
}

/**
 * Deterministic 3D hash-based value noise in [-1, 1] for battle ripples, weld beads, and patina.
 */
export function seededNoise3D(x: number, y: number, z: number, seed = 1): number {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.31) * 43758.5453123;
  return (h - Math.floor(h)) * 2 - 1;
}

/**
 * Applies localized battle dents (inward Gaussian depression + subtle outward oil-can rim bulge).
 */
export function applyDents(geo: THREE.BufferGeometry, dents: DentSpec[]): THREE.BufferGeometry {
  if (dents.length === 0) return geo;
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nrm, i);
    let offset = 0;
    for (let d = 0; d < dents.length; d++) {
      const dent = dents[d];
      const dist = v.distanceTo(dent.center);
      if (dist < dent.radius * 1.45) {
        const u = dist / dent.radius;
        const sharp = dent.sharp ?? 2.2;
        const pit = Math.exp(-Math.pow(u, sharp) * 2.4);
        const rim = Math.exp(-Math.pow((u - 1.05) / 0.28, 2)) * 0.18;
        offset += dent.depth * (rim - pit);
      }
    }
    if (offset !== 0) {
      v.addScaledVector(n, offset);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Applies subtle low-frequency panel ripples / hand-hammered waviness.
 */
export function applyPanelRipples(
  geo: THREE.BufferGeometry,
  amp = 0.0045,
  freq = 4.2,
  seed = 7
): THREE.BufferGeometry {
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const w1 = Math.sin(z * freq + seed) * Math.cos(y * (freq * 1.15) - x * 2.3);
    const w2 = Math.sin(z * freq * 2.1 - y * 3.1 + seed * 1.7) * 0.4;
    const disp = (w1 + w2) * amp;
    pos.setXYZ(
      i,
      x + nrm.getX(i) * disp,
      y + nrm.getY(i) * disp,
      z + nrm.getZ(i) * disp
    );
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * High-resolution Catmull-Rom lofted automotive body shell with smooth compound curves,
 * subtle wheel-arch flare relief, hood crown, outward CCW winding, and optional dents/ripples.
 */
export function buildSmoothCarBody(
  stations: CarStation[],
  longSegs = 52,
  ringSegs = 36,
  dents: DentSpec[] = [],
  rippleAmp = 0.003
): THREE.BufferGeometry {
  const sampleField = (getter: (s: CarStation) => number): THREE.CatmullRomCurve3 =>
    new THREE.CatmullRomCurve3(
      stations.map((s) => new THREE.Vector3(s.z, getter(s), 0)),
      false,
      'centripetal'
    );

  const cHb = sampleField((s) => s.halfWidthBottom);
  const cHs = sampleField((s) => s.halfWidthShoulder);
  const cHt = sampleField((s) => s.halfWidthTop);
  const cYb = sampleField((s) => s.yBottom);
  const cYs = sampleField((s) => s.yShoulder);
  const cYt = sampleField((s) => s.yTopEdge);
  const cCr = sampleField((s) => s.crown);

  const minZ = stations[0].z;
  const maxZ = stations[stations.length - 1].z;
  const zSpan = Math.max(0.001, maxZ - minZ);

  const buildSmoothRing = (t: number): [number, number][] => {
    const hb = cHb.getPointAt(t).y;
    const hs = cHs.getPointAt(t).y;
    const ht = cHt.getPointAt(t).y;
    const yb = cYb.getPointAt(t).y;
    const ys = cYs.getPointAt(t).y;
    const yt = cYt.getPointAt(t).y;
    const cr = cCr.getPointAt(t).y;

    const yMidLower = yb + (ys - yb) * 0.48;
    const xLower = (hb + hs) * 0.5 + 0.032;
    const yPinch = ys + (yt - ys) * 0.35;
    const xPinch = (hs + ht) * 0.5 + 0.025;
    const crownMid = yt + cr;

    const ctrl = [
      new THREE.Vector3(0, yb, 0),
      new THREE.Vector3(hb, yb + 0.02, 0),
      new THREE.Vector3(xLower, yMidLower, 0),
      new THREE.Vector3(hs, ys, 0),
      new THREE.Vector3(xPinch, yPinch, 0),
      new THREE.Vector3(ht, yt, 0),
      new THREE.Vector3(0, crownMid, 0),
      new THREE.Vector3(-ht, yt, 0),
      new THREE.Vector3(-xPinch, yPinch, 0),
      new THREE.Vector3(-hs, ys, 0),
      new THREE.Vector3(-xLower, yMidLower, 0),
      new THREE.Vector3(-hb, yb + 0.02, 0),
    ];
    const loop = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal');
    const pts: [number, number][] = [];
    for (let j = 0; j < ringSegs; j++) {
      const p = loop.getPoint(j / ringSegs);
      pts.push([p.x, p.y]);
    }
    return pts;
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cols = ringSegs + 1;

  for (let i = 0; i <= longSegs; i++) {
    const t = i / longSegs;
    const z = cHb.getPointAt(t).x;
    const ring = buildSmoothRing(t);
    const vCoord = (z - minZ) / zSpan;
    for (let j = 0; j < cols; j++) {
      const p = ring[j % ringSegs];
      positions.push(p[0], p[1], z);
      uvs.push(j / ringSegs, vCoord);
    }
  }

  for (let i = 0; i < longSegs; i++) {
    for (let j = 0; j < ringSegs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  // Front cap (-Z)
  const frontRing = buildSmoothRing(0);
  const fCenterY = (stations[0].yBottom + stations[0].yTopEdge) * 0.52;
  const fCenterIdx = positions.length / 3;
  positions.push(0, fCenterY, stations[0].z - 0.045);
  uvs.push(0.5, 0.0);
  const fRingStart = positions.length / 3;
  for (let j = 0; j < ringSegs; j++) {
    positions.push(frontRing[j][0], frontRing[j][1], stations[0].z);
    uvs.push(0.5 + frontRing[j][0] * 0.35, 0.5 + (frontRing[j][1] - fCenterY) * 0.35);
  }
  for (let j = 0; j < ringSegs; j++) {
    const next = (j + 1) % ringSegs;
    indices.push(fCenterIdx, fRingStart + next, fRingStart + j);
  }

  // Rear cap (+Z)
  const lastIdx = stations.length - 1;
  const rearRing = buildSmoothRing(1);
  const rCenterY = (stations[lastIdx].yBottom + stations[lastIdx].yTopEdge) * 0.52;
  const rCenterIdx = positions.length / 3;
  positions.push(0, rCenterY, stations[lastIdx].z + 0.035);
  uvs.push(0.5, 1.0);
  const rRingStart = positions.length / 3;
  for (let j = 0; j < ringSegs; j++) {
    positions.push(rearRing[j][0], rearRing[j][1], stations[lastIdx].z);
    uvs.push(0.5 + rearRing[j][0] * 0.35, 0.5 + (rearRing[j][1] - rCenterY) * 0.35);
  }
  for (let j = 0; j < ringSegs; j++) {
    const next = (j + 1) % ringSegs;
    indices.push(rCenterIdx, rRingStart + j, rRingStart + next);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  if (rippleAmp > 0) applyPanelRipples(geo, rippleAmp, 4.6, 13);
  if (dents.length > 0) applyDents(geo, dents);
  return geo;
}

/**
 * Extruded beveled armor plate from a 2D polygon silhouette.
 */
export function buildBeveledArmorPlate(
  points: [number, number][],
  thickness = 0.028,
  bevelSize = 0.012,
  bevelThickness = 0.01,
  bevelSegments = 2
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSize,
    bevelThickness,
    bevelSegments,
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Irregular rippled weld bead tube following a 3D seam path.
 */
export function buildWeldBeadGeo(
  points: THREE.Vector3[],
  radius = 0.01,
  tubularSegs = 28,
  radialSegs = 6,
  seed = 1
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = seededNoise3D(x * 38, y * 38, z * 38, seed) * radius * 0.35;
    pos.setXYZ(i, x + n, y + n * 0.6, z + n);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Clean Catmull-Rom tubular frame geometry for roll-cages, brush bars, and exhaust headers.
 */
export function buildTubeFrameGeo(
  points: THREE.Vector3[],
  radius: number,
  tubularSegs = 24,
  radialSegs = 10
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
}

/**
 * Helical coilover spring geometry centered along Y in [-height/2, +height/2].
 */
export function buildCoiloverSpringGeo(
  radius = 0.056,
  height = 0.44,
  coils = 6.5,
  wireRadius = 0.011,
  segs = 72
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = Math.max(16, Math.floor(coils * 6));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * coils * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(ang) * radius, (t - 0.5) * height, Math.sin(ang) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, segs, wireRadius, 6, false);
}

/**
 * Merged cooling fin stack for supercharger blowers, radiators, and intercoolers.
 */
export function buildFinStackGeo(
  count: number,
  width: number,
  depth: number,
  thickness: number,
  spacing: number
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const totalH = (count - 1) * spacing;
  for (let i = 0; i < count; i++) {
    const fin = new THREE.BoxGeometry(width, thickness, depth);
    fin.translate(0, i * spacing - totalH * 0.5, 0);
    parts.push(fin);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!merged) throw new Error('Failed to merge fin stack geometry');
  merged.computeVertexNormals();
  return merged;
}

/**
 * Single draw-call InstancedMesh builder for rivets, hex bolts, washers, and lug nuts.
 */
export function buildFastenerInstancedMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  matrices: THREE.Matrix4[]
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
  for (let i = 0; i < matrices.length; i++) {
    mesh.setMatrixAt(i, matrices[i]);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/**
 * High-detail wheel assembly for the hero Interceptor:
 * treaded Lathe tire (48 segs), concave sculpted 5-spoke alloy rim, drilled/slotted brake rotor,
 * multi-piston caliper, 5 lug nuts, and shared materials inside the wheel group.
 */
export function buildHighDetailWheel(
  radius: number,
  width: number,
  rimColor: number,
  showBrakes = true
): THREE.Group {
  const grp = new THREE.Group();
  const hw = width * 0.5;
  const innerR = radius * 0.62;

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x151619,
    roughness: 0.9,
    metalness: 0.04,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.28,
    metalness: 0.88,
  });

  // High-res Lathe tire profile with tread ribs & shoulder blocks
  const profile = [
    new THREE.Vector2(innerR, -hw * 0.9),
    new THREE.Vector2(radius * 0.78, -hw),
    new THREE.Vector2(radius * 0.92, -hw * 0.98),
    new THREE.Vector2(radius * 0.99, -hw * 0.82),
    new THREE.Vector2(radius, -hw * 0.66),
    new THREE.Vector2(radius * 0.982, -hw * 0.56),
    new THREE.Vector2(radius, -hw * 0.44),
    new THREE.Vector2(radius, -hw * 0.14),
    new THREE.Vector2(radius * 0.978, -hw * 0.05),
    new THREE.Vector2(radius * 0.978, hw * 0.05),
    new THREE.Vector2(radius, hw * 0.14),
    new THREE.Vector2(radius, hw * 0.44),
    new THREE.Vector2(radius * 0.982, hw * 0.56),
    new THREE.Vector2(radius, hw * 0.66),
    new THREE.Vector2(radius * 0.99, hw * 0.82),
    new THREE.Vector2(radius * 0.92, hw * 0.98),
    new THREE.Vector2(radius * 0.78, hw),
    new THREE.Vector2(innerR, hw * 0.9),
    new THREE.Vector2(innerR, -hw * 0.9),
  ];
  const tireGeo = new THREE.LatheGeometry(profile, 44);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  grp.add(tire);

  // Inner alloy barrel & stepped lip rings
  const barrelGeo = new THREE.CylinderGeometry(innerR * 1.02, innerR * 1.02, width * 0.8, 32, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  grp.add(new THREE.Mesh(barrelGeo, rimMat));

  const lipGeo = new THREE.TorusGeometry(innerR * 0.96, radius * 0.036, 10, 32);
  lipGeo.rotateY(Math.PI / 2);
  for (const sx of [-1, 1]) {
    const lip = new THREE.Mesh(lipGeo, rimMat);
    lip.position.x = sx * hw * 0.76;
    grp.add(lip);
  }

  // Concave sculpted 5-spoke alloy rim (unobstructed!)
  const spokeShape = new THREE.Shape();
  spokeShape.moveTo(-radius * 0.048, radius * 0.14);
  spokeShape.lineTo(radius * 0.048, radius * 0.14);
  spokeShape.lineTo(radius * 0.068, innerR * 0.94);
  spokeShape.lineTo(-radius * 0.068, innerR * 0.94);
  spokeShape.closePath();
  const spokeGeo = new THREE.ExtrudeGeometry(spokeShape, {
    depth: width * 0.09,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    bevelSegments: 2,
  });
  spokeGeo.translate(0, 0, -width * 0.045);
  spokeGeo.rotateY(Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const ang = (i * Math.PI * 2) / 5;
    const s = new THREE.Mesh(spokeGeo, rimMat);
    s.position.x = hw * 0.42;
    s.rotation.x = ang;
    grp.add(s);
    const sIn = new THREE.Mesh(spokeGeo, rimMat);
    sIn.position.x = -hw * 0.42;
    sIn.rotation.x = ang;
    grp.add(sIn);
  }

  // Center hub + 5 lug nuts
  const hubGeo = new THREE.CylinderGeometry(radius * 0.175, radius * 0.195, width * 0.68, 18);
  hubGeo.rotateZ(Math.PI / 2);
  grp.add(new THREE.Mesh(hubGeo, rimMat));

  const lugGeo = new THREE.CylinderGeometry(radius * 0.022, radius * 0.022, width * 0.1, 6);
  lugGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const ang = (i * Math.PI * 2) / 5 + 0.31;
    for (const sx of [-1, 1]) {
      const lug = new THREE.Mesh(lugGeo, rimMat);
      lug.position.set(sx * hw * 0.46, Math.cos(ang) * radius * 0.12, Math.sin(ang) * radius * 0.12);
      grp.add(lug);
    }
  }

  if (showBrakes) {
    const rotorMat = new THREE.MeshStandardMaterial({ color: 0x62676f, roughness: 0.38, metalness: 0.86 });
    const rotorGeo = new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, width * 0.14, 28);
    rotorGeo.rotateZ(Math.PI / 2);
    grp.add(new THREE.Mesh(rotorGeo, rotorMat));

    const slotRingGeo = new THREE.TorusGeometry(radius * 0.36, 0.008, 6, 28);
    slotRingGeo.rotateY(Math.PI / 2);
    for (const sx of [-1, 1]) {
      const sr = new THREE.Mesh(slotRingGeo, rotorMat);
      sr.position.x = sx * width * 0.072;
      grp.add(sr);
    }

    const calMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.4, metalness: 0.38 });
    const calGeo = new THREE.ExtrudeGeometry(
      (() => {
        const sh = new THREE.Shape();
        sh.moveTo(-radius * 0.11, radius * 0.24);
        sh.lineTo(radius * 0.11, radius * 0.24);
        sh.lineTo(radius * 0.14, radius * 0.44);
        sh.lineTo(-radius * 0.14, radius * 0.44);
        sh.closePath();
        return sh;
      })(),
      { depth: width * 0.24, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }
    );
    calGeo.translate(0, 0, -width * 0.12);
    calGeo.rotateY(Math.PI / 2);
    grp.add(new THREE.Mesh(calGeo, calMat));
  }

  return grp;
}

