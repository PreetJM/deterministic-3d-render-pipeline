import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { synthesizeMoodMusic } from './music_synth.mjs';

const AUDIO_EXTS = ['.wav', '.mp3', '.m4a', '.ogg', '.flac', '.aac'];

function findMusicFile(musicDir, musicMood) {
  const mood = String(musicMood || '').trim().toLowerCase();
  if (!mood || mood === 'none' || mood === 'off' || mood === 'silent') {
    return null;
  }
  if (!musicDir || !fs.existsSync(musicDir)) return undefined;

  const files = fs.readdirSync(musicDir).filter((f) => AUDIO_EXTS.includes(path.extname(f).toLowerCase()));
  // 1. Exact stem match (e.g. upbeat.mp3)
  for (const f of files) {
    if (path.basename(f, path.extname(f)).toLowerCase() === mood) {
      return path.join(musicDir, f);
    }
  }
  // 2. Substring match
  for (const f of files) {
    if (f.toLowerCase().includes(mood)) {
      return path.join(musicDir, f);
    }
  }
  // 3. Fallback default track if user dropped a generic default.mp3
  for (const f of files) {
    if (path.basename(f, path.extname(f)).toLowerCase() === 'default') {
      return path.join(musicDir, f);
    }
  }
  return undefined;
}

/**
 * Normalizes voiceover to -14 LUFS and mixes mood-matched background music with
 * FFmpeg sidechaincompress ducking (-18 dB to -22 dB underneath active speech, swelling on pauses).
 */
export function mixAudio({
  voRawPath,
  musicMood = 'upbeat',
  musicDir = '',
  durationSec,
  voNormPath,
  outWavPath,
  workDir
}) {
  fs.mkdirSync(path.dirname(outWavPath), { recursive: true });
  const normTarget = voNormPath || path.join(workDir || path.dirname(outWavPath), 'vo_norm.wav');

  // 1. Normalize voiceover strictly to -14 LUFS (broadcast-ready vertical short loudness)
  const normTmp = `${normTarget}.tmp.wav`;
  execFileSync('ffmpeg', [
    '-y',
    '-i', voRawPath,
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11',
    '-ar', '48000',
    '-ac', '2',
    '-c:a', 'pcm_s16le',
    normTmp
  ], { stdio: 'inherit' });
  fs.renameSync(normTmp, normTarget);

  const moodNormalized = String(musicMood || 'upbeat').trim().toLowerCase();
  if (moodNormalized === 'none' || moodNormalized === 'off' || moodNormalized === 'silent') {
    fs.copyFileSync(normTarget, outWavPath);
    return { voNormPath: normTarget, outWavPath, musicSource: 'none' };
  }

  // 2. Locate user's custom mood music file or synthesize one locally at 0 AI credits
  let musicPath = findMusicFile(musicDir, moodNormalized);
  let musicSource = 'library';
  if (!musicPath) {
    const synthPath = path.join(workDir || path.dirname(outWavPath), 'music_synth.wav');
    musicPath = synthesizeMoodMusic(moodNormalized, durationSec + 1.5, synthPath);
    musicSource = `synthesized:${moodNormalized}`;
  }

  // 3. Sidechain ducking: music bed sits at -11dB during pauses and ducks to ~ -20dB below voice when speaking
  const fadeStart = Math.max(0, Number(durationSec) - 0.45);
  const outTmp = `${outWavPath}.tmp.wav`;

  const filterGraph = [
    // Split normalized VO into main speech path + sidechain detector
    '[0:a]asplit=2[vo_main][vo_sc]',
    // Trim, EQ, normalize & set base pause bed volume on looped music
    `[1:a]atrim=0:${Number(durationSec).toFixed(3)},asetpts=PTS-STARTPTS,highpass=f=60,lowpass=f=14000,volume=-11dB,afade=t=in:st=0:d=0.15,afade=t=out:st=${fadeStart.toFixed(3)}:d=0.45[mus_bed]`,
    // Apply sidechain compression: heavy duck during speech (-18 to -22 dB net), 350ms swell release during pauses
    '[mus_bed][vo_sc]sidechaincompress=threshold=0.015:ratio=10:attack=20:release=350:makeup=1:knee=4[mus_ducked]',
    // Sum without amix auto-halving (normalize=0) + protective limiter
    '[vo_main][mus_ducked]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[mix_out]'
  ].join(';');

  execFileSync('ffmpeg', [
    '-y',
    '-i', normTarget,
    '-stream_loop', '-1', '-i', musicPath,
    '-filter_complex', filterGraph,
    '-map', '[mix_out]',
    '-t', Number(durationSec).toFixed(3),
    '-ar', '48000',
    '-ac', '2',
    '-c:a', 'pcm_s16le',
    outTmp
  ], { stdio: 'inherit' });

  fs.renameSync(outTmp, outWavPath);
  return { voNormPath: normTarget, outWavPath, musicSource, musicPath };
}
