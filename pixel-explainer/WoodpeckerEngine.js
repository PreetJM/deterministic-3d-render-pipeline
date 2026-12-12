import * as THREE from 'three';
import { createWoodpeckerScene } from './woodpeckerScene.js';
import { createPixelPipeline } from './pixelPost.js';
import { drawWorkshopHUD, projectToPixelGrid } from './hud.js';
import { clamp, lerp, easeInOutCubic } from './palette.js';

export const FPS = 60;
export const BPM = 120;
export const TOTAL_BEATS = 48; // 12 bars @ 4/4 = 24.000 seconds exact
export const TOTAL_FRAMES = Math.round((TOTAL_BEATS * 60 / BPM) * FPS); // 1,440 frames
export const REAL_PECKS_MIN = 1280; // 21.3 pecks/sec (scientifically accurate drumming speed!)

const INT_W = 270;
const INT_H = 480;
const OUT_W = 1080;
const OUT_H = 1920;

// Exact mathematical speed ladder: HUD value = 1280 / slow
function getSpeedStepForBeat(beat) {
  if (beat < 4)  return { slow: 1,   label: 'REAL SPEED', meter: 12 };
  if (beat < 5)  return { slow: 2,   label: '2x SLOWER',  meter: 10 };
  if (beat < 6)  return { slow: 8,   label: '8x SLOWER',  meter: 8 };
  if (beat < 7)  return { slow: 32,  label: '32x SLOWER', meter: 5 };
  if (beat < 8)  return { slow: 128, label: '128x SLOW',  meter: 2 };
  if (beat < 16) return { slow: 64,  label: '64x SLOW',   meter: 4 };  // Ch 1 (x2 @ beat 8)
  if (beat < 24) return { slow: 32,  label: '32x SLOW',   meter: 6 };  // Ch 2 (x2 @ beat 16)
  if (beat < 32) return { slow: 16,  label: '16x SLOW',   meter: 7 };  // Ch 3 (x2 @ beat 24)
  if (beat < 36) return { slow: 8,   label: '8x SLOWER',  meter: 8 };  // ALL TOGETHER (x2 @ beat 32)
  if (beat < 38) return { slow: 4,   label: '4x SLOWER',  meter: 10 }; // Ramp (x2 @ beat 36)
  if (beat < 40) return { slow: 2,   label: '2x SLOWER',  meter: 11 }; // Ramp (x2 @ beat 38)
  return           { slow: 1,   label: 'REAL SPEED', meter: 12 };      // Slam back @ beat 40!
}

const X2_BEATS = [8, 16, 24, 32, 36, 38];

