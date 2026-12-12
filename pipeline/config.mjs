import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

function resolveFromRoot(val, fallback) {
  const raw = (val || fallback || '').trim();
  if (!raw) return '';
  return path.isAbsolute(raw) ? raw : path.resolve(ROOT_DIR, raw);
}

export function loadConfig() {
  return {
    rootDir: ROOT_DIR,
    credentialsPath: resolveFromRoot(process.env.GOOGLE_CREDENTIALS_PATH, './credentials.json'),
    spreadsheetId: (process.env.SPREADSHEET_ID || '1sC7GjpUDwu1umWos_C7chJ3ejP1ZR5gIwvmmn7lnK0U').trim(),
    sheetTabName: (process.env.SHEET_TAB_NAME || 'Antigravity videos').trim(),
    sheetGid: (process.env.SHEET_GID || '1318637515').trim(),
    driveParentFolderId: (process.env.DRIVE_PARENT_FOLDER_ID || '1xNg6K8erGbzHjegBqZd3bbblqHgRQsLo').trim(),
    driveVoiceoversFolderId: (process.env.DRIVE_VOICEOVERS_FOLDER_ID || '1Q_alAuRRoxKN0kNuB_SNwtTuYqnAbi0o').trim(),
    driveOutputFolderId: (process.env.DRIVE_OUTPUT_FOLDER_ID || '1LINDT460mA9_qvR0hCuBqmarIBygJ7tc').trim(),
    pollIntervalSeconds: Math.max(5, Number(process.env.POLL_INTERVAL_SECONDS || 60)),
    quotaBufferMinutes: Math.max(1, Number(process.env.QUOTA_BUFFER_MINUTES || 10)),
    quotaFallbackMinutes: Math.max(1, Number(process.env.QUOTA_FALLBACK_MINUTES || 15)),
    agyCliBin: (process.env.AGY_CLI_BIN || 'agy').trim(),
    chromiumPath: (process.env.CHROMIUM_PATH || '').trim(),
    pythonBin: (process.env.PYTHON_BIN || '').trim(),
    whisperModel: (process.env.WHISPER_MODEL || 'tiny').trim(),
    musicDir: resolveFromRoot(process.env.MUSIC_DIR, './assets/music'),
    jobsDir: resolveFromRoot(process.env.JOBS_DIR, './jobs'),
    stateFile: resolveFromRoot(process.env.STATE_FILE, './state.json'),
    maxQaRetries: Math.max(0, Number(process.env.MAX_QA_RETRIES ?? 1)),
    cleanupFramesOnDone: String(process.env.CLEANUP_FRAMES_ON_DONE || 'true').toLowerCase() !== 'false'
  };
}

function walkForBinary(dir, targetNames) {
  if (!dir || !fs.existsSync(dir)) return null;
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isFile() && targetNames.includes(entry.name)) {
        return full;
      }
      if (entry.isDirectory()) {
        const found = walkForBinary(full, targetNames);
        if (found) return found;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function findChromium(explicitPath = '') {
  const candidates = [
    explicitPath,
    process.env.CHROMIUM_PATH,
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  ].filter(Boolean);

  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }

  // Search Playwright / Puppeteer local browser caches if installed on Linux ARM64
  const home = os.homedir();
  const cacheDirs = [
    path.join(home, '.cache', 'ms-playwright'),
    path.join(home, '.cache', 'puppeteer'),
    '/root/.cache/ms-playwright',
    '/root/.cache/puppeteer'
  ];
  for (const cd of cacheDirs) {
    const found = walkForBinary(cd, ['chrome', 'chromium', 'headless_shell', 'chrome.exe']);
    if (found) return found;
  }

  // Try `which` on POSIX
  if (process.platform !== 'win32') {
    for (const name of ['chromium', 'chromium-browser', 'google-chrome']) {
      try {
        const res = execFileSync('which', [name], { encoding: 'utf8' }).trim();
        if (res && fs.existsSync(res)) return res;
      } catch {
        // continue
      }
    }
  }

  throw new Error('Chromium/Chrome executable not found. Set CHROMIUM_PATH in .env or run setup_vps.sh.');
}

export function findPython(explicitPath = '') {
  const candidates = [
    explicitPath,
    process.env.PYTHON_BIN,
    path.join(ROOT_DIR, '.venv', 'bin', 'python'),
    path.join(ROOT_DIR, '.venv', 'bin', 'python3'),
    path.join(ROOT_DIR, '.venv', 'Scripts', 'python.exe')
  ].filter(Boolean);

  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }

  for (const bin of process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python']) {
    try {
      execFileSync(bin, ['--version'], { stdio: 'ignore' });
      return bin;
    } catch {
      // continue
    }
  }
  throw new Error('Python 3 executable not found.');
}

/**
 * Finds a cross-platform TrueType font for FFmpeg drawtext filter and returns escaped path.
 */
export function findFontFile() {
  const candidates = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf',
    'C:\\Windows\\Fonts\\arial.ttf',
    'C:\\Windows\\Fonts\\consola.ttf'
  ];
  for (const f of candidates) {
    if (fs.existsSync(f)) {
      return f;
    }
  }
  return null;
}

export function escapeFfmpegFilterPath(p) {
  return String(p).replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}
