// Measured WORKSHOP palette (26 colours) from PIXEL_EXPLAINER_PROMPT Section 3.6
export const WORKSHOP_PALETTE_HEX = [
  '#09112d', // 0: deep navy bg
  '#0c0b22', // 1: outline dark ink
  '#110f29', // 2: navy mid
  '#1b1a33', // 3: navy panel
  '#2b2a3f', // 4: dark slate
  '#4a4c6b', // 5: muted blue-grey
  '#3f496a', // 6: steel shadow
  '#636e91', // 7: steel mid
  '#697194', // 8: steel cool
  '#90a6d1', // 9: steel light
  '#c0d7dc', // 10: ice metal highlight
  '#5688b3', // 11: compressor blue
  '#8ff0c9', // 12: LCD mint green
  '#4cd964', // 13: bright LED green
  '#fcc121', // 14: workshop yellow
  '#fcdb61', // 15: bright yellow highlight
  '#fef5dd', // 16: cream plate
  '#fbf4e1', // 17: warm cream
  '#ffffff', // 18: pure white glint
  '#c45244', // 19: workshop red
  '#ff6b3d', // 20: hot exhaust orange
  '#fda66a', // 21: peach glow
  '#db9c68', // 22: copper coil/turbine
  '#995838', // 23: copper shadow
  '#6e3429', // 24: dark rust/wood
  '#3e1e1c'  // 25: deep warm shadow
];

export function hexToVec3Array(hexList) {
  return hexList.map((h) => {
    const v = parseInt(h.slice(1), 16);
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
  });
}

// Deterministic mulberry32 PRNG
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function easeInOutCubic(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutBack(t, s = 1.70158) {
  const x = clamp(t, 0, 1);
  const c3 = s + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
}
