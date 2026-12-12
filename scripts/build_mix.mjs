import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const SAMPLE_RATE = 44100;

function writeWav(filePath, samples) {
  const numSamples = samples.length;
  const buffer = Buffer.alloc(44 + numSamples * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + numSamples * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(numSamples * 2, 40);

  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
}

// Deterministic noise for procedural SFX
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function genWhoosh(dur = 0.25) {
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  const rng = mulberry32(101);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const env = Math.sin(u * Math.PI);
    const noise = rng() * 2 - 1;
    lp = lp * 0.85 + noise * 0.15;
    out[i] = lp * env * 0.65;
  }
  return out;
}

function genPop(dur = 0.12) {
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const freq = 280 + (i / n) * 420;
    const env = Math.exp(-t * 36);
    out[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.7;
  }
  return out;
}

function genSnap(dur = 0.18) {
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  const rng = mulberry32(202);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.exp(-t * 28);
    out[i] = ((rng() * 2 - 1) * 0.45 + Math.sin(2 * Math.PI * 190 * t) * 0.55) * env * 0.8;
  }
  return out;
}

function genSiren(dur = 0.9) {
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const freq = 660 + Math.sin(t * Math.PI * 4) * 180;
    const env = Math.min(1, t * 12) * Math.min(1, (dur - t) * 8);
    out[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.35;
  }
  return out;
}

function genBeep(dur = 0.16) {
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.min(1, t * 40) * Math.exp(-t * 14);
    out[i] = Math.sin(2 * Math.PI * 1120 * t) * env * 0.5;
  }
  return out;
}

function genMusicUnderscore(durationSec = 60) {
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  // Curious light pizzicato pattern in C minor / Dorian
  const notes = [261.63, 311.13, 392.00, 466.16, 392.00, 311.13, 293.66, 349.23];
  const stepDur = 0.375; // 160 eighth-notes/min
  const totalSteps = Math.floor(durationSec / stepDur);

  for (let s = 0; s < totalSteps; s++) {
    const freq = notes[s % notes.length];
    const startSample = Math.floor(s * stepDur * SAMPLE_RATE);
    const len = Math.floor(0.32 * SAMPLE_RATE);
    for (let i = 0; i < len && startSample + i < n; i++) {
      const t = i / SAMPLE_RATE;
      const env = Math.exp(-t * 11);
      const val = (Math.sin(2 * Math.PI * freq * t) * 0.7 + Math.sin(2 * Math.PI * freq * 2 * t) * 0.18) * env;
      out[startSample + i] += val * 0.22;
    }
  }
  return out;
}

const filmDir = process.argv[2] || 'films/red-umbrella';
const film = JSON.parse(fs.readFileSync(path.join(filmDir, 'film.json'), 'utf8'));
const duration = film.shots[film.shots.length - 1].t1;

// Generate individual SFX files
const sfxDir = path.join(filmDir, 'sfx');
writeWav(path.join(sfxDir, 'whoosh.wav'), genWhoosh());
writeWav(path.join(sfxDir, 'pop.wav'), genPop());
writeWav(path.join(sfxDir, 'snap.wav'), genSnap());
writeWav(path.join(sfxDir, 'siren.wav'), genSiren());
writeWav(path.join(sfxDir, 'beep.wav'), genBeep());

const musicWav = path.join(filmDir, 'audio', 'music.wav');
writeWav(musicWav, genMusicUnderscore(duration + 1));

// Mix SFX onto a single timeline buffer
const sfxMix = new Float32Array(Math.ceil((duration + 1) * SAMPLE_RATE));
const sfxMap = {
  'sfx/whoosh.wav': genWhoosh(),
  'sfx/pop.wav': genPop(),
  'sfx/snap.wav': genSnap(),
  'sfx/siren.wav': genSiren(),
  'sfx/beep.wav': genBeep()
};

for (const shot of film.shots) {
  for (const ev of shot.sfx || []) {
    const buf = sfxMap[ev.file];
    if (!buf) continue;
    const tAbs = shot.t0 + (ev.at || 0);
    const startIdx = Math.floor(tAbs * SAMPLE_RATE);
    for (let i = 0; i < buf.length && startIdx + i < sfxMix.length; i++) {
      sfxMix[startIdx + i] += buf[i] * 0.55;
    }
  }
}

const sfxTimelineWav = path.join(filmDir, 'audio', 'sfx_timeline.wav');
writeWav(sfxTimelineWav, sfxMix);

// Combine VO + SFX + Music with ffmpeg, sidechain ducking on music, 48kHz, and loudnorm to -14 LUFS
const voWav = path.join(filmDir, 'audio', 'vo.wav');
const mixOut = path.join(filmDir, 'audio', 'final_mix.wav');

execFileSync('ffmpeg', [
  '-y',
  '-i', voWav,
  '-i', sfxTimelineWav,
  '-i', musicWav,
  '-filter_complex',
  `[0:a]aresample=48000,apad=whole_dur=${duration},asplit=2[vo][vo_sc];[1:a]aresample=48000,volume=0.36[sfx];[2:a]aresample=48000,volume=0.22[mus_in];[mus_in][vo_sc]sidechaincompress=threshold=0.03:ratio=4:attack=20:release=250:makeup=1[mus_duck];[vo][sfx][mus_duck]amix=inputs=3:duration=first:normalize=0,loudnorm=I=-14:TP=-3:LRA=7,aresample=48000[out]`,
  '-map', '[out]',
  '-ar', '48000',
  '-t', String(duration),
  mixOut
], { stdio: 'inherit' });

console.log('Mixed audio ->', mixOut);
