import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { findChromium, findFontFile, escapeFfmpegFilterPath } from '../pipeline/config.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.css': 'text/css'
};

function startStaticServer(rootDir) {
  const server = http.createServer((req, res) => {
    const cleanUrl = decodeURIComponent((req.url || '/').split('?')[0]);
    if (cleanUrl === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    let filePath = path.join(rootDir, cleanUrl === '/' ? 'preview.html' : cleanUrl);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      console.error('[404]', cleanUrl, '->', filePath);
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

const { server, port } = await startStaticServer(rootDir);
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
  await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });

  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error('[PAGE ERROR]', msg.text());
  });
  page.on('pageerror', (err) => console.error('[PAGE EXCEPTION]', err.message));

  const url = `http://127.0.0.1:${port}/preview.html?export=1&film=${encodeURIComponent(filmJson)}`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.__ENGINE_READY__ === true, { timeout: 90000 });

  const meta = await page.evaluate(() => window.ENGINE_META);

  if (stillsArg) {
    const stillFrames = stillsArg.split(',').map((s) => Number(s.trim()));
    const stillsDir = path.join(path.dirname(outVideo), 'stills');
    fs.mkdirSync(stillsDir, { recursive: true });
    const canvas = await page.$('#stage');
    for (const f of stillFrames) {
      await page.evaluate((idx) => window.renderFrame(idx), f);
      const outP = path.join(stillsDir, `frame_${String(f).padStart(4, '0')}.png`);
      await canvas.screenshot({ path: outP, type: 'png' });
      console.log('Saved still:', outP);
    }
  } else {
  const totalFrames = maxFramesArg ? Math.min(Number(maxFramesArg), meta.totalFrames) : meta.totalFrames;
  console.log(`Exporting ${totalFrames} frames @ ${meta.fps} fps (${meta.width}x${meta.height}) -> ${outVideo}`);

  const ffArgs = [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'png',
    '-r', String(meta.fps),
    '-i', '-'
  ];

  const hasAudio = audioPath && fs.existsSync(audioPath) && !maxFramesArg;
  if (hasAudio) {
    ffArgs.push('-i', audioPath);
  }

  ffArgs.push(
    '-c:v', 'libx264',
    '-profile:v', 'high',
    '-pix_fmt', 'yuv420p',
    '-crf', '16',
    '-r', String(meta.fps)
  );

  if (hasAudio) {
    ffArgs.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
  }
  ffArgs.push(outVideo);

  const ff = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'inherit', 'inherit'] });
  const canvas = await page.$('#stage');

  for (let i = 0; i < totalFrames; i++) {
    await page.evaluate((idx) => window.renderFrame(idx), i);
    const png = await canvas.screenshot({ type: 'png' });
    const ok = ff.stdin.write(png);
    if (!ok) {
      await new Promise((r) => ff.stdin.once('drain', r));
    }
    if (i % 60 === 0 || i === totalFrames - 1) {
      console.log(`Rendered frame ${i + 1}/${totalFrames}`);
    }
  }

  ff.stdin.end();
  await new Promise((resolve, reject) => {
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`))));
  });

  if (makeContactSheet) {
    const baseName = path.basename(outVideo, path.extname(outVideo));
    const sheetPath = path.join(path.dirname(outVideo), baseName === 'final' ? 'contact_sheet.jpg' : `${baseName}_contact_sheet.jpg`);
    const sampleCount = Math.max(1, Math.ceil(totalFrames / 15));
    const cols = sampleCount <= 25 ? 5 : 10;
    const rows = Math.ceil(sampleCount / cols);
    const tileW = cols === 5 ? 270 : 180;
    const tileH = cols === 5 ? 480 : 320;
    console.log(`Generating contact sheet (${cols}x${rows}) ->`, sheetPath);
    const fontFile = findFontFile();
    const drawTextExpr = fontFile
      ? `,drawtext=fontfile='${escapeFfmpegFilterPath(fontFile)}':text='%{pts\\:hms}':x=8:y=8:fontsize=18:fontcolor=white:box=1:boxcolor=black@0.6`
      : '';
    execFileSync('ffmpeg', [
      '-y',
      '-i', outVideo,
      '-vf', `select='not(mod(n\\,15))',scale=${tileW}:${tileH}${drawTextExpr},tile=${cols}x${rows}`,
      '-frames:v', '1',
      '-q:v', '3',
      sheetPath
    ], { stdio: 'inherit' });
  }
  }
} finally {
  await browser.close();
  server.close();
}
