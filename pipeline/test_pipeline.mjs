import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadConfig, findPython } from './config.mjs';
import { parseQuotaResetMs, isQuotaError } from './agy_runner.mjs';
import { mixAudio } from './mix_audio.mjs';
import {
  renderSceneFramesAndEncode,
  muxFinalVideo,
  generateQaArtifacts,
  findResumeFrameIndex
} from './render_frames.mjs';
import { resolveStyle, validateStylePack, STYLES } from '../styles/registry.mjs';

async function main() {
  console.log('=== [1/6] Verifying .env configuration ===');
  const config = loadConfig();
  assert.equal(config.spreadsheetId, '1sC7GjpUDwu1umWos_C7chJ3ejP1ZR5gIwvmmn7lnK0U');
  assert.equal(config.sheetTabName, 'Antigravity videos');
  assert.equal(config.driveParentFolderId, '1xNg6K8erGbzHjegBqZd3bbblqHgRQsLo');
  assert.equal(config.driveVoiceoversFolderId, '1Q_alAuRRoxKN0kNuB_SNwtTuYqnAbi0o');
  assert.equal(config.driveOutputFolderId, '1LINDT460mA9_qvR0hCuBqmarIBygJ7tc');
  assert.equal(config.pollIntervalSeconds, 60);
  assert.equal(config.quotaBufferMinutes, 10);
  assert.equal(config.quotaFallbackMinutes, 15);
  console.log('  OK: Spreadsheet ID, Tab Name, and all 3 Drive Folder IDs match.');

  console.log('=== [2/6] Verifying all 8 unpacked styles & aliases ===');
  const pack = validateStylePack();
  assert.equal(pack.ok, true, `Style pack missing entries: ${pack.missing.join('; ')}`);
  assert.equal(pack.count, 8);
  assert.equal(resolveStyle('Pixelated 3D Shorts').id, 'pixel-explainer-reels');
  assert.equal(resolveStyle('stickman').id, 'stickman-3d-style');
  assert.equal(resolveStyle('Netflix Doc').id, 'documentary-evidence-board');
  assert.equal(resolveStyle('roblox').id, 'roblox-style-story-reels');
  assert.equal(resolveStyle('photoreal 3d').id, 'photoreal-3d-explainer-shorts');
  assert.equal(resolveStyle('fern').id, 'mannequin-doc-3d');
  assert.equal(resolveStyle('mascot').id, 'mascot-explainer-reels');
  assert.equal(resolveStyle('ink shorts').id, 'ink-story-shorts');
  assert.ok(fs.existsSync(path.join(config.rootDir, 'ULTIMATE 3D SKILLS.zip')), 'Original ZIP must remain intact');
  console.log(`  OK: All ${Object.keys(STYLES).length} styles + aliases resolved and original ZIP intact.`);

  console.log('=== [3/6] Verifying quota parser (+10m buffer & 15m fallback) ===');
  const now = Date.UTC(2026, 11, 9, 18, 0, 0);
  const isoReset = new Date(now + 30 * 60_000).toISOString();
  const wakeIso = parseQuotaResetMs(JSON.stringify({ quota: { reset_at: isoReset } }), 10, 15, now);
  assert.equal(wakeIso, now + 40 * 60_000);
  const wakeRel = parseQuotaResetMs(JSON.stringify({ resets_in_seconds: 120 }), 10, 15, now);
  assert.equal(wakeRel, now + 12 * 60_000);
  const wakeFallback = parseQuotaResetMs('not valid json', 10, 15, now);
  assert.equal(wakeFallback, now + 15 * 60_000);
  assert.equal(isQuotaError(1, '', 'HTTP 429 RESOURCE_EXHAUSTED'), true);
  assert.equal(isQuotaError(0, 'ok', ''), false);
  console.log('  OK: Quota reset detection & buffer math verified.');

  console.log('=== [4/6] Running real audio_timing.py + mix_audio.mjs E2E ===');
  const tmpDir = path.join(config.rootDir, 'jobs', '_smoke_test');
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });

  const voRaw = path.join(tmpDir, 'vo_raw.wav');
  // Create a real 2.0s speech-like WAV (tone burst + 0.4s pause + tone burst)
  execFileSync('ffmpeg', [
    '-y',
    '-f', 'lavfi',
    '-i', 'aevalsrc=if(lt(mod(t\\,1.0)\\,0.7)\\,0.35*sin(2*PI*240*t)\\,0):s=48000:d=2.0',
    '-ac', '1',
    voRaw
  ], { stdio: 'pipe' });

  const scriptTxt = path.join(tmpDir, 'script.txt');
  fs.writeFileSync(scriptTxt, 'Woodpeckers hammer trees fast without concussions.', 'utf8');
  const timingJsonPath = path.join(tmpDir, 'timing.json');
  const pyBin = findPython(config.pythonBin);
  execFileSync(pyBin, [
    path.join(config.rootDir, 'pipeline', 'audio_timing.py'),
    '--input', voRaw,
    '--output', timingJsonPath,
    '--script', scriptTxt
  ], { stdio: 'inherit' });

  const timing = JSON.parse(fs.readFileSync(timingJsonPath, 'utf8'));
  assert.ok(timing.durationSec >= 1.9 && timing.durationSec <= 2.1, `Unexpected duration ${timing.durationSec}`);
  assert.ok(Array.isArray(timing.words) && timing.words.length >= 6);

  const mixedWav = path.join(tmpDir, 'mixed_audio.wav');
  const mixRes = mixAudio({
    voRawPath: voRaw,
    musicMood: 'upbeat',
    musicDir: config.musicDir,
    durationSec: timing.durationSec,
    voNormPath: path.join(tmpDir, 'vo_norm.wav'),
    outWavPath: mixedWav,
    workDir: tmpDir
  });
  assert.ok(fs.existsSync(mixRes.outWavPath));
  console.log(`  OK: Audio timing (${timing.method}) + LUFS/sidechain ducking (${mixRes.musicSource}) verified.`);

  console.log('=== [5/6] Rendering 2.0s pixel-explainer test scene + frame-resume check ===');
  const sceneDir = path.join(tmpDir, 'scene');
  fs.mkdirSync(sceneDir, { recursive: true });
  fs.writeFileSync(path.join(sceneDir, 'timing.json'), JSON.stringify(timing, null, 2));

  // Minimal real WebGL + Three.js + dynamicUtils.js smoke test scene (120 frames @ 60fps = 2.0s)
  const testHtml = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;background:#09112d;">
