import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

export class QuotaExhaustedError extends Error {
  constructor(wakeUpAtMs, rawReason) {
    super(`Gemini AI Pro quota exhausted until ${new Date(wakeUpAtMs).toISOString()}: ${rawReason}`);
    this.name = 'QuotaExhaustedError';
    this.wakeUpAtMs = wakeUpAtMs;
    this.rawReason = rawReason;
  }
}

const QUOTA_PATTERNS = [
  /429/i,
  /RESOURCE_EXHAUSTED/i,
  /quota/i,
  /rate[\s_-]?limit/i,
  /credit[s]?\s*(exhausted|depleted|empty|used|reached|exceeded)/i,
  /usage\s+limit/i,
  /too\s+many\s+requests/i,
  /try\s+again\s+in/i,
  /refill/i
];

export function isQuotaError(exitCode, stdout = '', stderr = '') {
  if (exitCode === 0) return false;
  const combined = `${stdout}\n${stderr}`;
  return QUOTA_PATTERNS.some((rx) => rx.test(combined));
}

function parseTimestampValue(val, nowMs) {
  if (val == null) return null;
  if (typeof val === 'number' && Number.isFinite(val)) {
    // Heuristic: > 1e12 = epoch ms, > 1e9 = epoch sec, otherwise relative seconds
    if (val > 1e12) return val;
    if (val > 1e9) return val * 1000;
    if (val > 0 && val < 30 * 86400) return nowMs + val * 1000;
    return null;
  }
  const str = String(val).trim();
  if (!str) return null;

  // Match relative durations like "2h 15m", "45m 10s", "120s"
  const relMatch = str.match(/^(?:(\d+)\s*h(?:ours?)?)?\s*(?:(\d+)\s*m(?:in(?:utes?)?)?)?\s*(?:(\d+)\s*s(?:ec(?:onds?)?)?)?$/i);
  if (relMatch && (relMatch[1] || relMatch[2] || relMatch[3])) {
    const h = Number(relMatch[1] || 0);
    const m = Number(relMatch[2] || 0);
    const s = Number(relMatch[3] || 0);
    const totalSec = h * 3600 + m * 60 + s;
    if (totalSec > 0) return nowMs + totalSec * 1000;
  }

  const parsed = Date.parse(str);
  if (!Number.isNaN(parsed) && parsed > nowMs - 60_000) {
    return parsed;
  }
  return null;
}

function findResetTimeInObject(obj, nowMs) {
  if (!obj || typeof obj !== 'object') return null;

  const preferredKeys = [
    'reset_at', 'resetAt', 'reset_time', 'resetTime',
    'next_reset', 'nextReset', 'resets_at', 'resetsAt',
    'quota_reset', 'quotaReset', 'retry_after', 'retryAfter',
    'resets_in_seconds', 'reset_in_seconds', 'resetInSeconds', 'resetIn'
  ];

  const queue = [obj];
  const candidates = [];

  while (queue.length > 0) {
    const cur = queue.shift();
    if (!cur || typeof cur !== 'object') continue;
    for (const [k, v] of Object.entries(cur)) {
      if (v && typeof v === 'object') {
        queue.push(v);
      } else if (preferredKeys.includes(k) || /reset|retry|refill/i.test(k)) {
        const ts = parseTimestampValue(v, nowMs);
        if (ts && ts > nowMs) {
          candidates.push(ts);
        }
      }
    }
  }

  if (candidates.length === 0) return null;
  // Pick the earliest upcoming reset timestamp > now
  candidates.sort((a, b) => a - b);
  return candidates[0];
}

/**
 * Parses `agy usage --output-format json` (or raw text) and returns exact wakeup timestamp:
 * reset_time + bufferMinutes (10 min), or fallback now + fallbackMinutes (15 min).
 */
