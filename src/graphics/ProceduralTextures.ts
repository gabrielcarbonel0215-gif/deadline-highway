import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface ProceduralTextureLibrary {
  road: PBRTextureSet;
  shoulder: PBRTextureSet;
  concrete: PBRTextureSet;
  rustedMetal: PBRTextureSet;
  carbonFiber: THREE.CanvasTexture;
  signQuarantine: THREE.CanvasTexture;
  signHighway: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  zombieSkin: THREE.CanvasTexture;
  softGlow: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  sparkStreak: THREE.CanvasTexture;
  dispose(): void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Converts a grayscale heightfield (0..255) canvas to a tangent-space normal map
 * using a Sobel 3x3 gradient filter.
 */
function heightToNormalCanvas(heightData: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const out = img.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heightData[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;

      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      const idx = (y * size + x) * 4;
      out[idx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 8
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function buildRoadTextures(anisotropy: number): PBRTextureSet {
  const size = 1024;
  const rng = mulberry32(202601);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const height = new Float32Array(size * size);

  // Base dark wet asphalt
  cCtx.fillStyle = '#25272b';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c8c8c8'; // ~0.78 base roughness
  rCtx.fillRect(0, 0, size, size);

  // Aggregate mineral grain
  const imgC = cCtx.getImageData(0, 0, size, size);
  const imgR = rCtx.getImageData(0, 0, size, size);
  for (let i = 0; i < size * size; i++) {
    const n = (rng() - 0.5) * 26;
    const x = i % size;
    const y = (i / size) | 0;
    // Slight longitudinal tire wear darkening along the 4 lanes
    const laneMod = Math.sin((x / size) * Math.PI * 8);
    const wear = Math.max(0, laneMod) * -8;

    const p = i * 4;
    imgC.data[p] = Math.max(18, Math.min(255, 38 + n + wear));
    imgC.data[p + 1] = Math.max(18, Math.min(255, 40 + n + wear));
    imgC.data[p + 2] = Math.max(20, Math.min(255, 44 + n + wear));
    imgC.data[p + 3] = 255;

    const rBase = Math.max(120, Math.min(245, 198 + n * 1.1 + wear * 2.8));
    imgR.data[p] = rBase;
    imgR.data[p + 1] = rBase;
    imgR.data[p + 2] = rBase;
    imgR.data[p + 3] = 255;

    height[y * size + x] = 0.5 + n * 0.015;
  }
  cCtx.putImageData(imgC, 0, 0);
  rCtx.putImageData(imgR, 0, 0);

  // Reflective rain puddles (low roughness patches + darker albedo)
  for (let i = 0; i < 16; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const rx = 45 + rng() * 110;
    const ry = 70 + rng() * 190;

    const cg = cCtx.createRadialGradient(px, py, rx * 0.1, px, py, Math.max(rx, ry));
    cg.addColorStop(0, 'rgba(10, 14, 19, 0.55)');
    cg.addColorStop(0.7, 'rgba(14, 18, 24, 0.28)');
    cg.addColorStop(1, 'rgba(14, 18, 24, 0)');
    cCtx.save();
    cCtx.translate(px, py);
    cCtx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    cCtx.fillStyle = cg;
    cCtx.beginPath();
    cCtx.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
    cCtx.fill();
    cCtx.restore();

    const rg = rCtx.createRadialGradient(px, py, rx * 0.08, px, py, Math.max(rx, ry));
    rg.addColorStop(0, 'rgba(26, 26, 26, 0.96)'); // mirror-wet 0.10 roughness
    rg.addColorStop(0.65, 'rgba(55, 55, 55, 0.72)');
    rg.addColorStop(1, 'rgba(200, 200, 200, 0)');
    rCtx.save();
    rCtx.translate(px, py);
    rCtx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();
  }

  // Cracks etched into asphalt & heightmap
  cCtx.strokeStyle = 'rgba(12, 12, 14, 0.65)';
  cCtx.lineWidth = 2.5;
  for (let i = 0; i < 24; i++) {
    let cx = rng() * size;
    let cy = rng() * size;
    cCtx.beginPath();
    cCtx.moveTo(cx, cy);
    for (let s = 0; s < 12; s++) {
      cx += (rng() - 0.5) * 42;
      cy += (rng() - 0.35) * 48;
      cCtx.lineTo(cx, cy);
      const ix = ((Math.round(cx) % size) + size) % size;
      const iy = ((Math.round(cy) % size) + size) % size;
      height[iy * size + ix] = 0.05;
    }
    cCtx.stroke();
  }

  // Tire skid marks
  cCtx.fillStyle = 'rgba(10, 10, 12, 0.26)';
  for (let i = 0; i < 12; i++) {
    const sx = (0.14 + rng() * 0.72) * size;
    const sy = rng() * size;
    const sh = 140 + rng() * 240;
    cCtx.fillRect(sx, sy, 12, sh);
    cCtx.fillRect(sx + 38, sy + 12, 12, sh - 18);
  }

  // Worn edge solid white lines
  cCtx.fillStyle = 'rgba(225, 220, 205, 0.78)';
  cCtx.fillRect(28, 0, 16, size);
  cCtx.fillRect(size - 44, 0, 16, size);

  // Center double yellow highway divider
  cCtx.fillStyle = 'rgba(232, 174, 48, 0.85)';
  cCtx.fillRect(size * 0.5 - 17, 0, 11, size);
  cCtx.fillRect(size * 0.5 + 6, 0, 11, size);

  // Dashed lane dividers (lanes at 0.25 and 0.75)
  cCtx.fillStyle = 'rgba(230, 226, 212, 0.75)';
  for (const laneFrac of [0.25, 0.75]) {
    const lx = size * laneFrac - 6;
    for (let y = 40; y < size; y += 256) {
      cCtx.fillRect(lx, y, 12, 128);
    }
  }

  // Weathering dust blotches over paint
  for (let i = 0; i < 90; i++) {
    cCtx.fillStyle = `rgba(38, 34, 30, ${0.15 + rng() * 0.25})`;
    cCtx.beginPath();
    cCtx.ellipse(rng() * size, rng() * size, 12 + rng() * 26, 8 + rng() * 18, rng() * Math.PI, 0, Math.PI * 2);
    cCtx.fill();
  }

  const normalCanvas = heightToNormalCanvas(height, size, 3.2);

  return {
    map: finalizeTexture(colorCanvas, true, 1, 1, anisotropy),
    normalMap: finalizeTexture(normalCanvas, false, 1, 1, anisotropy),
    roughnessMap: finalizeTexture(roughCanvas, false, 1, 1, anisotropy),
  };
}

function buildShoulderTextures(anisotropy: number): PBRTextureSet {
  const size = 512;
  const rng = mulberry32(8831);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const height = new Float32Array(size * size);
  const imgC = cCtx.createImageData(size, size);
  const imgR = rCtx.createImageData(size, size);

  for (let i = 0; i < size * size; i++) {
    const n = (rng() - 0.5) * 34;
    const p = i * 4;
    imgC.data[p] = Math.max(20, Math.min(255, 68 + n));
    imgC.data[p + 1] = Math.max(18, Math.min(255, 56 + n * 0.9));
    imgC.data[p + 2] = Math.max(16, Math.min(255, 46 + n * 0.8));
    imgC.data[p + 3] = 255;

    const rv = Math.max(175, Math.min(250, 224 + n));
    imgR.data[p] = rv;
    imgR.data[p + 1] = rv;
    imgR.data[p + 2] = rv;
    imgR.data[p + 3] = 255;
    height[i] = 0.5 + n * 0.015;
  }
  cCtx.putImageData(imgC, 0, 0);
  rCtx.putImageData(imgR, 0, 0);

  return {
    map: finalizeTexture(colorCanvas, true, 4, 4, anisotropy),
    normalMap: finalizeTexture(heightToNormalCanvas(height, size, 4.0), false, 4, 4, anisotropy),
    roughnessMap: finalizeTexture(roughCanvas, false, 4, 4, anisotropy),
  };
}

function buildConcreteTextures(anisotropy: number): PBRTextureSet {
  const size = 512;
  const rng = mulberry32(4492);
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const height = new Float32Array(size * size);

  const imgC = cCtx.createImageData(size, size);
  const imgR = rCtx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const n = (rng() - 0.5) * 28;
    const p = i * 4;
    const v = Math.max(60, Math.min(220, 128 + n));
    imgC.data[p] = v;
    imgC.data[p + 1] = v - 2;
    imgC.data[p + 2] = v - 5;
    imgC.data[p + 3] = 255;
    const rv = Math.max(165, Math.min(248, 214 + n));
    imgR.data[p] = rv;
    imgR.data[p + 1] = rv;
    imgR.data[p + 2] = rv;
    imgR.data[p + 3] = 255;
    height[i] = 0.5 + n * 0.014;
  }
  cCtx.putImageData(imgC, 0, 0);
  rCtx.putImageData(imgR, 0, 0);

  // Grime streaks at bottom
  const grad = cCtx.createLinearGradient(0, size * 0.65, 0, size);
  grad.addColorStop(0, 'rgba(30,25,20,0)');
  grad.addColorStop(1, 'rgba(28,22,18,0.55)');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  // Top orange/black hazard band
  cCtx.fillStyle = '#d98a1c';
  cCtx.fillRect(0, 0, size, 88);
  cCtx.fillStyle = '#1d1d1f';
  for (let x = -88; x < size + 88; x += 64) {
    cCtx.beginPath();
    cCtx.moveTo(x, 0);
    cCtx.lineTo(x + 32, 0);
    cCtx.lineTo(x - 12, 88);
    cCtx.lineTo(x - 44, 88);
    cCtx.closePath();
    cCtx.fill();
  }

  return {
    map: finalizeTexture(colorCanvas, true, 1, 1, anisotropy),
    normalMap: finalizeTexture(heightToNormalCanvas(height, size, 3.0), false, 1, 1, anisotropy),
    roughnessMap: finalizeTexture(roughCanvas, false, 1, 1, anisotropy),
  };
}

function buildRustedMetalTextures(anisotropy: number): PBRTextureSet {
  const size = 512;
  const rng = mulberry32(9917);
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const height = new Float32Array(size * size);

  cCtx.fillStyle = '#5a5f64';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#969696';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 65; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 18 + rng() * 68;
    const cg = cCtx.createRadialGradient(x, y, 2, x, y, rad);
    cg.addColorStop(0, `rgba(118, 56, 26, ${0.45 + rng() * 0.45})`);
    cg.addColorStop(1, 'rgba(90, 46, 24, 0)');
    cCtx.fillStyle = cg;
    cCtx.beginPath();
    cCtx.arc(x, y, rad, 0, Math.PI * 2);
    cCtx.fill();

    const rg = rCtx.createRadialGradient(x, y, 2, x, y, rad);
    rg.addColorStop(0, 'rgba(235, 235, 235, 0.9)');
    rg.addColorStop(1, 'rgba(150, 150, 150, 0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  for (let i = 0; i < size * size; i++) {
    height[i] = 0.5 + (rng() - 0.5) * 0.25;
  }

  return {
    map: finalizeTexture(colorCanvas, true, 1, 1, anisotropy),
    normalMap: finalizeTexture(heightToNormalCanvas(height, size, 2.2), false, 1, 1, anisotropy),
    roughnessMap: finalizeTexture(roughCanvas, false, 1, 1, anisotropy),
  };
}

function buildCarbonFiber(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181a1f';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 8) {
      ctx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#24272e' : '#14161a';
      ctx.fillRect(x, y, 8, 8);
    }
  }
  return finalizeTexture(c, true, 8, 8, 4);
}

function buildHighwaySign(title: string, subtitle: string, bg: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);

  // Weathering grunge
  const rng = mulberry32(title.length * 777);
  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = `rgba(20,16,12,${0.08 + rng() * 0.16})`;
    ctx.beginPath();
    ctx.arc(rng() * 1024, rng() * 256, 15 + rng() * 55, 0, Math.PI * 2);
    ctx.fill();
  }

  // Border
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, 988, 220);

  // Text
  ctx.fillStyle = '#f4f1ea';
  ctx.font = 'bold 54px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 512, 98);

  ctx.fillStyle = accent;
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(subtitle, 512, 174);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildHazardStripe(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e69b19';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#141414';
  for (let x = -64; x < 320; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x, 64);
    ctx.lineTo(x - 32, 64);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeTexture(c, true, 3, 1, 4);
}

