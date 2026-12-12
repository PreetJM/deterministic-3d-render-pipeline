import * as THREE from 'three';
import { addInkOutline } from '../materials/painted.js';
import { mulberry32, hashString, clamp } from '../prng.js';

/**
 * Beveled low-poly debris rocks with ink outlines, deterministic gravity + bounce.
 */
export function createDebris({
  count = 18,
  origin = [0, 0.25, 0],
  color = 0x7b7268,
  burstAt = 0.0,
  seedKey = 'debris'
} = {}) {
  const rng = mulberry32(hashString(seedKey));
  const group = new THREE.Group();
  const geom = new THREE.DodecahedronGeometry(0.08, 0);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.88 });

  const chunks = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geom, mat);
    const s = 0.65 + rng() * 0.9;
    m.scale.set(s, s * (0.7 + rng() * 0.5), s);
    addInkOutline(m, { scale: 1.09 });
    m.castShadow = true;
    group.add(m);

    const ang = rng() * Math.PI * 2;
    const speed = 1.2 + rng() * 2.2;
    chunks.push({
      m,
      vx: Math.cos(ang) * speed,
      vy: 2.2 + rng() * 2.6,
      vz: Math.sin(ang) * speed,
      rx: (rng() - 0.5) * 8,
      ry: (rng() - 0.5) * 8,
      radius: 0.07 * s
    });
  }

  return {
    mesh: group,
    update(localTime) {
      const dt = localTime - burstAt;
      if (dt < 0) {
        group.visible = false;
        return;
      }
      group.visible = true;
      const g = 9.8;
      for (const c of chunks) {
        let y = origin[1] + c.vy * dt - 0.5 * g * dt * dt;
        let x = origin[0] + c.vx * dt;
        let z = origin[2] + c.vz * dt;
        // Deterministic single bounce off floor y = radius
        if (y < c.radius) {
          const tHit = (c.vy + Math.sqrt(c.vy * c.vy + 2 * g * Math.max(0, origin[1] - c.radius))) / g;
          const post = Math.max(0, dt - tHit);
          const vBounce = Math.abs(c.vy - g * tHit) * 0.35;
          y = Math.max(c.radius, c.radius + vBounce * post - 0.5 * g * post * post);
          x = origin[0] + c.vx * tHit + c.vx * 0.45 * post;
          z = origin[2] + c.vz * tHit + c.vz * 0.45 * post;
        }
        c.m.position.set(x, y, z);
        c.m.rotation.set(c.rx * dt, c.ry * dt, 0);
      }
    }
  };
}

/**
 * Hand-drawn ink crack polylines growing outward on the floor.
 */
export function createFloorCracks({
  origin = [0, 0.015, 0],
  rays = 7,
  radius = 1.15,
  growDur = 0.6,
  seedKey = 'cracks'
} = {}) {
  const rng = mulberry32(hashString(seedKey));
  const group = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: 0x231a17 });
  const lines = [];

  for (let r = 0; r < rays; r++) {
    const baseAngle = (r / rays) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const pts = [];
    const segs = 8;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const jitter = s === 0 ? 0 : (rng() - 0.5) * 0.25;
      const a = baseAngle + jitter;
      pts.push(new THREE.Vector3(Math.cos(a) * radius * u, 0, Math.sin(a) * radius * u));
    }
    const geom = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(geom, mat);
    line.position.set(...origin);
    group.add(line);
    lines.push({ geom, maxPts: pts.length });
  }

  return {
    mesh: group,
    update(localTime) {
      const p = clamp(localTime / Math.max(0.05, growDur), 0, 1);
      for (const l of lines) {
        l.geom.setDrawRange(0, Math.max(2, Math.floor(p * l.maxPts)));
      }
    }
  };
}
