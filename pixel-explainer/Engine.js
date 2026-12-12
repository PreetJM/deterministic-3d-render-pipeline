import * as THREE from 'three';
import { createTurboScene } from './turboScene.js';
import { createPixelPipeline } from './pixelPost.js';
import { drawWorkshopHUD, projectToPixelGrid } from './hud.js';
import { clamp, lerp, easeInOutCubic } from './palette.js';

export const FPS = 60;
export const BPM = 120;
export const TOTAL_BEATS = 20; // 5 bars @ 4/4 = 10.000 seconds exact
export const TOTAL_FRAMES = Math.round((TOTAL_BEATS * 60 / BPM) * FPS); // 600 frames
export const REAL_RPM = 153600; // 2,560 turns per second!

const INT_W = 270;
const INT_H = 480;
const OUT_W = 1080;
const OUT_H = 1920;

// Exact mathematical speed ladder indexed by beat [0..20)
function getSpeedStepForBeat(beat) {
  if (beat < 4)  return { slow: 1,   label: 'REAL SPEED', meter: 12 };
  if (beat < 5)  return { slow: 4,   label: '4x SLOWER',  meter: 10 };
  if (beat < 6)  return { slow: 16,  label: '16x SLOWER', meter: 8 };
  if (beat < 7)  return { slow: 64,  label: '64x SLOWER', meter: 5 };
  if (beat < 8)  return { slow: 256, label: '256x SLOW',  meter: 2 };
  if (beat < 12) return { slow: 128, label: '128x SLOW',  meter: 4 }; // Ch 1 (x2 FASTER @ beat 8)
  if (beat < 15) return { slow: 64,  label: '64x SLOW',   meter: 6 }; // Ch 2 (x2 FASTER @ beat 12)
  if (beat < 16) return { slow: 32,  label: '32x SLOWER', meter: 8 }; // Ramp (x2 FASTER @ beat 15)
  if (beat < 17) return { slow: 8,   label: '8x SLOWER',  meter: 10 }; // Ramp (x2 FASTER @ beat 16)
  return           { slow: 1,   label: 'REAL SPEED', meter: 12 }; // Slam back @ beat 17
}

// Downbeats where "x2 FASTER!" triggers (Section 4.3)
const X2_BEATS = [8, 12, 15, 16];

// Beat-quantised camera keyframes (starts & ends on exact identical framing for seamless loop!)
// Framed generously for 9:16 portrait so BOTH wheels, shaft, rings, and exploded parts fit cleanly!
const CAM_KEYS = [
  { beat: 0,  pos: [-2.6, 1.45, 7.6],  look: [0.0, -0.10, 0.0], fov: 40 }, // Opening REAL SPEED hero 3/4
  { beat: 4,  pos: [-1.8, 1.35, 7.3],  look: [0.0, -0.12, 0.0], fov: 40 }, // Drift orbit
  { beat: 7,  pos: [-3.9, 1.15, 4.4],  look: [-0.85, -0.15, 0.0], fov: 38 }, // Dive straight into turbine!
  { beat: 8,  pos: [-4.2, 1.20, 4.0],  look: [-0.85, -0.15, 0.0], fov: 38 }, // Ch1: Turbine X-ray close 3/4
  { beat: 11, pos: [-2.8, 1.35, 5.2],  look: [-0.30, -0.15, 0.0], fov: 38 }, // Ch1 orbit revealing center shaft
  { beat: 12, pos: [2.8, 1.55, 7.2],   look: [0.15, -0.15, 0.0], fov: 40 }, // Ch2: Exploded view both wheels!
  { beat: 15, pos: [3.6, 1.35, 6.4],   look: [0.45, -0.15, 0.0], fov: 40 }, // Orbit onto compressor wheel
  { beat: 17, pos: [-1.8, 1.48, 7.5],  look: [0.0, -0.10, 0.0], fov: 40 }, // REAL SPEED slam pullback
  { beat: 20, pos: [-2.6, 1.45, 7.6],  look: [0.0, -0.10, 0.0], fov: 40 }  // EXACT match to beat 0!
];

