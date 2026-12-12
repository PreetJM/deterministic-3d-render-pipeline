import * as THREE from 'three';
import { createRenderer } from './renderer.js';
import { createPostPipeline } from './post.js';
import { Timeline } from './timeline.js';
import { Character } from './characters/Character.js';
import { buildSet, buildProp } from './sets/index.js';
import { applyLightingPreset } from './lighting.js';
import { evaluateCamera, applyCameraState } from './camera.js';
import { buildShotFX } from './fx/index.js';
import { TransitionOverlay } from './transitions.js';
import { CaptionOverlay } from './captions.js';
import { clamp, hashString, mulberry32 } from './prng.js';

export class Engine {
  constructor(canvas, film) {
    this.film = film;
    this.width = film.width || 1080;
    this.height = film.height || 1920;
    this.fps = film.fps || 30;

    this.renderer = createRenderer(canvas, this.width, this.height, 1.08);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, this.width / this.height, 0.1, 120);
    this.timeline = new Timeline(film);

    this.post = createPostPipeline(this.renderer, this.scene, this.camera, this.width, this.height);
    this.transitions = new TransitionOverlay(this.width, this.height);
    this.captions = new CaptionOverlay(this.width, this.height);

    // Offscreen target for dissolve & screenReveal
    this.prevShotRT = new THREE.WebGLRenderTarget(this.width, this.height, {
      colorSpace: THREE.SRGBColorSpace
    });
    this.screenRevealRT = new THREE.WebGLRenderTarget(512, 512, {
      colorSpace: THREE.SRGBColorSpace
    });

    // Prebuild cast
    this.cast = new Map();
    for (const [id, spec] of Object.entries(film.cast || {})) {
      this.cast.set(id, new Character(id, spec));
    }

