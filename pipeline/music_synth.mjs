import fs from 'node:fs';
import path from 'node:path';

const MOOD_PRESETS = {
  upbeat:    { bpm: 120, scale: [261.63, 293.66, 329.63, 392.00, 440.00], bass: [130.81, 146.83, 164.81, 196.00], wave: 'square',   bright: 0.55 },
  energetic: { bpm: 128, scale: [293.66, 329.63, 349.23, 440.00, 523.25], bass: [146.83, 174.61, 196.00, 220.00], wave: 'sawtooth', bright: 0.65 },
  tech:      { bpm: 120, scale: [220.00, 261.63, 293.66, 329.63, 392.00], bass: [110.00, 130.81, 146.83, 164.81], wave: 'square',   bright: 0.48 },
  dark:      { bpm: 92,  scale: [196.00, 207.65, 233.08, 293.66, 311.13], bass: [65.41,  73.42,  77.78,  98.00],  wave: 'triangle', bright: 0.28 },
  mystery:   { bpm: 96,  scale: [220.00, 233.08, 261.63, 329.63, 349.23], bass: [73.42,  82.41,  87.31,  110.00], wave: 'sine',     bright: 0.30 },
  cinematic: { bpm: 90,  scale: [246.94, 293.66, 329.63, 369.99, 440.00], bass: [73.42,  82.41,  98.00,  110.00], wave: 'sawtooth', bright: 0.35 },
  comedy:    { bpm: 118, scale: [261.63, 293.66, 329.63, 392.00, 523.25], bass: [130.81, 164.81, 196.00, 146.83], wave: 'triangle', bright: 0.50 },
  chill:     { bpm: 88,  scale: [220.00, 261.63, 329.63, 392.00, 493.88], bass: [110.00, 98.00,  87.31,  98.00],  wave: 'sine',     bright: 0.25 }
};

function oscSample(wave, phase) {
  const p = phase - Math.floor(phase);
  if (wave === 'sine') return Math.sin(2 * Math.PI * p);
  if (wave === 'triangle') return 1 - 4 * Math.abs(p - 0.5);
  if (wave === 'square') return p < 0.5 ? 0.65 : -0.65;
  return 2 * p - 1;
}

/**
 * Generates a clean, loop-safe 48 kHz stereo instrumental WAV tailored to the mood.
 * Zero AI credits, zero external downloads.
 */
export function synthesizeMoodMusic(moodRaw, durationSec, outWavPath) {
  const key = String(moodRaw || 'upbeat').trim().toLowerCase();
  const preset =
    MOOD_PRESETS[key] ||
    Object.entries(MOOD_PRESETS).find(([k]) => key.includes(k))?.[1] ||
    MOOD_PRESETS.upbeat;

  const sampleRate = 48000;
  const totalSamples = Math.max(sampleRate, Math.ceil(durationSec * sampleRate));
  const beatSec = 60 / preset.bpm;
  const stepSec = beatSec / 2; // eighth-note pulse

  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const arpPattern = [0, 2, 4, 2, 1, 3, 4, 3];
  const bassPattern = [0, 0, 1, 2, 3, 2, 1, 0];

  let lpL = 0;
  let lpR = 0;
  const alpha = preset.bright;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const stepIdx = Math.floor(t / stepSec);
    const stepFrac = (t % stepSec) / stepSec;
    const barIdx = Math.floor(stepIdx / 8);

    const arpFreq = preset.scale[(arpPattern[stepIdx % arpPattern.length] + barIdx) % preset.scale.length];
    const bassFreq = preset.bass[bassPattern[barIdx % bassPattern.length]];

    const arpEnv = Math.exp(-stepFrac * 6.5) * (stepIdx % 2 === 0 ? 1.0 : 0.65);
    const padEnv = 0.35 + 0.15 * Math.sin(2 * Math.PI * (t / (beatSec * 4)));
    const arp = oscSample(preset.wave, t * arpFreq) * arpEnv * 0.20;
    const pad = oscSample('sine', t * (arpFreq * 0.5)) * padEnv * 0.14;
    const bass = oscSample('triangle', t * bassFreq) * Math.exp(-((t % beatSec) / beatSec) * 3.2) * 0.28;

    // Gentle percussive tick on downbeats
    const beatFrac = (t % beatSec) / beatSec;
    const kickFreq = 110 * Math.exp(-beatFrac * 18) + 45;
    const kick = Math.sin(2 * Math.PI * kickFreq * (t % beatSec)) * Math.exp(-beatFrac * 14) * (preset.bpm >= 110 ? 0.22 : 0.12);

    const rawL = bass + kick + arp * 0.9 + pad * 1.1;
    const rawR = bass + kick + arp * 1.1 + pad * 0.9;

    lpL = lpL + alpha * (rawL - lpL);
    lpR = lpR + alpha * (rawR - lpR);

    // Smooth fade in/out to guarantee click-free edges
    const fadeIn = Math.min(1, t / 0.15);
    const fadeOut = Math.min(1, (durationSec - t) / 0.35);
    const env = Math.max(0, Math.min(fadeIn, fadeOut));

    left[i] = Math.max(-0.95, Math.min(0.95, lpL * env));
    right[i] = Math.max(-0.95, Math.min(0.95, lpR * env));
  }

  writeStereoWav(outWavPath, sampleRate, left, right);
  return outWavPath;
}

function writeStereoWav(outPath, sampleRate, left, right) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const numSamples = left.length;
  const dataBytes = numSamples * 4; // 2 channels * 16-bit
  const buf = Buffer.alloc(44 + dataBytes);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(2, 22); // stereo
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);

  let off = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.round(Math.max(-1, Math.min(1, left[i])) * 32767);
    const r = Math.round(Math.max(-1, Math.min(1, right[i])) * 32767);
    buf.writeInt16LE(l, off);
    buf.writeInt16LE(r, off + 2);
    off += 4;
  }

  const tmp = `${outPath}.tmp`;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, outPath);
}
