import * as THREE from 'three';

export const LIGHTING_PRESETS = {
  'day-interior-window': {
    bg: 0xcfe0ff,
    fog: { color: 0xdbe6f6, near: 8, far: 28 },
    key: { color: 0xfff1dc, intensity: 3.0, pos: [3.5, 6.5, 3.0], shadow: true },
    hemi: { sky: 0xcfe0ff, ground: 0x5a3a40, intensity: 0.75 },
    ambientTint: 0xfff7ed,
    rimColor: null,
    rimStrength: 0,
    bloom: 0.38,
    grade: { saturation: 1.06, vignette: 0.25, warmGain: [1.03, 1.01, 0.97], coolLift: [0.0, 0.01, 0.03] }
  },
  'night-cell-moon': {
    bg: 0x0b0e24,
    fog: { color: 0x101436, near: 6, far: 24 },
    key: { color: 0x6f86ff, intensity: 1.3, pos: [3.2, 5.5, 2.5], shadow: true },
    hemi: { sky: 0x263270, ground: 0x1b1f4a, intensity: 0.55 },
    practical: { type: 'point', color: 0xffb347, intensity: 25, distance: 4.5, pos: [0, 0.35, 0.2] },
    ambientTint: 0x8ea0e6,
    rimColor: 0xffb347,
    rimStrength: 0.78,
    bloom: 0.62,
    grade: { saturation: 1.15, vignette: 0.38, warmGain: [1.05, 0.98, 0.94], coolLift: [0.02, 0.02, 0.07] }
  },
  'vault-gold': {
    bg: 0x261d12,
    fog: { color: 0x2e2214, near: 8, far: 26 },
    key: { color: 0xffe2a8, intensity: 3.2, pos: [0.5, 6.0, 3.5], shadow: true },
    hemi: { sky: 0xffdca0, ground: 0x4a3820, intensity: 0.8 },
    ambientTint: 0xffeccf,
    rimColor: 0xffd84a,
    rimStrength: 0.45,
    bloom: 0.55,
    grade: { saturation: 1.2, vignette: 0.30, warmGain: [1.06, 1.02, 0.92], coolLift: [0.02, 0.01, 0.0] }
  },
  'canteen-spotlight': {
    bg: 0x161922,
    fog: { color: 0x181c26, near: 5, far: 20 },
    key: { color: 0xfff0d4, intensity: 2.8, pos: [0, 5.5, 1.5], shadow: true },
    hemi: { sky: 0x3b4254, ground: 0x1f232c, intensity: 0.35 },
    ambientTint: 0xd0d6e6,
    rimColor: 0xfff0d4,
    rimStrength: 0.35,
    bloom: 0.45,
    grade: { saturation: 1.05, vignette: 0.42, warmGain: [1.02, 1.0, 0.96], coolLift: [0.01, 0.01, 0.03] }
  },
  'fluorescent-institutional': {
    bg: 0xdbe4ef,
    fog: { color: 0xdbe4ef, near: 10, far: 30 },
    key: { color: 0xeef4ff, intensity: 2.6, pos: [1.5, 6.0, 3.5], shadow: true },
    hemi: { sky: 0xf4f8ff, ground: 0x6b7788, intensity: 0.95 },
    ambientTint: 0xf5f9ff,
    rimColor: null,
    rimStrength: 0,
    bloom: 0.42,
    grade: { saturation: 0.96, vignette: 0.24, warmGain: [0.98, 1.0, 1.03], coolLift: [0.0, 0.01, 0.02] }
  },
  'space-sun': {
    bg: 0x03040a,
    fog: null,
    key: { color: 0xffffff, intensity: 4.0, pos: [6.0, 4.0, 3.0], shadow: true },
    hemi: { sky: 0x101428, ground: 0x05060c, intensity: 0.18 },
    ambientTint: 0xdfe8ff,
    rimColor: 0x8fd3ff,
    rimStrength: 0.5,
    bloom: 0.82,
    grade: { saturation: 1.14, vignette: 0.32, warmGain: [1.02, 1.02, 1.04], coolLift: [0.0, 0.0, 0.02] }
  },
  'control-room-blue': {
    bg: 0x0b1330,
    fog: { color: 0x0d1638, near: 6, far: 22 },
    key: { color: 0x4da6ff, intensity: 1.8, pos: [0, 4.5, 3.5], shadow: true },
    hemi: { sky: 0x264499, ground: 0x101836, intensity: 0.55 },
    practical: { type: 'point', color: 0x29d4ff, intensity: 18, distance: 6, pos: [0, 2.0, -1.2] },
    ambientTint: 0xaac4ff,
    rimColor: 0x29d4ff,
    rimStrength: 0.55,
    bloom: 0.68,
    grade: { saturation: 1.18, vignette: 0.35, warmGain: [0.96, 1.02, 1.08], coolLift: [0.01, 0.02, 0.06] }
  },
  'night-sleep-blue': {
    bg: 0x080c1c,
    fog: { color: 0x0a1024, near: 5, far: 20 },
    key: { color: 0x5c74cc, intensity: 0.95, pos: [2.5, 4.5, 2.5], shadow: true },
    hemi: { sky: 0x1c2856, ground: 0x0c1020, intensity: 0.4 },
    practical: { type: 'point', color: 0xffc168, intensity: 8, distance: 3.5, pos: [-1.2, 1.4, -0.8] },
    ambientTint: 0x8a9bd6,
    rimColor: 0xffc168,
    rimStrength: 0.35,
    bloom: 0.45,
    grade: { saturation: 0.82, vignette: 0.38, warmGain: [0.95, 0.97, 1.06], coolLift: [0.01, 0.02, 0.05] }
  },
  'exterior-sunny': {
    bg: 0x87c6ff,
    fog: { color: 0xcce6ff, near: 16, far: 55 },
    key: { color: 0xffe9c4, intensity: 3.5, pos: [7.0, 10.0, 5.0], shadow: true },
    hemi: { sky: 0x9fd5ff, ground: 0x6b5c4a, intensity: 0.85 },
    ambientTint: 0xfff8ed,
    rimColor: null,
    rimStrength: 0,
    bloom: 0.40,
    grade: { saturation: 1.12, vignette: 0.22, warmGain: [1.04, 1.01, 0.96], coolLift: [0.0, 0.01, 0.03] }
  }
};