<canvas id="stage" width="270" height="480"></canvas>
<script type="importmap">
{
  "imports": {
    "three": "/node_modules/three/build/three.module.js"
  }
}
</script>
<script type="module">
  import * as THREE from 'three';
  import {
    computeTimelineFromTiming,
    buildDynamicSpeedLadder,
    drawPixelVoiceoverCaption
  } from '/pixel-explainer/dynamicUtils.js';
  import { createPixelPipeline } from '/pixel-explainer/pixelPost.js';
  import { drawWorkshopHUD } from '/pixel-explainer/hud.js';

  const timing = await (await fetch('./timing.json')).json();
  const tl = computeTimelineFromTiming(timing, 60, 120);
  const ladder = buildDynamicSpeedLadder(tl.totalBeats, 1280);

  const canvas = document.getElementById('stage');
  const ctx2d = canvas.getContext('2d');
  ctx2d.imageSmoothingEnabled = false;

  const glCanvas = document.createElement('canvas');
  glCanvas.width = 270;
  glCanvas.height = 480;
  const renderer = new THREE.WebGLRenderer({
    canvas: glCanvas,
    antialias: false,
    preserveDrawingBuffer: true
  });
  renderer.setPixelRatio(1);
  renderer.setSize(270, 480, false);
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#09112d');
  const camera = new THREE.PerspectiveCamera(40, 270 / 480, 0.2, 30.0);
  camera.position.set(0, 0.8, 4.5);
  camera.lookAt(0, 0, 0);

  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 1.2, 1.2),
    new THREE.MeshToonMaterial({ color: '#fcc121' })
  );
  scene.add(cube);
  const light = new THREE.DirectionalLight('#ffffff', 2.2);
  light.position.set(3, 5, 4);
  scene.add(light);
  scene.add(new THREE.AmbientLight('#4455aa', 0.8));

  const pipe = createPixelPipeline(renderer, 270, 480);
  const hudCanvas = document.createElement('canvas');
  hudCanvas.width = 270;
  hudCanvas.height = 480;
  const hudCtx = hudCanvas.getContext('2d');
  hudCtx.imageSmoothingEnabled = false;

  window.ENGINE_META = {
    width: 1080,
    height: 1920,
    fps: 60,
    totalFrames: tl.totalFrames,
    pixelUpscale: true,
    internalWidth: 270,
    internalHeight: 480
  };

  window.renderFrame = function (frameIndex) {
    const t = frameIndex / 60;
    const beat = t * 2;
    const step = ladder.getStepForBeat(beat);
    cube.rotation.y = (frameIndex / tl.totalFrames) * Math.PI * 2;
    cube.rotation.x = Math.sin(t * 2) * 0.25;
    pipe.render(scene, camera, { flash: 0 });
    ctx2d.clearRect(0, 0, 270, 480);
    ctx2d.drawImage(glCanvas, 0, 0);
    drawWorkshopHUD(hudCtx, {
      speedLabel: step.label,
      rpm: Math.round(1280 / step.slow),
      unitLabel: 'P/M',
      rpmDigits: 4,
      meterLit: step.meter,
      x2Event: null,
      title: {
        segments: [{ text: 'SMOKE TEST', color: '#0c0b22' }],
        chapterNum: null,
        typedChars: 10,
        subline: 'VOICEOVER SYNC',
        sublineTyped: 14
      },
      labels: [],
      realSpeedStamp: null
    });
    ctx2d.drawImage(hudCanvas, 0, 0);
    drawPixelVoiceoverCaption(ctx2d, timing, t, 398);
  };

  window.renderFrame(0);
  window.__ENGINE_READY__ = true;
