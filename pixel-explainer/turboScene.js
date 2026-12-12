import * as THREE from 'three';
import { mulberry32, clamp, easeOutBack } from './palette.js';

function createToonGradient(steps = 4) {
  const data = new Uint8Array(steps * 4);
  const vals = [72, 138, 202, 255];
  for (let i = 0; i < steps; i++) {
    const v = vals[i] ?? Math.round(((i + 1) / steps) * 255);
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, steps, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function toonMat(colorHex, gradientMap, extra = {}) {
  return new THREE.MeshToonMaterial({
    color: new THREE.Color(colorHex),
    gradientMap,
    ...extra
  });
}

function buildImpellerWheel(bladeCount, radius, depth, matHub, matBlade) {
  const wheel = new THREE.Group();

  // Central nose cone / hub
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.28, radius * 0.42, depth * 1.15, 10), matHub);
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);

  // Backplate disc
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.96, radius * 0.96, depth * 0.22, 16), matHub);
  plate.rotation.z = Math.PI / 2;
  plate.position.x = -depth * 0.35;
  wheel.add(plate);

  // Sculpted angled blades
  const bladeGeo = new THREE.BoxGeometry(depth * 0.85, radius * 0.72, 0.055);
  for (let i = 0; i < bladeCount; i++) {
    const ang = (i / bladeCount) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.rotation.x = ang;
    const blade = new THREE.Mesh(bladeGeo, matBlade);
    blade.position.set(depth * 0.08, radius * 0.56, 0);
    blade.rotation.y = 0.45;
    blade.rotation.z = 0.18;
    holder.add(blade);
    wheel.add(holder);
  }

  return wheel;
}

function buildVoluteHousing(radius, tubeR, matSolid, matGlass, matBolt, sideSign = -1) {
  const group = new THREE.Group();

  // Main toroidal scroll (cut open slightly in front so wheel is clearly seen in 3/4 view)
  const torusGeo = new THREE.TorusGeometry(radius, tubeR, 10, 20, Math.PI * 1.65);
  const solidMesh = new THREE.Mesh(torusGeo, matSolid);
  solidMesh.rotation.y = Math.PI / 2;
  solidMesh.rotation.x = 0.3;
  group.add(solidMesh);

  // Outlet pipe stub
  const pipeGeo = new THREE.CylinderGeometry(tubeR * 0.85, tubeR * 0.95, 0.75, 10);
  const pipeMesh = new THREE.Mesh(pipeGeo, matSolid);
  pipeMesh.position.set(0, radius + tubeR * 0.3, 0.35);
  pipeMesh.rotation.x = 0.4;
  group.add(pipeMesh);

  // Flange ring with bolts
  const flangeGeo = new THREE.CylinderGeometry(radius + tubeR * 0.5, radius + tubeR * 0.5, 0.14, 16);
  const flangeMesh = new THREE.Mesh(flangeGeo, matSolid);
  flangeMesh.rotation.z = Math.PI / 2;
  flangeMesh.position.x = -sideSign * tubeR * 0.72;
  group.add(flangeMesh);

  const bolts = new THREE.Group();
  const boltGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.22, 6);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const b = new THREE.Mesh(boltGeo, matBolt);
    b.rotation.z = Math.PI / 2;
    b.position.set(-sideSign * tubeR * 0.75, Math.cos(a) * (radius + tubeR * 0.25), Math.sin(a) * (radius + tubeR * 0.25));
    bolts.add(b);
  }
  group.add(bolts);

  // X-ray glass shell: clean subtle translucent dome (depthWrite=false so no dark wireframe clutter!)
  const wireGeo = new THREE.EdgesGeometry(torusGeo, 65);
  const wireMesh = new THREE.LineSegments(
    wireGeo,
    new THREE.LineBasicMaterial({ color: 0xfef5dd, transparent: true, opacity: 0.75, depthWrite: false })
  );
  wireMesh.rotation.copy(solidMesh.rotation);
  wireMesh.visible = false;
  wireMesh.userData.skipOutline = true;
  group.add(wireMesh);

  return {
    group,
    setXRay(enabled) {
      solidMesh.material = enabled ? matGlass : matSolid;
      pipeMesh.material = enabled ? matGlass : matSolid;
      flangeMesh.material = enabled ? matGlass : matSolid;
      solidMesh.userData.skipOutline = enabled;
      pipeMesh.userData.skipOutline = enabled;
      flangeMesh.userData.skipOutline = enabled;
      bolts.visible = !enabled;
      wireMesh.visible = enabled;
    }
  };
}