function evaluateCamera(beat) {
  let k0 = CAM_KEYS[0];
  let k1 = CAM_KEYS[CAM_KEYS.length - 1];
  for (let i = 0; i < CAM_KEYS.length - 1; i++) {
    if (beat >= CAM_KEYS[i].beat && beat <= CAM_KEYS[i + 1].beat) {
      k0 = CAM_KEYS[i];
      k1 = CAM_KEYS[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, k1.beat - k0.beat);
  const u = easeInOutCubic((beat - k0.beat) / span);
  return {
    pos: [lerp(k0.pos[0], k1.pos[0], u), lerp(k0.pos[1], k1.pos[1], u), lerp(k0.pos[2], k1.pos[2], u)],
    look: [lerp(k0.look[0], k1.look[0], u), lerp(k0.look[1], k1.look[1], u), lerp(k0.look[2], k1.look[2], u)],
    fov: lerp(k0.fov, k1.fov, u)
  };
}

export class PixelExplainerEngine {
  constructor(outputCanvas) {
    this.outputCanvas = outputCanvas;
    this.outputCanvas.width = OUT_W;
    this.outputCanvas.height = OUT_H;
    this.outCtx = outputCanvas.getContext('2d');
    this.outCtx.imageSmoothingEnabled = false;

    // Dedicated internal 270x480 WebGL canvas (ZERO antialias!)
    this.glCanvas = document.createElement('canvas');
    this.glCanvas.width = INT_W;
    this.glCanvas.height = INT_H;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.glCanvas,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(INT_W, INT_H, false);
    this.renderer.autoClear = false;

    // Dedicated internal 270x480 HUD Canvas2D
    this.hudCanvas = document.createElement('canvas');
    this.hudCanvas.width = INT_W;
    this.hudCanvas.height = INT_H;
    this.hudCtx = this.hudCanvas.getContext('2d');
    this.hudCtx.imageSmoothingEnabled = false;

    this.camera = new THREE.PerspectiveCamera(38, INT_W / INT_H, 0.2, 30.0);
    this.turbo = createTurboScene();
    this.pixelPost = createPixelPipeline(this.renderer, INT_W, INT_H);

    // Pre-integrate machineTime deterministically across all 600 frames
    // and adjust final phase so frame 600 lands on an exact integer number of rotations (seamless loop!)
    this.machineTimes = new Float64Array(TOTAL_FRAMES + 1);
    let mt = 0;
    const dt = 1 / FPS;
    for (let f = 0; f <= TOTAL_FRAMES; f++) {
      this.machineTimes[f] = mt;
      const beat = (f / FPS) * (BPM / 60);
      const { slow } = getSpeedStepForBeat(beat);
      mt += dt * (1 / slow);
    }
    // Scale slightly (~<1%) so total rotations = exact integer multiple of 1/12 (12 identical blades!)
    const totalTurns = this.machineTimes[TOTAL_FRAMES] * 10.0;
    const snappedTurns = Math.round(totalTurns * 12) / 12;
    const loopFix = snappedTurns / Math.max(0.001, totalTurns);
    for (let f = 0; f <= TOTAL_FRAMES; f++) {
      this.machineTimes[f] *= loopFix;
    }
  }

  /**
   * Pure deterministic frame renderer. Seeking to any frameIndex yields the identical image.
   */
  renderFrame(frameIndex) {
    const f = clamp(Math.floor(frameIndex), 0, TOTAL_FRAMES - 1);
    const time = f / FPS;
    const beat = time * (BPM / 60);
    const bar = Math.floor(beat / 4) + 1;
    const beatInBar = (beat % 4) + 1;

    const speedStep = getSpeedStepForBeat(beat);
    const speedFactor = 1 / speedStep.slow;
    const rpm = REAL_RPM / speedStep.slow;
    const machineTime = this.machineTimes[f];

    // Check active x2 FASTER! event (0.45s duration starting on X2_BEATS downbeats)
    let x2Event = null;
    for (const xb of X2_BEATS) {
      const elapsedSec = (beat - xb) * (60 / BPM);
      if (elapsedSec >= 0 && elapsedSec < 0.46) {
        x2Event = { elapsedSec };
        break;
      }
    }

    // X-ray glass casing active during Chapters 1 & 2 (beats 8..16)
    const xray = beat >= 8 && beat < 16.5;

    // Exploded view active during Chapter 2 (beats 12..15.5)
    let explodeAmount = 0;
    if (beat >= 12 && beat < 15.2) {
      explodeAmount = clamp((beat - 12) / 0.85, 0, 1);
    } else if (beat >= 15.2 && beat < 16.5) {
      explodeAmount = 1 - clamp((beat - 15.2) / 0.85, 0, 1);
    }

    // Camera update
    const cam = evaluateCamera(beat);
    this.camera.position.set(...cam.pos);
    this.camera.fov = cam.fov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(...cam.look);
    this.camera.updateMatrixWorld();

    // Scene update
    this.turbo.update({ machineTime, speedFactor, xray, explodeAmount, time });

    // 2-frame white flash on REAL SPEED slam at beat 17 (frame 510-511)
    const flash = (f === 510 || f === 511) ? (f === 510 ? 0.95 : 0.55) : 0.0;

    // Render 3D scene through 270x480 Pixel-Art pipeline (toon + depth/normal 1px outline + Bayer 4x4 + palette)
    this.pixelPost.render(this.turbo.scene, this.camera, { flash });

    // Build beat-synced Title & Callout Labels
    const title = this._getTitleForBeat(beat);
    const labels = this._getLabelsForBeat(beat);
    const realSpeedStamp = beat >= 17 && beat < 18.8 ? { ageSec: (beat - 17) * (60 / BPM) } : null;

    // Render crisp 270x480 Pixel UI HUD
    drawWorkshopHUD(this.hudCtx, {
      speedLabel: speedStep.label,
      rpm,
      meterLit: speedStep.meter,
      x2Event,
      title,
      labels,
      realSpeedStamp
    });

    // Exact 4x nearest-neighbour upscale (270x480 -> 1080x1920)
    this.outCtx.imageSmoothingEnabled = false;
    this.outCtx.drawImage(this.glCanvas, 0, 0, OUT_W, OUT_H);
    this.outCtx.drawImage(this.hudCanvas, 0, 0, OUT_W, OUT_H);

    return { frameIndex: f, time, beat, bar, beatInBar, rpm, speedLabel: speedStep.label };
  }

  _getTitleForBeat(beat) {
    const typeRate = 42; // chars/sec (completes within 1 beat)
    if (beat < 4) {
      const elapsed = beat * 0.5;
      return {
        segments: [
          { text: 'HOW DOES A ', color: '#0c0b22' },
          { text: 'TURBO', color: '#c45244' },
          { text: ' WORK?', color: '#0c0b22' }
        ],
        typedChars: Math.floor(elapsed * typeRate),
        subline: beat >= 0.8 ? '153,600 RPM: FASTER THAN A JET' : '',
        sublineTyped: Math.floor(Math.max(0, (beat - 0.8) * 0.5) * 48)
      };
    }
    if (beat < 8) {
      const elapsed = (beat - 4) * 0.5;
      return {
        segments: [{ text: 'TOO FAST TO SEE', color: '#0c0b22' }],
        typedChars: Math.floor(elapsed * typeRate),
        subline: beat >= 5.0 ? 'SLOWING DOWN 256x' : '',
        sublineTyped: Math.floor(Math.max(0, (beat - 5.0) * 0.5) * 44)
      };
    }
    if (beat < 12) {
      const elapsed = (beat - 8) * 0.5;
      return {
        chapterNum: 1,
        segments: [{ text: 'WHAT SPINS IT?', color: '#0c0b22' }],
        typedChars: Math.floor(elapsed * typeRate),
        subline: beat >= 10.5 ? 'HOT EXHAUST SPINS IT' : '',
        sublineTyped: Math.floor(Math.max(0, (beat - 10.5) * 0.5) * 44)
      };
    }
    if (beat < 16) {
      const elapsed = (beat - 12) * 0.5;
      return {
        chapterNum: 2,
        segments: [{ text: 'WHY TWO WHEELS?', color: '#0c0b22' }],
        typedChars: Math.floor(elapsed * typeRate),
        subline: beat >= 14.0 ? 'PACKS 2x MORE AIR' : '',
        sublineTyped: Math.floor(Math.max(0, (beat - 14.0) * 0.5) * 44)
      };
    }
    if (beat < 18) {
      const elapsed = (beat - 16) * 0.5;
      return {
        segments: [{ text: 'ALL TOGETHER', color: '#0c0b22' }],
        typedChars: Math.floor(elapsed * typeRate)
      };
    }
    // Beats 18-20: closing stat -> re-type hook title on beat 19.5 for loop continuity
    if (beat < 19.4) {
      const elapsed = (beat - 18) * 0.5;
      return {
        segments: [{ text: '2,560 TURNS A SECOND', color: '#0c0b22' }],
        typedChars: Math.floor(elapsed * 48)
      };
    }
    return {
      segments: [
        { text: 'HOW DOES A ', color: '#0c0b22' },
        { text: 'TURBO', color: '#c45244' },
        { text: ' WORK?', color: '#0c0b22' }
      ],
      typedChars: Math.floor((beat - 19.4) * 0.5 * 48)
    };
  }

  _getLabelsForBeat(beat) {
    const out = [];
    // Chapter 1 labels (one per beat!)
    if (beat >= 9 && beat < 12) {
      const pt = projectToPixelGrid(this.turbo.anchors.turbine, this.camera);
      out.push({
        text: 'TURBINE',
        target: pt,
        tagPos: { x: 66, y: 122 },
        accent: '#ff6b3d',
        ageSec: (beat - 9) * 0.5
      });
    }
    if (beat >= 10 && beat < 12) {
      const pt = projectToPixelGrid(this.turbo.anchors.shaft, this.camera);
      out.push({
        text: 'CENTER SHAFT',
        target: pt,
        tagPos: { x: 192, y: 132 },
        accent: '#c0d7dc',
        ageSec: (beat - 10) * 0.5
      });
    }
    // Chapter 2 labels
    if (beat >= 13 && beat < 16) {
      const pt = projectToPixelGrid(this.turbo.anchors.compressor, this.camera);
      out.push({
        text: 'COMPRESSOR',
        target: pt,
        tagPos: { x: 196, y: 124 },
        accent: '#5688b3',
        ageSec: (beat - 13) * 0.5
      });
    }
    if (beat >= 14 && beat < 16) {
      const pt = projectToPixelGrid(this.turbo.anchors.turbine, this.camera);
      out.push({
        text: 'TURBINE',
        target: pt,
        tagPos: { x: 64, y: 368 },
        accent: '#ff6b3d',
        ageSec: (beat - 14) * 0.5
      });
    }
    return out;
  }
}
