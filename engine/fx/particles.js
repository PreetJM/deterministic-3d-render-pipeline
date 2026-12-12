import * as THREE from 'three';
import { mulberry32, hashString } from '../prng.js';

let cachedDotTex = null;
function createSoftDotTexture(color = '#ffffff') {
  if (cachedDotTex) return cachedDotTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, color);
  g.addColorStop(0.4, color);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedDotTex = tex;
  return tex;
}

export function createDustMotes({
  count = 80,
  bounds = [4.5, 3.5, 4.5],
  center = [0, 1.5, 0],
  color = 0xfff5dc,
  size = 0.045,
  seedKey = 'dust'
} = {}) {
  const rng = mulberry32(hashString(seedKey));
  const geom = new THREE.BufferGeometry();
  const basePos = new Float32Array(count * 3);
  const pos = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    basePos[i * 3] = center[0] + (rng() - 0.5) * bounds[0];
    basePos[i * 3 + 1] = center[1] + (rng() - 0.5) * bounds[1];
    basePos[i * 3 + 2] = center[2] + (rng() - 0.5) * bounds[2];
    phases[i] = rng() * Math.PI * 2;
  }
  pos.set(basePos);
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));

  const mat = new THREE.PointsMaterial({
    size,
    map: createSoftDotTexture('#ffffff'),
    color,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const points = new THREE.Points(geom, mat);

  return {
    mesh: points,
    update(localTime) {
      const p = geom.attributes.position;
      for (let i = 0; i < count; i++) {
        const ph = phases[i];
        p.setXYZ(
          i,
          basePos[i * 3] + Math.sin(localTime * 0.7 + ph) * 0.14,
          basePos[i * 3 + 1] + Math.cos(localTime * 0.5 + ph * 1.3) * 0.12 + localTime * 0.04,
          basePos[i * 3 + 2] + Math.sin(localTime * 0.6 + ph * 0.7) * 0.10
        );
      }
      p.needsUpdate = true;
    }
  };
}

export function createStarfield({ count = 350, radius = 38, seedKey = 'stars' } = {}) {
  const rng = mulberry32(hashString(seedKey));
  const geom = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    const r = radius * (0.7 + rng() * 0.5);
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi);
    pos[i * 3 + 2] = -Math.abs(r * Math.sin(phi) * Math.sin(theta)) - 4;
  }
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.35,
    map: createSoftDotTexture('#ffffff'),
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    depthWrite: false
  });
  const points = new THREE.Points(geom, mat);
  return {
    mesh: points,
    update(localTime) {
      points.rotation.y = localTime * 0.008;
    }
  };
}