    // Cache sets & FX per shot, and reuse a single lighting rig to avoid WebGL shadow-map leaks
    this.sets = new Map();
    this.shotFX = new Map();
    this.dynamicGroup = new THREE.Group();
    this.dynamicGroup.name = 'dynamic_shot_group';
  }

  _getShotFX(shot) {
    if (!this.shotFX.has(shot.id)) {
      this.shotFX.set(shot.id, buildShotFX(shot.fx || [], shot.id));
    }
    return this.shotFX.get(shot.id);
  }

  _getSet(name, opts = {}) {
    const key = `${name}:${JSON.stringify(opts)}`;
    if (!this.sets.has(key)) {
      this.sets.set(key, buildSet(name, opts));
    }
    return this.sets.get(key);
  }

  _clearScene() {
    // Dispose transient lighting shadow maps & dynamic props to prevent GPU memory leak
    this.scene.traverse((obj) => {
      if (obj.isDirectionalLight && obj.shadow && obj.shadow.map) {
        obj.shadow.map.dispose();
        obj.shadow.map = null;
      }
    });
    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]);
    }
    for (const child of this.dynamicGroup.children) {
      if (child.userData?.isTransientProp) {
        child.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) {
            if (o.material.map) o.material.map.dispose();
            o.material.dispose();
          }
        });
      }
    }
    while (this.dynamicGroup.children.length > 0) {
      this.dynamicGroup.remove(this.dynamicGroup.children[0]);
    }
  }

  _renderShotToScene(shot, localTime, localProgress, globalTime, activeWord, frameIndex) {
    this._clearScene();

    const setGroup = this._getSet(shot.set || 'townSquare', shot.setOpts || {});
    this.scene.add(setGroup);

    const lightState = applyLightingPreset(
      this.scene,
      shot.lighting || 'day-interior-window',
      localTime,
      shot.lightingEvents || []
    );

    const camState = evaluateCamera(shot.camera, {
      localProgress,
      localTime,
      shotId: shot.id
    });
    applyCameraState(this.camera, camState);

    // Update actors
    for (const actorSpec of shot.actors || []) {
      const char = this.cast.get(actorSpec.id);
      if (!char) continue;
      char.update({
        actorSpec,
        camera: this.camera,
        localTime,
        globalTime,
        fps: this.fps,
        activeWord,
        keyLightPos: lightState.keyLightPos,
        ambientTint: lightState.ambientTint,
        rimColor: lightState.rimColor,
        rimStrength: lightState.rimStrength
      });
      this.scene.add(char.group);
    }

    // Props
    for (const propSpec of shot.props || []) {
      const prop = buildProp(propSpec, localTime);
      prop.userData.isTransientProp = true;
      this.dynamicGroup.add(prop);
    }

    // FX (cached per shot)
    const fx = this._getShotFX(shot);
    fx.update(localTime);
    this.dynamicGroup.add(fx.group);

    this.scene.add(this.dynamicGroup);

    // Signature 1-frame ink "boil" every 3 frames on story props (Section 12.2)
    const boilStep = Math.floor(frameIndex / 3);
    const boilRng = mulberry32(hashString(`boil_${boilStep}`));
    this.scene.traverse((obj) => {
      if (obj.userData && obj.userData.isInkBoil) {
        const base = obj.userData.baseScale || 1.03;
        const jitter = (boilRng() - 0.5) * 0.012;
        obj.scale.setScalar(base + jitter);
      }
    });

    this.post.setSettings({
      bloom: lightState.bloom,
      grade: lightState.grade,
      time: globalTime
    });
  }

  /**
   * Pure deterministic frame renderer. Seeking to any frameIndex produces the exact same image.
   */
  renderFrame(frameIndex) {
    const state = this.timeline.evaluate(frameIndex);
    if (!state.shot) return state;

    const { shot, localTime, localProgress, time, transition, activeWord, isLastFrameWindow } = state;

    // If dissolve transition is active, render previous shot into prevShotRT first
    let prevTex = null;
    if (transition && transition.type === 'dissolve' && transition.prevShot) {
      const prev = transition.prevShot;
      const prevDur = Math.max(0.001, prev.t1 - prev.t0);
      const prevLocal = clamp(prevDur - (transition.frames / this.fps) + localTime, 0, prevDur);
      this._renderShotToScene(prev, prevLocal, clamp(prevLocal / prevDur, 0, 1), time, activeWord, frameIndex);
      this.renderer.setRenderTarget(this.prevShotRT);
      this.renderer.clear();
      this.renderer.render(this.scene, this.camera);
      this.renderer.setRenderTarget(null);
      prevTex = this.prevShotRT.texture;
    }

    // If this shot has a live screenReveal / screenFeed, render that shot into screenRevealRT
    // and bind it to the 'tv_screen' mesh inside the current set!
    let liveScreenTex = null;
    const feedShotId = shot.screenFeed || (transition?.type === 'screenReveal' ? transition.prevShot?.id : null);
    if (feedShotId) {
      const feedShot = this.timeline.shots.find((s) => s.id === feedShotId);
      if (feedShot) {
        const feedDur = Math.max(0.001, feedShot.t1 - feedShot.t0);
        const feedLocal = clamp(localTime % feedDur, 0, feedDur);
        this._renderShotToScene(feedShot, feedLocal, clamp(feedLocal / feedDur, 0, 1), time, activeWord, frameIndex);
        this.renderer.setRenderTarget(this.screenRevealRT);
        this.renderer.clear();
        this.renderer.render(this.scene, this.camera);
        this.renderer.setRenderTarget(null);
        liveScreenTex = this.screenRevealRT.texture;
      }
    }

    // Main shot render
    this._renderShotToScene(shot, localTime, localProgress, time, activeWord, frameIndex);

    // Map live screenReveal feed onto tv_screen mesh if present
    if (liveScreenTex) {
      const tvMesh = this.scene.getObjectByName('tv_screen');
      if (tvMesh && tvMesh.material) {
        tvMesh.material.map = liveScreenTex;
        tvMesh.material.emissiveMap = liveScreenTex;
        tvMesh.material.emissiveIntensity = 0.78;
        tvMesh.material.needsUpdate = true;
      }
    }

    this.renderer.setRenderTarget(null);
    this.renderer.clear();
    this.post.render();

    // Transitions overlay
    this.transitions.update(transition, prevTex);
    this.transitions.render(this.renderer);

    // End-frame ink-circle iris stamp on last 6 frames
    let irisProgress = 0;
    if (isLastFrameWindow) {
      const fFromEnd = this.timeline.totalFrames - 1 - state.frameIndex;
      irisProgress = clamp(1 - fFromEnd / 6, 0.05, 1);
    }

    // Captions + iris overlay (after post-processing!)
    this.captions.update({
      activeWord,
      time,
      fps: this.fps,
      irisProgress
    });
    this.captions.render(this.renderer);

    return state;
  }
}
