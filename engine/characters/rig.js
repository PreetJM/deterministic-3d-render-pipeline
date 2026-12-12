import { POSES } from './poses.js';
import { clamp, easeOutBack, hashString, lerp, mulberry32 } from '../prng.js';

function clonePose(p) {
  return {
    bodyOffset: [...p.bodyOffset],
    bodyTilt: p.bodyTilt,
    headOffset: [...p.headOffset],
    headTilt: p.headTilt,
    leftArm: { root: [...p.leftArm.root], ctrl: [...p.leftArm.ctrl], end: [...p.leftArm.end] },
    rightArm: { root: [...p.rightArm.root], ctrl: [...p.rightArm.ctrl], end: [...p.rightArm.end] },
    leftLeg: { root: [...p.leftLeg.root], ctrl: [...p.leftLeg.ctrl], end: [...p.leftLeg.end] },
    rightLeg: { root: [...p.rightLeg.root], ctrl: [...p.rightLeg.ctrl], end: [...p.rightLeg.end] }
  };
}

function lerpVec2(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
}

function lerpLimb(a, b, t) {
  return {
    root: lerpVec2(a.root, b.root, t),
    ctrl: lerpVec2(a.ctrl, b.ctrl, t),
    end: lerpVec2(a.end, b.end, t)
  };
}

export function lerpPose(a, b, t) {
  return {
    bodyOffset: lerpVec2(a.bodyOffset, b.bodyOffset, t),
    bodyTilt: lerp(a.bodyTilt, b.bodyTilt, t),
    headOffset: lerpVec2(a.headOffset, b.headOffset, t),
    headTilt: lerp(a.headTilt, b.headTilt, t),
    leftArm: lerpLimb(a.leftArm, b.leftArm, t),
    rightArm: lerpLimb(a.rightArm, b.rightArm, t),
    leftLeg: lerpLimb(a.leftLeg, b.leftLeg, t),
    rightLeg: lerpLimb(a.rightLeg, b.rightLeg, t)
  };
}

/**
 * Evaluates deterministic character rig state at shot-local time `localTime` (seconds).
 */
