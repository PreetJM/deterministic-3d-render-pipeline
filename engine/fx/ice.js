import * as THREE from 'three';
import { addInkOutline } from '../materials/painted.js';
import { mulberry32, hashString, clamp } from '../prng.js';

/**
 * Instanced ice crystal shards catching light + optional glossy refractive water sphere.
 */
export function createIceCrystals({
  count = 40,
  bounds = [4.0, 3.0, 3.0],
  center = [0, 1.8, 0],
  speed = 0.35,
  seedKey = 'ice'
} = {}) {
  const rng = mulberry32(hashString(seedKey));
  const group = new THREE.Group();
  const geom = new THREE.OctahedronGeometry(0.06, 0);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xcbeeff,
    emissive: 0x6ecbff,
    emissiveIntensity: 0.75,
    roughness: 0.15,
    metalness: 0.2
  });

  const shards = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geom, mat);
    const s = 0.5 + rng() * 1.1;
    m.scale.set(s, s * 1.5, s * 0.5);
    if (i % 3 === 0) addInkOutline(m, { scale: 1.08 });
    group.add(m);
    shards.push({
      m,
      x0: center[0] + (rng() - 0.5) * bounds[0],
      y0: center[1] + (rng() - 0.5) * bounds[1],
      z0: center[2] + (rng() - 0.5) * bounds[2],
      phase: rng() * Math.PI * 2,
      sp: speed * (0.6 + rng() * 0.8)
    });
  }

  return {
    mesh: group,
    update(localTime) {
      for (const s of shards) {
        s.m.position.set(
          s.x0 + Math.sin(localTime * 1.1 + s.phase) * 0.25,
          s.y0 + Math.cos(localTime * 0.8 + s.phase) * 0.18,
          s.z0 + localTime * s.sp * 0.3
        );
        s.m.rotation.set(localTime * 1.6 + s.phase, localTime * 2.1, s.phase);
      }
    }
  };
}

export function createWaterSphere({
  pos = [0, 1.3, 0],
  radius = 0.38
} = {}) {
  const group = new THREE.Group();
  group.position.set(...pos);

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 28, 20),
    new THREE.MeshPhysicalMaterial({
      color: 0xd4f0ff,
      roughness: 0.08,
      metalness: 0.05,
      transmission: 0.8,
      ior: 1.33,
      thickness: 0.5,
      transparent: true,
      opacity: 0.9
    })
  );
  group.add(sphere);

  const bubbles = [];
  const bGeo = new THREE.SphereGeometry(0.04, 10, 8);
  const bMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Mesh(bGeo, bMat);
    group.add(b);
    bubbles.push({ b, ang: (i / 8) * Math.PI * 2, r: 0.12 + (i % 3) * 0.07 });
  }

  return {
    mesh: group,
    update(localTime) {
      const wobble = 1 + Math.sin(localTime * 8) * 0.06;
      sphere.scale.set(wobble, 1 / wobble, wobble);
      for (const it of bubbles) {
        const lift = ((localTime * 0.8 + it.ang) % 1) - 0.5;
        it.b.position.set(Math.cos(it.ang + localTime) * it.r, lift * radius * 1.3, Math.sin(it.ang + localTime) * it.r);
      }
    }
  };
}
