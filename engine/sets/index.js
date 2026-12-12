import * as THREE from 'three';
import { buildTownSquare } from './townSquare.js';
import { buildControlRoom } from './controlRoom.js';
import { buildRooftopCrossSection } from './rooftopCrossSection.js';
import { buildCameraMacro } from './cameraMacro.js';
import { addInkOutline, createSignTexture, RoundedBoxGeometry } from '../materials/painted.js';
import { clamp, easeOutBack } from '../prng.js';

export const SET_BUILDERS = {
  townSquare: buildTownSquare,
  controlRoom: buildControlRoom,
  rooftopCrossSection: buildRooftopCrossSection,
  cameraMacro: buildCameraMacro
};

export function buildSet(name, opts = {}) {
  const builder = SET_BUILDERS[name] || buildTownSquare;
  return builder(opts);
}

/**
 * Creates animated hero story props with selective ink outlines.
 */
export function buildProp(propSpec, localTime = 0) {
  const group = new THREE.Group();
  const type = propSpec.type;

  // Evaluate prop animations
  let state = propSpec.state || 'closed';
  let animProgress = 1;
  if (Array.isArray(propSpec.anim)) {
    for (const a of propSpec.anim) {
      if (localTime >= (a.at || 0)) {
        state = a.do || state;
        animProgress = clamp((localTime - (a.at || 0)) / 0.25, 0, 1);
      }
    }
  }

  if (type === 'umbrella') {
    const isBlue = state === 'blue' || propSpec.color === 'blue';
    const color = isBlue ? 0x2f5fd0 : 0xd9342b;
    const isOpen = state === 'open' || state === 'blue';
    const openU = isOpen ? easeOutBack(animProgress, 1.5) : 0.16;

    // Wooden pole + curved J-handle
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.55 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.98, 10), handleMat);
    handle.position.y = 0.48;
    addInkOutline(handle, { scale: 1.09 });
    group.add(handle);

    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.02, 8, 14, Math.PI), handleMat);
    hook.rotation.z = Math.PI;
    hook.position.set(0.065, 0.02, 0);
    addInkOutline(hook, { scale: 1.12 });
    group.add(hook);

    // Metal tip on top
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.026, 0.12, 8),
      new THREE.MeshStandardMaterial({ color: 0xcbd2dc, roughness: 0.3, metalness: 0.7 })
    );
    tip.position.y = 1.18;
    group.add(tip);

    // Curved dome canopy (hemisphere dome, chunky & stylized with ink outline)
    const domeGeo = new THREE.SphereGeometry(0.64, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.48);
    const canopy = new THREE.Mesh(
      domeGeo,
      new THREE.MeshStandardMaterial({ color, roughness: 0.45, side: THREE.DoubleSide })
    );
    canopy.scale.set(openU, isOpen ? 0.62 : 1.05, openU);
    canopy.position.y = isOpen ? 0.78 : 0.55;
    canopy.castShadow = true;
    addInkOutline(canopy, { scale: 1.035 });
    group.add(canopy);
  } else if (type === 'crow') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x1d2028, roughness: 0.7 })
    );
    body.scale.set(1.3, 0.85, 0.9);
    addInkOutline(body, { scale: 1.07 });
    group.add(body);

    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.04, 0.12, 8),
      new THREE.MeshStandardMaterial({ color: 0xf5c518, roughness: 0.5 })
    );
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.2, 0.02, 0);
    group.add(beak);

    const flap = Math.sin(localTime * 18 + (propSpec.phase || 0)) * 0.55;
    for (const dir of [-1, 1]) {
      const wing = new THREE.Mesh(
        new RoundedBoxGeometry(0.16, 0.02, 0.32, 1, 0.005),
        new THREE.MeshStandardMaterial({ color: 0x1d2028, roughness: 0.7 })
      );
      wing.position.set(0, 0.05, dir * 0.18);
      wing.rotation.x = dir * flap;
      group.add(wing);
    }
    // Dive-bomb motion
    group.position.y += Math.sin(localTime * 5 + (propSpec.phase || 0)) * 0.15;
  } else if (type === 'ticket') {
    const tex = createSignTexture('FINE: $50\nNO RED!', {
      bg: '#fff9e6',
      fg: '#b82520',
      border: '#231a17',
      fontSize: 54
    });
    const slip = new THREE.Mesh(
      new RoundedBoxGeometry(0.42, 0.56, 0.02, 2, 0.005),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })
    );
    addInkOutline(slip, { scale: 1.04 });
    group.add(slip);
  } else if (type === 'bell') {
    const bell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.24, 0.28, 16),
      new THREE.MeshStandardMaterial({ color: 0xffd84a, roughness: 0.3, metalness: 0.7 })
    );
    bell.rotation.z = Math.sin(localTime * 28) * 0.28;
    addInkOutline(bell, { scale: 1.05 });
    group.add(bell);
  }

  if (propSpec.pos) {
    group.position.x += propSpec.pos[0];
    group.position.y += propSpec.pos[1];
    group.position.z += propSpec.pos[2];
  }
  if (propSpec.rot) {
    group.rotation.set(...propSpec.rot);
  }
  return group;
}
