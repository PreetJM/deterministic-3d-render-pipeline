import * as THREE from 'three';
import { drawPixelText, drawStyledPixelText, measurePixelText } from './pixelFont.js';
import { clamp, easeOutBack } from './palette.js';

const W = 270;
const H = 480;

function fillBorderedRect(ctx, x, y, w, h, fill, border = '#0c0b22') {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillStyle = border;
  ctx.fillRect(rx, ry, rw, rh);
  ctx.fillStyle = fill;
  ctx.fillRect(rx + 1, ry + 1, rw - 2, rh - 2);
}

function drawHazardStripes(ctx, x, y, w, h) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const band = ((px + py) >> 2) & 1;
      ctx.fillStyle = band === 0 ? '#fcc121' : '#0c0b22';
      ctx.fillRect(rx + px, ry + py, 1, 1);
    }
  }
}

function drawLightningIcon(ctx, x, y, color = '#fcc121') {
  const pts = [
    [3,0],[2,1],[3,1],[1,2],[2,2],[0,3],[1,3],[2,3],[3,3],[4,3],
    [2,4],[3,4],[1,5],[2,5],[1,6]
  ];
  ctx.fillStyle = color;
  for (const [dx, dy] of pts) {
    ctx.fillRect(Math.round(x + dx), Math.round(y + dy), 1, 1);
  }
}

/**
 * Draws a crisp 1px pixel circle outline (midpoint algorithm) for the x2 FASTER! expanding ring.
 */
function drawPixelCircle(ctx, cx, cy, r, color = '#ffffff') {
  let x = Math.round(r);
  let y = 0;
  let err = 1 - x;
  ctx.fillStyle = color;
  const plot = (px, py) => ctx.fillRect(Math.round(px), Math.round(py), 1, 1);
  while (x >= y) {
    plot(cx + x, cy + y); plot(cx + y, cy + x);
    plot(cx - y, cy + x); plot(cx - x, cy + y);
    plot(cx - x, cy - y); plot(cx - y, cy - x);
    plot(cx + y, cy - x); plot(cx + x, cy - y);
    y++;
    if (err < 0) err += 2 * y + 1;
    else { x--; err += 2 * (y - x + 1); }
  }
}

/**
 * Draws a crisp 1px Bresenham line for leader callouts.
 */
function drawPixelLine(ctx, x0, y0, x1, y1, color = '#fef5dd') {
  let ix0 = Math.round(x0), iy0 = Math.round(y0);
  const ix1 = Math.round(x1), iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0), sx = ix0 < ix1 ? 1 : -1;
  const dy = -Math.abs(iy1 - iy0), sy = iy0 < iy1 ? 1 : -1;
  let err = dx + dy;
  ctx.fillStyle = color;
  while (true) {
    ctx.fillRect(ix0, iy0, 1, 1);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; ix0 += sx; }
    if (e2 <= dx) { err += dx; iy0 += sy; }
  }
}

export function projectToPixelGrid(worldObj, camera) {
  const v = new THREE.Vector3();
  worldObj.getWorldPosition(v);
  v.project(camera);
  return {
    x: Math.round((v.x * 0.5 + 0.5) * W),
    y: Math.round((-v.y * 0.5 + 0.5) * H)
  };
}

/**
 * Renders the complete 270x480 WORKSHOP pixel HUD overlay.
 */
