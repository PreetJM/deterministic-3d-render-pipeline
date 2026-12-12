import fs from 'node:fs';
import path from 'node:path';

// Generates a 24.000s (12 bars @ 120 BPM, 48 beats) upbeat chiptune-funk loop
// with subtle bit-crushed woodblock pecks, dive whooshes, x2 FASTER! rising chirps, and REAL SPEED slam.

const SAMPLE_RATE = 48000;
const BPM = 120;
const BEATS = 48; // 12 bars @ 4/4 = 24.000s exact
const DURATION = (BEATS * 60) / BPM;
const N = Math.round(SAMPLE_RATE * DURATION);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function writeWav(filePath, samples) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buf);
}

const out = new Float32Array(N);
const rng = mulberry32(202607);
const beatSec = 60 / BPM;
const sixteenthSec = beatSec / 4;

function pulse(phase, duty = 0.25) {
  return ((phase % 1) + 1) % 1 < duty ? 1 : -1;
}

// 1. Punchy 4-on-the-floor kick on every beat (strong downbeat at 0.000s!)
for (let b = 0; b < BEATS; b++) {
  const start = Math.floor(b * beatSec * SAMPLE_RATE);
  const len = Math.floor(0.20 * SAMPLE_RATE);
  for (let i = 0; i < len && start + i < N; i++) {
    const t = i / SAMPLE_RATE;
    const freq = 54 + 145 * Math.exp(-t * 36);
    const env = Math.exp(-t * 16);
    out[start + i] += Math.sin(2 * Math.PI * freq * t) * env * 0.42;
  }
}

// 2. Snare on beats 2 & 4 + crisp 16th hi-hat groove + subtle woodblock knock during real-speed bars
for (let s = 0; s < BEATS * 4; s++) {
  const start = Math.floor(s * sixteenthSec * SAMPLE_RATE);
  const isSnare = (s % 8 === 4);
  const len = Math.floor((isSnare ? 0.13 : 0.04) * SAMPLE_RATE);
  let hold = 0;
  for (let i = 0; i < len && start + i < N; i++) {
    const t = i / SAMPLE_RATE;
    if (i % 4 === 0) hold = rng() * 2 - 1;
    if (isSnare) {
      out[start + i] += (hold * 0.65 + Math.sin(2 * Math.PI * 195 * t) * 0.35) * Math.exp(-t * 24) * 0.23;
    } else {
      const accent = (s % 4 === 2) ? 0.11 : 0.055;
      out[start + i] += hold * Math.exp(-t * 70) * accent;
    }
  }
  // Subtle rapid woodblock peck taps during Bar 1 and Bars 11-12 (real speed!)
  const bar = Math.floor(s / 16);
  if (bar === 0 || bar >= 10) {
    const wLen = Math.floor(0.025 * SAMPLE_RATE);
    for (let i = 0; i < wLen && start + i < N; i++) {
      const t = i / SAMPLE_RATE;
      out[start + i] += Math.sin(2 * Math.PI * 820 * t) * Math.exp(-t * 140) * 0.075;
    }
  }
}

// 3. Upbeat funk-chiptune bassline (F minor / Dorian groove across 12 bars)
const bassProg = [
  [87.31, 87.31, 103.83, 116.54, 87.31, 130.81, 116.54, 103.83], // Fm
  [98.00, 98.00, 116.54, 130.81, 98.00, 146.83, 130.81, 116.54], // Gm
  [103.83, 103.83, 130.81, 138.59, 103.83, 155.56, 138.59, 130.81], // Ab
  [116.54, 116.54, 130.81, 155.56, 130.81, 116.54, 103.83, 98.00]  // Bb -> turn back to Fm
];
for (let step = 0; step < BEATS * 2; step++) {
  const bar = Math.floor(step / 8);
  const row = bassProg[bar % 4];
  const freq = row[step % 8];
  const start = Math.floor(step * (beatSec / 2) * SAMPLE_RATE);
  const len = Math.floor(0.21 * SAMPLE_RATE);
  for (let i = 0; i < len && start + i < N; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.min(1, t * 80) * Math.exp(-t * 9);
    const val = pulse(freq * t, 0.35) * 0.55 + Math.sin(2 * Math.PI * freq * t) * 0.45;
    out[start + i] += val * env * 0.22;
  }
}

// 4. Catchy bright chiptune arp lead
const arp = [349.23, 415.30, 523.25, 622.25, 698.46, 622.25, 523.25, 415.30]; // Fm7
for (let s = 0; s < BEATS * 4; s++) {
  if (s % 4 === 3) continue;
  const bar = Math.floor(s / 16);
  const shift = (bar % 4 === 2) ? 1.1892 : (bar % 4 === 3 ? 1.3348 : 1.0);
  const freq = arp[s % arp.length] * shift;
  const start = Math.floor(s * sixteenthSec * SAMPLE_RATE);
  const len = Math.floor(0.11 * SAMPLE_RATE);
  for (let i = 0; i < len && start + i < N; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.min(1, t * 120) * Math.exp(-t * 22);
    out[start + i] += pulse(freq * t, 0.25) * env * 0.11;
  }
}

// 5. Subtle beat-synced SFX (-18 dB under music)
function addChirp(atBeat, f0, f1, dur = 0.16, amp = 0.10) {
  const start = Math.floor(atBeat * beatSec * SAMPLE_RATE);
  const len = Math.floor(dur * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < len && start + i < N; i++) {
    const u = i / len;
    phase += (f0 + (f1 - f0) * u) / SAMPLE_RATE;
    out[start + i] += pulse(phase, 0.5) * Math.sin(u * Math.PI) * amp;
  }
}

// Dive down-chirps (beats 4, 5, 6, 7)
addChirp(4, 740, 440, 0.14, 0.08);
addChirp(5, 580, 340, 0.14, 0.08);
addChirp(6, 460, 260, 0.14, 0.08);
addChirp(7, 360, 190, 0.14, 0.08);

// x2 FASTER! rising chirps (beats 8, 16, 24, 32, 36, 38)
for (const b of [8, 16, 24, 32, 36, 38]) addChirp(b, 440, 1220, 0.16, 0.11);

// Label pips (beats 9, 11, 17, 19, 25, 27, 33)
for (const b of [9, 11, 17, 19, 25, 27, 33]) addChirp(b, 980, 1340, 0.07, 0.07);

// REAL SPEED slam (beat 40)
addChirp(40, 220, 1580, 0.24, 0.14);

let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(out[i]));
const gain = peak > 0 ? 0.88 / peak : 1;
for (let i = 0; i < N; i++) out[i] *= gain;

const outPath = 'pixel-explainer/audio/woodpecker_120bpm.wav';
writeWav(outPath, out);
console.log(`Generated 120 BPM woodpecker loop (${DURATION.toFixed(3)}s @ ${SAMPLE_RATE}Hz) -> ${outPath}`);
