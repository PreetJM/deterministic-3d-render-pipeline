import fs from 'node:fs';
import path from 'node:path';

// Generates a driving, seamless 120 BPM chiptune-meets-funk 5-bar (10.000s exact) instrumental loop
// + subtle bit-crushed beat-synced SFX (-18 dB under music) per PIXEL_EXPLAINER_PROMPT Section 7.

const SAMPLE_RATE = 48000;
const BPM = 120;
const BEATS = 20; // 5 bars @ 4/4 = 10.000s exact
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
const rng = mulberry32(120120);

const beatSec = 60 / BPM; // 0.5s
const sixteenthSec = beatSec / 4; // 0.125s

// Helper: add pulse/square wave with duty cycle
function pulse(phase, duty = 0.25) {
  return ((phase % 1) + 1) % 1 < duty ? 1 : -1;
}

// 1. Punchy 4-on-the-floor kick drum on EVERY beat (strong hit at 0.000s!)
for (let b = 0; b < BEATS; b++) {
  const start = Math.floor(b * beatSec * SAMPLE_RATE);
  const len = Math.floor(0.20 * SAMPLE_RATE);
  for (let i = 0; i < len && start + i < N; i++) {
    const t = i / SAMPLE_RATE;
    const freq = 52 + 140 * Math.exp(-t * 38);
    const env = Math.exp(-t * 16);
    out[start + i] += Math.sin(2 * Math.PI * freq * t) * env * 0.42;
  }
}

// 2. Crisp bit-crushed snare on beats 2 & 4 + 16th hi-hats
for (let s = 0; s < BEATS * 4; s++) {
  const start = Math.floor(s * sixteenthSec * SAMPLE_RATE);
  const isSnare = (s % 8 === 4);
  const len = Math.floor((isSnare ? 0.13 : 0.04) * SAMPLE_RATE);
  let hold = 0;
  for (let i = 0; i < len && start + i < N; i++) {
    const t = i / SAMPLE_RATE;
    if (i % 4 === 0) hold = rng() * 2 - 1; // light bit-crush texture
    if (isSnare) {
      const env = Math.exp(-t * 24);
      out[start + i] += (hold * 0.65 + Math.sin(2 * Math.PI * 195 * t) * 0.35) * env * 0.24;
    } else {
      const accent = (s % 4 === 2) ? 0.11 : 0.055;
      out[start + i] += hold * Math.exp(-t * 70) * accent;
    }
  }
}

// 3. Funky chiptune bassline (E minor / Dorian groove, loops cleanly over 5 bars)
const bassNotes = [82.41, 82.41, 98.00, 110.00, 82.41, 123.47, 110.00, 98.00]; // E2, G2, A2, B2
for (let step = 0; step < BEATS * 2; step++) {
  const freq = bassNotes[step % bassNotes.length];
  const start = Math.floor(step * (beatSec / 2) * SAMPLE_RATE);
  const len = Math.floor(0.21 * SAMPLE_RATE);
  for (let i = 0; i < len && start + i < N; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.min(1, t * 80) * Math.exp(-t * 9);
    const val = pulse(freq * t, 0.35) * 0.55 + Math.sin(2 * Math.PI * freq * t) * 0.45;
    out[start + i] += val * env * 0.22;
  }
}

// 4. Bright chiptune funk lead arp (16th notes)
const arp = [329.63, 392.00, 493.88, 587.33, 659.25, 587.33, 493.88, 392.00]; // Em7 arp
for (let s = 0; s < BEATS * 4; s++) {
  if (s % 4 === 3) continue; // syncopated funk pocket
  const bar = Math.floor(s / 16);
  const transpose = bar === 3 ? 1.12246 : 1.0; // slight harmonic lift on bar 4!
  const freq = arp[s % arp.length] * transpose;
  const start = Math.floor(s * sixteenthSec * SAMPLE_RATE);
  const len = Math.floor(0.11 * SAMPLE_RATE);
  for (let i = 0; i < len && start + i < N; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.min(1, t * 120) * Math.exp(-t * 22);
    out[start + i] += pulse(freq * t, 0.25) * env * 0.12;
  }
}

// 5. Subtle beat-synced bit-crushed SFX (-18 dB under music)
function addChirp(atBeat, f0, f1, dur = 0.18, amp = 0.11) {
  const start = Math.floor(atBeat * beatSec * SAMPLE_RATE);
  const len = Math.floor(dur * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < len && start + i < N; i++) {
    const u = i / len;
    const freq = f0 + (f1 - f0) * u;
    phase += freq / SAMPLE_RATE;
    const env = Math.sin(u * Math.PI);
    out[start + i] += pulse(phase, 0.5) * env * amp;
  }
}

// Dive down-chirps (beats 4, 5, 6, 7)
addChirp(4, 720, 420, 0.14, 0.08);
addChirp(5, 580, 340, 0.14, 0.08);
addChirp(6, 460, 260, 0.14, 0.08);
addChirp(7, 360, 190, 0.14, 0.08);

// x2 FASTER! rising chirps (beats 8, 12, 15, 16)
for (const b of [8, 12, 15, 16]) {
  addChirp(b, 440, 1180, 0.16, 0.11);
}

// Label pips (beats 9, 10, 13, 14)
for (const b of [9, 10, 13, 14]) {
  addChirp(b, 980, 1320, 0.07, 0.07);
}

// REAL SPEED slam (beat 17)
addChirp(17, 240, 1560, 0.22, 0.14);

// Soft limiter / normalize to ~ -1 dBFS peak
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(out[i]));
const gain = peak > 0 ? 0.88 / peak : 1;
for (let i = 0; i < N; i++) out[i] *= gain;

const outPath = 'pixel-explainer/audio/track_120bpm.wav';
writeWav(outPath, out);
console.log(`Generated 120 BPM chiptune-funk loop (${DURATION.toFixed(3)}s @ ${SAMPLE_RATE}Hz) -> ${outPath}`);