export function evaluateRig(actorSpec, { localTime, globalTime, fps = 30, activeWord = null, charId = 'char' }) {
  const rng = mulberry32(hashString(charId));
  const phase = rng() * Math.PI * 2;
  const blinkPeriod = 2.6 + rng() * 1.4; // 2.5 - 4.0 s

  // Resolve pose timeline (supports single `pose` or array `poses: [{at, pose}]`)
  const poseEvents = Array.isArray(actorSpec.poses)
    ? actorSpec.poses
    : [{ at: 0, pose: actorSpec.pose || 'stand' }];

  let currentPoseName = poseEvents[0]?.pose || 'stand';
  let prevPoseName = currentPoseName;
  let poseChangedAt = 0;

  for (let i = 0; i < poseEvents.length; i++) {
    if (localTime >= (poseEvents[i].at || 0)) {
      if (i > 0) prevPoseName = poseEvents[i - 1].pose || currentPoseName;
      currentPoseName = poseEvents[i].pose || 'stand';
      poseChangedAt = poseEvents[i].at || 0;
    }
  }

  const targetPose = POSES[currentPoseName] || POSES.stand;
  const fromPose = POSES[prevPoseName] || targetPose;
  const transitionFrames = 4; // 3-5 frames snap with easeOutBack
  const elapsedFrames = (localTime - poseChangedAt) * fps;
  const tSnap = poseChangedAt > 0 ? easeOutBack(clamp(elapsedFrames / transitionFrames, 0, 1), 1.4) : 1;

  let rig = clonePose(lerpPose(fromPose, targetPose, tSnap));
  let squash = 1.0;

  // Walk cycle (12-frame bouncy cycle)
  if (actorSpec.walk) {
    const cycle = ((globalTime * fps) % 12) / 12;
    const ang = cycle * Math.PI * 2;
    const swing = Math.sin(ang) * 0.34;
    const liftL = Math.max(0, Math.cos(ang)) * 0.14;
    const liftR = Math.max(0, -Math.cos(ang)) * 0.14;
    rig.bodyOffset[1] += Math.abs(Math.sin(ang)) * 0.04;
    rig.leftLeg.end = [-0.12 + swing, 0.05 + liftL];
    rig.leftLeg.ctrl = [-0.10 + swing * 0.6, 0.55 + liftL * 0.5];
    rig.rightLeg.end = [0.12 - swing, 0.05 + liftR];
    rig.rightLeg.ctrl = [0.10 - swing * 0.6, 0.55 + liftR * 0.5];
    rig.leftArm.end = [-0.42 - swing * 0.9, 1.15];
    rig.rightArm.end = [0.42 + swing * 0.9, 1.15];
  }

  // Digging 2-pose shovel loop
  if (currentPoseName === 'dig' && !actorSpec.hold) {
    const digCycle = Math.sin(globalTime * Math.PI * 3.2);
    rig.bodyTilt += digCycle * 0.12;
    rig.leftArm.end[0] += digCycle * 0.12;
    rig.leftArm.end[1] -= digCycle * 0.1;
    rig.rightArm.end[1] -= digCycle * 0.12;
  }

  // Zero-g float
  if (actorSpec.float) {
    const t = globalTime + phase;
    rig.bodyOffset[0] += Math.sin(t * 1.1) * 0.06;
    rig.bodyOffset[1] += Math.cos(t * 0.85) * 0.08;
    rig.bodyTilt += Math.sin(t * 0.7) * 0.08;
    const lag = Math.sin((globalTime - 6 / fps) * 1.3 + phase) * 0.08;
    rig.leftArm.end[1] += lag;
    rig.rightArm.end[1] -= lag;
    rig.leftLeg.end[1] += lag * 0.7;
    rig.rightLeg.end[1] -= lag * 0.7;
  }

  // Squash & stretch events
  if (Array.isArray(actorSpec.squashEvents)) {
    for (const ev of actorSpec.squashEvents) {
      const df = (localTime - ev.at) * fps;
      if (df >= 0 && df < 6) {
        if (ev.type === 'land') {
          squash = df < 2 ? 0.80 : df < 4 ? 1.08 : lerp(1.08, 1.0, (df - 4) / 2);
        } else if (ev.type === 'jump') {
          squash = df < 3 ? 1.15 : lerp(1.15, 1.0, (df - 3) / 3);
        }
      }
    }
  }

  // Idle life (disabled during hold-and-hit punchline frames)
  if (!actorSpec.hold) {
    const breathe = Math.sin(globalTime * Math.PI * 2 * 0.4 + phase) * 0.015;
    squash *= 1 + breathe;
    rig.headOffset[1] += Math.sin(globalTime * Math.PI * 2 * 0.8 + phase) * 0.008;
  }

  // Face expression evaluation (instant swaps)
  const faceEvents = Array.isArray(actorSpec.faces)
    ? actorSpec.faces
    : [{ at: 0, face: actorSpec.face || 'dot', brows: actorSpec.brows || 'flat', mouth: actorSpec.mouth || 'line' }];

  let faceState = {
    eyes: 'dot',
    brows: 'flat',
    mouth: 'line',
    extras: actorSpec.faceExtras || []
  };

  for (const fe of faceEvents) {
    if (localTime >= (fe.at || 0)) {
      faceState = {
        eyes: fe.eyes || fe.face || faceState.eyes,
        brows: fe.brows || faceState.brows,
        mouth: fe.mouth || faceState.mouth,
        extras: fe.extras || faceState.extras
      };
    }
  }

  // Automatic blink every 2.5-4 s (2 frames of sleep eyes), unless wide/squint/sleep
  const blinkPos = (globalTime + phase) % blinkPeriod;
  if (blinkPos < 2 / fps && !['wide', 'sleep', 'happy', 'squint'].includes(faceState.eyes)) {
    faceState.eyes = 'sleep';
  }

  // Lip-flap when speaking
  if (actorSpec.speaking && activeWord) {
    const wText = activeWord.w || '';
    const subIdx = Math.floor((globalTime * 9) % 4);
    const hasVowel = /[aeiou]/i.test(wText);
    const shapes = hasVowel ? ['talk-a', 'talk-o', 'talk-e', 'talk-closed'] : ['talk-e', 'talk-closed', 'talk-a', 'talk-closed'];
    faceState.mouth = shapes[subIdx];
  }

  return {
    rig,
    squash,
    face: faceState,
    sweatOffsetPx: (globalTime * fps) * 4
  };
}
