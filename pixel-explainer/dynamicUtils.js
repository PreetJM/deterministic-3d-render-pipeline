import { drawPixelText, measurePixelText } from './pixelFont.js';
import { clamp } from './palette.js';

export const PIXEL_W = 270;
export const PIXEL_H = 480;
export const PIXEL_FPS = 60;
export const PIXEL_BPM = 120;

/**
 * Computes exact totalFrames and 120 BPM beat count from voiceover duration.
 */
export function computeTimelineFromTiming(timing, fps = PIXEL_FPS, bpm = PIXEL_BPM) {
  const durationSec = Math.max(2.0, Number(timing?.durationSec || 10.0));
  const totalFrames = Math.max(fps, Math.ceil(durationSec * fps));
  const totalBeats = (durationSec * bpm) / 60;
  return { durationSec, totalFrames, totalBeats, fps, bpm };
}

/**
 * Builds an exact power-of-2 speed ladder mapped across any dynamic voiceover duration.
 * Base nominal rate (e.g., 1280 or 15360) divides cleanly by 2^k so HUD readouts stay exact.
 */
export function buildDynamicSpeedLadder(totalBeats, baseRate = 1280) {
  const b = clamp(totalBeats, 8, 200);
  const hookEnd = Math.min(4, b * 0.14);
  const diveEnd = hookEnd + Math.min(4, b * 0.14);
  const revealStart = Math.max(diveEnd + 4, b * 0.84);
  const realReturnStart = Math.max(revealStart + 2, b * 0.90);

  return {
    baseRate,
    x2Beats: [
      Math.round(diveEnd),
      Math.round(diveEnd + (revealStart - diveEnd) * 0.33),
      Math.round(diveEnd + (revealStart - diveEnd) * 0.66),
      Math.round(revealStart),
      Math.round(revealStart + Math.max(1, (realReturnStart - revealStart) * 0.5))
    ],
    getStepForBeat(beat) {
      if (beat < hookEnd) return { slow: 1, label: 'REAL SPEED', meter: 12 };
      if (beat < hookEnd + (diveEnd - hookEnd) * 0.25) return { slow: 2, label: '2x SLOWER', meter: 10 };
      if (beat < hookEnd + (diveEnd - hookEnd) * 0.50) return { slow: 8, label: '8x SLOWER', meter: 8 };
      if (beat < hookEnd + (diveEnd - hookEnd) * 0.75) return { slow: 32, label: '32x SLOWER', meter: 5 };
      if (beat < diveEnd) return { slow: 128, label: '128x SLOW', meter: 2 };

      const span = Math.max(1, revealStart - diveEnd);
      if (beat < diveEnd + span * 0.33) return { slow: 64, label: '64x SLOW', meter: 4 };
      if (beat < diveEnd + span * 0.66) return { slow: 32, label: '32x SLOW', meter: 6 };
      if (beat < revealStart) return { slow: 16, label: '16x SLOW', meter: 7 };
      if (beat < revealStart + (realReturnStart - revealStart) * 0.5) return { slow: 8, label: '8x SLOWER', meter: 9 };
      if (beat < realReturnStart) return { slow: 4, label: '4x SLOWER', meter: 11 };
      return { slow: 1, label: 'REAL SPEED', meter: 12 };
    }
  };
}

/**
 * Returns active subtitle words grouped into compact readable chunks (maxChars per line) at timeSec.
 */
export function getActiveVoiceoverCaption(timing, timeSec, { maxChars = 24, maxWords = 4 } = {}) {
  const words = Array.isArray(timing?.words) ? timing.words : [];
  if (words.length === 0) {
    const segs = Array.isArray(timing?.segments) ? timing.segments : [];
    const activeSeg = segs.find((s) => timeSec >= s.start && timeSec <= s.end + 0.15);
    return activeSeg ? { text: activeSeg.text.toUpperCase(), activeWord: '' } : null;
  }

  // Group words into compact chunks once per call
  const chunks = [];
  let cur = [];
  let curLen = 0;
  for (const w of words) {
    const clean = String(w.word || '').trim();
    if (!clean) continue;
    const gap = cur.length > 0 ? w.start - cur[cur.length - 1].end : 0;
    const nextLen = curLen + (cur.length > 0 ? 1 : 0) + clean.length;
    if (cur.length > 0 && (cur.length >= maxWords || nextLen > maxChars || gap > 0.38)) {
      chunks.push(cur);
      cur = [w];
      curLen = clean.length;
    } else {
      cur.push(w);
      curLen = nextLen;
    }
  }
  if (cur.length > 0) chunks.push(cur);

  for (const ch of chunks) {
    const start = ch[0].start - 0.04;
    const end = ch[ch.length - 1].end + 0.18;
    if (timeSec >= start && timeSec <= end) {
      const active = ch.find((w) => timeSec >= w.start - 0.03 && timeSec <= w.end + 0.08) || ch[ch.length - 1];
      return {
        words: ch.map((w) => ({
          text: String(w.word || '').trim().toUpperCase(),
          isActive: w === active
        }))
      };
    }
  }
  return null;
}

/**
 * Draws a crisp 1px-snapped voiceover caption bar near the bottom safe zone (y ~ 396..414)
 * on the 270x480 internal pixel canvas without obscuring the upper HUD or lower safe margin.
 */
export function drawPixelVoiceoverCaption(ctx, timing, timeSec, y = 398) {
  const cap = getActiveVoiceoverCaption(timing, timeSec);
  if (!cap) return;

  if (cap.text) {
    const w = measurePixelText(cap.text, 1, 1);
    const bx = Math.round(PIXEL_W / 2 - w / 2 - 4);
    ctx.fillStyle = '#0c0b22';
    ctx.fillRect(bx, y - 2, w + 8, 11);
    ctx.fillStyle = '#1b1a33';
    ctx.fillRect(bx + 1, y - 1, w + 6, 9);
    drawPixelText(ctx, cap.text, Math.round(PIXEL_W / 2), y, {
      color: '#fef5dd',
      scale: 1,
      align: 'center'
    });
    return;
  }

  const sp = 1;
  const spaceW = 5;
  const wordWidths = cap.words.map((w) => measurePixelText(w.text, 1, sp));
  const totalW = wordWidths.reduce((a, b) => a + b, 0) + Math.max(0, cap.words.length - 1) * spaceW;

  const boxW = Math.min(PIXEL_W - 16, totalW + 10);
  const bx = Math.round(PIXEL_W / 2 - boxW / 2);
  ctx.fillStyle = '#0c0b22';
  ctx.fillRect(bx, y - 3, boxW, 13);
  ctx.fillStyle = '#1b1a33';
  ctx.fillRect(bx + 1, y - 2, boxW - 2, 11);

  let cx = Math.round(PIXEL_W / 2 - totalW / 2);
  for (let i = 0; i < cap.words.length; i++) {
    const w = cap.words[i];
    drawPixelText(ctx, w.text, cx, y, {
      color: w.isActive ? '#fcc121' : '#fef5dd',
      scale: 1,
      align: 'left',
      bold: w.isActive
    });
    cx += wordWidths[i] + spaceW;
  }
}