// Beat-quantised continuous camera moves (centered on woodpecker + tree notch; exact start == end!)
const CAM_KEYS = [
  { beat: 0,  pos: [-0.35, 0.55, 7.8], look: [-0.20, 0.25, 0.0], fov: 40 }, // Hook establishing: full bird + red crest + tree!
  { beat: 4,  pos: [-0.20, 0.65, 7.3], look: [-0.25, 0.35, 0.0], fov: 40 }, // Drift
  { beat: 8,  pos: [-0.85, 0.85, 4.9], look: [-0.55, 0.65, 0.0], fov: 37 }, // Dive into head!
  { beat: 12, pos: [-1.15, 0.95, 4.6], look: [-0.65, 0.65, 0.0], fov: 37 }, // Ch 1: Brain & tight skull centered!
  { beat: 16, pos: [-1.65, 1.05, 5.0], look: [-0.72, 0.62, 0.0], fov: 37 }, // Ch 2: Full hyoid tongue sling loop!
  { beat: 22, pos: [-0.95, 0.92, 4.9], look: [-0.60, 0.62, 0.0], fov: 37 }, // Orbit showing hyoid wrap
  { beat: 24, pos: [-0.20, 0.88, 4.7], look: [-0.25, 0.65, 0.0], fov: 36 }, // Ch 3: Spongy bone + inner eyelid + beak impact!
  { beat: 30, pos: [-0.35, 0.85, 4.9], look: [-0.30, 0.62, 0.0], fov: 36 }, // Hold on blink & impact
  { beat: 32, pos: [-0.60, 0.72, 6.2], look: [-0.30, 0.45, 0.0], fov: 39 }, // ALL TOGETHER full X-ray hero!
  { beat: 36, pos: [-0.25, 0.62, 7.0], look: [-0.22, 0.32, 0.0], fov: 39 }, // Ramp pullback
  { beat: 40, pos: [-0.20, 0.58, 7.5], look: [-0.20, 0.28, 0.0], fov: 40 }, // REAL SPEED slam
  { beat: 48, pos: [-0.35, 0.55, 7.8], look: [-0.20, 0.25, 0.0], fov: 40 }  // Exact match to beat 0!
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

export class WoodpeckerEngine {
  constructor(outputCanvas, { lowResExport = false } = {}) {
    this.lowResExport = lowResExport;
    this.outputCanvas = outputCanvas;
    this.outputCanvas.width = lowResExport ? INT_W : OUT_W;
    this.outputCanvas.height = lowResExport ? INT_H : OUT_H;
    this.outCtx = outputCanvas.getContext('2d');
    this.outCtx.imageSmoothingEnabled = false;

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

    this.hudCanvas = document.createElement('canvas');
    this.hudCanvas.width = INT_W;
    this.hudCanvas.height = INT_H;
    this.hudCtx = this.hudCanvas.getContext('2d');
    this.hudCtx.imageSmoothingEnabled = false;

    this.camera = new THREE.PerspectiveCamera(40, INT_W / INT_H, 0.2, 30.0);
    this.bird = createWoodpeckerScene();
    this.pixelPost = createPixelPipeline(this.renderer, INT_W, INT_H);

    // Pre-integrate machineTime deterministically and snap total pecks to an exact integer for seamless loop!
    this.machineTimes = new Float64Array(TOTAL_FRAMES + 1);
    let mt = 0;
    const dt = 1 / FPS;
    for (let f = 0; f <= TOTAL_FRAMES; f++) {
      this.machineTimes[f] = mt;
      const beat = (f / FPS) * (BPM / 60);
      const { slow } = getSpeedStepForBeat(beat);
      mt += dt * (1 / slow);
    }
    const totalPecks = this.machineTimes[TOTAL_FRAMES] * 8.0;
    const snappedPecks = Math.max(1, Math.round(totalPecks));
    const loopFix = snappedPecks / Math.max(0.001, totalPecks);
    for (let f = 0; f <= TOTAL_FRAMES; f++) {
      this.machineTimes[f] *= loopFix;
    }
  }

  renderFrame(frameIndex) {
    const f = clamp(Math.floor(frameIndex), 0, TOTAL_FRAMES - 1);
    const time = f / FPS;
    const beat = time * (BPM / 60);
    const bar = Math.floor(beat / 4) + 1;
    const beatInBar = (beat % 4) + 1;

    const speedStep = getSpeedStepForBeat(beat);
    const speedFactor = 1 / speedStep.slow;
    const pecksPerMin = REAL_PECKS_MIN / speedStep.slow;
    const machineTime = this.machineTimes[f];

    // Check active x2 FASTER! downbeat event
    let x2Event = null;
    for (const xb of X2_BEATS) {
      const elapsedSec = (beat - xb) * (60 / BPM);
      if (elapsedSec >= 0 && elapsedSec < 0.46) {
        x2Event = { elapsedSec };
        break;
      }
    }

    // X-ray glass head during Chapters 1, 2, 3 & ALL TOGETHER (beats 8..36.5)
    const xray = beat >= 8 && beat < 36.5;

    // Hyoid bone sling pops outward slightly during Chapter 2 (beats 16..23.5)
    let hyoidExplode = 0;
    if (beat >= 16.2 && beat < 22.8) {
      hyoidExplode = clamp((beat - 16.2) / 0.9, 0, 1);
    } else if (beat >= 22.8 && beat < 24.0) {
      hyoidExplode = 1 - clamp((beat - 22.8) / 0.9, 0, 1);
    }

    // Highlight inner eyelid blink clearly in Chapter 3 (beats 27..31.5)
    const forceBlink = beat >= 27.5 && beat < 30.8;

    const cam = evaluateCamera(beat);
    this.camera.position.set(...cam.pos);
    this.camera.fov = cam.fov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(...cam.look);
    this.camera.updateMatrixWorld();

    this.bird.update({ machineTime, speedFactor, xray, hyoidExplode, forceBlink, time });

    // 2-frame white flash on REAL SPEED slam at beat 40 (frames 1200-1201)
    const flash = (f === 1200 || f === 1201) ? (f === 1200 ? 0.95 : 0.55) : 0.0;

    this.pixelPost.render(this.bird.scene, this.camera, { flash });

    const title = this._getTitleForBeat(beat);
    const labels = this._getLabelsForBeat(beat);
    const realSpeedStamp = beat >= 40 && beat < 42.0 ? { ageSec: (beat - 40) * (60 / BPM) } : null;

    // Pop impact pixel stickers on key beats ("1200G!" on beat 2, "BANG!" on beat 28 & 41)
    let impactSticker = null;
    if (beat >= 2.0 && beat < 2.7) {
      impactSticker = { text: '1200G!', x: 185, y: 175, color: '#fcc121', ageSec: (beat - 2.0) * 0.5 };
    } else if (beat >= 28.0 && beat < 28.7) {
      impactSticker = { text: 'BLINK!', x: 192, y: 190, color: '#8ff0c9', ageSec: (beat - 28.0) * 0.5 };
    } else if (beat >= 41.0 && beat < 41.7) {
      impactSticker = { text: 'BANG!', x: 188, y: 178, color: '#ff6b3d', ageSec: (beat - 41.0) * 0.5 };
    }

    drawWorkshopHUD(this.hudCtx, {
      speedLabel: speedStep.label,
      rpm: pecksPerMin,
      unitLabel: 'P/M',
      rpmDigits: 4,
      meterLit: speedStep.meter,
      x2Event,
      title,
      labels,
      impactSticker,
      realSpeedStamp
    });

    this.outCtx.imageSmoothingEnabled = false;
    const dw = this.outputCanvas.width;
    const dh = this.outputCanvas.height;
    this.outCtx.drawImage(this.glCanvas, 0, 0, dw, dh);
    this.outCtx.drawImage(this.hudCanvas, 0, 0, dw, dh);

    return { frameIndex: f, time, beat, bar, beatInBar, rpm: pecksPerMin, speedLabel: speedStep.label };
  }

  _getTitleForBeat(beat) {
    const typeRate = 42;
    if (beat < 4) {
      return {
        segments: [
          { text: 'WHY NO ', color: '#0c0b22' },
          { text: 'BRAIN DAMAGE?', color: '#c45244' }
        ],
        typedChars: Math.floor(beat * 0.5 * typeRate),
        subline: beat >= 0.8 ? '1,200 G: 12x HUMAN CONCUSSION' : '',
        sublineTyped: Math.floor(Math.max(0, (beat - 0.8) * 0.5) * 48)
      };
    }
    if (beat < 8) {
      return {
        segments: [{ text: 'TOO FAST TO SEE', color: '#0c0b22' }],
        typedChars: Math.floor((beat - 4) * 0.5 * typeRate),
        subline: beat >= 5.0 ? 'SLOWING DOWN 128x' : '',
        sublineTyped: Math.floor(Math.max(0, (beat - 5.0) * 0.5) * 44)
      };
    }
    if (beat < 16) {
      return {
        chapterNum: 1,
        segments: [{ text: 'WHY NO CONCUSSION?', color: '#0c0b22' }],
        typedChars: Math.floor((beat - 8) * 0.5 * typeRate),
        subline: beat >= 12.0 ? 'TINY BRAIN = LESS PRESSURE' : '',
        sublineTyped: Math.floor(Math.max(0, (beat - 12.0) * 0.5) * 46)
      };
    }
    if (beat < 24) {
      return {
        chapterNum: 2,
        segments: [{ text: 'WHAT WRAPS ITS SKULL?', color: '#0c0b22' }],
        typedChars: Math.floor((beat - 16) * 0.5 * typeRate),
        subline: beat >= 20.0 ? 'TONGUE BONE LOOPS AROUND' : '',
        sublineTyped: Math.floor(Math.max(0, (beat - 20.0) * 0.5) * 46)
      };
    }
    if (beat < 32) {
      return {
        chapterNum: 3,
        segments: [{ text: 'WHAT SAVES THE EYES?', color: '#0c0b22' }],
        typedChars: Math.floor((beat - 24) * 0.5 * typeRate),
        subline: beat >= 28.0 ? 'EYELID SHUTS BEFORE IMPACT' : '',
        sublineTyped: Math.floor(Math.max(0, (beat - 28.0) * 0.5) * 46)
      };
    }
    if (beat < 36) {
      return {
        segments: [{ text: 'ALL TOGETHER', color: '#0c0b22' }],
        typedChars: Math.floor((beat - 32) * 0.5 * typeRate),
        subline: beat >= 33.5 ? 'BUILT LIKE A STIFF HAMMER' : '',
        sublineTyped: Math.floor(Math.max(0, (beat - 33.5) * 0.5) * 46)
      };
    }
    if (beat < 40) {
      return {
        segments: [{ text: '12,000 PECKS A DAY', color: '#0c0b22' }],
        typedChars: Math.floor((beat - 36) * 0.5 * typeRate),
        subline: beat >= 38.0 ? 'ZERO CONCUSSIONS' : '',
        sublineTyped: Math.floor(Math.max(0, (beat - 38.0) * 0.5) * 46)
      };
    }
    if (beat < 44) {
      return {
        segments: [{ text: '21 PECKS A SECOND', color: '#0c0b22' }],
        typedChars: Math.floor((beat - 40) * 0.5 * typeRate),
        subline: beat >= 41.5 ? '1,200 G EVERY STRIKE' : '',
        sublineTyped: Math.floor(Math.max(0, (beat - 41.5) * 0.5) * 46)
      };
    }
    if (beat < 46.8) {
      return {
        segments: [{ text: 'ZERO BRAIN DAMAGE', color: '#0c0b22' }],
        typedChars: Math.floor((beat - 44) * 0.5 * typeRate)
      };
    }
    return {
      segments: [
        { text: 'WHY NO ', color: '#0c0b22' },
        { text: 'BRAIN DAMAGE?', color: '#c45244' }
      ],
      typedChars: Math.floor((beat - 46.8) * 0.5 * 48)
    };
  }

  _getLabelsForBeat(beat) {
    const out = [];
    // Ch 1: Brain & Tight Skull
    if (beat >= 9 && beat < 16) {
      out.push({
        text: '2 GRAM BRAIN',
        target: projectToPixelGrid(this.bird.anchors.brain, this.camera),
        tagPos: { x: 66, y: 120 },
        accent: '#fda66a',
        ageSec: (beat - 9) * 0.5
      });
    }
    if (beat >= 11 && beat < 16) {
      const pt = projectToPixelGrid(this.bird.anchors.brain, this.camera);
      out.push({
        text: 'ZERO FLUID GAP',
        target: { x: pt.x + 12, y: pt.y - 10 },
        tagPos: { x: 196, y: 124 },
        accent: '#fef5dd',
        ageSec: (beat - 11) * 0.5
      });
    }
    // Ch 2: Hyoid Bone Loop
    if (beat >= 17 && beat < 24) {
      out.push({
        text: 'HYOID BONE',
        target: projectToPixelGrid(this.bird.anchors.hyoid, this.camera),
        tagPos: { x: 64, y: 122 },
        accent: '#fcc121',
        ageSec: (beat - 17) * 0.5
      });
    }
    if (beat >= 19 && beat < 24) {
      const pt = projectToPixelGrid(this.bird.anchors.hyoid, this.camera);
      out.push({
        text: 'TONGUE SLING',
        target: { x: pt.x + 14, y: pt.y + 30 },
        tagPos: { x: 72, y: 360 },
        accent: '#fcc121',
        ageSec: (beat - 19) * 0.5
      });
    }
    // Ch 3: Spongy Bone + Inner Eyelid
    if (beat >= 25 && beat < 32) {
      out.push({
        text: 'SPONGY BONE',
        target: projectToPixelGrid(this.bird.anchors.spongy, this.camera),
        tagPos: { x: 196, y: 120 },
        accent: '#db9c68',
        ageSec: (beat - 25) * 0.5
      });
    }
    if (beat >= 27 && beat < 32) {
      out.push({
        text: 'INNER EYELID',
        target: projectToPixelGrid(this.bird.anchors.eyelid, this.camera),
        tagPos: { x: 68, y: 356 },
        accent: '#8ff0c9',
        ageSec: (beat - 27) * 0.5
      });
    }
    // ALL TOGETHER stacked labels
    if (beat >= 32.5 && beat < 36) {
      out.push({
        text: 'BRAIN',
        target: projectToPixelGrid(this.bird.anchors.brain, this.camera),
        tagPos: { x: 54, y: 118 },
        accent: '#fda66a',
        ageSec: (beat - 32.5) * 0.5
      });
      out.push({
        text: 'HYOID',
        target: projectToPixelGrid(this.bird.anchors.hyoid, this.camera),
        tagPos: { x: 54, y: 352 },
        accent: '#fcc121',
        ageSec: (beat - 33.0) * 0.5
      });
      out.push({
        text: 'SPONGY BONE',
        target: projectToPixelGrid(this.bird.anchors.spongy, this.camera),
        tagPos: { x: 198, y: 124 },
        accent: '#db9c68',
        ageSec: (beat - 33.5) * 0.5
      });
    }
    return out;
  }
}
