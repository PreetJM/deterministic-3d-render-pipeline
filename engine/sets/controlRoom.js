import * as THREE from 'three';
import {
  RoundedBoxGeometry,
  createPaintedMaterial,
  createSignTexture,
  addInkOutline
} from '../materials/painted.js';

/**
 * Builds the Control Room / Sensor Ops set (control-room-blue) with 30+ props and emissive screens.
 */
export function buildControlRoom(opts = {}) {
  const group = new THREE.Group();
  group.name = 'set_controlRoom';

  const floorMat = createPaintedMaterial({
    baseColor: '#232c4f',
    secondaryColor: '#1a213d',
    pattern: 'tile',
    repeat: [5, 5],
    roughness: 0.35,
    metalness: 0.15,
    seedKey: 'ctrl_floor'
  });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.3, 12), floorMat);
  floor.position.set(0, -0.15, 0);
  floor.receiveShadow = true;
  group.add(floor);

  const wallMat = createPaintedMaterial({
    baseColor: '#2a345c',
    pattern: 'metal',
    repeat: [3, 2],
    roughness: 0.72,
    seedKey: 'ctrl_wall'
  });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 0.3), wallMat);
  backWall.position.set(0, 3, -3.2);
  backWall.receiveShadow = true;
  group.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 12), wallMat);
  leftWall.position.set(-4.2, 3, 0);
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 12), wallMat);
  rightWall.position.set(4.2, 3, 0);
  group.add(rightWall);

  // Glowing floor rings (per control-room-blue preset)
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x29d4ff, transparent: true, opacity: 0.65 });
  for (const r of [1.1, 1.6]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.04, 48), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.01, 0.2);
    group.add(ring);
  }

  // Main curved/wide console desk
  const deskMat = createPaintedMaterial({ baseColor: '#3a4258', pattern: 'metal', roughness: 0.55, seedKey: 'ctrl_desk' });
  const desk = new THREE.Mesh(new RoundedBoxGeometry(3.8, 0.9, 1.1, 3, 0.05), deskMat);
  desk.position.set(0, 0.45, -1.6);
  desk.castShadow = true;
  desk.receiveShadow = true;
  group.add(desk);

  // Big central screen + side monitors (emissive!)
  const camTex = createSignTexture('CAM 04 ●REC\nALERT: RED PIXELS', {
    bg: '#101b38',
    fg: '#ff4d4d',
    border: '#29d4ff',
    fontSize: 42,
    subtext: 'TOWN SQUARE ROOF SENSOR'
  });
  const mainMonitor = new THREE.Mesh(
    new RoundedBoxGeometry(2.4, 1.45, 0.14, 2, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x1b2030, roughness: 0.4 })
  );
  mainMonitor.position.set(0, 2.3, -2.9);
  group.add(mainMonitor);

  const mainScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 1.25),
    new THREE.MeshStandardMaterial({
      map: camTex,
      emissiveMap: camTex,
      emissive: 0xffffff,
      emissiveIntensity: 1.1,
      roughness: 0.2
    })
  );
  mainScreen.position.set(0, 2.3, -2.82);
  mainScreen.name = 'tv_screen';
  group.add(mainScreen);

  // Desk monitors (3)
  const monTexts = ['HEAT: 22°C', 'COLOR: #D9342B', 'SIREN: ARMED'];
  for (let i = -1; i <= 1; i++) {
    const mTex = createSignTexture(monTexts[i + 1], {
      bg: '#0c162d',
      fg: i === 0 ? '#ffd84a' : '#29d4ff',
      border: '#243b6b',
      fontSize: 40
    });
    const mFrame = new THREE.Mesh(
      new RoundedBoxGeometry(0.85, 0.58, 0.08, 2, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x22283a, roughness: 0.5 })
    );
    mFrame.position.set(i * 1.05, 1.22, -1.75);
    mFrame.rotation.y = -i * 0.18;
    group.add(mFrame);

    const mScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 0.48),
      new THREE.MeshStandardMaterial({ map: mTex, emissiveMap: mTex, emissive: 0xffffff, emissiveIntensity: 0.9 })
    );
    mScreen.position.set(i * 1.05, 1.22, -1.70);
    mScreen.rotation.y = -i * 0.18;
    group.add(mScreen);
  }

  // Story prop: Big red alarm button on pedestal
  const ped = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.18, 0.95, 16),
    new THREE.MeshStandardMaterial({ color: 0x3b4254, roughness: 0.5 })
  );
  ped.position.set(1.25, 0.475, -0.55);
  ped.castShadow = true;
  group.add(ped);

  const btn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.1, 18),
    new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2020, emissiveIntensity: 1.2 })
  );
  btn.position.set(1.25, 1.0, -0.55);
  addInkOutline(btn, { scale: 1.06 });
  group.add(btn);

  // Server racks, mugs, binders, warning stripes, ceiling light grid (25+ props)
  for (const sx of [-2.9, 2.9]) {
    const rack = new THREE.Mesh(new RoundedBoxGeometry(0.95, 2.6, 0.85, 2, 0.04), deskMat);
    rack.position.set(sx, 1.3, -2.5);
    rack.castShadow = true;
    group.add(rack);
    for (let led = 0; led < 6; led++) {
      const dot = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.05, 0.05),
        new THREE.MeshStandardMaterial({
          color: led % 2 === 0 ? 0x29d4ff : 0xff4d4d,
          emissive: led % 2 === 0 ? 0x29d4ff : 0xff4d4d,
          emissiveIntensity: 1.6
        })
      );
      dot.position.set(sx + (led % 2 === 0 ? -0.2 : 0.2), 0.7 + led * 0.32, -2.06);
      group.add(dot);
    }
  }

  // Keyboards, coffee mugs, papers on desk
  for (let i = -1; i <= 1; i++) {
    const kb = new THREE.Mesh(
      new RoundedBoxGeometry(0.45, 0.03, 0.16, 2, 0.01),
      new THREE.MeshStandardMaterial({ color: 0x1e222d, roughness: 0.6 })
    );
    kb.position.set(i * 1.05, 0.92, -1.32);
    group.add(kb);
  }
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.05, 0.13, 12),
    new THREE.MeshStandardMaterial({ color: 0xf5c518, roughness: 0.4 })
  );
  mug.position.set(-0.55, 0.96, -1.25);
  group.add(mug);

  return group;
}
