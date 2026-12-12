import * as THREE from 'three';
import { mulberry32, hashString } from '../prng.js';

/**
 * Drifting autumn leaves in warm ochre/orange/rust tones.
 */
export function createAutumnLeaves({
  count = 18,
  bounds = [5.2, 3.8, 3.6],
  center = [0, 2.4, 0],
  fallSpeed = 0.78,
  seedKey = 'leaves'
} = {}) {
  const rng = mulberry32(hashString(seedKey));
  const group = new THREE.Group();

  // Leaf silhouette shape
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, -0.07);
  leafShape.quadraticCurveTo(0.06, 0, 0, 0.08);
  leafShape.quadraticCurveTo(-0.06, 0, 0, -0.07);
  const geom = new THREE.ShapeGeometry(leafShape, 6);

  const palette = [0xd96b27, 0xe89b32, 0xc4482b, 0xdda83b];
  const mats = palette.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78, side: THREE.DoubleSide }));

  const items = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geom, mats[i % mats.length]);
    const sc = 0.75 + rng() * 0.65;
    m.scale.setScalar(sc);
    group.add(m);
    items.push({
      m,
      x0: center[0] + (rng() - 0.5) * bounds[0],
      y0: center[1] + rng() * bounds[1],
      z0: center[2] + (rng() - 0.5) * bounds[2],
      phase: rng() * Math.PI * 2,
      speed: fallSpeed * (0.65 + rng() * 0.6)
    });
  }

  return {
    mesh: group,
    update(localTime) {
      for (const it of items) {
        const y = ((it.y0 - localTime * it.speed) % bounds[1] + bounds[1]) % bounds[1];
        it.m.position.set(
          it.x0 + Math.sin(localTime * 2.1 + it.phase) * 0.32,
          y,
          it.z0 + Math.cos(localTime * 1.5 + it.phase) * 0.18
        );
        it.m.rotation.set(
          Math.sin(localTime * 3.0 + it.phase) * 0.9,
          localTime * 1.9 + it.phase,
          Math.cos(localTime * 2.4 + it.phase) * 0.7
        );
      }
    }
  };
}
