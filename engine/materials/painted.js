import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mulberry32, hashString, clamp } from '../prng.js';

export { RoundedBoxGeometry };

const textureCache = new Map();

function hexToRgb(hex) {
  const c = new THREE.Color(hex);
  return {
    r: Math.round(c.r * 255),
    g: Math.round(c.g * 255),
    b: Math.round(c.b * 255)
  };
}

function varyColor(rgb, rng, pct = 0.06) {
  const f = 1 + (rng() * 2 - 1) * pct;
  const hShift = (rng() * 2 - 1) * 10;
  return {
    r: clamp(Math.round(rgb.r * f + hShift), 0, 255),
    g: clamp(Math.round(rgb.g * f + (rng() - 0.5) * 8), 0, 255),
    b: clamp(Math.round(rgb.b * f - hShift * 0.5), 0, 255)
  };
}

function drawJitteredLine(ctx, x0, y0, x1, y1, rng, segments = 8, jitter = 2.0) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const x = x0 + (x1 - x0) * t + (rng() * 2 - 1) * jitter;
    const y = y0 + (y1 - y0) * t + (rng() * 2 - 1) * jitter;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

/**
 * Generates a Canvas2D-painted texture + optional Sobel normal map.
 */
export function createPaintedTextures({
  baseColor = '#d8d4c8',
  pattern = 'plain',
  accentColor = '#231a17',
  secondaryColor = '#b8b2a4',
  size = 512,
  dabs = 500,
  inkCracks = 6,
  aoBottom = 0.22,
  repeat = [1, 1],
  normalStrength = 0.35,
  seedKey = ''
} = {}) {
  const cacheKey = JSON.stringify({
    baseColor, pattern, accentColor, secondaryColor, size, dabs, inkCracks, aoBottom, repeat, normalStrength, seedKey
  });
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey);
  }

  const rng = mulberry32(hashString(cacheKey));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const baseRgb = hexToRgb(baseColor);
  const secRgb = hexToRgb(secondaryColor);

  // 1. Base colour fill
  ctx.fillStyle = `rgb(${baseRgb.r},${baseRgb.g},${baseRgb.b})`;
  ctx.fillRect(0, 0, size, size);

  // 2. Pattern layer (under brush dabs so mottling blends it)
  if (pattern === 'checker') {
    const cells = 8;
    const step = size / cells;
    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        if ((x + y) % 2 === 1) {
          ctx.fillStyle = `rgb(${secRgb.r},${secRgb.g},${secRgb.b})`;
          ctx.fillRect(x * step, y * step, step, step);
        }
      }
    }
  } else if (pattern === 'tile' || pattern === 'grid') {
    const cells = pattern === 'tile' ? 6 : 8;
    const step = size / cells;
    ctx.strokeStyle = `rgba(35,26,23,0.28)`;
    ctx.lineWidth = Math.max(2, size * 0.004);
    for (let i = 0; i <= cells; i++) {
      const p = i * step;
      drawJitteredLine(ctx, 0, p, size, p, rng, 12, 1.2);
      drawJitteredLine(ctx, p, 0, p, size, rng, 12, 1.2);
    }
  } else if (pattern === 'cinderblock' || pattern === 'brick') {
    const rows = pattern === 'cinderblock' ? 6 : 10;
    const cols = pattern === 'cinderblock' ? 3 : 5;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const v = varyColor(baseRgb, rng, 0.07);
        ctx.fillStyle = `rgb(${v.r},${v.g},${v.b})`;
        ctx.fillRect(c * cw + offset + 3, r * rh + 3, cw - 6, rh - 6);
        ctx.strokeStyle = 'rgba(35,26,23,0.22)';
        ctx.lineWidth = Math.max(2, size * 0.005);
        ctx.strokeRect(c * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
  } else if (pattern === 'wood') {
    const planks = 6;
    const pw = size / planks;
    for (let p = 0; p < planks; p++) {
      const v = varyColor(baseRgb, rng, 0.08);
      ctx.fillStyle = `rgb(${v.r},${v.g},${v.b})`;
      ctx.fillRect(p * pw, 0, pw, size);
      // Grain lines
      ctx.strokeStyle = 'rgba(35,26,23,0.14)';
      ctx.lineWidth = Math.max(1.5, size * 0.003);
      for (let g = 0; g < 10; g++) {
        const gx = p * pw + rng() * pw;
        drawJitteredLine(ctx, gx, 0, gx + (rng() - 0.5) * 14, size, rng, 10, 3);
      }
      ctx.strokeStyle = 'rgba(35,26,23,0.4)';
      ctx.lineWidth = Math.max(2, size * 0.005);
      drawJitteredLine(ctx, p * pw, 0, p * pw, size, rng, 14, 1.0);
    }
  } else if (pattern === 'metal') {
    const panels = 4;
    const step = size / panels;
    ctx.strokeStyle = 'rgba(25,25,35,0.42)';
    ctx.lineWidth = Math.max(2, size * 0.005);
    for (let y = 0; y < panels; y++) {
      for (let x = 0; x < panels; x++) {
        const px = x * step;
        const py = y * step;
        ctx.strokeRect(px + 2, py + 2, step - 4, step - 4);
        // Rivets
        const pad = step * 0.1;
        const rRad = Math.max(2, size * 0.007);
        const corners = [
          [px + pad, py + pad],
          [px + step - pad, py + pad],
          [px + pad, py + step - pad],
          [px + step - pad, py + step - pad]
        ];
        for (const [rx, ry] of corners) {
          ctx.fillStyle = 'rgba(255,255,255,0.25)';
          ctx.beginPath();
          ctx.arc(rx - 1, ry - 1, rRad, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(20,20,28,0.5)';
          ctx.beginPath();
          ctx.arc(rx, ry, rRad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  } else if (pattern === 'strata') {
    const bands = 5;
    const bh = size / bands;
    for (let b = 0; b < bands; b++) {
      const v = varyColor(b % 2 === 0 ? baseRgb : secRgb, rng, 0.12);
      ctx.fillStyle = `rgb(${v.r},${v.g},${v.b})`;
      ctx.beginPath();
      ctx.moveTo(0, b * bh);
      for (let x = 0; x <= size; x += size / 16) {
        ctx.lineTo(x, b * bh + (rng() - 0.5) * 18);
      }
      ctx.lineTo(size, (b + 1) * bh + 24);
      ctx.lineTo(0, (b + 1) * bh + 24);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(35,26,23,0.45)';
      ctx.lineWidth = Math.max(2, size * 0.005);
      ctx.stroke();
    }
    // Pebbles
    for (let p = 0; p < 70; p++) {
      const px = rng() * size;
      const py = rng() * size;
      const pr = (0.008 + rng() * 0.018) * size;
      const pv = varyColor(secRgb, rng, 0.25);
      ctx.fillStyle = `rgb(${pv.r},${pv.g},${pv.b})`;
      ctx.beginPath();
      ctx.ellipse(px, py, pr, pr * (0.6 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(35,26,23,0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // 3. Brush layer: 300-1500 soft elliptical dabs
  for (let i = 0; i < dabs; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = (0.018 + rng() * 0.06) * size;
    const ry = rx * (0.35 + rng() * 0.45);
    const angle = rng() * Math.PI;
    const alpha = 0.025 + rng() * 0.055;
    const vc = varyColor(baseRgb, rng, 0.08);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = `rgba(${vc.r},${vc.g},${vc.b},${alpha})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Grime / AO layer near bottom & edges
  if (aoBottom > 0) {
    const grad = ctx.createLinearGradient(0, size * 0.55, 0, size);
    grad.addColorStop(0, 'rgba(20,16,22,0)');
    grad.addColorStop(1, `rgba(20,16,22,${aoBottom})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  // 5. Occasional hand-wobbly ink cracks / scuffs
  if (inkCracks > 0) {
    ctx.strokeStyle = accentColor;
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = Math.max(1.5, size * 0.0025);
    for (let c = 0; c < inkCracks; c++) {
      const sx = rng() * size;
      const sy = rng() * size;
      const len = (0.05 + rng() * 0.14) * size;
      const ang = rng() * Math.PI * 2;
      drawJitteredLine(ctx, sx, sy, sx + Math.cos(ang) * len, sy + Math.sin(ang) * len, rng, 6, 3.0);
    }
    ctx.globalAlpha = 1.0;
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat[0], repeat[1]);
  map.anisotropy = 4;

  // 6. Optional Sobel normal map from luminance
  let normalMap = null;
  if (normalStrength > 0) {
    const nCanvas = document.createElement('canvas');
    const nSize = Math.min(512, size);
    nCanvas.width = nSize;
    nCanvas.height = nSize;
    const nCtx = nCanvas.getContext('2d');
    nCtx.drawImage(canvas, 0, 0, nSize, nSize);
    const src = nCtx.getImageData(0, 0, nSize, nSize).data;
    const out = nCtx.createImageData(nSize, nSize);
    const lum = new Float32Array(nSize * nSize);
    for (let i = 0; i < nSize * nSize; i++) {
      lum[i] = (src[i * 4] * 0.299 + src[i * 4 + 1] * 0.587 + src[i * 4 + 2] * 0.114) / 255;
    }
    for (let y = 0; y < nSize; y++) {
      for (let x = 0; x < nSize; x++) {
        const xm = (x - 1 + nSize) % nSize;
        const xp = (x + 1) % nSize;
        const ym = (y - 1 + nSize) % nSize;
        const yp = (y + 1) % nSize;
        const dx = (lum[y * nSize + xp] - lum[y * nSize + xm]) * normalStrength * 4.0;
        const dy = (lum[yp * nSize + x] - lum[ym * nSize + x]) * normalStrength * 4.0;
        const nx = -dx;
        const ny = -dy;
        const nz = 1.0;
        const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        const idx = (y * nSize + x) * 4;
        out.data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
        out.data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
        out.data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
        out.data[idx + 3] = 255;
      }
    }
    nCtx.putImageData(out, 0, 0);
    normalMap = new THREE.CanvasTexture(nCanvas);
    normalMap.wrapS = THREE.RepeatWrapping;
    normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.repeat.set(repeat[0], repeat[1]);
  }

  const res = { map, normalMap };
  textureCache.set(cacheKey, res);
  return res;
}

export function createPaintedMaterial(opts = {}) {
  const {
    roughness = 0.78,
    metalness = 0.05,
    envMapIntensity = 0.4,
    normalScale = 0.35
  } = opts;

  const { map, normalMap } = createPaintedTextures(opts);
  const mat = new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughness,
    metalness,
    envMapIntensity
  });
  return mat;
}

/**
 * Selective inverted-hull ink outline for hero props & story objects ONLY.
 * Includes userData.isInkBoil so renderer/frame loop can jitter it ±1px every 3 frames.
 */
export function addInkOutline(mesh, { scale = 1.03, color = 0x231a17, opacity = 0.85 } = {}) {
  const outlineMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
    transparent: opacity < 1,
    opacity
  });
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.scale.setScalar(scale);
  outline.userData.isInkBoil = true;
  outline.userData.baseScale = scale;
  mesh.add(outline);
  return outline;
}

/**
 * Generates a crisp painted sign texture with readable short text.
 */
export function createSignTexture(text, {
  bg = '#b82520',
  fg = '#ffffff',
  border = '#231a17',
  width = 512,
  height = 256,
  fontSize = 54,
  subtext = ''
} = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle brush streaks
  const rng = mulberry32(hashString(text + bg));
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.02 + rng() * 0.04})`;
    ctx.fillRect(rng() * width, rng() * height, 40 + rng() * 100, 6 + rng() * 14);
  }

  ctx.strokeStyle = border;
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${fontSize}px "Poppins", "Arial Black", sans-serif`;

  const lines = text.split('\n');
  const lineH = fontSize * 1.15;
  const startY = height / 2 - ((lines.length - 1) * lineH) / 2 - (subtext ? 14 : 0);
  lines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, startY + idx * lineH);
  });

  if (subtext) {
    ctx.font = `700 ${Math.round(fontSize * 0.45)}px "Poppins", sans-serif`;
    ctx.fillStyle = fg;
    ctx.globalAlpha = 0.85;
    ctx.fillText(subtext, width / 2, height - 34);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
