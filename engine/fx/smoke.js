import * as THREE from 'three';
import { mulberry32, hashString } from '../prng.js';

/**
 * Rising soft smoke puffs, spray plumes, and hand-inked impact burst lines.
 */
export function createSmokePuffs({
  count = 16,
  origin = [0, 0.2, 0],
  color = 0xdddddd,
  seedKey = 'smoke'
} = {}) {
  const rng = mulberry32(hashString(seedKey));
  const group = new THREE.Group();
  const geom = new THREE.IcosahedronGeometry(0.15, 1);
  const items = [];
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.95,
      transparent: true,
      opacity: 0.6
    });
    const m = new THREE.Mesh(geom, mat);
    group.add(m);
    items.push({
      m,
      mat,
      offset: rng(),
      dx: (rng() - 0.5) * 0.5,
      dz: (rng() - 0.5) * 0.5,
      rise: 1.2 + rng() * 0.8
    });
  }
  return {
    mesh: group,
    update(localTime) {
      for (const it of items) {
        const life = (localTime * 0.55 + it.offset) % 1;
        it.m.position.set(
          origin[0] + it.dx * life,
          origin[1] + life * it.rise,
          origin[2] + it.dz * life
        );
        it.m.scale.setScalar(0.5 + life * 1.4);
        it.mat.opacity = (1 - life) * 0.55;
      }
    }
  };
}

export function createImpactLines({
  origin = [0, 1.35, 0.2],
  count = 10,
  radius = 0.65,
  burstAt = 0.0,
  duration = 0.35,
  color = 0x231a17
} = {}) {
  const group = new THREE.Group();
  group.position.set(...origin);
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  const bars = [];

  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    const geom = new THREE.PlaneGeometry(0.032, 0.22);
    const m = new THREE.Mesh(geom, mat);
    m.rotation.z = ang - Math.PI / 2;
    group.add(m);
    bars.push({ m, ang });
  }

  return {
    mesh: group,
    update(localTime) {
      const dt = localTime - burstAt;
      if (dt < 0 || dt > duration) {
        group.visible = false;
        return;
      }
      group.visible = true;
      const u = dt / duration;
      const dist = radius * (0.45 + u * 0.75);
      const sc = 1 - u * 0.65;
      for (const b of bars) {
        b.m.position.set(Math.cos(b.ang) * dist, Math.sin(b.ang) * dist, 0);
        b.m.scale.set(1, sc, 1);
      }
    }
  };
}