</script>
</body>
</html>`;
  fs.writeFileSync(path.join(sceneDir, 'index.html'), testHtml, 'utf8');

  const framesDir = path.join(tmpDir, 'frames');
  fs.mkdirSync(framesDir, { recursive: true });
  // Simulate pre-existing 30 captured frames before crash recovery
  const dummyPng = Buffer.alloc(600, 1);
  for (let i = 0; i < 30; i++) {
    fs.writeFileSync(path.join(framesDir, `f_${String(i).padStart(5, '0')}.png`), dummyPng);
  }
  assert.equal(findResumeFrameIndex(framesDir, 120), 29, 'Resume must rewind 1 safety frame');
  // Clear fake PNG bytes before actual Chromium capture so FFmpeg encodes real pixels
  fs.rmSync(framesDir, { recursive: true, force: true });

  const pixelStyle = resolveStyle('pixel-explainer-reels');
  const videoOnly = path.join(tmpDir, 'video_only.mp4');
  const { meta } = await renderSceneFramesAndEncode({
    rootDir: config.rootDir,
    sceneHtmlPath: path.join(sceneDir, 'index.html'),
    framesDir,
    videoOnlyPath: videoOnly,
    styleConfig: pixelStyle,
    chromiumPath: config.chromiumPath
  });

  const finalMp4 = path.join(tmpDir, 'final999.mp4');
  muxFinalVideo(videoOnly, mixedWav, finalMp4);
  const qa = generateQaArtifacts(finalMp4, meta, tmpDir);

  assert.ok(fs.existsSync(finalMp4));
  assert.ok(fs.existsSync(qa.contactSheetPath));
  assert.ok(fs.existsSync(qa.zoomPath));

  const probe = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', finalMp4], {
      encoding: 'utf8'
    })
  );
  const vStream = probe.streams.find((s) => s.codec_type === 'video');
  const aStream = probe.streams.find((s) => s.codec_type === 'audio');
  assert.equal(vStream.width, 1080);
  assert.equal(vStream.height, 1920);
  assert.equal(vStream.r_frame_rate, '60/1');
  assert.equal(aStream.codec_name, 'aac');
  console.log(`  OK: Final MP4 (${vStream.width}x${vStream.height}, ${vStream.r_frame_rate} fps, ${Number(probe.format.duration).toFixed(2)}s) + contact sheet + 4x zoom verified.`);

  console.log('=== [6/6] Cleaning up smoke-test directory ===');
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('ALL PIPELINE CHECKS PASSED.');
}

main().catch((err) => {
  console.error('PIPELINE TEST FAILED:', err);
  process.exit(1);
});
