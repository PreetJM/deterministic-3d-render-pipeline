/**
 * Synchronized voice-over audio helper for preview.html.
 */
export class PreviewAudio {
  constructor(src) {
    this.audio = src ? new Audio(src) : null;
    if (this.audio) {
      this.audio.preload = 'auto';
    }
  }

  syncToTime(t, playing) {
    if (!this.audio) return;
    if (Math.abs(this.audio.currentTime - t) > 0.12) {
      this.audio.currentTime = Math.max(0, t);
    }
    if (playing && this.audio.paused) {
      this.audio.play().catch(() => {});
    } else if (!playing && !this.audio.paused) {
      this.audio.pause();
    }
  }

  pause() {
    if (this.audio && !this.audio.paused) {
      this.audio.pause();
    }
  }
}