export function applyLightingPreset(scene, presetName = 'day-interior-window', localTime = 0, lightingEvents = []) {
  const cfg = LIGHTING_PRESETS[presetName] || LIGHTING_PRESETS['day-interior-window'];
  const group = new THREE.Group();
  group.name = 'lighting_rig';

  scene.background = new THREE.Color(cfg.bg);
  scene.fog = cfg.fog ? new THREE.Fog(cfg.fog.color, cfg.fog.near, cfg.fog.far) : null;

  const hemi = new THREE.HemisphereLight(cfg.hemi.sky, cfg.hemi.ground, cfg.hemi.intensity);
  group.add(hemi);

  const key = new THREE.DirectionalLight(cfg.key.color, cfg.key.intensity);
  key.position.set(...cfg.key.pos);
  if (cfg.key.shadow) {
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 30;
    const d = 6;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
  }
  group.add(key);
  group.add(key.target);

  let practicalLight = null;
  if (cfg.practical) {
    practicalLight = new THREE.PointLight(
      cfg.practical.color,
      cfg.practical.intensity,
      cfg.practical.distance,
      2
    );
    practicalLight.position.set(...cfg.practical.pos);
    group.add(practicalLight);
  }

  let ambientTint = new THREE.Color(cfg.ambientTint);
  let rimColor = cfg.rimColor;
  let rimStrength = cfg.rimStrength;
  let bloom = cfg.bloom;

  // Dynamic within-shot lighting events (e.g., red alarm, hole glow, door burst)
  for (const ev of lightingEvents) {
    if (localTime >= (ev.at || 0)) {
      if (ev.type === 'alarm') {
        const pulse = 0.5 + 0.5 * Math.sin((localTime - ev.at) * Math.PI * 4);
        key.color.setHex(0xff3030);
        key.intensity = 1.6 + pulse * 1.4;
        ambientTint = new THREE.Color(0xff9a9a);
        rimColor = 0xff3030;
        rimStrength = 0.75;
        bloom = 0.78;
      } else if (ev.type === 'holeGlow') {
        if (!practicalLight) {
          practicalLight = new THREE.PointLight(0xffb347, 25, 5, 2);
          practicalLight.position.set(0, 0.35, 0.2);
          group.add(practicalLight);
        }
        practicalLight.intensity = 28;
        rimColor = 0xffb347;
        rimStrength = 0.85;
      } else if (ev.type === 'doorFlood') {
        key.intensity = 4.2;
        key.color.setHex(0xfff5e0);
        ambientTint = new THREE.Color(0xfff5e0);
      }
    }
  }

  scene.add(group);
  return {
    group,
    keyLightPos: key.position.clone(),
    ambientTint,
    rimColor,
    rimStrength,
    bloom,
    grade: cfg.grade
  };
}
