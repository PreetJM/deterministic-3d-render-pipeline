import * as THREE from 'three';
import {
  RoundedBoxGeometry,
  createPaintedMaterial,
  createSignTexture,
  addInkOutline
} from '../materials/painted.js';
import { mulberry32, hashString } from '../prng.js';

/**
 * Builds the Alpine Town Square set (exterior-sunny / night-cell-moon) with 35+ props.
 */
export function buildTownSquare(opts = {}) {
  const group = new THREE.Group();
  group.name = 'set_townSquare';
  const rng = mulberry32(hashString('townSquare'));

  // Ground: painted stone plaza
  const groundMat = createPaintedMaterial({
    baseColor: '#b7b2a6',
    secondaryColor: '#989286',
    pattern: 'tile',
    repeat: [6, 6],
    roughness: 0.65,
    dabs: 700,
    seedKey: 'town_ground'
  });
  const ground = new THREE.Mesh(new THREE.BoxGeometry(24, 0.4, 24), groundMat);
  ground.position.set(0, -0.2, 0);
  ground.receiveShadow = true;
  group.add(ground);

  // Sidewalk curb
  const curbMat = createPaintedMaterial({
    baseColor: '#d0cbc0',
    pattern: 'plain',
    roughness: 0.75,
    seedKey: 'curb'
  });
  const curb = new THREE.Mesh(new RoundedBoxGeometry(24, 0.16, 4.5, 3, 0.04), curbMat);
  curb.position.set(0, 0.06, -4.8);
  curb.receiveShadow = true;
  group.add(curb);

  // Painted buildings in background (desaturated so characters pop)
  const buildingSpecs = [
    { x: -4.2, z: -6.2, w: 3.8, h: 5.2, d: 3.2, color: '#e5dccb', roof: '#8c4a3e', sign: 'BAKERY', signBg: '#2b6cb0' },
    { x: 0.0, z: -6.6, w: 4.2, h: 6.4, d: 3.4, color: '#d8e0dc', roof: '#546670', sign: 'TOWN HALL', signBg: '#2b4c7e' },
    { x: 4.3, z: -6.1, w: 3.8, h: 5.0, d: 3.2, color: '#e8d8c8', roof: '#7c4d3a', sign: 'CAFE', signBg: '#2f855a' }
  ];

  const woodMat = createPaintedMaterial({ baseColor: '#78563c', pattern: 'wood', roughness: 0.8, seedKey: 'town_wood' });
  const trimMat = createPaintedMaterial({ baseColor: '#f0ece1', pattern: 'plain', roughness: 0.7, seedKey: 'town_trim' });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x89b4d8, roughness: 0.15, metalness: 0.35 });

  for (const b of buildingSpecs) {
    const wallMat = createPaintedMaterial({
      baseColor: b.color,
      pattern: 'cinderblock',
      repeat: [2, 3],
      roughness: 0.82,
      seedKey: `wall_${b.sign}`
    });
    const body = new THREE.Mesh(new RoundedBoxGeometry(b.w, b.h, b.d, 3, 0.08), wallMat);
    body.position.set(b.x, b.h / 2, b.z);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Pitched roof
    const roofMat = createPaintedMaterial({ baseColor: b.roof, pattern: 'brick', repeat: [2, 2], roughness: 0.78, seedKey: `roof_${b.sign}` });
    const roof = new THREE.Mesh(new RoundedBoxGeometry(b.w + 0.4, 0.4, b.d + 0.4, 3, 0.06), roofMat);
    roof.position.set(b.x, b.h + 0.15, b.z);
    roof.castShadow = true;
    group.add(roof);

    // Door
    const door = new THREE.Mesh(new RoundedBoxGeometry(0.95, 1.85, 0.14, 2, 0.03), woodMat);
    door.position.set(b.x, 0.95, b.z + b.d / 2 + 0.02);
    group.add(door);

    // Windows (2 rows of 2) with cross-mullions and flower clusters
    const flowerPalette = [0xe85d75, 0xf5c518, 0xff8b3d, 0x7bd3ff];
    for (let row = 0; row < 2; row++) {
      for (let col of [-1, 1]) {
        const frame = new THREE.Mesh(new RoundedBoxGeometry(0.85, 0.95, 0.14, 2, 0.03), trimMat);
        frame.position.set(b.x + col * 1.0, 2.2 + row * 1.65, b.z + b.d / 2 + 0.02);
        group.add(frame);

        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.76, 0.16), glassMat);
        pane.position.copy(frame.position);
        group.add(pane);

        // Window cross-mullions
        const mV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.76, 0.18), trimMat);
        mV.position.copy(frame.position);
        group.add(mV);
        const mH = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.18), trimMat);
        mH.position.copy(frame.position);
        group.add(mH);

        // Flower box + colorful flowers under window
        const box = new THREE.Mesh(new RoundedBoxGeometry(0.82, 0.22, 0.28, 2, 0.03), woodMat);
        box.position.set(frame.position.x, frame.position.y - 0.52, frame.position.z + 0.12);
        group.add(box);

        for (let f = -1; f <= 1; f++) {
          const bloom = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.085, 0),
            new THREE.MeshStandardMaterial({
              color: flowerPalette[(row + f + 4) % flowerPalette.length],
              roughness: 0.7
            })
          );
          bloom.position.set(box.position.x + f * 0.22, box.position.y + 0.14, box.position.z + 0.03);
          group.add(bloom);
        }
      }
    }

    // Striped shop awning over side building doors
    if (b.sign !== 'TOWN HALL') {
      const awningMat = createPaintedMaterial({
        baseColor: b.sign === 'BAKERY' ? '#2b6cb0' : '#2f855a',
        secondaryColor: '#f5f2eb',
        pattern: 'checker',
        repeat: [2, 1],
        roughness: 0.75,
        seedKey: `awning_${b.sign}`
      });
      const awning = new THREE.Mesh(new RoundedBoxGeometry(1.65, 0.12, 0.72, 2, 0.02), awningMat);
      awning.position.set(b.x, 2.02, b.z + b.d / 2 + 0.34);
      awning.rotation.x = 0.26;
      awning.castShadow = true;
      group.add(awning);
    }

    // Readable building sign
    const signTex = createSignTexture(b.sign, { bg: b.signBg, fg: '#ffffff', fontSize: 64 });
    const signBoard = new THREE.Mesh(
      new RoundedBoxGeometry(1.8, 0.55, 0.12, 2, 0.02),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 })
    );
    signBoard.position.set(b.x, 2.9, b.z + b.d / 2 + 0.08);
    group.add(signBoard);
  }

  // Clock tower sensor on Town Hall roof
  const tower = new THREE.Mesh(
    new RoundedBoxGeometry(1.5, 2.2, 1.5, 3, 0.06),
    createPaintedMaterial({ baseColor: '#cfd6d2', pattern: 'cinderblock', seedKey: 'clocktower' })
  );
  tower.position.set(0, 7.5, -6.6);
  tower.castShadow = true;
  group.add(tower);

  const sensorBox = new THREE.Mesh(
    new RoundedBoxGeometry(0.55, 0.35, 0.45, 2, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x333a45, roughness: 0.4, metalness: 0.5 })
  );
  sensorBox.position.set(0, 6.8, -5.75);
  group.add(sensorBox);

  const sensorLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.14, 16),
    new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2a20, emissiveIntensity: 1.6 })
  );
  sensorLens.rotation.x = Math.PI / 2;
  sensorLens.position.set(0, 6.8, -5.5);
  group.add(sensorLens);

  // Story Prop: "NO RED UMBRELLAS" street sign post (left-center)
  const postMat = new THREE.MeshStandardMaterial({ color: 0x3e444e, roughness: 0.5, metalness: 0.4 });
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.2, 12), postMat);
  signPost.position.set(-1.35, 1.1, -1.8);
  signPost.castShadow = true;
  group.add(signPost);

  const ruleTex = createSignTexture('NO RED\nUMBRELLAS', {
    bg: '#f5f2eb',
    fg: '#b82520',
    border: '#b82520',
    fontSize: 52,
    subtext: 'BLUE ONLY BY LAW'
  });
  const ruleBoard = new THREE.Mesh(
    new RoundedBoxGeometry(0.95, 0.72, 0.08, 2, 0.02),
    new THREE.MeshStandardMaterial({ map: ruleTex, roughness: 0.5 })
  );
  ruleBoard.position.set(-1.35, 2.05, -1.76);
  ruleBoard.castShadow = true;
  addInkOutline(ruleBoard, { scale: 1.04 });
  group.add(ruleBoard);

  // Benches (2), lampposts (3), trash bins (2), cafe tables + chairs + blue umbrellas (3), planters (4), bollards (4)
  for (const bx of [-2.4, 2.4]) {
    const benchSeat = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.1, 0.45, 2, 0.02), woodMat);
    benchSeat.position.set(bx, 0.46, -2.6);
    benchSeat.castShadow = true;
    group.add(benchSeat);
    const benchBack = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.42, 0.08, 2, 0.02), woodMat);
    benchBack.position.set(bx, 0.72, -2.8);
    benchBack.castShadow = true;
    group.add(benchBack);
    for (const lx of [-0.52, 0.52]) {
      const leg = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.46, 0.4, 2, 0.01), postMat);
      leg.position.set(bx + lx, 0.23, -2.6);
      group.add(leg);
    }
  }

  // Move lampposts away from center so TOWN HALL sign is 100% unobstructed
  for (const lx of [-3.4, -1.9, 2.1, 3.8]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, 3.4, 12), postMat);
    pole.position.set(lx, 1.7, -3.9);
    pole.castShadow = true;
    group.add(pole);
    const lantern = new THREE.Mesh(
      new RoundedBoxGeometry(0.26, 0.32, 0.26, 2, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xfff3d1, emissive: 0xffd27d, emissiveIntensity: 1.3 })
    );
    lantern.position.set(lx, 3.45, -3.9);
    group.add(lantern);
  }

  // Soft hand-painted clouds in upper sky backdrop
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xf6f9ff, transparent: true, opacity: 0.85 });
  for (const [cx, cy, cz, sc] of [[-5.5, 9.2, -14, 1.5], [1.2, 10.4, -15, 1.8], [6.2, 8.8, -14, 1.3]]) {
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    for (const [ox, oy, r] of [[-0.9, 0, 0.7], [0, 0.25, 0.95], [0.95, 0, 0.65]]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r * sc, 14, 10), cloudMat);
      puff.scale.set(1.2, 0.65, 0.5);
      puff.position.set(ox * sc, oy * sc, 0);
      cg.add(puff);
    }
    group.add(cg);
  }

  // Cafe tables with blue umbrellas & cups
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x2f5fd0, roughness: 0.65 });
  for (const tx of [2.6, 4.1]) {
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 18), woodMat);
    tableTop.position.set(tx, 0.78, -1.6);
    tableTop.castShadow = true;
    group.add(tableTop);
    const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.78, 12), postMat);
    tableLeg.position.set(tx, 0.39, -1.6);
    group.add(tableLeg);

    // Cup on table
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.035, 0.1, 10),
      new THREE.MeshStandardMaterial({ color: 0xfbfbf9, roughness: 0.4 })
    );
    cup.position.set(tx + 0.14, 0.86, -1.55);
    group.add(cup);

    // Blue cafe umbrella
    const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 8), woodMat);
    uPole.position.set(tx, 1.5, -1.6);
    group.add(uPole);
    const uCanopy = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.32, 8), blueMat);
    uCanopy.position.set(tx, 2.25, -1.6);
    uCanopy.castShadow = true;
    group.add(uCanopy);
  }

  // Autumn trees (left & right)
  const leafMat = createPaintedMaterial({ baseColor: '#d96b27', secondaryColor: '#e69d35', pattern: 'plain', roughness: 0.85, seedKey: 'autumn_leaf' });
  for (const [tx, tz] of [[-4.8, -2.4], [5.1, -2.8], [-5.5, 0.8]]) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.8, 10), woodMat);
    trunk.position.set(tx, 0.9, tz);
    trunk.castShadow = true;
    group.add(trunk);
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95 + rng() * 0.2, 1), leafMat);
    crown.position.set(tx, 2.25, tz);
    crown.castShadow = true;
    group.add(crown);
  }

  // Bollards along sidewalk
  for (let i = -2; i <= 2; i++) {
    if (i === 0) continue;
    const bollard = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.65, 0.18, 2, 0.05), postMat);
    bollard.position.set(i * 1.45, 0.32, -3.5);
    bollard.castShadow = true;
    group.add(bollard);
  }

  // Red pepper drying trays on foreground/roof rack (visible hint)
  const pepperMat = new THREE.MeshStandardMaterial({ color: 0xd9342b, roughness: 0.55 });
  for (let p = 0; p < 12; p++) {
    const pepper = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.12, 4, 8), pepperMat);
    pepper.rotation.z = Math.PI / 2 + (rng() - 0.5) * 0.5;
    pepper.position.set(-4.2 + (p % 4) * 0.18, 5.46, -4.8 + Math.floor(p / 4) * 0.18);
    group.add(pepper);
  }

  return group;
}
