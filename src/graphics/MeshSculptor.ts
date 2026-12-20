import * as THREE from 'three';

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