export function parseQuotaResetMs(usageOutput, bufferMinutes = 10, fallbackMinutes = 15, nowMs = Date.now()) {
  const text = String(usageOutput || '').trim();
  const bufferMs = bufferMinutes * 60_000;
  const fallbackWake = nowMs + fallbackMinutes * 60_000;

  if (!text) return fallbackWake;

  try {
    const parsed = JSON.parse(text);
    const resetMs = findResetTimeInObject(parsed, nowMs);
    if (resetMs && resetMs > nowMs) {
      return resetMs + bufferMs;
    }
  } catch {
    // Also try scanning for ISO timestamp or duration phrase inside text
    const isoMatch = text.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/);
    if (isoMatch) {
      const ts = Date.parse(isoMatch[0]);
      if (!Number.isNaN(ts) && ts > nowMs) {
        return ts + bufferMs;
      }
    }
    const hmMatch = text.match(/(?:reset[s]?\s+in|try\s+again\s+in)\s+(\d+\s*h(?:\s*\d+\s*m)?|\d+\s*m(?:\s*\d+\s*s)?|\d+\s*s)/i);
    if (hmMatch) {
      const ts = parseTimestampValue(hmMatch[1], nowMs);
      if (ts && ts > nowMs) {
        return ts + bufferMs;
      }
    }
  }

  return fallbackWake;
}

export function queryAgyUsageResetMs(config) {
  let raw = '';
  try {
    raw = execFileSync(config.agyCliBin, ['usage', '--output-format', 'json'], {
      encoding: 'utf8',
      timeout: 30_000,
      stdio: ['ignore', 'pipe', 'pipe']
    });
  } catch (err) {
    raw = `${err.stdout || ''}\n${err.stderr || ''}`;
  }
  return {
    wakeUpAtMs: parseQuotaResetMs(raw, config.quotaBufferMinutes, config.quotaFallbackMinutes),
    rawUsage: raw.slice(0, 800)
  };
}

/**
 * Invokes `agy -p <prompt> --dangerously-skip-permissions --output-format stream-json`.
 * Throws QuotaExhaustedError if consumer quota is exhausted.
 */
