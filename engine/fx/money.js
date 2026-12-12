import * as THREE from 'three';
import { addInkOutline } from '../materials/painted.js';
import { mulberry32, hashString } from '../prng.js';

/**
 * Fluttering cash bills with sine rotation.
 */
export function createMoneyBills({
  count = 24,
  bounds = [4.0, 3.0, 3.0],
  center = [0, 2.2, 0],
  fallSpeed = 0.72,
  seedKey = 'money'
} = {}) {
  const rng = mulberry32(hashString(seedKey));
  const group = new THREE.Group();
  const geom = new THREE.PlaneGeometry(0.20, 0.095);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x76b852,
    roughness: 0.65,
    side: THREE.DoubleSide
  });

  const bills = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geom, mat);
    addInkOutline(m, { scale: 1.09 });
    group.add(m);
    bills.push({
      m,
      x0: center[0] + (rng() - 0.5) * bounds[0],
      y0: center[1] + rng() * bounds[1],
      z0: center[2] + (rng() - 0.5) * bounds[2],
      phase: rng() * Math.PI * 2,
      speed: fallSpeed * (0.7 + rng() * 0.6)
    });
  }

  return {
    mesh: group,
    update(localTime) {
      for (const it of bills) {
        const y = ((it.y0 - localTime * it.speed) % bounds[1] + bounds[1]) % bounds[1];
        it.m.position.set(
          it.x0 + Math.sin(localTime * 2.4 + it.phase) * 0.28,
          y,
          it.z0 + Math.cos(localTime * 1.8 + it.phase) * 0.16
        );
        it.m.rotation.set(
          Math.sin(localTime * 3.2 + it.phase) * 0.85,
          localTime * 1.6 + it.phase,
          Math.cos(localTime * 2.5 + it.phase) * 0.55
        );
      }
    }
  };
}
