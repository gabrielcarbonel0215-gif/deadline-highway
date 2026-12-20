import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface ProceduralTextureLibrary {
  road: PBRTextureSet;
  shoulder: PBRTextureSet;
  canyonRock: PBRTextureSet;
  concrete: PBRTextureSet;
  rustedMetal: PBRTextureSet;
  carBody: PBRTextureSet;
  carbonFiber: THREE.CanvasTexture;
  signQuarantine: THREE.CanvasTexture;
  signHighway: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  zombieSkin: PBRTextureSet;
  zombieCloth: THREE.CanvasTexture;
  softGlow: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  sparkStreak: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  repairCross: THREE.CanvasTexture;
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
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildRoadTextures(anisotropy: number): PBRTextureSet {
  const size = 512;
  const s = size / 1024;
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

  cCtx.fillStyle = '#333539';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  // Subtle realistic mineral grain (no noisy bumps)
  const imgC = cCtx.getImageData(0, 0, size, size);
  const imgR = rCtx.getImageData(0, 0, size, size);
  for (let i = 0; i < size * size; i++) {
    const n = (rng() - 0.5) * 14;
    const x = i % size;
    const y = (i / size) | 0;
    const tireWave = Math.sin((x / size) * Math.PI * 8);
    const wear = Math.max(0, tireWave) * -9;
    const dustEdge = Math.pow(Math.max(0, Math.abs((x / size) * 2 - 1) - 0.72) / 0.28, 2);

    const p = i * 4;
    imgC.data[p] = Math.max(22, Math.min(255, 52 + n + wear + dustEdge * 38));
    imgC.data[p + 1] = Math.max(22, Math.min(255, 53 + n + wear + dustEdge * 30));
    imgC.data[p + 2] = Math.max(24, Math.min(255, 56 + n + wear + dustEdge * 18));
    imgC.data[p + 3] = 255;

    const rBase = Math.max(150, Math.min(248, 212 + n * 0.9 + wear * 2.2));
    imgR.data[p] = rBase;
    imgR.data[p + 1] = rBase;
    imgR.data[p + 2] = rBase;
    imgR.data[p + 3] = 255;

    height[y * size + x] = 0.5 + n * 0.008;
  }
  cCtx.putImageData(imgC, 0, 0);
  rCtx.putImageData(imgR, 0, 0);

  // Subtle weathered patches & shallow rain puddles
  for (let i = 0; i < 12; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const rx = (50 + rng() * 110) * s;
    const ry = (85 + rng() * 210) * s;
    const cg = cCtx.createRadialGradient(px, py, rx * 0.1, px, py, Math.max(rx, ry));
    cg.addColorStop(0, 'rgba(20, 22, 26, 0.32)');
    cg.addColorStop(1, 'rgba(20, 22, 26, 0)');
    cCtx.save();
    cCtx.translate(px, py);
    cCtx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    cCtx.fillStyle = cg;
    cCtx.beginPath();
    cCtx.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
    cCtx.fill();
    cCtx.restore();

    const rg = rCtx.createRadialGradient(px, py, rx * 0.1, px, py, Math.max(rx, ry));
    rg.addColorStop(0, 'rgba(42, 42, 42, 0.85)');
    rg.addColorStop(1, 'rgba(210, 210, 210, 0)');
    rCtx.save();
    rCtx.translate(px, py);
    rCtx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();
  }

  // Organic cracks
  cCtx.strokeStyle = 'rgba(18, 18, 20, 0.55)';
  cCtx.lineWidth = Math.max(1, 2 * s);
  for (let i = 0; i < 20; i++) {
    let cx = rng() * size;
    let cy = rng() * size;
    cCtx.beginPath();
    cCtx.moveTo(cx, cy);
    for (let st = 0; st < 10; st++) {
      cx += (rng() - 0.5) * 40 * s;
      cy += (rng() - 0.3) * 44 * s;
      cCtx.lineTo(cx, cy);
      const ix = ((Math.round(cx) % size) + size) % size;
      const iy = ((Math.round(cy) % size) + size) % size;
      height[iy * size + ix] = 0.12;
    }
    cCtx.stroke();
  }

  // Tire skid streaks
  cCtx.fillStyle = 'rgba(16, 16, 18, 0.22)';
  for (let i = 0; i < 10; i++) {
    const sx = (0.14 + rng() * 0.72) * size;
    const sy = rng() * size;
    const sh = (140 + rng() * 240) * s;
    cCtx.fillRect(sx, sy, 11 * s, sh);
    cCtx.fillRect(sx + 36 * s, sy + 14 * s, 11 * s, sh - 22 * s);
  }

  // Painted lines (slightly faded, dusty)
  cCtx.fillStyle = 'rgba(218, 212, 198, 0.76)';
  cCtx.fillRect(28 * s, 0, 14 * s, size);
  cCtx.fillRect(size - 42 * s, 0, 14 * s, size);

  cCtx.fillStyle = 'rgba(214, 166, 56, 0.8)';
  cCtx.fillRect(size * 0.5 - 16 * s, 0, 10 * s, size);
  cCtx.fillRect(size * 0.5 + 6 * s, 0, 10 * s, size);

  cCtx.fillStyle = 'rgba(218, 214, 200, 0.7)';
  for (const laneFrac of [0.25, 0.75]) {
    const lx = size * laneFrac - 5 * s;
    for (let y = 40 * s; y < size; y += 256 * s) {
      cCtx.fillRect(lx, y, 10 * s, 124 * s);
    }
  }

  // Sand / wear patches obscuring paint
  for (let i = 0; i < 75; i++) {
    cCtx.fillStyle = `rgba(68, 60, 48, ${0.14 + rng() * 0.2})`;
    cCtx.beginPath();
    cCtx.ellipse(rng() * size, rng() * size, (12 + rng() * 28) * s, (8 + rng() * 18) * s, rng() * Math.PI, 0, Math.PI * 2);
    cCtx.fill();
  }

  return {
    map: finalizeTexture(colorCanvas, true, 1, 1, anisotropy),
    normalMap: finalizeTexture(heightToNormalCanvas(height, size, 1.4), false, 1, 1, anisotropy),
    roughnessMap: finalizeTexture(roughCanvas, false, 1, 1, anisotropy),
  };
}

function buildShoulderTextures(anisotropy: number): PBRTextureSet {
  const size = 256;
  const rng = mulberry32(8831);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const cCtx = c.getContext('2d')!;
  const r = document.createElement('canvas');
  r.width = size;
  r.height = size;
  const rCtx = r.getContext('2d')!;
  const height = new Float32Array(size * size);

  const imgC = cCtx.createImageData(size, size);
  const imgR = rCtx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const n = (rng() - 0.5) * 26;
    const p = i * 4;
    imgC.data[p] = Math.max(40, Math.min(255, 118 + n));
    imgC.data[p + 1] = Math.max(36, Math.min(255, 98 + n * 0.9));
    imgC.data[p + 2] = Math.max(28, Math.min(255, 76 + n * 0.8));
    imgC.data[p + 3] = 255;
    const rv = Math.max(190, Math.min(252, 232 + n));
    imgR.data[p] = rv;
    imgR.data[p + 1] = rv;
    imgR.data[p + 2] = rv;
    imgR.data[p + 3] = 255;
    height[i] = 0.5 + n * 0.014;
  }
  cCtx.putImageData(imgC, 0, 0);
  rCtx.putImageData(imgR, 0, 0);

  return {
    map: finalizeTexture(c, true, 4, 4, anisotropy),
    normalMap: finalizeTexture(heightToNormalCanvas(height, size, 2.2), false, 4, 4, anisotropy),
    roughnessMap: finalizeTexture(r, false, 4, 4, anisotropy),
  };
}

