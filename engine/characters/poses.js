// Full pose library in body-relative H units (H = head diameter).
// Body center is roughly at y = 1.55 H, feet at y = 0.
// Each limb has { root: [x,y], ctrl: [x,y], end: [x,y] } in character local space.

export const POSES = {
  stand: {
    bodyOffset: [0, 0],
    bodyTilt: 0,
    headOffset: [0, 0],
    headTilt: 0,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.62, 1.48], end: [-0.52, 1.10] },
    rightArm: { root: [0.38, 1.85], ctrl: [0.62, 1.48], end: [0.52, 1.10] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.24, 0.55], end: [-0.26, 0.05] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.24, 0.55], end: [0.26, 0.05] }
  },
  'hand-on-hip': {
    bodyOffset: [0, 0],
    bodyTilt: 0.04,
    headOffset: [0, 0],
    headTilt: -0.05,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.72, 1.55], end: [-0.42, 1.25] },
    rightArm: { root: [0.38, 1.85], ctrl: [0.72, 1.55], end: [0.42, 1.25] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.25, 0.55], end: [-0.28, 0.05] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.26, 0.55], end: [0.28, 0.05] }
  },
  'arms-crossed': {
    bodyOffset: [0, 0],
    bodyTilt: -0.03,
    headOffset: [0, 0],
    headTilt: 0.04,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.56, 1.48], end: [0.18, 1.56] },
    rightArm: { root: [0.38, 1.85], ctrl: [0.56, 1.44], end: [-0.18, 1.50] },
    leftLeg: { root: [-0.18, 1.05], ctrl: [-0.20, 0.55], end: [-0.22, 0.05] },
    rightLeg: { root: [0.18, 1.05], ctrl: [0.20, 0.55], end: [0.22, 0.05] }
  },
  point: {
    bodyOffset: [0.05, 0],
    bodyTilt: -0.08,
    headOffset: [0.03, 0],
    headTilt: -0.05,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.62, 1.50], end: [-0.44, 1.22] },
    rightArm: { root: [0.38, 1.85], ctrl: [0.75, 1.92], end: [1.10, 1.98] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.28, 0.55], end: [-0.34, 0.05] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.28, 0.55], end: [0.34, 0.05] }
  },
  shrug: {
    bodyOffset: [0, 0.04],
    bodyTilt: 0,
    headOffset: [0, -0.06],
    headTilt: 0.08,
    leftArm: { root: [-0.38, 1.92], ctrl: [-0.72, 1.72], end: [-0.82, 2.02] },
    rightArm: { root: [0.38, 1.92], ctrl: [0.72, 1.72], end: [0.82, 2.02] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.24, 0.55], end: [-0.26, 0.05] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.24, 0.55], end: [0.26, 0.05] }
  },
  wave: {
    bodyOffset: [0, 0],
    bodyTilt: 0.05,
    headOffset: [0, 0],
    headTilt: -0.08,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.60, 1.50], end: [-0.45, 1.20] },
    rightArm: { root: [0.38, 1.85], ctrl: [0.78, 2.15], end: [0.68, 2.58] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.24, 0.55], end: [-0.26, 0.05] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.24, 0.55], end: [0.26, 0.05] }
  },
  facepalm: {
    bodyOffset: [0, -0.02],
    bodyTilt: 0.06,
    headOffset: [0, -0.04],
    headTilt: 0.14,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.62, 1.50], end: [-0.44, 1.22] },
    rightArm: { root: [0.38, 1.85], ctrl: [0.70, 2.25], end: [0.06, 2.38] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.24, 0.55], end: [-0.26, 0.05] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.24, 0.55], end: [0.26, 0.05] }
  },
  'lean-on-object': {
    bodyOffset: [-0.08, 0],
    bodyTilt: 0.16,
    headOffset: [-0.05, 0],
    headTilt: -0.08,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.68, 1.68], end: [-0.88, 1.38] },
    rightArm: { root: [0.38, 1.85], ctrl: [0.58, 1.50], end: [0.38, 1.22] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.05, 0.55], end: [0.18, 0.05] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.22, 0.55], end: [0.24, 0.05] }
  },
  sit: {
    bodyOffset: [0, -0.35],
    bodyTilt: 0.04,
    headOffset: [0, 0],
    headTilt: 0,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.58, 1.52], end: [-0.46, 1.22] },
    rightArm: { root: [0.38, 1.85], ctrl: [0.58, 1.52], end: [0.46, 1.22] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.28, 0.95], end: [-0.32, 0.42] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.28, 0.95], end: [0.32, 0.42] }
  },
  'sit-on-edge': {
    bodyOffset: [0, -0.30],
    bodyTilt: -0.06,
    headOffset: [0, 0],
    headTilt: 0.05,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.52, 1.48], end: [-0.38, 1.12] },
    rightArm: { root: [0.38, 1.85], ctrl: [0.52, 1.48], end: [0.38, 1.12] },
    leftLeg: { root: [-0.18, 1.05], ctrl: [-0.24, 0.65], end: [-0.10, 0.22] },
    rightLeg: { root: [0.18, 1.05], ctrl: [0.24, 0.65], end: [0.28, 0.20] }
  },
  crawl: {
    bodyOffset: [0, -0.75],
    bodyTilt: 1.25,
    headOffset: [0.15, -0.08],
    headTilt: -1.1,
    leftArm: { root: [-0.30, 1.80], ctrl: [-0.45, 1.35], end: [-0.10, 0.95] },
    rightArm: { root: [0.30, 1.80], ctrl: [0.45, 1.35], end: [0.35, 0.95] },
    leftLeg: { root: [-0.15, 1.05], ctrl: [-0.35, 0.85], end: [-0.55, 0.90] },
    rightLeg: { root: [0.15, 1.05], ctrl: [0.05, 0.80], end: [-0.25, 0.90] }
  },
  dig: {
    bodyOffset: [0, -0.08],
    bodyTilt: -0.18,
    headOffset: [0.04, -0.02],
    headTilt: 0.16,
    leftArm: { root: [-0.35, 1.82], ctrl: [-0.10, 1.65], end: [0.36, 1.45] },
    rightArm: { root: [0.35, 1.82], ctrl: [0.55, 1.55], end: [0.48, 1.22] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.32, 0.55], end: [-0.38, 0.05] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.32, 0.55], end: [0.38, 0.05] }
  },
  'carry-bag': {
    bodyOffset: [0, 0],
    bodyTilt: 0.10,
    headOffset: [0, 0],
    headTilt: -0.05,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.62, 1.50], end: [-0.52, 1.15] },
    rightArm: { root: [0.38, 1.85], ctrl: [0.68, 2.05], end: [0.40, 2.25] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.26, 0.55], end: [-0.28, 0.05] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.26, 0.55], end: [0.28, 0.05] }
  },
  'hold-phone': {
    bodyOffset: [0, 0],
    bodyTilt: 0,
    headOffset: [0, -0.03],
    headTilt: 0.08,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.54, 1.50], end: [-0.42, 1.20] },
    rightArm: { root: [0.38, 1.85], ctrl: [0.62, 1.62], end: [0.48, 1.98] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.24, 0.55], end: [-0.26, 0.05] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.24, 0.55], end: [0.26, 0.05] }
  },
  drink: {
    bodyOffset: [0, 0],
    bodyTilt: 0.05,
    headOffset: [0, 0],
    headTilt: -0.10,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.56, 1.50], end: [-0.42, 1.22] },
    rightArm: { root: [0.38, 1.85], ctrl: [0.66, 1.88], end: [0.18, 2.15] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.24, 0.55], end: [-0.26, 0.05] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.24, 0.55], end: [0.26, 0.05] }
  },
  'sleep-float': {
    bodyOffset: [0, 0.35],
    bodyTilt: 0.22,
    headOffset: [0, 0],
    headTilt: 0.25,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.72, 1.95], end: [-0.88, 1.72] },
    rightArm: { root: [0.38, 1.85], ctrl: [0.72, 1.95], end: [0.88, 1.72] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.32, 0.62], end: [-0.45, 0.20] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.32, 0.62], end: [0.45, 0.20] }
  },
  'jump-out-of-hole': {
    bodyOffset: [0, 0.35],
    bodyTilt: -0.05,
    headOffset: [0, 0.06],
    headTilt: 0,
    leftArm: { root: [-0.38, 1.90], ctrl: [-0.78, 2.25], end: [-0.88, 2.65] },
    rightArm: { root: [0.38, 1.90], ctrl: [0.78, 2.25], end: [0.88, 2.65] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.38, 0.72], end: [-0.32, 0.32] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.38, 0.72], end: [0.32, 0.32] }
  },
  'dive-into-hole': {
    bodyOffset: [0, 0.25],
    bodyTilt: 2.65,
    headOffset: [0, 0],
    headTilt: 0.1,
    leftArm: { root: [-0.38, 1.90], ctrl: [-0.55, 2.25], end: [-0.28, 2.65] },
    rightArm: { root: [0.38, 1.90], ctrl: [0.55, 2.25], end: [0.28, 2.65] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.42, 0.65], end: [-0.55, 0.20] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.42, 0.65], end: [0.55, 0.20] }
  },
  'shout-with-fist-up': {
    bodyOffset: [0, 0.05],
    bodyTilt: 0.08,
    headOffset: [0, 0.03],
    headTilt: -0.10,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.62, 1.52], end: [-0.46, 1.20] },
    rightArm: { root: [0.38, 1.88], ctrl: [0.72, 2.22], end: [0.54, 2.66] },
    leftLeg: { root: [-0.22, 1.05], ctrl: [-0.30, 0.55], end: [-0.36, 0.05] },
    rightLeg: { root: [0.22, 1.05], ctrl: [0.30, 0.55], end: [0.36, 0.05] }
  },
  'peek-from-behind': {
    bodyOffset: [-0.18, 0],
    bodyTilt: -0.22,
    headOffset: [0.12, 0],
    headTilt: 0.18,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.56, 1.55], end: [-0.38, 1.32] },
    rightArm: { root: [0.38, 1.85], ctrl: [0.68, 1.80], end: [0.76, 1.48] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.24, 0.55], end: [-0.26, 0.05] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.24, 0.55], end: [0.26, 0.05] }
  },
  sneak: {
    bodyOffset: [0, -0.14],
    bodyTilt: -0.24,
    headOffset: [0.08, -0.02],
    headTilt: 0.18,
    leftArm: { root: [-0.38, 1.85], ctrl: [-0.66, 1.75], end: [-0.74, 1.46] },
    rightArm: { root: [0.38, 1.85], ctrl: [0.68, 1.78], end: [0.78, 1.52] },
    leftLeg: { root: [-0.20, 1.05], ctrl: [-0.36, 0.62], end: [-0.42, 0.06] },
    rightLeg: { root: [0.20, 1.05], ctrl: [0.36, 0.62], end: [0.32, 0.12] }
  }
};