/**
 * Builds the entire Workshop 3D Turbocharger scene.
 */
export function createTurboScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#09112d');

  const grad = createToonGradient(4);

  // Key light top-left-front + bright fill so yellows, oranges, and blues pop in palette quantisation
  const keyLight = new THREE.DirectionalLight(0xfffaf0, 3.2);
  keyLight.position.set(-3.5, 5.0, 5.5);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0x90a6d1, 1.15);
  fillLight.position.set(4.5, -1.5, 3.5);
  scene.add(fillLight);

  const ambLight = new THREE.AmbientLight(0x4a4c6b, 1.25);
  scene.add(ambLight);

  // --- WORKSHOP BACKGROUND (concentric warm glow rings + studded metal workbench panel on right) ---
  const bgGroup = new THREE.Group();
  bgGroup.position.set(0, 0, -4.5);

  const ringColors = ['#110f29', '#1b1a33', '#3e1e1c', '#6e3429', '#995838'];
  const ringRadii = [5.2, 3.8, 2.7, 1.9, 1.25];
  ringRadii.forEach((r, idx) => {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(r, 32),
      new THREE.MeshBasicMaterial({ color: ringColors[idx] })
    );
    disc.position.set(0.3, -0.1, -0.6 + idx * 0.05);
    bgGroup.add(disc);
  });

  // Studded gold-trimmed workshop wall panel on far right (adds rich depth like refs/01)
  const panelFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 7.5, 0.4),
    toonMat('#fcc121', grad)
  );
  panelFrame.position.set(3.2, -0.2, -0.1);
  bgGroup.add(panelFrame);

  const panelInner = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 6.8, 0.45),
    toonMat('#110f29', grad)
  );
  panelInner.position.set(3.35, -0.2, -0.05);
  bgGroup.add(panelInner);

  const boltMat = toonMat('#c0d7dc', grad);
  for (let i = -5; i <= 5; i++) {
    const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.15, 6), boltMat);
    rivet.rotation.x = Math.PI / 2;
    rivet.position.set(2.65, i * 0.62, 0.15);
    bgGroup.add(rivet);
  }
  scene.add(bgGroup);

  // --- HERO MACHINE: TURBOCHARGER ---
  const hero = new THREE.Group();
  hero.position.set(0, -0.18, 0);
  scene.add(hero);

  // Materials (vibrant toy-like workshop colours)
  const turbineHousingMat = toonMat('#fcc121', grad); // bright workshop yellow-gold exhaust shell
  const turbineGlassMat = new THREE.MeshBasicMaterial({
    color: 0xfcc121,
    transparent: true,
    opacity: 0.16,
    depthWrite: false
  });
  const compressorHousingMat = toonMat('#5688b3', grad); // crisp steel-blue intake shell
  const compressorGlassMat = new THREE.MeshBasicMaterial({
    color: 0x90a6d1,
    transparent: true,
    opacity: 0.18,
    depthWrite: false
  });

  const hotBladeMat = toonMat('#ff6b3d', grad);
  const hotHubMat = toonMat('#c45244', grad);
  const coldBladeMat = toonMat('#c0d7dc', grad);
  const coldHubMat = toonMat('#90a6d1', grad);
  const shaftMat = toonMat('#ffffff', grad);
  const centerMat = toonMat('#4a4c6b', grad);
  const yellowAccentMat = toonMat('#fcc121', grad);

  // 1. Center bearing housing + oil feed pipe
  const centerGroup = new THREE.Group();
  const centerCore = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.95, 14), centerMat);
  centerCore.rotation.z = Math.PI / 2;
  centerGroup.add(centerCore);

  // Yellow cooling collar rings on center housing
  for (const cx of [-0.28, 0, 0.28]) {
    const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.09, 14), yellowAccentMat);
    fin.rotation.z = Math.PI / 2;
    fin.position.x = cx;
    centerGroup.add(fin);
  }

  // Top oil feed fitting
  const oilPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.65, 8), yellowAccentMat);
  oilPipe.position.set(0, 0.55, 0);
  centerGroup.add(oilPipe);
  hero.add(centerGroup);

  // 2. Central gleaming drive shaft (connects turbine & compressor)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 2.35, 12), shaftMat);
  shaft.rotation.z = Math.PI / 2;
  hero.add(shaft);

  // 3. Hot Turbine Assembly (LEFT side, x = -0.95)
  const turbineAssembly = new THREE.Group();
  turbineAssembly.position.set(-0.95, 0, 0);
  const turbineWheel = buildImpellerWheel(12, 0.76, 0.42, hotHubMat, hotBladeMat);
  turbineAssembly.add(turbineWheel);

  // Motion smear ghost wheel (visible only at high speed!)
  const turbineSmear = buildImpellerWheel(12, 0.78, 0.40,
    new THREE.MeshBasicMaterial({ color: 0xfda66a, transparent: true, opacity: 0.4 }),
    new THREE.MeshBasicMaterial({ color: 0xff6b3d, transparent: true, opacity: 0.45 })
  );
  turbineAssembly.add(turbineSmear);

  const turbineHousing = buildVoluteHousing(0.84, 0.32, turbineHousingMat, turbineGlassMat, boltMat, -1);
  turbineAssembly.add(turbineHousing.group);
  hero.add(turbineAssembly);

  // 4. Cold Compressor Assembly (RIGHT side, x = +0.95)
  const compressorAssembly = new THREE.Group();
  compressorAssembly.position.set(0.95, 0, 0);
  const compressorWheel = buildImpellerWheel(12, 0.80, 0.44, coldHubMat, coldBladeMat);
  compressorWheel.rotation.y = Math.PI;
  compressorAssembly.add(compressorWheel);

  const compressorSmear = buildImpellerWheel(12, 0.82, 0.42,
    new THREE.MeshBasicMaterial({ color: 0xc0d7dc, transparent: true, opacity: 0.4 }),
    new THREE.MeshBasicMaterial({ color: 0x8ff0c9, transparent: true, opacity: 0.45 })
  );
  compressorSmear.rotation.y = Math.PI;
  compressorAssembly.add(compressorSmear);

  const compressorHousing = buildVoluteHousing(0.88, 0.34, compressorHousingMat, compressorGlassMat, boltMat, 1);
  compressorAssembly.add(compressorHousing.group);
  hero.add(compressorAssembly);

  // 5. High-Speed Yellow Speed Ring Arc (visible at REAL SPEED & 4x SLOWER, Section 3.4)
  const speedRingGeo = new THREE.TorusGeometry(1.18, 0.045, 6, 28, Math.PI * 1.45);
  const speedRingMat = new THREE.MeshBasicMaterial({ color: 0xfcc121, transparent: true, opacity: 0.9 });
  const speedRingLeft = new THREE.Mesh(speedRingGeo, speedRingMat);
  speedRingLeft.rotation.y = Math.PI / 2;
  speedRingLeft.position.set(-0.98, 0, 0);
  hero.add(speedRingLeft);

  const speedRingRight = new THREE.Mesh(speedRingGeo, speedRingMat);
  speedRingRight.rotation.y = Math.PI / 2;
  speedRingRight.position.set(0.98, 0, 0);
  hero.add(speedRingRight);

  // 6. Single-pixel Exhaust Sparks (orange) & Intake Air Particles (ice-cyan)
  const rng = mulberry32(4242);
  const exhaustCount = 34;
  const intakeCount = 34;
  const pGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
  const hotPMat = new THREE.MeshBasicMaterial({ color: 0xff6b3d });
  const sparkPMat = new THREE.MeshBasicMaterial({ color: 0xfcdb61 });
  const coldPMat = new THREE.MeshBasicMaterial({ color: 0x8ff0c9 });

  const exhaustParticles = [];
  for (let i = 0; i < exhaustCount; i++) {
    const m = new THREE.Mesh(pGeo, i % 3 === 0 ? sparkPMat : hotPMat);
    hero.add(m);
    exhaustParticles.push({ m, phase: rng(), r: 0.35 + rng() * 0.55, speed: 0.8 + rng() * 0.8 });
  }

  const intakeParticles = [];
  for (let i = 0; i < intakeCount; i++) {
    const m = new THREE.Mesh(pGeo, coldPMat);
    hero.add(m);
    intakeParticles.push({ m, phase: rng(), r: 0.35 + rng() * 0.55, speed: 0.8 + rng() * 0.8 });
  }

  // 3D world anchor nodes for pixel HUD leader lines (local to each assembly!)
  const anchorTurbine = new THREE.Object3D();
  anchorTurbine.position.set(0.0, 0.32, 0.22);
  turbineAssembly.add(anchorTurbine);

  const anchorShaft = new THREE.Object3D();
  anchorShaft.position.set(0.0, 0.12, 0.12);
  hero.add(anchorShaft);

  const anchorCompressor = new THREE.Object3D();
  anchorCompressor.position.set(0.0, 0.32, 0.22);
  compressorAssembly.add(anchorCompressor);

  return {
    scene,
    hero,
    anchors: {
      turbine: anchorTurbine,
      shaft: anchorShaft,
      compressor: anchorCompressor
    },
    /**
     * Deterministically updates kinematic rotation, x-ray shell, exploded view, blur smears, and particles.
     */
    update({ machineTime, speedFactor, xray = false, explodeAmount = 0, time = 0 }) {
      // Kinematically linked rotation (turbine + shaft + compressor turn as one solid rotor!)
      const angle = machineTime * Math.PI * 2 * 10.0; // 10 visual rev/s at speedFactor=1, scales proportionally with slow-mo!
      turbineWheel.rotation.x = angle;
      compressorWheel.rotation.x = angle;
      shaft.rotation.x = angle;

      // X-ray glass casing toggle
      turbineHousing.setXRay(xray);
      compressorHousing.setXRay(xray);

      // Exploded view axial slide along shaft axis
      const ex = easeOutBack(clamp(explodeAmount, 0, 1), 1.4);
      turbineAssembly.position.x = -0.95 - ex * 0.55;
      compressorAssembly.position.x = 0.95 + ex * 0.55;
      shaft.scale.set(1, 1 + ex * 0.45, 1);

      // Motion smears & yellow speed ring scale directly with speedFactor (ZERO blur in deep slow-mo!)
      const blurStrength = clamp((speedFactor - 0.06) / 0.94, 0, 1);
      turbineSmear.visible = blurStrength > 0.05;
      compressorSmear.visible = blurStrength > 0.05;
      if (turbineSmear.visible) {
        turbineSmear.rotation.x = angle - 0.28;
        compressorSmear.rotation.x = angle - 0.28;
      }

      speedRingLeft.visible = blurStrength > 0.2;
      speedRingRight.visible = blurStrength > 0.2;
      if (speedRingLeft.visible) {
        speedRingLeft.rotation.x = angle * 0.7;
        speedRingRight.rotation.x = -angle * 0.7;
      }

      // Spiral exhaust & intake pixel particles (linked to machineTime so they slow down in slow-mo!)
      for (const p of exhaustParticles) {
        const u = (machineTime * 2.4 * p.speed + p.phase) % 1;
        const a = u * Math.PI * 3.5 + p.phase * 6.28;
        const x = turbineAssembly.position.x - 0.9 + u * 1.1;
        const rad = p.r * (1.2 - u * 0.5);
        p.m.position.set(x, Math.cos(a) * rad, Math.sin(a) * rad);
      }

      for (const p of intakeParticles) {
        const u = (machineTime * 2.4 * p.speed + p.phase) % 1;
        const a = u * Math.PI * 3.5 + p.phase * 6.28;
        const x = compressorAssembly.position.x + 0.9 - u * 1.1;
        const rad = p.r * (0.6 + u * 0.7);
        p.m.position.set(x, Math.cos(a) * rad, Math.sin(a) * rad);
      }

      // Subtle idle bob on hero group
      hero.position.y = -0.18 + Math.sin(time * Math.PI * 2 * 0.5) * 0.03;
    }
  };
}