function buildCanyonRockTextures(anisotropy: number): PBRTextureSet {
  const size = 256;
  const rng = mulberry32(55129);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const cCtx = c.getContext('2d')!;
  const r = document.createElement('canvas');
  r.width = size;
  r.height = size;
  const rCtx = r.getContext('2d')!;
  const height = new Float32Array(size * size);

  const imgC = cCtx.createImageData(size, size);
  const imgR = rCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const sy = y * 2;
    const strata = Math.sin(sy * 0.085) * 14 + Math.sin(sy * 0.24) * 7 + Math.cos(sy * 0.03) * 10;
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const grit = (rng() - 0.5) * 20;
      const wave = Math.sin(x * 0.09 + sy * 0.025) * 6;
      const p = i * 4;
      imgC.data[p] = Math.max(38, Math.min(255, 134 + strata + grit + wave));
      imgC.data[p + 1] = Math.max(32, Math.min(255, 108 + strata * 0.82 + grit * 0.85));
      imgC.data[p + 2] = Math.max(26, Math.min(255, 84 + strata * 0.65 + grit * 0.75));
      imgC.data[p + 3] = 255;

      const rv = Math.max(198, Math.min(254, 238 + grit));
      imgR.data[p] = rv;
      imgR.data[p + 1] = rv;
      imgR.data[p + 2] = rv;
      imgR.data[p + 3] = 255;
      height[i] = 0.5 + (strata + grit) * 0.012;
    }
  }
  cCtx.putImageData(imgC, 0, 0);
  rCtx.putImageData(imgR, 0, 0);

  return {
    map: finalizeTexture(c, true, 2, 2, anisotropy),
    normalMap: finalizeTexture(heightToNormalCanvas(height, size, 3.0), false, 2, 2, anisotropy),
    roughnessMap: finalizeTexture(r, false, 2, 2, anisotropy),
  };
}