function buildZombieSkin(): THREE.CanvasTexture {
  const size = 256;
  const rng = mulberry32(31337);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b4b8ae';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = `rgba(${70 + (rng() * 45) | 0}, ${42 + (rng() * 30) | 0}, ${40 + (rng() * 20) | 0}, ${0.15 + rng() * 0.25})`;
    ctx.beginPath();
    ctx.arc(rng() * size, rng() * size, 6 + rng() * 24, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, true, 1, 1, 2);
}

function buildRadialSprite(inner: string, mid: string, outer: string): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.42, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureLibrary {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const road = buildRoadTextures(aniso);
  const shoulder = buildShoulderTextures(aniso);
  const concrete = buildConcreteTextures(aniso);
  const rustedMetal = buildRustedMetalTextures(aniso);
  const carbonFiber = buildCarbonFiber();
  const signQuarantine = buildHighwaySign('SECTOR 09 · CUARENTENA', 'EXTREMA PRECAUCIÓN  ▲  6.2 KM', '#17402c', '#f59e0b');
  const signHighway = buildHighwaySign('DEADLINE HWY 66', 'EVACUACIÓN SUR  →  ABIERTO', '#1b365d', '#e5e7eb');
  const hazardStripe = buildHazardStripe();
  const zombieSkin = buildZombieSkin();
  const softGlow = buildRadialSprite('rgba(255,255,255,1)', 'rgba(255,200,120,0.55)', 'rgba(255,120,20,0)');
  const smokePuff = buildRadialSprite('rgba(190,185,175,0.65)', 'rgba(95,92,88,0.35)', 'rgba(30,28,28,0)');
  const sparkStreak = buildRadialSprite('rgba(255,250,220,1)', 'rgba(255,165,40,0.9)', 'rgba(255,80,0,0)');

  return {
    road,
    shoulder,
    concrete,
    rustedMetal,
    carbonFiber,
    signQuarantine,
    signHighway,
    hazardStripe,
    zombieSkin,
    softGlow,
    smokePuff,
    sparkStreak,
    dispose() {
      const sets = [road, shoulder, concrete, rustedMetal];
      for (const s of sets) {
        s.map.dispose();
        s.normalMap.dispose();
        s.roughnessMap.dispose();
      }
      carbonFiber.dispose();
      signQuarantine.dispose();
      signHighway.dispose();
      hazardStripe.dispose();
      zombieSkin.dispose();
      softGlow.dispose();
      smokePuff.dispose();
      sparkStreak.dispose();
    },
  };
}
