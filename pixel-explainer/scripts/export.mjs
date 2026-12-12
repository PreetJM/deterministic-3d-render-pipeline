import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { findChromium, findFontFile, escapeFfmpegFilterPath } from '../../pipeline/config.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wav': 'audio/wav',
  '.png': 'image/png',
  '.jpg': 'image/jpeg'
};

function startServer(rootDir) {
  const server = http.createServer((req, res) => {
    const cleanUrl = decodeURIComponent((req.url || '/').split('?')[0]);
    if (cleanUrl === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    const filePath = path.join(rootDir, cleanUrl === '/' ? 'pixel-explainer/preview.html' : cleanUrl);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      console.error('[404]', cleanUrl);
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

const { server, port } = await startServer(rootDir);
const browser = await puppeteer.launch({
  executablePath: findChromium(),
  headless: 'new',
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--disable-gpu-sandbox',
    '--mute-audio'
  ]
});

try {
  const page = await browser.newPage();
  await page.setViewport({
    width: lowResPipe ? 270 : 1080,
    height: lowResPipe ? 480 : 1920,
    deviceScaleFactor: 1
  });
  page.on('console', (m) => { if (m.type() === 'error') console.error('[PAGE ERROR]', m.text()); });
  page.on('pageerror', (e) => console.error('[PAGE EXCEPTION]', e.message));

  await page.goto(`http://127.0.0.1:${port}/${pagePath}?export=1${lowResPipe ? '&lowres=1' : ''}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60000
  });
  await page.waitForFunction(() => window.__ENGINE_READY__ === true, { timeout: 60000 });

  const meta = await page.evaluate(() => window.ENGINE_META);
  const canvas = await page.$('#stage');

  if (stillsArg) {
    const list = stillsArg.split(',').map((s) => Number(s.trim()));
    const dir = path.join(path.dirname(outVideo), 'pixel_stills');
    fs.mkdirSync(dir, { recursive: true });
    for (const f of list) {
      await page.evaluate((idx) => window.renderFrame(idx), f);
      const p = path.join(dir, `frame_${String(f).padStart(4, '0')}.png`);
      await canvas.screenshot({ path: p, type: 'png' });
      console.log('Saved pixel still:', p);
    }
  } else if (lowResPipe) {
    // Capture tiny 270x480 PNGs cleanly to disk first, close browser, then encode via FFmpeg (zero RAM contention!)
    const tmpDir = path.join(path.dirname(outVideo), '_tmp_frames');
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.mkdirSync(tmpDir, { recursive: true });
    console.log(`Rendering ${meta.totalFrames} native 270x480 frames @ ${meta.fps} fps...`);
    for (let i = 0; i < meta.totalFrames; i++) {
      await page.evaluate((idx) => window.renderFrame(idx), i);
      const frameFile = path.join(tmpDir, `f_${String(i).padStart(5, '0')}.png`);
      await canvas.screenshot({ path: frameFile, type: 'png' });
      if (i % 120 === 0 || i === meta.totalFrames - 1) {
        console.log(`Captured frame ${i + 1}/${meta.totalFrames}`);
      }
    }
    await browser.close();
    server.close();

    console.log(`Encoding ${outVideo} (4x nearest-neighbour -> 1080x1920 @ ${meta.fps} fps)...`);
    const videoOnly = path.join(path.dirname(outVideo), '_tmp_video_only.mp4');
    execFileSync('ffmpeg', [
      '-y',
      '-framerate', String(meta.fps),
      '-i', path.join(tmpDir, 'f_%05d.png'),
      '-vf', 'scale=1080:1920:flags=neighbor',
      '-c:v', 'libx264',
      '-profile:v', 'high',
      '-preset', 'fast',
      '-threads', '2',
      '-x264-params', 'rc-lookahead=20',
      '-pix_fmt', 'yuv420p',
      '-crf', '16',
      videoOnly
    ], { stdio: 'inherit' });

    const hasAudio = audioPath && fs.existsSync(audioPath);
    if (hasAudio) {
      execFileSync('ffmpeg', [
        '-y',
        '-i', videoOnly,
        '-i', audioPath,
        '-c:v', 'copy',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-movflags', '+faststart',
        '-shortest',
        outVideo
      ], { stdio: 'inherit' });
      fs.rmSync(videoOnly, { force: true });
    } else {
      fs.renameSync(videoOnly, outVideo);
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });

    // Generate 1-frame-per-beat contact sheet + 4x zoom crop
    const baseName = path.basename(outVideo, path.extname(outVideo));
    const beatsCount = Math.ceil(meta.totalFrames / 30);
    const cols = beatsCount <= 25 ? 5 : 8;
    const rows = Math.ceil(beatsCount / cols);
    const tileW = cols === 5 ? 270 : 180;
    const tileH = cols === 5 ? 480 : 320;
    const sheetPath = path.join(path.dirname(outVideo), `${baseName}_contact_sheet.jpg`);
    const fontFile = findFontFile();
    const drawTextExpr = fontFile
      ? `,drawtext=fontfile='${escapeFfmpegFilterPath(fontFile)}':text='%{pts\\:hms}':x=6:y=6:fontsize=16:fontcolor=white:box=1:boxcolor=black@0.6`
      : '';
    execFileSync('ffmpeg', [
      '-y',
      '-i', outVideo,
      '-vf', `select='not(mod(n\\,30))',scale=${tileW}:${tileH}:flags=neighbor${drawTextExpr},tile=${cols}x${rows}`,
      '-frames:v', '1',
      '-q:v', '3',
      sheetPath
    ], { stdio: 'inherit' });

    const zoomPath = path.join(path.dirname(outVideo), `${baseName}_zoom4x.png`);
    execFileSync('ffmpeg', [
      '-y',
      '-i', outVideo,
      '-vf', `select='eq(n\\,${zoomFrame})',crop=270:270:360:640,scale=1080:1080:flags=neighbor`,
      '-frames:v', '1',
      zoomPath
    ], { stdio: 'inherit' });
    console.log('Done! Generated MP4 + contact sheet + 4x zoom crop.');
    process.exit(0);
  } else {
    console.log(`Exporting ${meta.totalFrames} frames @ ${meta.fps} fps (1080x1920) -> ${outVideo}`);
    const ffArgs = [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'png',
      '-r', String(meta.fps),
      '-i', '-'
    ];
    const hasAudio = audioPath && fs.existsSync(audioPath);
    if (hasAudio) ffArgs.push('-i', audioPath);

    if (lowResPipe) {
      ffArgs.push('-vf', 'scale=1080:1920:flags=neighbor');
    }
    ffArgs.push(
      '-c:v', 'libx264',
      '-profile:v', 'high',
      '-preset', 'medium',
      '-threads', '6',
      '-pix_fmt', 'yuv420p',
      '-crf', '16',
      '-r', String(meta.fps),
      '-movflags', '+faststart'
    );
    if (hasAudio) ffArgs.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
    ffArgs.push(outVideo);

    const ff = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'inherit', 'inherit'] });

    for (let i = 0; i < meta.totalFrames; i++) {
      await page.evaluate((idx) => window.renderFrame(idx), i);
      const png = await canvas.screenshot({ type: 'png' });
      if (!ff.stdin.write(png)) {
        await new Promise((r) => ff.stdin.once('drain', r));
      }
      if (i % 60 === 0 || i === meta.totalFrames - 1) {
        console.log(`Rendered frame ${i + 1}/${meta.totalFrames}`);
      }
    }
    ff.stdin.end();
    await new Promise((resolve, reject) => {
      ff.on('close', (c) => (c === 0 ? resolve() : reject(new Error(`ffmpeg exited ${c}`))));
    });

    // Generate 1-frame-per-beat contact sheet (every 30 frames = 0.5s = 1 beat @ 120 BPM)
    const baseName = path.basename(outVideo, path.extname(outVideo));
    const beatsCount = Math.ceil(meta.totalFrames / 30);
    const cols = beatsCount <= 25 ? 5 : 8;
    const rows = Math.ceil(beatsCount / cols);
    const tileW = cols === 5 ? 270 : 180;
    const tileH = cols === 5 ? 480 : 320;
    const sheetPath = path.join(path.dirname(outVideo), `${baseName}_contact_sheet.jpg`);
    const fontFile = findFontFile();
    const drawTextExpr = fontFile
      ? `,drawtext=fontfile='${escapeFfmpegFilterPath(fontFile)}':text='%{pts\\:hms}':x=6:y=6:fontsize=16:fontcolor=white:box=1:boxcolor=black@0.6`
      : '';
    execFileSync('ffmpeg', [
      '-y',
      '-i', outVideo,
      '-vf', `select='not(mod(n\\,30))',scale=${tileW}:${tileH}:flags=neighbor${drawTextExpr},tile=${cols}x${rows}`,
      '-frames:v', '1',
      '-q:v', '3',
      sheetPath
    ], { stdio: 'inherit' });

    // Generate 4x pixel-grid zoom crop for QA Section 10
    const zoomPath = path.join(path.dirname(outVideo), `${baseName}_zoom4x.png`);
    execFileSync('ffmpeg', [
      '-y',
      '-i', outVideo,
      '-vf', `select='eq(n\\,${zoomFrame})',crop=270:270:360:640,scale=1080:1080:flags=neighbor`,
      '-frames:v', '1',
      zoomPath
    ], { stdio: 'inherit' });
    console.log('Generated QA contact sheet + 4x zoom crop!');
  }
} finally {
  await browser.close();
  server.close();
}
