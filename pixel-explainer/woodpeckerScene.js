import * as THREE from 'three';
import { mulberry32, clamp, easeOutBack } from './palette.js';

function createToonGradient(steps = 4) {
  const data = new Uint8Array(steps * 4);
  const vals = [78, 144, 206, 255];
  for (let i = 0; i < steps; i++) {
    const v = vals[i] ?? 255;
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

function toonMat(hex, grad, extra = {}) {
  return new THREE.MeshToonMaterial({ color: new THREE.Color(hex), gradientMap: grad, ...extra });
}

/**
 * Builds the 3D Pixel-Art Woodpecker + Internal Skull Anatomy + Tree Trunk scene.
 */
export function createWoodpeckerScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#09112d');
  const grad = createToonGradient(4);

  // Bright workshop 3-point lighting so reds, yellows, creams, and wood tones pop!
  const keyLight = new THREE.DirectionalLight(0xfffaf0, 3.2);
  keyLight.position.set(-3.5, 5.2, 5.5);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0x90a6d1, 1.15);
  fillLight.position.set(4.5, -1.5, 3.5);
  scene.add(fillLight);

  const ambLight = new THREE.AmbientLight(0x4a4c6b, 1.25);
  scene.add(ambLight);

  // --- WORKSHOP BACKGROUND (concentric warm glow rings + subtle depth stars) ---
  const bgGroup = new THREE.Group();
  bgGroup.position.set(0, 0, -5.0);
  const ringColors = ['#110f29', '#1b1a33', '#3e1e1c', '#6e3429', '#995838'];
  const ringRadii = [5.6, 4.1, 2.9, 2.0, 1.3];
  ringRadii.forEach((r, idx) => {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(r, 32),
      new THREE.MeshBasicMaterial({ color: ringColors[idx] })
    );
    disc.position.set(0.2, 0.0, -0.6 + idx * 0.05);
    bgGroup.add(disc);
  });
  scene.add(bgGroup);

  // --- CHUNKY BARK TREE TRUNK ON RIGHT SIDE (x = +1.75) ---
  const treeGroup = new THREE.Group();
  treeGroup.position.set(1.85, -0.3, 0);

  const barkMat = toonMat('#995838', grad);
  const barkDarkMat = toonMat('#6e3429', grad);
  const innerWoodMat = toonMat('#fda66a', grad);

  // Main trunk cylinder
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 8.8, 12), barkMat);
  treeGroup.add(trunk);

  // Vertical bark ridges
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 8.6, 0.22), barkDarkMat);
    ridge.position.set(Math.cos(a) * 0.96, 0, Math.sin(a) * 0.96);
    ridge.rotation.y = -a;
    treeGroup.add(ridge);
  }

  // Carved pecking notch cavity facing left toward the beak!
  const notch = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.46), innerWoodMat);
  notch.position.set(-0.88, 0.72, 0);
  treeGroup.add(notch);

  // Branch stub near top
  const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.5, 8), barkDarkMat);
  branch.position.set(0.6, 2.6, -0.4);
  branch.rotation.z = -0.75;
  treeGroup.add(branch);

  scene.add(treeGroup);

  // --- HERO WOODPECKER (perched on left of trunk, pivoting to hammer!) ---
  const birdRoot = new THREE.Group();
  birdRoot.position.set(-0.15, -0.45, 0);
  scene.add(birdRoot);

  // Materials
  const featherBlackMat = toonMat('#2b2a3f', grad);
  const featherWhiteMat = toonMat('#fef5dd', grad);
  const crestRedMat = toonMat('#c45244', grad);
  const crestBrightMat = toonMat('#ff6b3d', grad);
  const beakMat = toonMat('#90a6d1', grad);
  const beakTipMat = toonMat('#c0d7dc', grad);
  const clawMat = toonMat('#697194', grad);
  const glassHeadMat = new THREE.MeshBasicMaterial({
    color: 0xc0d7dc,
    transparent: true,
    opacity: 0.16,
    depthWrite: false
  });
  const glassCrestMat = new THREE.MeshBasicMaterial({
    color: 0xc45244,
    transparent: true,
    opacity: 0.18,
    depthWrite: false
  });

  // Feet clamped onto the bark + stiff bracing tail (stay anchored while body/head hammer!)
  const feetGroup = new THREE.Group();
  for (const fz of [-0.26, 0.26]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.62, 6), clawMat);
    leg.position.set(0.68, -0.62, fz);
    leg.rotation.z = -1.05;
    feetGroup.add(leg);
    const claw = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.10, 0.12), clawMat);
    claw.position.set(0.95, -0.76, fz);
    feetGroup.add(claw);
  }
  // Bracing tail feathers angled against the tree
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.35, 0.42), featherBlackMat);
  tail.position.set(0.42, -1.55, 0);
  tail.rotation.z = 0.46;
  feetGroup.add(tail);
  birdRoot.add(feetGroup);

  // Pivot group for hammering motion (body + neck + head swing together as a stiff hammer!)
  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(0.15, -0.55, 0);
  birdRoot.add(hammerPivot);

  // Torso (plump vertical ovoid with black back, white chest, white wing bars)
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(-0.32, 0.55, 0);

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 12), featherWhiteMat);
  torso.scale.set(0.88, 1.25, 0.85);
  bodyGroup.add(torso);

  const backCloak = new THREE.Mesh(new THREE.SphereGeometry(0.74, 14, 12, Math.PI * 0.45, Math.PI * 1.1), featherBlackMat);
  backCloak.scale.set(0.90, 1.26, 0.86);
  backCloak.rotation.y = Math.PI;
  bodyGroup.add(backCloak);

  // Folded wings with crisp white stripes
  for (const wz of [-0.56, 0.56]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.22, 0.18), featherBlackMat);
    wing.position.set(-0.22, -0.05, wz);
    wing.rotation.z = 0.22;
    bodyGroup.add(wing);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.22), featherWhiteMat);
    stripe.position.set(-0.18, -0.05, wz);
    stripe.rotation.z = 0.22;
    bodyGroup.add(stripe);
  }
  hammerPivot.add(bodyGroup);

  // Neck + Head Assembly (positioned so beak tip reaches x = +1.08 in birdRoot space -> hits tree notch!)
  const headGroup = new THREE.Group();
  headGroup.position.set(-0.18, 1.48, 0);
  hammerPivot.add(headGroup);

  // --- OUTER FEATHERED HEAD (turns translucent X-ray glass during chapters!) ---
  const outerHeadMeshes = [];

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.55, 10), featherWhiteMat);
  neck.position.set(-0.08, -0.35, 0);
  neck.rotation.z = -0.18;
  headGroup.add(neck);
  outerHeadMeshes.push({ mesh: neck, solidMat: featherWhiteMat, glassMat: glassHeadMat });

  const headShell = new THREE.Mesh(new THREE.SphereGeometry(0.66, 16, 14), featherWhiteMat);
  headShell.scale.set(1.06, 0.94, 0.92);
  headGroup.add(headShell);
  outerHeadMeshes.push({ mesh: headShell, solidMat: featherWhiteMat, glassMat: glassHeadMat });

  // Black cheek mask stripe
  const cheekBand = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 1.18), featherBlackMat);
  cheekBand.position.set(-0.05, -0.08, 0);
  headGroup.add(cheekBand);
  outerHeadMeshes.push({ mesh: cheekBand, solidMat: featherBlackMat, glassMat: glassHeadMat });

  // Iconic bright red woodpecker crest!
  const crestGroup = new THREE.Group();
  const crestMain = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.72, 8), crestBrightMat);
  crestMain.position.set(-0.28, 0.62, 0);
  crestMain.rotation.z = 0.68;
  crestGroup.add(crestMain);
  outerHeadMeshes.push({ mesh: crestMain, solidMat: crestBrightMat, glassMat: glassCrestMat });

  const crestBack = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.56, 8), crestRedMat);
  crestBack.position.set(-0.55, 0.42, 0);
  crestBack.rotation.z = 1.05;
  crestGroup.add(crestBack);
  outerHeadMeshes.push({ mesh: crestBack, solidMat: crestRedMat, glassMat: glassCrestMat });
  headGroup.add(crestGroup);

  // Glossy dark eyes + 1px white glint + translucent INNER EYELID (nictitating membrane!)
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0c0b22 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const eyelidMat = toonMat('#8ff0c9', grad); // bright mint-cyan inner eyelid so blinks are unmistakable!

  const eyelids = [];
  for (const ez of [-0.54, 0.54]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), eyeMat);
    eye.position.set(0.24, 0.14, ez);
    headGroup.add(eye);

    const glint = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04), glintMat);
    glint.position.set(0.29, 0.18, ez + (ez > 0 ? 0.10 : -0.10));
    headGroup.add(glint);

    // Inner eyelid shutter (scales vertically over eye right before impact!)
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), eyelidMat);
    lid.position.set(0.24, 0.14, ez);
    lid.scale.set(1.05, 0.01, 1.05);
    lid.visible = false;
    headGroup.add(lid);
    eyelids.push(lid);
  }

  // Sharp Chisel Beak (upper + slightly offset lower mandible directing force down!)
  const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.19, 1.15, 6), beakMat);
  upperBeak.rotation.z = -Math.PI / 2;
  upperBeak.position.set(1.05, 0.03, 0);
  headGroup.add(upperBeak);

  const lowerBeak = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.98, 6), beakTipMat);
  lowerBeak.rotation.z = -Math.PI / 2;
  lowerBeak.position.set(0.98, -0.09, 0);
  headGroup.add(lowerBeak);

  // --- INTERNAL ANATOMY (100% opaque inside the X-ray glass head!) ---
  const anatomyGroup = new THREE.Group();
  anatomyGroup.visible = false;
  headGroup.add(anatomyGroup);

  // 1. Tight-fitting inner skull rim (cream bone)
  const skullRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.075, 8, 18),
    toonMat('#fef5dd', grad)
  );
  skullRim.position.set(-0.08, 0.04, 0);
  anatomyGroup.add(skullRim);

  // 2. Tiny 2-Gram Brain (plump pink-peach lobes packed tightly inside skull with ZERO gap!)
  const brainGroup = new THREE.Group();
  brainGroup.position.set(-0.10, 0.05, 0);
  const brainMat = toonMat('#fda66a', grad);
  const brainHighlightMat = toonMat('#c45244', grad);
  for (const bz of [-0.11, 0.11]) {
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), brainMat);
    lobe.scale.set(1.22, 0.95, 0.85);
    lobe.position.set(0, 0, bz);
    brainGroup.add(lobe);
  }
  // Brain grooves / cerebellum nub
  const cerebellum = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), brainHighlightMat);
  cerebellum.position.set(-0.24, -0.14, 0);
  brainGroup.add(cerebellum);
  anatomyGroup.add(brainGroup);

  // 3. Hyoid Tongue-Bone Sling (bright yellow tubular loop wrapping ALL THE WAY around the skull!)
  const hyoidCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.65, -0.05, 0.04),  // inside lower beak
    new THREE.Vector3(0.10, -0.42, 0.16),  // under throat
    new THREE.Vector3(-0.52, -0.34, 0.14), // around nape
    new THREE.Vector3(-0.62, 0.18, 0.08),  // behind skull
    new THREE.Vector3(-0.22, 0.56, 0.02),  // over top of braincase!
    new THREE.Vector3(0.36, 0.34, 0.0),    // anchors into right nostril!
    new THREE.Vector3(0.55, 0.14, 0.0)
  ]);
  const hyoidMat = toonMat('#fcc121', grad);
  const hyoidTube = new THREE.Mesh(new THREE.TubeGeometry(hyoidCurve, 28, 0.075, 8, false), hyoidMat);
  anatomyGroup.add(hyoidTube);

  // 4. Porous Spongy Forehead Bone (behind upper beak, golden-copper block with pores)
  const spongyGroup = new THREE.Group();
  spongyGroup.position.set(0.38, 0.08, 0);
  const spongyMat = toonMat('#db9c68', grad);
  const spongyCore = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.48), spongyMat);
  spongyGroup.add(spongyCore);
  // Dark pore dots on spongy bone face
  const poreMat = new THREE.MeshBasicMaterial({ color: 0x3e1e1c });
  for (let py = -1; py <= 1; py++) {
    for (let px = -1; px <= 1; px++) {
      if ((px + py) % 2 === 0) {
        const pore = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.52), poreMat);
        pore.position.set(px * 0.07, py * 0.11, 0);
        spongyGroup.add(pore);
      }
    }
  }
  anatomyGroup.add(spongyGroup);

  // --- HIGH-SPEED MOTION SMEARS & YELLOW SPEED ARC ---
  const speedArc = new THREE.Mesh(
    new THREE.TorusGeometry(1.55, 0.055, 6, 22, Math.PI * 0.38),
    new THREE.MeshBasicMaterial({ color: 0xfcc121, transparent: true, opacity: 0.92 })
  );
  speedArc.position.set(0.0, 0.65, 0);
  speedArc.rotation.z = -0.35;
  speedArc.userData.skipOutline = true;
  birdRoot.add(speedArc);

  // --- FLYING PIXEL WOOD CHIPS & IMPACT SPARKS ---
  const rng = mulberry32(9988);
  const chipCount = 26;
  const chipGeo = new THREE.BoxGeometry(0.07, 0.05, 0.05);
  const chipMat = new THREE.MeshBasicMaterial({ color: 0xfda66a });
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfcdb61 });
  const chips = [];
  for (let i = 0; i < chipCount; i++) {
    const m = new THREE.Mesh(chipGeo, i % 3 === 0 ? sparkMat : chipMat);
    m.userData.skipOutline = true;
    scene.add(m);
    chips.push({
      m,
      vx: -0.9 - rng() * 1.6,
      vy: 0.4 + (rng() - 0.35) * 2.2,
      vz: (rng() - 0.5) * 1.4,
      offset: rng() * 0.35
    });
  }

  // --- 3D ANCHOR NODES FOR PIXEL HUD LEADER LINES ---
  const anchorBrain = new THREE.Object3D();
  anchorBrain.position.set(-0.08, 0.06, 0.22);
  brainGroup.add(anchorBrain);

  const anchorHyoid = new THREE.Object3D();
  anchorHyoid.position.set(-0.55, 0.35, 0.10);
  anatomyGroup.add(anchorHyoid);

  const anchorSpongy = new THREE.Object3D();
  anchorSpongy.position.set(0.04, 0.12, 0.25);
  spongyGroup.add(anchorSpongy);

  const anchorEyelid = new THREE.Object3D();
  anchorEyelid.position.set(0.24, 0.14, 0.58);
  headGroup.add(anchorEyelid);

  return {
    scene,
    anchors: {
      brain: anchorBrain,
      hyoid: anchorHyoid,
      spongy: anchorSpongy,
      eyelid: anchorEyelid
    },
    /**
     * Deterministically animates hammering stroke, eyelid blink, X-ray glass, hyoid explode, and chips.
     */
    update({ machineTime, speedFactor, xray = false, hyoidExplode = 0, forceBlink = false, time = 0 }) {
      // Peck phase [0..1): 0.0 = peak impact against tree trunk!
      // At speedFactor=1, visual strike cycle = 8 strikes/sec (blazing blur); slows smoothly down to 0.12/s at 128x slow!
      const peckPhase = ((machineTime * 8.0) % 1 + 1) % 1;

      // Asymmetric hammer profile: fast snap into wood (phase 0.85..1.0), crisp contact at 0.0, springy recoil back
      let swing = 0;
      if (peckPhase < 0.18) {
        // Recoiling off bark
        const u = peckPhase / 0.18;
        swing = u * u * 0.48;
      } else if (peckPhase < 0.72) {
        // Cocked back, preparing next strike
        const u = (peckPhase - 0.18) / 0.54;
        swing = 0.48 + Math.sin(u * Math.PI) * 0.14;
      } else {
        // High-speed whip forward into the tree!
        const u = (peckPhase - 0.72) / 0.28;
        swing = 0.48 * (1 - u * u * u);
      }

      // Apply hammer rotation (0 = beak buried in notch, +0.55 rad = cocked back left)
      hammerPivot.rotation.z = swing;
      // Subtle tree recoil shudder right at impact
      const impactIntensity = peckPhase < 0.08 ? (1 - peckPhase / 0.08) : 0;
      treeGroup.position.x = 1.85 + impactIntensity * 0.05;

      // Nictitating inner eyelid snaps shut right before impact (only hide during Ch1 brain close-up if not forced)
      const blinkActive = forceBlink || (!xray && (peckPhase > 0.78 || peckPhase < 0.16));
      for (const lid of eyelids) {
        lid.visible = blinkActive;
        if (blinkActive) {
          lid.scale.set(1.06, 1.05, 1.06);
        }
      }

      // X-ray glass toggle on outer feathers + show internal skull anatomy
      anatomyGroup.visible = xray;
      for (const item of outerHeadMeshes) {
        item.mesh.material = xray ? item.glassMat : item.solidMat;
        item.mesh.userData.skipOutline = xray;
      }

      // Hyoid sling pop-out highlight during Chapter 2
      const hPop = easeOutBack(clamp(hyoidExplode, 0, 1), 1.5);
      hyoidTube.position.z = hPop * 0.38;
      hyoidTube.scale.setScalar(1 + hPop * 0.14);

      // High-speed yellow speed arc (visible at REAL SPEED & 2x SLOWER, disappears in slow-mo!)
      const blurStrength = clamp((speedFactor - 0.18) / 0.82, 0, 1);
      speedArc.visible = blurStrength > 0.1;
      if (speedArc.visible) {
        speedArc.rotation.z = -0.35 + Math.sin(time * 48) * 0.12;
      }

      // Flying wood chips burst outward from beak-tree impact point (0.95, 0.42, 0) on every strike!
      for (const c of chips) {
        const life = ((peckPhase + c.offset) % 1);
        const active = life < 0.65;
        c.m.visible = active;
        if (active) {
          const dt = life * 0.9;
          c.m.position.set(
            0.95 + c.vx * dt,
            0.42 + c.vy * dt - 2.4 * dt * dt,
            c.vz * dt
          );
          c.m.rotation.set(dt * 8, dt * 6, 0);
        }
      }

      return { peckPhase, impactIntensity };
    }
  };
}