function buildCarBodyTextures(anisotropy: number): PBRTextureSet {
  const size = 256;
  const s = size / 512;
  const rng = mulberry32(7721);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const cCtx = c.getContext('2d')!;
  const r = document.createElement('canvas');
  r.width = size;
  r.height = size;
  const rCtx = r.getContext('2d')!;
  const height = new Float32Array(size * size);
  height.fill(0.5);

  // Neutral bright base so vehicle color tints it faithfully
  cCtx.fillStyle = '#e8e8e6';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#707070';
  rCtx.fillRect(0, 0, size, size);

  // Subtle brushed metal / weathered grime scratches
  for (let i = 0; i < 65; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = (18 + rng() * 64) * s;
    cCtx.strokeStyle = `rgba(90, 86, 80, ${0.12 + rng() * 0.16})`;
    cCtx.lineWidth = 1;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + (rng() - 0.5) * 14 * s, y + len);
    cCtx.stroke();
  }

  // Panel seams & rivets along vehicle body
  cCtx.strokeStyle = 'rgba(28, 30, 34, 0.55)';
  cCtx.lineWidth = Math.max(1.2, 2.5 * s);
  rCtx.strokeStyle = 'rgba(215, 215, 215, 0.8)';
  rCtx.lineWidth = Math.max(2, 4 * s);
  for (const py of [66, 128, 192]) {
    cCtx.beginPath();
    cCtx.moveTo(0, py);
    cCtx.lineTo(size, py);
    cCtx.stroke();
    rCtx.beginPath();
    rCtx.moveTo(0, py);
    rCtx.lineTo(size, py);
    rCtx.stroke();
    for (let x = 0; x < size; x++) {
      height[py * size + x] = 0.18;
      if (py + 1 < size) height[(py + 1) * size + x] = 0.22;
    }
  }
  for (const px of [64, 192]) {
    cCtx.beginPath();
    cCtx.moveTo(px, 0);
    cCtx.lineTo(px, size);
    cCtx.stroke();
    for (let y = 0; y < size; y++) {
      height[y * size + px] = 0.2;
    }
  }

  // Dust & mud splatter along lower sides
  for (let i = 0; i < 45; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = (10 + rng() * 34) * s;
    const g = cCtx.createRadialGradient(x, y, 1, x, y, rad);
    g.addColorStop(0, `rgba(110, 92, 72, ${0.14 + rng() * 0.18})`);
    g.addColorStop(1, 'rgba(110, 92, 72, 0)');
    cCtx.fillStyle = g;
    cCtx.beginPath();
    cCtx.arc(x, y, rad, 0, Math.PI * 2);
    cCtx.fill();

    const rg = rCtx.createRadialGradient(x, y, 1, x, y, rad);
    rg.addColorStop(0, 'rgba(220, 220, 220, 0.7)');
    rg.addColorStop(1, 'rgba(112, 112, 112, 0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  return {
    map: finalizeTexture(c, true, 1, 1, anisotropy),
    normalMap: finalizeTexture(heightToNormalCanvas(height, size, 2.2), false, 1, 1, anisotropy),
    roughnessMap: finalizeTexture(r, false, 1, 1, anisotropy),
  };
}

