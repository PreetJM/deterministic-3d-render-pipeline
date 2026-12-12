import * as THREE from 'three';
import {
  RoundedBoxGeometry,
  createPaintedMaterial,
  createSignTexture,
  addInkOutline
} from '../materials/painted.js';
import { mulberry32, hashString } from '../prng.js';

/**
 * Ant-farm cross-section / cut-away diorama of the town house + pepper-drying roof + tower sensor.
 */
export function buildRooftopCrossSection(opts = {}) {
  const group = new THREE.Group();
  group.name = 'set_rooftopCrossSection';
  const rng = mulberry32(hashString('rooftopCrossSection'));

  // Soil strata base (cross-section)
  const strataMat = createPaintedMaterial({
    baseColor: '#8d5b3a',
    secondaryColor: '#c9975b',
    pattern: 'strata',
    repeat: [2, 1],
    roughness: 0.9,
    seedKey: 'strata_soil'
  });
  const soil = new THREE.Mesh(new RoundedBoxGeometry(6.4, 1.4, 2.2, 2, 0.04), strataMat);
  soil.position.set(0, -0.7, 0);
  soil.receiveShadow = true;
  addInkOutline(soil, { scale: 1.015 });
  group.add(soil);

  // Underground pipe in strata
  const pipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 6.5, 14),
    new THREE.MeshStandardMaterial({ color: 0x5c6878, roughness: 0.5, metalness: 0.3 })
  );
  pipe.rotation.z = Math.PI / 2;
  pipe.position.set(0, -0.55, 0.85);
  group.add(pipe);

  // Cut-away building interior (no front wall!)
  const interiorBackMat = createPaintedMaterial({
    baseColor: '#e8dec8',
    pattern: 'cinderblock',
    repeat: [2, 2],
    roughness: 0.82,
    seedKey: 'cut_back'
  });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.6, 0.25), interiorBackMat);
  backWall.position.set(-0.3, 1.3, -0.8);
  backWall.receiveShadow = true;
  group.add(backWall);

  const floorMat = createPaintedMaterial({
    baseColor: '#9c714c',
    pattern: 'wood',
    roughness: 0.78,
    seedKey: 'cut_floor'
  });
  const floor = new THREE.Mesh(new RoundedBoxGeometry(5.0, 0.18, 2.0, 2, 0.02), floorMat);
  floor.position.set(-0.3, 0.09, 0);
  floor.receiveShadow = true;
  group.add(floor);

  // Side walls (cut-away frame)
  const sideWallL = new THREE.Mesh(new RoundedBoxGeometry(0.25, 2.6, 2.0, 2, 0.02), interiorBackMat);
  sideWallL.position.set(-2.7, 1.3, 0);
  group.add(sideWallL);

  const sideWallR = new THREE.Mesh(new RoundedBoxGeometry(0.25, 2.6, 2.0, 2, 0.02), interiorBackMat);
  sideWallR.position.set(2.1, 1.3, 0);
  group.add(sideWallR);

  // Interior props: oven, counter, shelves, bread loaves, window
  const counter = new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.85, 0.7, 2, 0.03), floorMat);
  counter.position.set(-1.3, 0.5, -0.2);
  counter.castShadow = true;
  group.add(counter);

  const oven = new THREE.Mesh(
    new RoundedBoxGeometry(1.1, 1.4, 0.8, 2, 0.04),
    createPaintedMaterial({ baseColor: '#7a453a', pattern: 'brick', seedKey: 'oven' })
  );
  oven.position.set(0.9, 0.75, -0.25);
  group.add(oven);

  // Terracotta sloped roof
  const roofMat = createPaintedMaterial({
    baseColor: '#9e4f3c',
    pattern: 'brick',
    repeat: [3, 2],
    roughness: 0.78,
    seedKey: 'cut_roof'
  });
  const roofSlab = new THREE.Mesh(new RoundedBoxGeometry(5.6, 0.24, 2.3, 2, 0.04), roofMat);
  roofSlab.position.set(-0.3, 2.75, 0);
  roofSlab.rotation.z = 0.08;
  roofSlab.castShadow = true;
  roofSlab.receiveShadow = true;
  group.add(roofSlab);

  // Story Hero Props: Hundreds of drying RED PEPPERS on rooftop trays!
  const trayMat = new THREE.MeshStandardMaterial({ color: 0xc29b61, roughness: 0.8 });
  const pepperMat = new THREE.MeshStandardMaterial({ color: 0xd9342b, roughness: 0.45 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3a7d44, roughness: 0.7 });

  for (let t = 0; t < 3; t++) {
    const tx = -1.7 + t * 1.45;
    const ty = 2.93 + tx * 0.08;
    const tray = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.08, 1.5, 2, 0.02), trayMat);
    tray.position.set(tx, ty, 0.05);
    tray.rotation.z = 0.08;
    addInkOutline(tray, { scale: 1.03 });
    group.add(tray);

    for (let p = 0; p < 16; p++) {
      const px = tx + ((p % 4) - 1.5) * 0.26 + (rng() - 0.5) * 0.06;
      const pz = -0.45 + Math.floor(p / 4) * 0.30 + (rng() - 0.5) * 0.06;
      const pep = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.14, 4, 8), pepperMat);
      pep.rotation.set(Math.PI / 2, (rng() - 0.5) * 0.8, (rng() - 0.5) * 0.8);
      pep.position.set(px, ty + 0.07 + px * 0.02, pz);
      group.add(pep);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 6), stemMat);
      stem.position.set(px, ty + 0.09, pz - 0.09);
      group.add(stem);
    }
  }

  // Readable sign on roof edge
  const signTex = createSignTexture('PEPPER DRYING\nZONE', {
    bg: '#f5f2eb',
    fg: '#b82520',
    border: '#231a17',
    fontSize: 44
  });
  const sign = new THREE.Mesh(
    new RoundedBoxGeometry(1.1, 0.55, 0.08, 2, 0.02),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 })
  );
  sign.position.set(-0.3, 2.25, 0.95);
  group.add(sign);

  // Clock tower sensor on the right watching the roof
  const tower = new THREE.Mesh(
    new RoundedBoxGeometry(1.1, 4.4, 1.4, 2, 0.05),
    createPaintedMaterial({ baseColor: '#cfd6d2', pattern: 'cinderblock', seedKey: 'cut_tower' })
  );
  tower.position.set(2.9, 2.2, -0.2);
  tower.castShadow = true;
  group.add(tower);

  const sensor = new THREE.Mesh(
    new RoundedBoxGeometry(0.45, 0.3, 0.35, 2, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x262c38, roughness: 0.4, metalness: 0.5 })
  );
  sensor.position.set(2.25, 3.85, 0.1);
  sensor.rotation.z = 0.35;
  addInkOutline(sensor, { scale: 1.05 });
  group.add(sensor);

  // Translucent cyan/red scan cone
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(1.5, 3.4, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x29d4ff,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  cone.position.set(0.85, 3.15, 0.1);
  cone.rotation.z = -Math.PI / 2 + 0.35;
  group.add(cone);

  return group;
}