export async function runAgyPrompt(promptText, config, { cwd, logPath, timeoutMs = 20 * 60_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      config.agyCliBin,
      ['-p', promptText, '--dangerously-skip-permissions', '--output-format', 'stream-json'],
      {
        cwd: cwd || config.rootDir,
        env: process.env,
        stdio: ['ignore', 'pipe', 'pipe']
      }
    );

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Failed to spawn "${config.agyCliBin}": ${err.message}`));
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      if (logPath) {
        fs.mkdirSync(path.dirname(logPath), { recursive: true });
        fs.writeFileSync(logPath, `EXIT: ${code}\n--- STDERR ---\n${stderr}\n--- STDOUT ---\n${stdout}\n`, 'utf8');
      }

      if (timedOut) {
        return reject(new Error(`agy timed out after ${Math.round(timeoutMs / 1000)}s`));
      }

      if (isQuotaError(code, stdout, stderr)) {
        const { wakeUpAtMs } = queryAgyUsageResetMs(config);
        const snippet = (stderr || stdout).slice(-400).trim();
        return reject(new QuotaExhaustedError(wakeUpAtMs, snippet));
      }

      if (code !== 0) {
        return reject(new Error(`agy exited with code ${code}: ${(stderr || stdout).slice(-500).trim()}`));
      }

      resolve({ code, stdout, stderr });
    });
  });
}

export function buildGenScenePrompt({ job, styleConfig, jobDir, rootDir, qaFeedback = null }) {
  const relJobDir = path.relative(rootDir, jobDir).replace(/\\/g, '/');
  const relPrompt = path.relative(rootDir, styleConfig.promptPath).replace(/\\/g, '/');
  const relRefs = path.relative(rootDir, styleConfig.refsDir).replace(/\\/g, '/');
  const relAddendum = 'styles/VOICEOVER_ADDENDUM.md';

  const refs = fs.existsSync(styleConfig.refsDir)
    ? fs.readdirSync(styleConfig.refsDir).filter((f) => /\.(png|jpg|jpeg|webp)$/i.test(f)).sort().slice(0, 8)
    : [];

  return [
    `You are executing inside the unattended cloud video pipeline at workspace "${rootDir}".`,
    ``,
    `1. READ FIRST (mandatory):`,
    `   - Read "${relPrompt}" completely.`,
    `   - Read "${relAddendum}" completely (sets MODE=USER_RECORDED_VOICE, PIXEL_CAPTIONS=ON, and skips interactive pauses / external APIs / separate pilot renders).`,
    `   - Inspect representative reference stills in "${relRefs}" (especially: ${refs.join(', ') || 'all images in folder'}).`,
    `   - Read "${relJobDir}/job.json" and "${relJobDir}/timing.json".`,
    ``,
    `2. VIDEO BRIEF & ACTIVE OVERRIDE FLAGS:`,
    `   - ID: ${job.id}`,
    `   - MODE: USER_RECORDED_VOICE (already recorded & verified by pipeline; do NOT substitute TTS or MUSIC_ONLY)`,
    styleConfig.id === 'pixel-explainer-reels'
      ? `   - PIXEL_CAPTIONS: ON (render ALL-CAPS 4px-grid pixel captions via /pixel-explainer/dynamicUtils.js at y=398)`
      : null,
    `   - RENDER_PILOT: SKIP (the pipeline executes RENDER_FRAMES, MIX_AUDIO, and QA_CHECK automatically after GEN_SCENE)`,
    `   - Style ID: ${styleConfig.id} (${styleConfig.displayName})`,
    `   - Target Resolution & FPS: ${styleConfig.width}x${styleConfig.height} @ ${styleConfig.fps} fps` +
      (styleConfig.pixelUpscale ? ` (render natively at ${styleConfig.internalWidth}x${styleConfig.internalHeight} when "?lowres=1", no AA)` : ''),
    `   - Topic: ${job.topic}`,
    `   - Script: ${job.script || '(follow voiceover in timing.json)'}`,
    ``,
    qaFeedback
      ? `3. PREVIOUS QA DEFECTS TO FIX:\n${qaFeedback}\n\nFix every defect cleanly while preserving audio sync.\n`
      : '',
    `4. DELIVERABLE REQUIREMENT:`,
    `   - Write a deterministic, code-only Three.js + Canvas2D scene at "${relJobDir}/scene/index.html" (plus modular JS helpers in "${relJobDir}/scene/" as needed).`,
    `   - Load Three.js from "/node_modules/three/build/three.module.js" via importmap (never CDN URLs).`,
    `   - Expose <canvas id="stage">, window.ENGINE_META, window.renderFrame(frameIndex), and window.__ENGINE_READY__ = true per "${relAddendum}".`,
    `   - Exact duration: totalFrames = Math.ceil(timing.durationSec * ${styleConfig.fps}). Lock cuts, reveals, and captions directly to timing.json word/segment timestamps.`,
    `   - Do NOT invent external API calls, render separate pilot MP4s, or wait for user input. Finish cleanly.`
  ].filter((x) => x !== null && x !== '').join('\n');
}

export function buildQaPrompt({ job, styleConfig, contactSheetPath, zoomPath, qaReportPath, rootDir }) {
  const relSheet = path.relative(rootDir, contactSheetPath).replace(/\\/g, '/');
  const relZoom = zoomPath ? path.relative(rootDir, zoomPath).replace(/\\/g, '/') : null;
  const relReport = path.relative(rootDir, qaReportPath).replace(/\\/g, '/');

  return [
    `Inspect "${relSheet}"${relZoom ? ` and "${relZoom}"` : ''} for video job #${job.id} (${styleConfig.displayName}).`,
    `Check for:`,
    `1. Empty/black frames, WebGL shader errors, or missing geometry.`,
    `2. Clipped or overlapping captions/HUD elements or focal objects cropped out of frame.`,
    styleConfig.pixelUpscale ? `3. Verify "${relZoom}" shows crisp 4x4 hard pixel blocks with zero anti-aliasing.` : `3. Consistent camera composition and readable text across the sheet.`,
    ``,
    `Write strict JSON to "${relReport}" with exact schema:`,
    `{ "pass": true|false, "issues": ["..."], "fixInstructions": "..." }`,
    `Only set "pass": false for clear visual defects (cropped subject, unreadable overlapping text, blank frames, or broken pixel grid).`
  ].join('\n');
}
