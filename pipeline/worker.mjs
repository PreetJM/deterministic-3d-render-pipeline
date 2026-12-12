import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadConfig, findPython } from './config.mjs';
import {
  loadRootState,
  saveRootState,
  getJobDir,
  loadJobState,
  initJobState,
  saveJobState,
  getNextStage,
  markStageDone,
  clearStagesFrom
} from './state.mjs';
import { createGoogleClients, VoiceoverLookupError } from './google_client.mjs';
import { mixAudio } from './mix_audio.mjs';
import { renderSceneFramesAndEncode, muxFinalVideo, generateQaArtifacts } from './render_frames.mjs';
import {
  runAgyPrompt,
  buildGenScenePrompt,
  buildQaPrompt,
  QuotaExhaustedError
} from './agy_runner.mjs';
import { resolveStyle, validateStylePack } from '../styles/registry.mjs';

const args = process.argv.slice(2);
const RUN_ONCE = args.includes('--once');
let SHUTTING_DOWN = false;

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    console.log(`[worker] Received ${sig}, stopping gracefully after current atomic step...`);
    SHUTTING_DOWN = true;
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function sleepInterruptible(totalMs, label) {
  const end = Date.now() + totalMs;
  while (!SHUTTING_DOWN && Date.now() < end) {
    const rem = end - Date.now();
    if (rem > 60_000 && label) {
      console.log(`[worker] ${label} — ${Math.ceil(rem / 60_000)}m remaining...`);
    }
    await sleep(Math.min(rem, 60_000));
  }
}

