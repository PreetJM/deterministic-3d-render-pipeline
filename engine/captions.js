import * as THREE from 'three';
import { clamp, easeOutBack } from './prng.js';

/**
 * Renders crisp 1-word captions on a dedicated orthographic overlay AFTER post-processing,
 * plus the signature end-frame ink-circle iris stamp.
 */
export class CaptionOverlay {
  constructor(width = 1080, height = 1920) {
    this.width = width;
    this.height = height;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(0, width, height, 0, -10, 10);

    // Caption canvas texture (full-width strip around y = 70% from top -> 30% from bottom)
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = 320;
    this.ctx = this.canvas.getContext('2d');

    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;

    this.mat = new THREE.MeshBasicMaterial({
      map: this.tex,
      transparent: true,
      depthTest: false
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(width, 320), this.mat);
    // 70% from top => 0.30 * height from bottom in Three.js ortho coords
    this.quad.position.set(width / 2, height * 0.30, 1);
    this.scene.add(this.quad);

    // End-frame ink-circle iris stamp
    this.irisCanvas = document.createElement('canvas');
    this.irisCanvas.width = 540;
    this.irisCanvas.height = 960;
    this.irisCtx = this.irisCanvas.getContext('2d');
    this.irisTex = new THREE.CanvasTexture(this.irisCanvas);
    this.irisTex.colorSpace = THREE.SRGBColorSpace;
    this.irisMat = new THREE.MeshBasicMaterial({
      map: this.irisTex,
      transparent: true,
      depthTest: false
    });
    this.irisQuad = new THREE.Mesh(new THREE.PlaneGeometry(width, height), this.irisMat);
    this.irisQuad.position.set(width / 2, height / 2, 2);
    this.irisQuad.visible = false;
    this.scene.add(this.irisQuad);

    this._lastKey = '';
  }

  update({ activeWord = null, time = 0, fps = 30, irisProgress = 0 }) {
    // Update iris stamp on final frames
    if (irisProgress > 0) {
      this.irisQuad.visible = true;
      const w = this.irisCanvas.width;
      const h = this.irisCanvas.height;
      const ctx = this.irisCtx;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#0d0a09';
      ctx.fillRect(0, 0, w, h);

      const maxR = Math.hypot(w / 2, h / 2);
      const r = Math.max(0, maxR * (1 - clamp(irisProgress, 0, 1)));
      if (r > 1) {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(w / 2, h * 0.52, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Ink ring border
        ctx.strokeStyle = '#231a17';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(w / 2, h * 0.52, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      this.irisTex.needsUpdate = true;
    } else {
      this.irisQuad.visible = false;
    }

    if (!activeWord || !activeWord.w) {
      this.quad.visible = false;
      return;
    }
    this.quad.visible = true;

    const elapsedFrames = (time - activeWord.t0) * fps;
    const popU = clamp(elapsedFrames / 4, 0, 1);
    const scale = popU < 1 ? 0.6 + 0.4 * easeOutBack(popU, 1.8) : 1.0;

    const isAccent = Boolean(activeWord.accent);
    const finalScale = scale * (isAccent ? 1.15 : 1.0);
    this.quad.scale.set(finalScale, finalScale, 1);

    const key = `${activeWord.w}|${isAccent}`;
    if (key !== this._lastKey) {
      this._lastKey = key;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.clearRect(0, 0, w, h);

      ctx.font = '800 74px "Poppins", "Arial Black", "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Soft drop shadow (0, 4px, blur 6, 45% black)
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 4;
      ctx.shadowBlur = 6;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 18; // 9px outer stroke each side
      ctx.strokeText(activeWord.w, w / 2, h / 2);
      ctx.restore();

      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 18;
      ctx.strokeText(activeWord.w, w / 2, h / 2);

      ctx.fillStyle = isAccent ? '#ffd84a' : '#ffffff';
      ctx.fillText(activeWord.w, w / 2, h / 2);

      this.tex.needsUpdate = true;
    }
  }

  render(renderer) {
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
  }
}
