import * as THREE from 'three';
import {
  RoundedBoxGeometry,
  createPaintedMaterial,
  createSignTexture,
  addInkOutline
} from '../materials/painted.js';

/**
 * Macro / Exploded view of the Clock-Tower Heat/Color Sensor Camera.
 */
export function buildCameraMacro(opts = {}) {
  const group = new THREE.Group();
  group.name = 'set_cameraMacro';

  // Dark moody studio plinth
  const bgWall = new THREE.Mesh(
    new THREE.BoxGeometry(12, 10, 0.3),
    createPaintedMaterial({ baseColor: '#1f2538', pattern: 'metal', roughness: 0.75, seedKey: 'macro_bg' })
  );
  bgWall.position.set(0, 1.5, -2.5);
  group.add(bgWall);

  // Exploded camera parts (housing, circuit board, lens barrel, glass lens, red alert LED)
  const housingMat = createPaintedMaterial({ baseColor: '#485266', pattern: 'metal', roughness: 0.45, metalness: 0.4, seedKey: 'cam_housing' });
  const housing = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.78, 0.9, 3, 0.06), housingMat);
  housing.position.set(-0.45, 1.35, -0.35);
  housing.rotation.y = 0.35;
  addInkOutline(housing, { scale: 1.03 });
  group.add(housing);

  // Circuit board floating out (exploded view)
  const pcbTex = createSignTexture('RED PIXEL\nMATCH: 99%', {
    bg: '#164e38',
    fg: '#ffd84a',
    border: '#29d4ff',
    fontSize: 42
  });
  const pcb = new THREE.Mesh(
    new RoundedBoxGeometry(0.85, 0.56, 0.06, 2, 0.01),
    new THREE.MeshStandardMaterial({ map: pcbTex, emissiveMap: pcbTex, emissive: 0xffffff, emissiveIntensity: 0.75 })
  );
  pcb.position.set(0.15, 1.38, 0.25);
  pcb.rotation.y = 0.35;
  addInkOutline(pcb, { scale: 1.04 });
  group.add(pcb);

  // Brass lens barrel floating forward
  const lensBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.32, 0.42, 24),
    new THREE.MeshStandardMaterial({ color: 0xc99c3e, roughness: 0.3, metalness: 0.75 })
  );
  lensBarrel.rotation.z = Math.PI / 2;
  lensBarrel.rotation.y = -1.22;
  lensBarrel.position.set(0.75, 1.35, 0.75);
  addInkOutline(lensBarrel, { scale: 1.04 });
  group.add(lensBarrel);

  // Glowing red glass eye
  const glassEye = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 20, 16),
    new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xff2222,
      emissiveIntensity: 1.8,
      roughness: 0.1,
      metalness: 0.2
    })
  );
  glassEye.position.set(0.92, 1.35, 0.90);
  group.add(glassEye);

  return group;
}