function buildConcreteTextures(anisotropy: number): PBRTextureSet {
  const size = 256;
  const s = size / 512;
  const rng = mulberry32(4492);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const cCtx = c.getContext('2d')!;
  const r = document.createElement('canvas');
  r.width = size;
  r.height = size;
  const rCtx = r.getContext('2d')!;
  const height = new Float32Array(size * size);

  const imgC = cCtx.createImageData(size, size);
  const imgR = rCtx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const n = (rng() - 0.5) * 26;
    const p = i * 4;
    const v = Math.max(85, Math.min(220, 152 + n));
    imgC.data[p] = v;
    imgC.data[p + 1] = v - 3;
    imgC.data[p + 2] = v - 8;
    imgC.data[p + 3] = 255;
    const rv = Math.max(175, Math.min(248, 222 + n));
    imgR.data[p] = rv;
    imgR.data[p + 1] = rv;
    imgR.data[p + 2] = rv;
    imgR.data[p + 3] = 255;
    height[i] = 0.5 + n * 0.012;
  }
  cCtx.putImageData(imgC, 0, 0);
  rCtx.putImageData(imgR, 0, 0);

  const grad = cCtx.createLinearGradient(0, size * 0.62, 0, size);
  grad.addColorStop(0, 'rgba(30,25,20,0)');
  grad.addColorStop(1, 'rgba(32,26,20,0.48)');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  // Subtle faded hazard band
  cCtx.fillStyle = 'rgba(204, 134, 34, 0.85)';
  cCtx.fillRect(0, 20 * s, size, 48 * s);
  cCtx.fillStyle = 'rgba(24, 24, 26, 0.85)';
  for (let x = -64 * s; x < size + 64 * s; x += 64 * s) {
    cCtx.beginPath();
    cCtx.moveTo(x, 20 * s);
    cCtx.lineTo(x + 30 * s, 20 * s);
    cCtx.lineTo(x - 10 * s, 68 * s);
    cCtx.lineTo(x - 40 * s, 68 * s);
    cCtx.closePath();
    cCtx.fill();
  }

  return {
    map: finalizeTexture(c, true, 1, 1, anisotropy),
    normalMap: finalizeTexture(heightToNormalCanvas(height, size, 2.5), false, 1, 1, anisotropy),
    roughnessMap: finalizeTexture(r, false, 1, 1, anisotropy),
  };
}

