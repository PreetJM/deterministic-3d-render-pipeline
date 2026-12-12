import * as THREE from 'three';
import { clamp, easeInOutSine, easeOutExpo, fbm1D, hashString, lerp } from './prng.js';

export function lensToFov(lensMm = 40) {
  // 36mm gate height equivalent for crisp portrait framing on 9:16
  return THREE.MathUtils.radToDeg(2 * Math.atan(18 / Math.max(12, lensMm)));
}

/**
 * Evaluates deterministic camera position, lookAt, fov, and roll for a shot at localProgress [0..1].
 */
export function evaluateCamera(cameraSpec = {}, { localProgress = 0, localTime = 0, shotId = 's01' }) {
  const move = cameraSpec.move || 'pushIn';
  const from = cameraSpec.from || [0, 1.35, 3.4];
  const to = cameraSpec.to || null;
  const lookFrom = cameraSpec.lookAt || [0, 1.15, 0];
  const lookTo = cameraSpec.lookAtTo || lookFrom;
  const lensFrom = cameraSpec.lens || 40;
  const lensTo = cameraSpec.lensTo || lensFrom;

  const fastMove = move === 'snapZoom' || move === 'whipPan';
  const u = fastMove ? easeOutExpo(localProgress) : easeInOutSine(localProgress);

  let pos = [...from];
  let target = [...lookFrom];
  let lens = lerp(lensFrom, lensTo, u);
  let roll = 0;

  if (to) {
    pos = [lerp(from[0], to[0], u), lerp(from[1], to[1], u), lerp(from[2], to[2], u)];
    target = [lerp(lookFrom[0], lookTo[0], u), lerp(lookFrom[1], lookTo[1], u), lerp(lookFrom[2], lookTo[2], u)];
  } else {
    // Procedural default motion so the camera NEVER stops moving
    const dx = from[0] - lookFrom[0];
    const dz = from[2] - lookFrom[2];
    const dist = Math.hypot(dx, dz) || 3;
    const baseAngle = Math.atan2(dx, dz);

    if (move === 'pushIn') {
      const d = dist * (1 - 0.08 * u);
      const ang = baseAngle + THREE.MathUtils.degToRad(2.2 * u);
      pos[0] = lookFrom[0] + Math.sin(ang) * d;
      pos[2] = lookFrom[2] + Math.cos(ang) * d;
    } else if (move === 'pullOut' || move === 'revealPullback') {
      const mult = move === 'revealPullback' ? 1.8 : 1.12;
      const d = dist * lerp(1.0, mult, u);
      pos[0] = lookFrom[0] + Math.sin(baseAngle - 0.04 * u) * d;
      pos[2] = lookFrom[2] + Math.cos(baseAngle - 0.04 * u) * d;
      if (move === 'revealPullback') pos[1] = lerp(from[1], from[1] + 0.6, u);
    } else if (move === 'arcLeft' || move === 'arcRight') {
      const dir = move === 'arcLeft' ? -1 : 1;
      const ang = baseAngle + dir * THREE.MathUtils.degToRad(14 * u);
      pos[0] = lookFrom[0] + Math.sin(ang) * dist;
      pos[2] = lookFrom[2] + Math.cos(ang) * dist;
    } else if (move === 'craneUp' || move === 'craneDown') {
      const dir = move === 'craneUp' ? 1 : -1;
      pos[1] = from[1] + dir * 0.65 * u;
    } else if (move === 'trackWith' || move === 'followObject') {
      const drift = move === 'followObject' ? 1.1 : 0.75;
      pos[0] = from[0] + drift * u;
      target[0] = lookFrom[0] + drift * u;
    } else if (move === 'snapZoom') {
      lens = lerp(lensFrom, lensFrom * 1.45, easeOutExpo(clamp(localProgress * 3.5, 0, 1)));
    } else if (move === 'whipPan') {
      const panU = easeOutExpo(clamp(localProgress * 2.5, 0, 1));
      target[0] = lookFrom[0] + lerp(-1.5, 0.2, panU);
    }
  }

  // Gentle breathing arc even on custom from->to moves, plus handheld Perlin shake
  if (move === 'handheld') {
    const seed = hashString(shotId);
    pos[0] += fbm1D(localTime * 3.2, seed) * 0.035;
    pos[1] += fbm1D(localTime * 3.6, seed + 17) * 0.03;
    roll = THREE.MathUtils.degToRad(fbm1D(localTime * 2.8, seed + 53) * 0.65);
  }

  return {
    position: new THREE.Vector3(...pos),
    lookAt: new THREE.Vector3(...target),
    fov: lensToFov(lens),
    roll
  };
}

export function applyCameraState(camera, state) {
  camera.position.copy(state.position);
  camera.fov = state.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(state.lookAt);
  if (state.roll) {
    camera.rotateZ(state.roll);
  }
}