async function processJob(config, google, jobDir, jobState) {
  let state = jobState;
  const styleConfig = resolveStyle(state.styleId || state.style);
  if (!styleConfig) {
    throw new Error(`INVALID_STYLE: Unknown style "${state.style}"`);
  }

  while (!SHUTTING_DOWN) {
    const stage = getNextStage(state);
    if (!stage) {
      console.log(`[job ${state.id}] All stages completed.`);
      return 'DONE';
    }

    console.log(`[job ${state.id}] Running checkpoint: ${stage}`);

    if (stage === 'FETCH_VO') {
      const ext = path.extname(state.voiceover_file || '') || '.mp3';
      const voRawPath = path.join(jobDir, `vo_raw${ext}`);
      const dl = await google.findAndDownloadVoiceover(state.voiceover_file, voRawPath);
      console.log(`[job ${state.id}] Downloaded ${dl.name} (${dl.sizeBytes} bytes)`);
      state = markStageDone(jobDir, state, 'FETCH_VO', {
        artifacts: { ...state.artifacts, voRawPath }
      });
    } else if (stage === 'ANALYZE_TIMING') {
      const pyBin = findPython(config.pythonBin);
      const timingPath = path.join(jobDir, 'timing.json');
      const scriptPath = path.join(jobDir, 'script.txt');
      fs.writeFileSync(scriptPath, state.script || '', 'utf8');

      execFileSync(
        pyBin,
        [
          path.join(config.rootDir, 'pipeline', 'audio_timing.py'),
          '--input', state.artifacts.voRawPath,
          '--output', timingPath,
          '--script', scriptPath,
          '--model', config.whisperModel
        ],
        { stdio: 'inherit' }
      );
      const timing = JSON.parse(fs.readFileSync(timingPath, 'utf8'));
      state = markStageDone(jobDir, state, 'ANALYZE_TIMING', {
        artifacts: { ...state.artifacts, timingPath, durationSec: timing.durationSec }
      });
    } else if (stage === 'GEN_SCENE') {
      const sceneDir = path.join(jobDir, 'scene');
      const sceneHtmlPath = path.join(sceneDir, 'index.html');
      fs.mkdirSync(sceneDir, { recursive: true });

      const prompt = buildGenScenePrompt({
        job: state,
        styleConfig,
        jobDir,
        rootDir: config.rootDir,
        qaFeedback: state.qaFeedback || null
      });
      await runAgyPrompt(prompt, config, {
        cwd: config.rootDir,
        logPath: path.join(jobDir, `agy_gen_attempt${state.qaAttempt || 0}.log`)
      });

      if (!fs.existsSync(sceneHtmlPath)) {
        throw new Error(`GEN_SCENE completed without creating ${sceneHtmlPath}`);
      }
      state = markStageDone(jobDir, state, 'GEN_SCENE', {
        artifacts: { ...state.artifacts, sceneHtmlPath }
      });
    } else if (stage === 'RENDER_FRAMES') {
      const framesDir = path.join(jobDir, 'frames');
      const videoOnlyPath = path.join(jobDir, 'video_only.mp4');
      const { meta } = await renderSceneFramesAndEncode({
        rootDir: config.rootDir,
        sceneHtmlPath: state.artifacts.sceneHtmlPath,
        framesDir,
        videoOnlyPath,
        styleConfig,
        chromiumPath: config.chromiumPath,
        onProgress: (done, total) => {
          state = saveJobState(jobDir, { ...state, renderedFrames: done, totalFrames: total });
        }
      });
      state = markStageDone(jobDir, state, 'RENDER_FRAMES', {
        renderedFrames: meta.totalFrames,
        totalFrames: meta.totalFrames,
        artifacts: { ...state.artifacts, framesDir, videoOnlyPath, meta }
      });
    } else if (stage === 'MIX_AUDIO') {
      const timing = JSON.parse(fs.readFileSync(state.artifacts.timingPath, 'utf8'));
      const voNormPath = path.join(jobDir, 'vo_norm.wav');
      const mixedAudioPath = path.join(jobDir, 'mixed_audio.wav');
      const finalName = `final${state.id}.mp4`;
      const finalMp4Path = path.join(jobDir, finalName);

      mixAudio({
        voRawPath: state.artifacts.voRawPath,
        musicMood: state.music_mood,
        musicDir: config.musicDir,
        durationSec: timing.durationSec,
        voNormPath,
        outWavPath: mixedAudioPath,
        workDir: jobDir
      });

      muxFinalVideo(state.artifacts.videoOnlyPath, mixedAudioPath, finalMp4Path);
      const qa = generateQaArtifacts(finalMp4Path, state.artifacts.meta, jobDir);

      state = markStageDone(jobDir, state, 'MIX_AUDIO', {
        artifacts: {
          ...state.artifacts,
          voNormPath,
          mixedAudioPath,
          finalName,
          finalMp4Path,
          contactSheetPath: qa.contactSheetPath,
          zoomPath: qa.zoomPath
        }
      });
    } else if (stage === 'QA_CHECK') {
      const qaReportPath = path.join(jobDir, 'qa_report.json');
      const prompt = buildQaPrompt({
        job: state,
        styleConfig,
        contactSheetPath: state.artifacts.contactSheetPath,
        zoomPath: state.artifacts.zoomPath,
        qaReportPath,
        rootDir: config.rootDir
      });

      await runAgyPrompt(prompt, config, {
        cwd: config.rootDir,
        logPath: path.join(jobDir, `agy_qa_attempt${state.qaAttempt || 0}.log`),
        timeoutMs: 8 * 60_000
      });

      let report = { pass: true, issues: [], fixInstructions: '' };
      if (fs.existsSync(qaReportPath)) {
        try {
          report = JSON.parse(fs.readFileSync(qaReportPath, 'utf8'));
        } catch {
          report = { pass: true, issues: [], fixInstructions: '' };
        }
      }

      if (report.pass === false && (state.qaAttempt || 0) < config.maxQaRetries) {
        const issuesText = Array.isArray(report.issues) ? report.issues.join('; ') : '';
        const feedback = `${issuesText}\n${report.fixInstructions || ''}`.trim();
        console.warn(`[job ${state.id}] QA_CHECK failed (attempt ${state.qaAttempt + 1}), regenerating scene: ${feedback}`);
        if (state.artifacts.framesDir && fs.existsSync(state.artifacts.framesDir)) {
          fs.rmSync(state.artifacts.framesDir, { recursive: true, force: true });
        }
        state = clearStagesFrom(jobDir, state, 'GEN_SCENE', {
          qaAttempt: (state.qaAttempt || 0) + 1,
          qaFeedback: feedback,
          renderedFrames: 0
        });
        continue;
      }

      state = markStageDone(jobDir, state, 'QA_CHECK', {
        artifacts: { ...state.artifacts, qaReportPath, qaPass: Boolean(report.pass !== false) }
      });
    } else if (stage === 'UPLOAD_DRIVE') {
      const uploaded = await google.uploadOrReplaceOutput(
        state.artifacts.finalMp4Path,
        state.artifacts.finalName
      );
      console.log(`[job ${state.id}] Uploaded ${uploaded.name} (fileId=${uploaded.id})`);
      state = markStageDone(jobDir, state, 'UPLOAD_DRIVE', {
        artifacts: { ...state.artifacts, driveFileId: uploaded.id }
      });
    } else if (stage === 'UPDATE_SHEET') {
      await google.updateRow(state.rowNumber, {
        output_file: state.artifacts.finalName,
        error: '',
        status: 'DONE'
      });
      state = markStageDone(jobDir, state, 'UPDATE_SHEET', { status: 'DONE' });

      if (config.cleanupFramesOnDone && state.artifacts.framesDir && fs.existsSync(state.artifacts.framesDir)) {
        fs.rmSync(state.artifacts.framesDir, { recursive: true, force: true });
      }
      return 'DONE';
    }
  }
  return 'INTERRUPTED';
}

