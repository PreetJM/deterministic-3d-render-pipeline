import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { findChromium, findFontFile, escapeFfmpegFilterPath } from './config.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function startStaticServer(rootDir) {
  const server = http.createServer((req, res) => {
    const cleanUrl = decodeURIComponent((req.url || '/').split('?')[0]);
    if (cleanUrl === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    const rel = cleanUrl.replace(/^\/+/, '');
    const filePath = path.resolve(rootDir, rel);
    if (!filePath.startsWith(path.resolve(rootDir))) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function getBrowserArgs() {
  const args = [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--disable-gpu-sandbox',
    '--mute-audio',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader'
  ];
  return args;
}

/**
 * Finds highest contiguous valid PNG frame index in framesDir so crashed jobs resume cleanly.
 * Backs up 1 frame to protect against half-written PNGs during hard shutdown.
 */
export function findResumeFrameIndex(framesDir, totalFrames) {
  if (!fs.existsSync(framesDir)) return 0;
  let lastValid = -1;
  for (let i = 0; i < totalFrames; i++) {
    const f = path.join(framesDir, `f_${String(i).padStart(5, '0')}.png`);
    if (!fs.existsSync(f)) break;
    const st = fs.statSync(f);
    if (st.size < 256) break;
    lastValid = i;
  }
  if (lastValid <= 0) return 0;
  return lastValid; // Re-render the last existing frame too (safety against truncation)
}

/**
 * Deterministically renders scene frames with frame-level resume, closes Chromium to free RAM,
 * and encodes video_only.mp4 via FFmpeg (nearest-neighbour 4x upscale when pixelUpscale=true).
 */
export async function renderSceneFramesAndEncode({
  rootDir,
  sceneHtmlPath,
  framesDir,
  videoOnlyPath,
  styleConfig,
  chromiumPath = '',
  onProgress = null
}) {
  fs.mkdirSync(framesDir, { recursive: true });
  fs.mkdirSync(path.dirname(videoOnlyPath), { recursive: true });

  const relSceneUrl = path.relative(rootDir, sceneHtmlPath).replace(/\\/g, '/');
  const isPixel = Boolean(styleConfig?.pixelUpscale);
  const query = isPixel ? '?export=1&lowres=1' : '?export=1';

  const { server, port } = await startStaticServer(rootDir);
  const browser = await puppeteer.launch({
    executablePath: findChromium(chromiumPath),
    headless: 'new',
    args: getBrowserArgs()
  });

  let meta;
  try {
    const page = await browser.newPage();
    const viewW = isPixel ? (styleConfig.internalWidth || 270) : (styleConfig.width || 1080);
    const viewH = isPixel ? (styleConfig.internalHeight || 480) : (styleConfig.height || 1920);
    await page.setViewport({ width: viewW, height: viewH, deviceScaleFactor: 1 });

    page.on('console', (m) => {
      if (m.type() === 'error') console.error('[SCENE PAGE ERROR]', m.text());
    });
    let fatalPageError = null;
    page.on('pageerror', (e) => {
      fatalPageError = e.message;
      console.error('[SCENE PAGE EXCEPTION]', e.message);
    });

    const url = `http://127.0.0.1:${port}/${relSceneUrl}${query}`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(
      () => window.__ENGINE_READY__ === true || window.__ENGINE_ERROR__ != null,
      { timeout: 120000 }
    );
    if (fatalPageError) {
      throw new Error(`Scene threw pageerror during startup: ${fatalPageError}`);
    }

    meta = await page.evaluate(() => window.ENGINE_META);
    if (!meta || !meta.totalFrames || !meta.fps) {
      throw new Error(`Scene at ${sceneHtmlPath} returned invalid ENGINE_META: ${JSON.stringify(meta)}`);
    }

    const canvas = await page.$('#stage');
    if (!canvas) {
      throw new Error(`Scene at ${sceneHtmlPath} is missing <canvas id="stage">`);
    }

    const startFrame = findResumeFrameIndex(framesDir, meta.totalFrames);
    if (startFrame > 0) {
      console.log(`[render] Resuming from frame ${startFrame}/${meta.totalFrames}`);
    } else {
      console.log(`[render] Rendering ${meta.totalFrames} frames @ ${meta.fps} fps (${viewW}x${viewH})...`);
    }

    for (let i = startFrame; i < meta.totalFrames; i++) {
      await page.evaluate((idx) => window.renderFrame(idx), i);
      const outFrame = path.join(framesDir, `f_${String(i).padStart(5, '0')}.png`);
      const tmpFrame = `${outFrame}.tmp.png`;
      await canvas.screenshot({ path: tmpFrame, type: 'png' });
      fs.renameSync(tmpFrame, outFrame);

      if (i % 60 === 0 || i === meta.totalFrames - 1) {
        console.log(`[render] Captured frame ${i + 1}/${meta.totalFrames}`);
        if (onProgress) onProgress(i + 1, meta.totalFrames);
      }
    }
  } finally {
    await browser.close();
    server.close();
  }

  // Encode AFTER browser closes to ensure zero RAM contention on 12 GB ARM64 VPS
  const outW = meta.width || styleConfig.width || 1080;
  const outH = meta.height || styleConfig.height || 1920;
  const useNeighbor = Boolean(meta.pixelUpscale ?? styleConfig.pixelUpscale);

  const tmpVideo = `${videoOnlyPath}.tmp.mp4`;
  const ffArgs = [
    '-y',
    '-framerate', String(meta.fps),
    '-i', path.join(framesDir, 'f_%05d.png')
  ];
  if (useNeighbor) {
    ffArgs.push('-vf', `scale=${outW}:${outH}:flags=neighbor`);
  }
  ffArgs.push(
    '-c:v', 'libx264',
    '-profile:v', 'high',
    '-preset', 'fast',
    '-threads', '2',
    '-x264-params', 'rc-lookahead=20',
    '-pix_fmt', 'yuv420p',
    '-crf', '16',
    tmpVideo
  );

  execFileSync('ffmpeg', ffArgs, { stdio: 'inherit' });
  fs.renameSync(tmpVideo, videoOnlyPath);
  return { meta, videoOnlyPath };
}

/**
 * Muxes videoOnlyPath + mixedAudioPath into final MP4 (-c:v copy, AAC 192k, faststart).
 */
export function muxFinalVideo(videoOnlyPath, mixedAudioPath, finalMp4Path) {
  fs.mkdirSync(path.dirname(finalMp4Path), { recursive: true });
  const tmpOut = `${finalMp4Path}.tmp.mp4`;
  execFileSync('ffmpeg', [
    '-y',
    '-i', videoOnlyPath,
    '-i', mixedAudioPath,
    '-c:v', 'copy',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-movflags', '+faststart',
    '-shortest',
    tmpOut
  ], { stdio: 'inherit' });
  fs.renameSync(tmpOut, finalMp4Path);
  return finalMp4Path;
}

/**
 * Generates contact_sheet.jpg (and zoom4x.png for pixel-art reels) for visual QA.
 */
export function generateQaArtifacts(finalMp4Path, meta, jobDir) {
  const fps = meta?.fps || 30;
  const totalFrames = meta?.totalFrames || fps * 10;
  const maxTiles = 36;
  const step = Math.max(1, Math.ceil(totalFrames / maxTiles));
  const numTiles = Math.ceil(totalFrames / step);
  const cols = numTiles <= 16 ? 4 : numTiles <= 25 ? 5 : 6;
  const rows = Math.ceil(numTiles / cols);

  const isWide = (meta?.width || 1080) > (meta?.height || 1920);
  const tileW = isWide ? 320 : 180;
  const tileH = isWide ? Math.round((tileW * (meta.height || 1080)) / (meta.width || 1920)) : 320;
  const scaleFlags = meta?.pixelUpscale ? ':flags=neighbor' : '';

  const fontFile = findFontFile();
  const drawTextExpr = fontFile
    ? `,drawtext=fontfile='${escapeFfmpegFilterPath(fontFile)}':text='%{pts\\:hms}':x=6:y=6:fontsize=16:fontcolor=white:box=1:boxcolor=black@0.65`
    : '';

  const contactSheetPath = path.join(jobDir, 'contact_sheet.jpg');
  execFileSync('ffmpeg', [
    '-y',
    '-i', finalMp4Path,
    '-vf', `select='not(mod(n\\,${step}))',scale=${tileW}:${tileH}${scaleFlags}${drawTextExpr},tile=${cols}x${rows}`,
    '-frames:v', '1',
    '-q:v', '3',
    contactSheetPath
  ], { stdio: 'inherit' });

  let zoomPath = null;
  if (meta?.pixelUpscale) {
    zoomPath = path.join(jobDir, 'zoom4x.png');
    const zoomFrame = Math.min(totalFrames - 1, Math.floor(totalFrames * 0.45));
    const w = meta.width || 1080;
    const h = meta.height || 1920;
    const cw = 270;
    const ch = 270;
    const cx = Math.max(0, Math.floor((w - cw) / 2));
    const cy = Math.max(0, Math.floor((h - ch) / 2));
    execFileSync('ffmpeg', [
      '-y',
      '-i', finalMp4Path,
      '-vf', `select='eq(n\\,${zoomFrame})',crop=${cw}:${ch}:${cx}:${cy},scale=1080:1080:flags=neighbor`,
      '-frames:v', '1',
      zoomPath
    ], { stdio: 'inherit' });
  }

  return { contactSheetPath, zoomPath };
}