function buildRustedMetalTextures(anisotropy: number): PBRTextureSet {
  const size = 256;
  const s = size / 512;
  const rng = mulberry32(9917);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const cCtx = c.getContext('2d')!;
  const r = document.createElement('canvas');
  r.width = size;
  r.height = size;
  const rCtx = r.getContext('2d')!;
  const height = new Float32Array(size * size);

  cCtx.fillStyle = '#666b70';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#9e9e9e';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 65; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = (18 + rng() * 68) * s;
    const cg = cCtx.createRadialGradient(x, y, 1, x, y, rad);
    cg.addColorStop(0, `rgba(118, 56, 26, ${0.42 + rng() * 0.4})`);
    cg.addColorStop(1, 'rgba(90, 46, 24, 0)');
    cCtx.fillStyle = cg;
    cCtx.beginPath();
    cCtx.arc(x, y, rad, 0, Math.PI * 2);
    cCtx.fill();

    const rg = rCtx.createRadialGradient(x, y, 1, x, y, rad);
    rg.addColorStop(0, 'rgba(235, 235, 235, 0.9)');
    rg.addColorStop(1, 'rgba(150, 150, 150, 0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();
  }
  for (let i = 0; i < size * size; i++) height[i] = 0.5 + (rng() - 0.5) * 0.2;

  return {
    map: finalizeTexture(c, true, 1, 1, anisotropy),
    normalMap: finalizeTexture(heightToNormalCanvas(height, size, 1.9), false, 1, 1, anisotropy),
    roughnessMap: finalizeTexture(r, false, 1, 1, anisotropy),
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

  const rng = mulberry32(title.length * 777);
  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = `rgba(20,16,12,${0.08 + rng() * 0.16})`;
    ctx.beginPath();
    ctx.arc(rng() * 1024, rng() * 256, 15 + rng() * 55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, 988, 220);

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
  ctx.fillStyle = '#d99124';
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

function buildZombieSkinTextures(anisotropy: number): PBRTextureSet {
  const size = 256;
  const rng = mulberry32(31337);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const r = document.createElement('canvas');
  r.width = size;
  r.height = size;
  const rCtx = r.getContext('2d')!;
  const height = new Float32Array(size * size);

  ctx.fillStyle = '#b4b8ac';
  ctx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);

  // Mottled necrotic skin, grime & blood blotches
  for (let i = 0; i < 95; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 5 + rng() * 24;
    const isBlood = i % 5 === 0;
    ctx.fillStyle = isBlood
      ? `rgba(88, 22, 18, ${0.22 + rng() * 0.28})`
      : `rgba(${68 + (rng() * 35) | 0}, ${54 + (rng() * 28) | 0}, ${44 + (rng() * 18) | 0}, ${0.15 + rng() * 0.24})`;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
    if (isBlood) {
      rCtx.fillStyle = 'rgba(70, 70, 70, 0.55)';
      rCtx.beginPath();
      rCtx.arc(x, y, rad * 0.8, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  // Dark veins
  ctx.strokeStyle = 'rgba(42, 48, 36, 0.45)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 24; i++) {
    let x = rng() * size;
    let y = rng() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rng() - 0.5) * 26;
      y += (rng() - 0.5) * 26;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  for (let i = 0; i < size * size; i++) {
    height[i] = 0.5 + (rng() - 0.5) * 0.25;
  }

  return {
    map: finalizeTexture(c, true, 1, 1, anisotropy),
    normalMap: finalizeTexture(heightToNormalCanvas(height, size, 2.0), false, 1, 1, anisotropy),
    roughnessMap: finalizeTexture(r, false, 1, 1, anisotropy),
  };
}

function buildZombieCloth(): THREE.CanvasTexture {
  const size = 256;
  const rng = mulberry32(6619);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c4c2bc';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(0, y, size, 2);
  }
  for (let i = 0; i < 55; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(82, 24, 20, 0.26)' : 'rgba(54, 46, 36, 0.28)';
    ctx.beginPath();
    ctx.ellipse(rng() * size, rng() * size, 8 + rng() * 26, 6 + rng() * 18, rng() * Math.PI, 0, Math.PI * 2);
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

function buildContactShadow(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.14, size / 2, size / 2, size * 0.5);
  g.addColorStop(0, 'rgba(0,0,0,0.82)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.48)');
  g.addColorStop(0.82, 'rgba(0,0,0,0.14)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRepairCross(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9b2222';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#f2ede4';
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, size - 28, size - 28);
  // Crisp white/green repair cross emblem
  ctx.fillStyle = '#f4f1ea';
  ctx.fillRect(98, 44, 60, 168);
  ctx.fillRect(44, 98, 168, 60);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(108, 54, 40, 148);
  ctx.fillRect(54, 108, 148, 40);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureLibrary {
  const aniso = Math.min(16, Math.max(1, maxAnisotropy));
  const road = buildRoadTextures(aniso);
  const shoulder = buildShoulderTextures(aniso);
  const canyonRock = buildCanyonRockTextures(aniso);
  const concrete = buildConcreteTextures(aniso);
  const rustedMetal = buildRustedMetalTextures(aniso);
  const carBody = buildCarBodyTextures(aniso);
  const carbonFiber = buildCarbonFiber();
  const signQuarantine = buildHighwaySign('SECTOR 09 · CIUDADELA', 'PELIGRO EXTREMO  ▲  6.2 KM', '#3b2416', '#f59e0b');
  const signHighway = buildHighwaySign('RUTA 66 · EL YERMO', 'COMBUSTIBLE Y AGUA  →  SUR', '#2b2622', '#e5a04d');
  const hazardStripe = buildHazardStripe();
  const zombieSkin = buildZombieSkinTextures(aniso);
  const zombieCloth = buildZombieCloth();
  const softGlow = buildRadialSprite('rgba(255,255,255,1)', 'rgba(255,200,120,0.5)', 'rgba(255,120,20,0)');
  const smokePuff = buildRadialSprite('rgba(190,185,175,0.58)', 'rgba(95,92,88,0.32)', 'rgba(30,28,28,0)');
  const sparkStreak = buildRadialSprite('rgba(255,250,220,1)', 'rgba(255,165,40,0.85)', 'rgba(255,80,0,0)');
  const contactShadow = buildContactShadow();
  const repairCross = buildRepairCross();

  return {
    road,
    shoulder,
    canyonRock,
    concrete,
    rustedMetal,
    carBody,
    carbonFiber,
    signQuarantine,
    signHighway,
    hazardStripe,
    zombieSkin,
    zombieCloth,
    softGlow,
    smokePuff,
    sparkStreak,
    contactShadow,
    repairCross,
    dispose() {
      for (const s of [road, shoulder, canyonRock, concrete, rustedMetal, carBody, zombieSkin]) {
        s.map.dispose();
        s.normalMap.dispose();
        s.roughnessMap.dispose();
      }
      carbonFiber.dispose();
      signQuarantine.dispose();
      signHighway.dispose();
      hazardStripe.dispose();
      zombieCloth.dispose();
      softGlow.dispose();
      smokePuff.dispose();
      sparkStreak.dispose();
      contactShadow.dispose();
      repairCross.dispose();
    },
  };
}
