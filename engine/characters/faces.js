import * as THREE from 'three';

const INK = '#231a17';
const faceCache = new Map();

/**
 * Draws a crisp 512x512 CanvasTexture for a facial expression combination.
 */
export function getFaceTexture({
  eyes = 'dot',
  brows = 'flat',
  mouth = 'line',
  extras = [],
  sweatOffsetPx = 0
} = {}) {
  const hasSweat = extras.includes('sweat-drop');
  const key = JSON.stringify({
    eyes,
    brows,
    mouth,
    extras,
    sweat: hasSweat ? Math.round(sweatOffsetPx) % 48 : 0
  });
  if (faceCache.has(key)) return faceCache.get(key);

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const eyeY = size * 0.44;
  const eyeDX = size * 0.135;
  const browY = size * 0.31;
  const mouthY = size * 0.65;

  // Extras behind face features (blush, bandit-mask, stubble)
  if (extras.includes('blush')) {
    ctx.fillStyle = 'rgba(239, 110, 120, 0.45)';
    ctx.beginPath();
    ctx.ellipse(cx - eyeDX * 1.45, eyeY + 46, 36, 20, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + eyeDX * 1.45, eyeY + 46, 36, 20, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (extras.includes('bandit-mask')) {
    ctx.fillStyle = '#231a17';
    ctx.beginPath();
    ctx.roundRect(cx - 175, eyeY - 46, 350, 92, 42);
    ctx.fill();
  }

  if (extras.includes('stubble')) {
    ctx.fillStyle = 'rgba(35, 26, 23, 0.25)';
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI;
      const r = 135 + (i % 3) * 14;
      const sx = cx + Math.cos(a) * r * 0.9;
      const sy = mouthY - 10 + Math.sin(a) * 65;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Eyes
  const eyeColor = extras.includes('bandit-mask') ? '#fbfbf9' : INK;
  ctx.strokeStyle = INK;
  ctx.fillStyle = eyeColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const dir of [-1, 1]) {
    const ex = cx + dir * eyeDX;
    if (eyes === 'dot') {
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 17, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (eyes === 'smug') {
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.arc(ex, eyeY + 4, 17, 0, Math.PI);
      ctx.fill();
      ctx.strokeStyle = eyeColor;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(ex - 26, eyeY + 2);
      ctx.lineTo(ex + 26, eyeY + 2);
      ctx.stroke();
    } else if (eyes === 'wide') {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(ex, eyeY, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(ex, eyeY, 11, 0, Math.PI * 2);
      ctx.fill();
    } else if (eyes === 'happy') {
      ctx.strokeStyle = eyeColor;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(ex, eyeY + 12, 26, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else if (eyes === 'squint') {
      ctx.strokeStyle = eyeColor;
      ctx.lineWidth = 13;
      ctx.beginPath();
      if (dir < 0) {
        ctx.moveTo(ex - 22, eyeY - 16);
        ctx.lineTo(ex + 18, eyeY);
        ctx.lineTo(ex - 22, eyeY + 16);
      } else {
        ctx.moveTo(ex + 22, eyeY - 16);
        ctx.lineTo(ex - 18, eyeY);
        ctx.lineTo(ex + 22, eyeY + 16);
      }
      ctx.stroke();
    } else if (eyes === 'side') {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 26, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(ex + 11, eyeY, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (eyes === 'sleep') {
      ctx.strokeStyle = eyeColor;
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.arc(ex, eyeY - 6, 24, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  }

  // Sunglasses extra (over eyes)
  if (extras.includes('sunglasses')) {
    const grad = ctx.createLinearGradient(0, eyeY - 38, 0, eyeY + 38);
    grad.addColorStop(0.0, '#ff8b3d');
    grad.addColorStop(0.45, '#ff4d6d');
    grad.addColorStop(0.55, '#3b82f6');
    grad.addColorStop(1.0, '#1e3a8a');

    ctx.strokeStyle = INK;
    ctx.lineWidth = 14;
    ctx.fillStyle = grad;
    for (const dir of [-1, 1]) {
      const lx = cx + dir * eyeDX - 54;
      ctx.beginPath();
      ctx.roundRect(lx, eyeY - 36, 108, 70, 14);
      ctx.fill();
      ctx.stroke();
      // White glare slash
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(lx + 18, eyeY - 22);
      ctx.lineTo(lx + 42, eyeY - 22);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 14;
    }
    // Bridge
    ctx.beginPath();
    ctx.moveTo(cx - 18, eyeY - 12);
    ctx.lineTo(cx + 18, eyeY - 12);
    ctx.stroke();
  }

  // Brows
  ctx.strokeStyle = INK;
  ctx.lineWidth = 14;
  for (const dir of [-1, 1]) {
    const bx = cx + dir * eyeDX;
    ctx.beginPath();
    if (brows === 'flat') {
      ctx.moveTo(bx - 30, browY);
      ctx.lineTo(bx + 30, browY);
    } else if (brows === 'raised') {
      ctx.arc(bx, browY + 12, 34, Math.PI * 1.18, Math.PI * 1.82);
    } else if (brows === 'angry') {
      ctx.moveTo(bx - dir * 32, browY - 16);
      ctx.lineTo(bx + dir * 28, browY + 14);
    } else if (brows === 'worried') {
      ctx.moveTo(bx - dir * 32, browY + 14);
      ctx.lineTo(bx + dir * 28, browY - 14);
    } else if (brows === 'one-up') {
      if (dir < 0) {
        ctx.moveTo(bx - 30, browY + 6);
        ctx.lineTo(bx + 30, browY + 6);
      } else {
        ctx.arc(bx, browY + 6, 32, Math.PI * 1.18, Math.PI * 1.82);
      }
    }
    ctx.stroke();
  }

  // Mustache
  if (extras.includes('mustache')) {
    ctx.fillStyle = '#5a3d2b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(cx, mouthY - 28);
    ctx.quadraticCurveTo(cx - 48, mouthY - 40, cx - 64, mouthY - 6);
    ctx.quadraticCurveTo(cx - 24, mouthY - 2, cx, mouthY - 16);
    ctx.quadraticCurveTo(cx + 24, mouthY - 2, cx + 64, mouthY - 6);
    ctx.quadraticCurveTo(cx + 48, mouthY - 40, cx, mouthY - 28);
    ctx.fill();
    ctx.stroke();
  }

  // Mouth
  ctx.strokeStyle = INK;
  ctx.lineWidth = 13;
  if (mouth === 'line' || mouth === 'talk-closed') {
    ctx.beginPath();
    ctx.moveTo(cx - 32, mouthY);
    ctx.lineTo(cx + 32, mouthY);
    ctx.stroke();
  } else if (mouth === 'smirk') {
    ctx.beginPath();
    ctx.moveTo(cx - 30, mouthY + 4);
    ctx.quadraticCurveTo(cx + 8, mouthY + 10, cx + 36, mouthY - 14);
    ctx.stroke();
  } else if (mouth === 'o' || mouth === 'talk-o') {
    ctx.fillStyle = '#3a1618';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 4, 22, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (mouth === 'talk-a') {
    ctx.fillStyle = '#3a1618';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 6, 32, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (mouth === 'talk-e') {
    ctx.fillStyle = '#3a1618';
    ctx.beginPath();
    ctx.roundRect(cx - 36, mouthY - 10, 72, 28, 12);
    ctx.fill();
    ctx.stroke();
  } else if (mouth === 'open-shout') {
    ctx.fillStyle = '#3a1618';
    ctx.beginPath();
    ctx.moveTo(cx - 52, mouthY - 14);
    ctx.lineTo(cx + 52, mouthY - 14);
    ctx.quadraticCurveTo(cx + 56, mouthY + 56, cx, mouthY + 58);
    ctx.quadraticCurveTo(cx - 56, mouthY + 56, cx - 52, mouthY - 14);
    ctx.closePath();
    ctx.fill();
    // Red tongue
    ctx.fillStyle = '#e05560';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 38, 28, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (mouth === 'grin-teeth') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(cx - 52, mouthY - 16, 104, 42, 16);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx - 24, mouthY - 14);
    ctx.lineTo(cx - 24, mouthY + 24);
    ctx.moveTo(cx, mouthY - 14);
    ctx.lineTo(cx, mouthY + 24);
    ctx.moveTo(cx + 24, mouthY - 14);
    ctx.lineTo(cx + 24, mouthY + 24);
    ctx.stroke();
  } else if (mouth === 'grimace') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx - 50, mouthY + 12);
    ctx.quadraticCurveTo(cx, mouthY - 14, cx + 50, mouthY + 12);
    ctx.lineTo(cx + 46, mouthY + 30);
    ctx.quadraticCurveTo(cx, mouthY + 8, cx - 46, mouthY + 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Pencil in mouth
  if (extras.includes('pencil-in-mouth')) {
    ctx.save();
    ctx.translate(cx + 12, mouthY + 2);
    ctx.rotate(-0.12);
    ctx.fillStyle = '#f5c518';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.fillRect(-55, -8, 110, 16);
    ctx.strokeRect(-55, -8, 110, 16);
    ctx.fillStyle = '#ef8fb3';
    ctx.fillRect(-72, -8, 18, 16);
    ctx.strokeRect(-72, -8, 18, 16);
    ctx.restore();
  }

  // Stress lines
  if (extras.includes('stress-lines')) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    for (let i = 0; i < 3; i++) {
      const lx = cx - 145 + i * 16;
      const ly = browY - 48;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx - 8, ly - 32);
      ctx.stroke();
    }
  }

  // Sweat drop (slides down 4 px/frame)
  if (hasSweat) {
    const sy = size * 0.24 + (Math.round(sweatOffsetPx) % 48);
    const sx = cx + 150;
    ctx.fillStyle = '#7bd3ff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 26);
    ctx.quadraticCurveTo(sx + 22, sy + 6, sx, sy + 24);
    ctx.quadraticCurveTo(sx - 22, sy + 6, sx, sy - 26);
    ctx.fill();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  faceCache.set(key, tex);
  return tex;
}
