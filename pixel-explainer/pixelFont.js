// 100% hard-edged 5x7 bitmap pixel font renderer for Canvas2D (at 270x480 internal grid).
// Guarantees zero anti-aliasing, zero bilinear smoothing, exact 1-pixel precision.

const GLYPHS = {
  'A': ['01110','10001','10001','11111','10001','10001','10001'],
  'B': ['11110','10001','10001','11110','10001','10001','11110'],
  'C': ['01111','10000','10000','10000','10000','10000','01111'],
  'D': ['11110','10001','10001','10001','10001','10001','11110'],
  'E': ['11111','10000','10000','11110','10000','10000','11111'],
  'F': ['11111','10000','10000','11110','10000','10000','10000'],
  'G': ['01111','10000','10000','10111','10001','10001','01110'],
  'H': ['10001','10001','10001','11111','10001','10001','10001'],
  'I': ['11111','00100','00100','00100','00100','00100','11111'],
  'J': ['00111','00010','00010','00010','10010','10010','01100'],
  'K': ['10001','10010','10100','11000','10100','10010','10001'],
  'L': ['10000','10000','10000','10000','10000','10000','11111'],
  'M': ['10001','11011','10101','10101','10001','10001','10001'],
  'N': ['10001','11001','10101','10011','10001','10001','10001'],
  'O': ['01110','10001','10001','10001','10001','10001','01110'],
  'P': ['11110','10001','10001','11110','10000','10000','10000'],
  'Q': ['01110','10001','10001','10001','10101','10010','01101'],
  'R': ['11110','10001','10001','11110','10100','10010','10001'],
  'S': ['01111','10000','10000','01110','00001','00001','11110'],
  'T': ['11111','00100','00100','00100','00100','00100','00100'],
  'U': ['10001','10001','10001','10001','10001','10001','01110'],
  'V': ['10001','10001','10001','10001','10001','01010','00100'],
  'W': ['10001','10001','10001','10101','10101','11011','10001'],
  'X': ['10001','10001','01010','00100','01010','10001','10001'],
  'Y': ['10001','10001','01010','00100','00100','00100','00100'],
  'Z': ['11111','00001','00010','00100','01000','10000','11111'],
  '0': ['01110','10011','10101','10101','11001','10001','01110'],
  '1': ['00100','01100','00100','00100','00100','00100','01110'],
  '2': ['01110','10001','00001','00110','01000','10000','11111'],
  '3': ['11110','00001','00001','01110','00001','00001','11110'],
  '4': ['00010','00110','01010','10010','11111','00010','00010'],
  '5': ['11111','10000','11110','00001','00001','10001','01110'],
  '6': ['01110','10000','11110','10001','10001','10001','01110'],
  '7': ['11111','00001','00010','00100','01000','01000','01000'],
  '8': ['01110','10001','10001','01110','10001','10001','01110'],
  '9': ['01110','10001','10001','01111','00001','00001','01110'],
  '?': ['01110','10001','00001','00110','00100','00000','00100'],
  '!': ['00100','00100','00100','00100','00100','00000','00100'],
  ':': ['00000','00100','00100','00000','00100','00100','00000'],
  ',': ['00000','00000','00000','00000','00100','00100','01000'],
  '.': ['00000','00000','00000','00000','00000','00110','00110'],
  '=': ['00000','00000','11111','00000','11111','00000','00000'],
  '-': ['00000','00000','00000','11111','00000','00000','00000'],
  '+': ['00000','00100','00100','11111','00100','00100','00000'],
  '/': ['00001','00010','00010','00100','01000','01000','10000'],
  '@': ['01110','10001','10111','10101','10111','10000','01110'],
  'x': ['00000','00000','10001','01010','00100','01010','10001'],
  ' ': ['00000','00000','00000','00000','00000','00000','00000']
};

export function measurePixelText(text, scale = 1, letterSpacing = 1) {
  if (!text) return 0;
  return text.length * (5 + letterSpacing) * scale - letterSpacing * scale;
}

/**
 * Draws crisp integer-snapped pixel text. Optional bold=true thickens strokes by 1px for chunky titles.
 */
export function drawPixelText(ctx, text, x, y, {
  color = '#0c0b22',
  scale = 1,
  align = 'left',
  bold = false,
  italic = false,
  outlineColor = null,
  letterSpacing = 1
} = {}) {
  const str = String(text);
  const totalW = measurePixelText(str, scale, letterSpacing);
  let startX = Math.round(x);
  if (align === 'center') startX = Math.round(x - totalW / 2);
  else if (align === 'right') startX = Math.round(x - totalW);
  const startY = Math.round(y);

  const renderPass = (ox, oy, fill) => {
    ctx.fillStyle = fill;
    let cx = startX;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      const glyph = GLYPHS[ch] || GLYPHS[ch.toUpperCase()] || GLYPHS[' '];
      for (let r = 0; r < 7; r++) {
        const row = glyph[r];
        const skew = italic ? Math.floor((6 - r) / 3) * scale : 0;
        for (let c = 0; c < 5; c++) {
          if (row[c] === '1') {
            ctx.fillRect(cx + c * scale + skew + ox, startY + r * scale + oy, scale, scale);
            if (bold) {
              ctx.fillRect(cx + c * scale + skew + ox + 1, startY + r * scale + oy, scale, scale);
            }
          }
        }
      }
      cx += (5 + letterSpacing) * scale;
    }
  };

  if (outlineColor) {
    renderPass(-1, 0, outlineColor);
    renderPass(1, 0, outlineColor);
    renderPass(0, -1, outlineColor);
    renderPass(0, 1, outlineColor);
    renderPass(-1, -1, outlineColor);
    renderPass(1, -1, outlineColor);
    renderPass(-1, 1, outlineColor);
    renderPass(1, 1, outlineColor);
  }
  renderPass(0, 0, color);
}

/**
 * Draws a multi-segment coloured line of pixel text (e.g. "HOW DOES A " + red "TURBO" + " WORK?").
 */
export function drawStyledPixelText(ctx, segments, centerX, y, opts = {}) {
  const scale = opts.scale || 1;
  const sp = opts.letterSpacing ?? 1;
  const full = segments.map((s) => s.text).join('');
  const totalW = measurePixelText(full, scale, sp);
  let cursorX = Math.round(centerX - totalW / 2);
  for (const seg of segments) {
    drawPixelText(ctx, seg.text, cursorX, y, {
      ...opts,
      align: 'left',
      color: seg.color || opts.color || '#0c0b22'
    });
    cursorX += seg.text.length * (5 + sp) * scale;
  }
}