async function main() {
  const config = loadConfig();
  const packCheck = validateStylePack();
  if (!packCheck.ok) {
    throw new Error(`Style pack validation failed:\n${packCheck.missing.join('\n')}`);
  }

  fs.mkdirSync(config.jobsDir, { recursive: true });
  fs.mkdirSync(config.musicDir, { recursive: true });

  const google = createGoogleClients(config);
  console.log(`[worker] Started unattended loop (poll=${config.pollIntervalSeconds}s, styles=${packCheck.count})`);

  while (!SHUTTING_DOWN) {
    let rootState = loadRootState(config.stateFile);

    // 1. Honor any active quota refill pause (+10m buffer)
    if (rootState.quotaPausedUntil && rootState.quotaPausedUntil > Date.now()) {
      const waitMs = rootState.quotaPausedUntil - Date.now();
      console.log(`[worker] Quota refill wait active until ${new Date(rootState.quotaPausedUntil).toISOString()}`);
      await sleepInterruptible(waitMs, 'Waiting for Gemini AI Pro credit refill (+buffer)');
      if (SHUTTING_DOWN) break;
      rootState = saveRootState(config.stateFile, { quotaPausedUntil: null, lastQuotaReason: null });
    }

    // 2. Always resume any IN_PROGRESS job first before polling a new row
    let jobDir = null;
    let jobState = null;

    if (rootState.activeJobId) {
      const candidateDir = getJobDir(config.jobsDir, rootState.activeJobId);
      const candidateState = loadJobState(candidateDir);
      if (candidateState && candidateState.status === 'IN_PROGRESS') {
        console.log(`[worker] Resuming incomplete job #${candidateState.id} at stage ${getNextStage(candidateState)}`);
        jobDir = candidateDir;
        jobState = candidateState;
      } else {
        rootState = saveRootState(config.stateFile, { activeJobId: null });
      }
    }

    // 3. Otherwise poll Google Sheet for the first blank/PENDING row
    if (!jobState) {
      let row;
      try {
        row = await google.getNextPendingRow();
      } catch (err) {
        console.error('[worker] Sheet poll failed:', err.message);
        if (RUN_ONCE) throw err;
        await sleepInterruptible(config.pollIntervalSeconds * 1000);
        continue;
      }

      if (!row) {
        if (RUN_ONCE) {
          console.log('[worker] No pending rows (--once exiting cleanly).');
          break;
        }
        await sleepInterruptible(config.pollIntervalSeconds * 1000);
        continue;
      }

      const styleConfig = resolveStyle(row.style);
      if (!styleConfig) {
        console.error(`[worker] Row ${row.rowNumber} (id=${row.id}) invalid style "${row.style}"`);
        await google.updateRow(row.rowNumber, {
          status: 'ERROR',
          error: `INVALID_STYLE: ${row.style}`
        });
        if (RUN_ONCE) break;
        continue;
      }

      // Immediately claim row in Sheet & local state before starting work
      await google.updateRow(row.rowNumber, { status: 'IN_PROGRESS', error: '' });
      jobDir = getJobDir(config.jobsDir, row.id);
      jobState = initJobState(jobDir, row, styleConfig);
      saveRootState(config.stateFile, { activeJobId: String(row.id) });
      console.log(`[worker] Claimed job #${row.id} ("${row.topic}", style=${styleConfig.id})`);
    }

    // 4. Execute job checkpoints with Quota & File-error safety
    try {
      const outcome = await processJob(config, google, jobDir, jobState);
      if (outcome === 'DONE') {
        saveRootState(config.stateFile, { activeJobId: null, quotaPausedUntil: null });
        console.log(`[worker] Job #${jobState.id} finished cleanly.`);
        if (RUN_ONCE) break;
      }
    } catch (err) {
      if (err instanceof QuotaExhaustedError) {
        console.warn(`[worker] ${err.message}`);
        saveRootState(config.stateFile, {
          activeJobId: String(jobState.id),
          quotaPausedUntil: err.wakeUpAtMs,
          lastQuotaReason: err.rawReason
        });
        // Wait cleanly until quota refills + 10m buffer, then loop and resume exact job
        await sleepInterruptible(Math.max(5_000, err.wakeUpAtMs - Date.now()), 'Paused on Gemini AI Pro quota limit');
        continue;
      }

      const errorCode = err instanceof VoiceoverLookupError ? err.code : err.message.slice(0, 300);
      console.error(`[worker] Job #${jobState.id} failed (${errorCode}):`, err.message);

      try {
        await google.updateRow(jobState.rowNumber, {
          status: 'ERROR',
          error: errorCode
        });
      } catch (sheetErr) {
        console.error('[worker] Failed to write ERROR back to Sheet:', sheetErr.message);
      }

      saveJobState(jobDir, { ...loadJobState(jobDir), status: 'ERROR', lastError: errorCode });
      saveRootState(config.stateFile, { activeJobId: null });
      if (RUN_ONCE) break;
    }
  }
}

main().catch((err) => {
  console.error('[worker] Fatal startup error:', err);
  process.exit(1);
});