export function drawWorkshopHUD(ctx, state) {
  ctx.clearRect(0, 0, W, H);

  const {
    speedLabel,
    rpm,
    unitLabel = 'RPM',
    rpmDigits = 6,
    meterLit, // 1..12
    x2Event,  // { elapsedSec } or null
    title,    // { segments, chapterNum, typedChars, subline, sublineTyped }
    labels,   // [{ text, target: {x,y}, tagPos: {x,y}, ageSec }]
    impactSticker = null, // { text, x, y, color, ageSec }
    realSpeedStamp // { ageSec } or null
  } = state;

  // =========================================================
  // 1. TOP HUD BAR (y = 14..32, ~4% from top)
  // =========================================================
  const hudY = 16;

  // Left: Speed Badge (with x2 FASTER! exact flash sequence per Section 4.3)
  let badgeFill = '#fcc121';
  let badgeText = speedLabel;
  let badgeTextCol = '#0c0b22';
  let showLightningInBadge = false;

  if (x2Event) {
    const dt = x2Event.elapsedSec;
    if (dt < 0.06) {
      // Frame 0-3: blank pale-yellow pill
      badgeFill = '#fef5dd';
      badgeText = '';
    } else if (dt < 0.36) {
      // Red "x2 FASTER!" on pale-yellow/white plate + lightning icon
      badgeFill = '#fef5dd';
      badgeText = 'x2 FASTER!';
      badgeTextCol = '#c45244';
      showLightningInBadge = true;
    } else if (dt < 0.42) {
      badgeFill = '#ffffff';
      badgeText = '';
    }
  }

  fillBorderedRect(ctx, 8, hudY, 76, 15, badgeFill);
  // Left red accent tab
  ctx.fillStyle = '#c45244';
  ctx.fillRect(9, hudY + 1, 3, 13);
  if (badgeText) {
    drawPixelText(ctx, badgeText, showLightningInBadge ? 43 : 47, hudY + 4, {
      color: badgeTextCol,
      align: 'center',
      scale: 1
    });
  }
  if (showLightningInBadge) {
    drawLightningIcon(ctx, 76, hudY + 4, '#fcc121');
  }

  // Middle: 12-Bar Rising Turbo-Blade Progress Meter
  fillBorderedRect(ctx, 88, hudY - 3, 82, 20, '#1b1a33');
  ctx.fillStyle = '#fcc121';
  ctx.fillRect(91, hudY + 14, 76, 1);
  for (let i = 0; i < 12; i++) {
    const bx = 92 + i * 6;
    const bh = 5 + Math.floor((i * 9) / 11);
    const by = hudY + 13 - bh;
    const isLit = i < meterLit;
    ctx.fillStyle = isLit ? (i >= 10 ? '#fcc121' : '#c0d7dc') : '#3f496a';
    ctx.fillRect(bx, by, 4, bh);
    if (isLit) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx, by, 4, 1);
    }
  }

  // Right: Counter unit + Green LCD + Lightning Tab
  fillBorderedRect(ctx, 174, hudY, 88, 15, '#fcc121');
  drawPixelText(ctx, unitLabel, 178, hudY + 4, { color: '#0c0b22', scale: 1 });
  // Green LCD inset
  fillBorderedRect(ctx, 198, hudY + 1, 49, 13, '#8ff0c9');
  const rpmStr = String(Math.round(rpm)).padStart(rpmDigits, '0');
  drawPixelText(ctx, rpmStr, 222, hudY + 4, { color: '#0c0b22', align: 'center', scale: 1 });
  // Dark lightning tab
  ctx.fillStyle = '#2b2a3f';
  ctx.fillRect(248, hudY + 1, 13, 13);
  drawLightningIcon(ctx, 252, hudY + 4, '#fcc121');

  // Subtle original handle below right block
  drawPixelText(ctx, '@PIXELWORKS', 261, hudY + 17, {
    color: '#90a6d1',
    align: 'right',
    outlineColor: '#0c0b22',
    scale: 1
  });

  // =========================================================
  // 2. HAZARD-STRIPE TITLE BANNER (y = 46..84)
  // =========================================================
  if (title && title.segments && title.segments.length > 0) {
    const fullText = title.segments.map((s) => s.text).join('');
    const maxChars = title.typedChars ?? fullText.length;

    // Slice segments by typedChars
    let rem = maxChars;
    const visibleSegs = [];
    for (const seg of title.segments) {
      if (rem <= 0) break;
      const take = seg.text.slice(0, rem);
      visibleSegs.push({ text: take, color: seg.color });
      rem -= seg.text.length;
    }

    const boxW = Math.min(234, Math.max(152, measurePixelText(fullText, 1, 1) + 42));
    const boxH = 22;
    const boxX = Math.round((W - boxW) / 2);
    const boxY = 48;

    // Drop shadow
    ctx.fillStyle = '#0c0b22';
    ctx.fillRect(boxX + 2, boxY + 2, boxW, boxH);

    // Cream plate with gold inner trim
    fillBorderedRect(ctx, boxX, boxY, boxW, boxH, '#fcc121');
    fillBorderedRect(ctx, boxX + 2, boxY + 2, boxW - 4, boxH - 4, '#fef5dd');

    // Hazard-stripe end caps
    drawHazardStripes(ctx, boxX + 3, boxY + 3, 9, boxH - 6);
    drawHazardStripes(ctx, boxX + boxW - 12, boxY + 3, 9, boxH - 6);

    if (visibleSegs.length > 0) {
      drawStyledPixelText(ctx, visibleSegs, W / 2, boxY + 8, {
        scale: 1,
        bold: true,
        color: '#0c0b22'
      });
    }

    // Optional red numbered chapter badge overlapping top-left corner
    if (title.chapterNum) {
      const cx = boxX + 2;
      const cy = boxY + 1;
      fillBorderedRect(ctx, cx - 7, cy - 7, 15, 15, '#c45244');
      ctx.fillStyle = '#fcc121';
      ctx.fillRect(cx - 6, cy - 6, 13, 1);
      drawPixelText(ctx, String(title.chapterNum), cx, cy - 3, {
        color: '#fef5dd',
        align: 'center',
        bold: true
      });
    }

    // Optional stat / answer subline plate right below title
    if (title.subline) {
      const subVis = title.subline.slice(0, title.sublineTyped ?? title.subline.length);
      const subW = Math.min(238, measurePixelText(title.subline, 1, 1) + 18);
      const subX = Math.round((W - subW) / 2);
      const subY = boxY + boxH + 2;
      fillBorderedRect(ctx, subX, subY, subW, 13, '#c45244');
      if (subVis.length > 0) {
        drawPixelText(ctx, subVis, W / 2, subY + 3, {
          color: '#fef5dd',
          align: 'center'
        });
      }
    }
  }

  // =========================================================
  // 3. 3D-TRACKED LEADER-LINE LABELS (Section 4.4)
  // =========================================================
  for (const lbl of labels || []) {
    const age = lbl.ageSec ?? 1;
    if (age < 0) continue;

    // Leader line draws over 4 frames (0.067s), tag pops in over 6 frames (0.10s)
    const lineU = clamp(age / 0.08, 0, 1);
    const popU = clamp(age / 0.12, 0, 1);
    const scalePop = popU < 1 ? easeOutBack(popU, 1.8) : 1.0;

    const tx = lbl.target.x;
    const ty = lbl.target.y;
    const lx = lbl.tagPos.x;
    const ly = lbl.tagPos.y;

    // Elbow point
    const ex = Math.round(tx + (lx - tx) * lineU);
    const ey = Math.round(ty + (ly - ty) * lineU);

    // 1px dark shadow + crisp cream leader line
    drawPixelLine(ctx, tx + 1, ty + 1, ex + 1, ey + 1, '#0c0b22');
    drawPixelLine(ctx, tx, ty, ex, ey, '#fef5dd');

    // Square end-dot on part
    fillBorderedRect(ctx, tx - 2, ty - 2, 5, 5, '#fef5dd');

    if (scalePop > 0.25) {
      const tagW = measurePixelText(lbl.text, 1, 1) + 12;
      const tagH = 13;
      const rx = Math.round(lx - tagW / 2);
      const ry = Math.round(ly - tagH / 2);
      fillBorderedRect(ctx, rx, ry, tagW, tagH, '#fef5dd');
      // Colored accent bar on left edge of tag
      ctx.fillStyle = lbl.accent || '#ff6b3d';
      ctx.fillRect(rx + 1, ry + 1, 3, tagH - 2);
      drawPixelText(ctx, lbl.text, rx + 7, ry + 3, { color: '#0c0b22' });
    }
  }

  // =========================================================
  // 4. x2 FASTER! EXPANDING WHITE RING ARC + STICKER (Section 4.3)
  // =========================================================
  if (x2Event && x2Event.elapsedSec >= 0.02 && x2Event.elapsedSec < 0.36) {
    const u = (x2Event.elapsedSec - 0.02) / 0.34;
    const radius = 26 + u * 96;
    drawPixelCircle(ctx, W / 2, H * 0.54, radius, '#ffffff');

    // Yellow italic "x2" pixel sticker popping near machine
    const pop = easeOutBack(clamp(u * 2.4, 0, 1), 1.8);
    if (pop > 0.4) {
      drawPixelText(ctx, 'x2', W / 2 + 54, H * 0.44 - Math.round(u * 10), {
        color: '#fcc121',
        outlineColor: '#0c0b22',
        scale: 2,
        italic: true,
        bold: true
      });
    }
  }

  // =========================================================
  // 4b. IMPACT PIXEL STICKER ("BANG!", "1200G!", Section 3.4)
  // =========================================================
  if (impactSticker && impactSticker.ageSec >= 0 && impactSticker.ageSec < 0.34) {
    const u = clamp(impactSticker.ageSec / 0.08, 0, 1);
    const lift = Math.round((impactSticker.ageSec / 0.34) * 8);
    if (easeOutBack(u, 1.8) > 0.35) {
      drawPixelText(ctx, impactSticker.text, impactSticker.x, impactSticker.y - lift, {
        color: impactSticker.color || '#fcc121',
        outlineColor: '#0c0b22',
        scale: 2,
        italic: true,
        bold: true,
        align: 'center'
      });
    }
  }

  // =========================================================
  // 5. REAL SPEED ITALIC SLAM STAMP (Section 4.6)
  // =========================================================
  if (realSpeedStamp && realSpeedStamp.ageSec >= 0 && realSpeedStamp.ageSec < 0.85) {
    const u = clamp(realSpeedStamp.ageSec / 0.12, 0, 1);
    const sc = u < 1 ? 2 : 2;
    const jitterY = u < 1 ? Math.round((1 - u) * -8) : 0;
    drawPixelText(ctx, 'REAL', W / 2 - 44, 336 + jitterY, {
      color: '#fef5dd',
      outlineColor: '#0c0b22',
      scale: sc,
      italic: true,
      bold: true
    });
    drawPixelText(ctx, 'SPEED', W / 2 - 52, 356 + jitterY, {
      color: '#c45244',
      outlineColor: '#0c0b22',
      scale: sc,
      italic: true,
      bold: true
    });
  }
}
