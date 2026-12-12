import * as THREE from 'three';
import { clamp, easeInOutSine, easeOutExpo } from './prng.js';

/**
 * Full-screen transition overlay rendered between main scene and captions.
 * Supports flashCut, wipeByForeground, dissolve (via prevTex), and whipPan streak.
 */
export class TransitionOverlay {
  constructor(width = 1080, height = 1920) {
    this.width = width;
    this.height = height;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(0, width, height, 0, -10, 10);

    // Dissolve / previous shot quad
    this.dissolveMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthTest: false
    });
    this.dissolveQuad = new THREE.Mesh(new THREE.PlaneGeometry(width, height), this.dissolveMat);
    this.dissolveQuad.position.set(width / 2, height / 2, 1);
    this.dissolveQuad.visible = false;
    this.scene.add(this.dissolveQuad);

    // Flash quad (2-frame white or red flash)
    this.flashMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthTest: false
    });
    this.flashQuad = new THREE.Mesh(new THREE.PlaneGeometry(width, height), this.flashMat);
    this.flashQuad.position.set(width / 2, height / 2, 2);
    this.flashQuad.visible = false;
    this.scene.add(this.flashQuad);

    // Foreground wipe bar (stylized dark painted object sweeping across lens)
    this.wipeMat = new THREE.MeshBasicMaterial({
      color: 0x1b1518,
      transparent: false,
      depthTest: false
    });
    this.wipeQuad = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.25, height * 1.1), this.wipeMat);
    this.wipeQuad.position.set(-width, height / 2, 3);
    this.wipeQuad.rotation.z = 0.08;
    this.wipeQuad.visible = false;
    this.scene.add(this.wipeQuad);
  }

  update(transition, prevShotTexture = null) {
    this.dissolveQuad.visible = false;
    this.flashQuad.visible = false;
    this.wipeQuad.visible = false;

    if (!transition) return;

    const p = clamp(transition.progress, 0, 1);

    if (transition.type === 'dissolve' && prevShotTexture) {
      this.dissolveMat.map = prevShotTexture;
      this.dissolveMat.opacity = 1 - easeInOutSine(p);
      this.dissolveMat.needsUpdate = true;
      this.dissolveQuad.visible = true;
    } else if (transition.type === 'flashCut') {
      this.flashMat.color.set(transition.color || '#ffffff');
      this.flashMat.opacity = 1 - p * 0.7;
      this.flashQuad.visible = true;
    } else if (transition.type === 'wipeByForeground') {
      const u = easeInOutSine(p);
      // Sweeps from right-to-left across lens
      this.wipeQuad.position.x = (1 - u) * (this.width * 0.65) - u * (this.width * 0.85);
      this.wipeQuad.visible = true;
    } else if (transition.type === 'whipPan') {
      // Subtle directional blur flash on first 2 frames
      if (p < 0.4) {
        this.flashMat.color.set('#14161f');
        this.flashMat.opacity = (1 - easeOutExpo(p / 0.4)) * 0.45;
        this.flashQuad.visible = true;
      }
    }
  }

  render(renderer) {
    if (!this.dissolveQuad.visible && !this.flashQuad.visible && !this.wipeQuad.visible) return;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
  }
}
