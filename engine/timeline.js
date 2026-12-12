import { clamp } from './prng.js';

/**
 * Resolves deterministic timeline state at frameIndex.
 */
export class Timeline {
  constructor(film) {
    this.film = film;
    this.fps = film.fps || 30;
    this.width = film.width || 1080;
    this.height = film.height || 1920;
    this.shots = film.shots || [];
    this.words = film.words || [];
    this.duration = this.shots.length > 0 ? this.shots[this.shots.length - 1].t1 : 0;
    this.totalFrames = Math.ceil(this.duration * this.fps);
  }

  getTime(frameIndex) {
    return frameIndex / this.fps;
  }

  getShotAtTime(t) {
    for (let i = 0; i < this.shots.length; i++) {
      const s = this.shots[i];
      if (t >= s.t0 && t < s.t1) {
        return { shot: s, index: i };
      }
    }
    const lastIdx = this.shots.length - 1;
    if (lastIdx >= 0) {
      return { shot: this.shots[lastIdx], index: lastIdx };
    }
    return { shot: null, index: -1 };
  }

  /**
   * Returns active shot info and any ongoing transition from the previous shot.
   */
  evaluate(frameIndex) {
    const f = clamp(frameIndex, 0, Math.max(0, this.totalFrames - 1));
    const t = f / this.fps;
    const { shot, index } = this.getShotAtTime(t);
    if (!shot) {
      return { frameIndex: f, time: t, shot: null, shotIndex: -1, prevShot: null, transition: null };
    }

    const shotDur = Math.max(0.001, shot.t1 - shot.t0);
    const localTime = clamp(t - shot.t0, 0, shotDur);
    const localProgress = clamp(localTime / shotDur, 0, 1);
    const localFrame = Math.floor(localTime * this.fps + 1e-6);

    // Check transitionIn
    let transition = null;
    const tr = shot.transitionIn;
    const trType = typeof tr === 'string' ? tr : tr?.type || 'cut';
    const trFrames = typeof tr === 'object' && tr?.frames ? tr.frames : (trType === 'dissolve' ? 10 : trType === 'flashCut' ? 2 : trType === 'whipPan' ? 6 : trType === 'wipeByForeground' ? 10 : 0);

    if (index > 0 && trType !== 'cut' && trFrames > 0) {
      const trDur = trFrames / this.fps;
      if (localTime < trDur) {
        transition = {
          type: trType,
          progress: clamp(localTime / trDur, 0, 1),
          frames: trFrames,
          localFrame,
          color: typeof tr === 'object' ? tr.color : undefined,
          prevShot: this.shots[index - 1]
        };
      }
    }

    // Active word for captions and lip-flap
    let activeWord = null;
    let activeWordIndex = -1;
    for (let i = 0; i < this.words.length; i++) {
      const w = this.words[i];
      if (t >= w.t0 && t < w.t1) {
        activeWord = w;
        activeWordIndex = i;
        break;
      }
    }

    return {
      frameIndex: f,
      time: t,
      fps: this.fps,
      shot,
      shotIndex: index,
      localTime,
      localProgress,
      localFrame,
      transition,
      activeWord,
      activeWordIndex,
      isLastFrameWindow: f >= this.totalFrames - 6
    };
  }
}
