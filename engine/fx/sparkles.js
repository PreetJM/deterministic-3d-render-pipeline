import * as THREE from 'three';
import { mulberry32, hashString } from '../prng.js';

let cachedStarTex = null;
function createStarSpriteTex() {
  if (cachedStarTex) return cachedStarTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  const cx = 64;
  const cy = 64;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? 58 : 10;
    const a = (i / 8) * Math.PI * 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedStarTex = tex;
  return tex;
}

export function createSparkles({
  count = 24,
  bounds = [3.5, 2.5, 2.5],
  center = [0, 1.4, 0],
  color = 0xfff5aa,
  seedKey = 'sparkles'
} = {}) {
  const rng = mulberry32(hashString(seedKey));
  const group = new THREE.Group();
  const tex = createStarSpriteTex();
  const items = [];

  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({
      map: tex,
      color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const sp = new THREE.Sprite(mat);
    const bx = center[0] + (rng() - 0.5) * bounds[0];
    const by = center[1] + (rng() - 0.5) * bounds[1];
    const bz = center[2] + (rng() - 0.5) * bounds[2];
    sp.position.set(bx, by, bz);
    group.add(sp);
    items.push({ sp, mat, phase: rng() * Math.PI * 2, speed: 2.5 + rng() * 3.5, baseScale: 0.09 + rng() * 0.14 });
  }

  return {
    mesh: group,
    update(localTime) {
      for (const it of items) {
        const s = Math.max(0, Math.sin(localTime * it.speed + it.phase));
        it.sp.scale.setScalar(it.baseScale * (0.2 + s * 1.1));
        it.mat.opacity = s * 0.95;
      }
    }
  };
}
