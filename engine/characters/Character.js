import * as THREE from 'three';
import { getFaceTexture } from './faces.js';
import { evaluateRig } from './rig.js';
import { clamp, hashString } from '../prng.js';

const INK_COLOR = new THREE.Color('#231a17');
const HEAD_FILL = new THREE.Color('#fbfbf9');
const SHADOW_CRESCENT = new THREE.Color('#d8d9e2');

function createOvalShape(rx, ry, segments = 40) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  return shape;
}

function createBodyShape(type = 'bean', w = 0.9, h = 0.95) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const shape = new THREE.Shape();

  if (type === 'capsule' || type === 'capsule-tall') {
    const r = hw;
    const straight = Math.max(0.05, hh - r);
    shape.absarc(0, straight, r, 0, Math.PI, false);
    shape.lineTo(-r, -straight);
    shape.absarc(0, -straight, r, Math.PI, Math.PI * 2, false);
    shape.closePath();
    return shape;
  }

  // Default: rounded jelly-bean / egg (slightly wider at bottom)
  const topW = type === 'stout' ? hw * 0.92 : hw * 0.84;
  const botW = hw * 1.04;
  shape.moveTo(0, hh);
  shape.bezierCurveTo(topW * 1.05, hh, botW * 1.08, hh * 0.15, botW, -hh * 0.35);
  shape.bezierCurveTo(botW * 0.95, -hh, topW * 0.5, -hh, 0, -hh);
  shape.bezierCurveTo(-topW * 0.5, -hh, -botW * 0.95, -hh, -botW, -hh * 0.35);
  shape.bezierCurveTo(-botW * 1.08, hh * 0.15, -topW * 1.05, hh, 0, hh);
  return shape;
}

function createShapeTexture({
  width = 512,
  height = 512,
  drawFn
}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a ribbon mesh along a quadratic Bezier curve with rounded caps.
 */
function updateBezierRibbon(geometry, root, ctrl, end, halfWidth, segments = 12) {
  const pos = geometry.attributes.position;
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const mt = 1 - t;
    const x = mt * mt * root[0] + 2 * mt * t * ctrl[0] + t * t * end[0];
    const y = mt * mt * root[1] + 2 * mt * t * ctrl[1] + t * t * end[1];
    pts.push([x, y]);
  }
  for (let i = 0; i <= segments; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(segments, i + 1)];
    let dx = next[0] - prev[0];
    let dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * halfWidth;
    const ny = (dx / len) * halfWidth;
    pos.setXYZ(i * 2, pts[i][0] + nx, pts[i][1] + ny, 0);
    pos.setXYZ(i * 2 + 1, pts[i][0] - nx, pts[i][1] - ny, 0);
  }
  pos.needsUpdate = true;
}

function createRibbonGeometry(segments = 12) {
  const geom = new THREE.BufferGeometry();
  const positions = new Float32Array((segments + 1) * 2 * 3);
  const indices = [];
  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setIndex(indices);
  return geom;
}

/**
 * Flat 2D hand-inked character living in 3D space (cylindrical billboard).
 */
export class Character {
  constructor(id, spec = {}) {
    this.id = id;
    this.spec = spec;
    this.H = spec.H || 0.54; // Head diameter in world meters (~1.62 m total height = 3 H)
    this.bodyType = spec.body || 'bean';
    this.bodyW = (spec.bodyW || (this.bodyType === 'stout' ? 0.96 : 0.86)) * this.H;
    this.bodyH = (spec.bodyH || (this.bodyType === 'capsule-tall' ? 1.18 : 0.92)) * this.H;
    this.color = spec.color || '#f5c518';
    this.hair = spec.hair || 'tuft-brown';
    this.hat = spec.hat || null;
    this.extras = spec.extras || [];
    this.nametag = this.extras.find((e) => e.startsWith('nametag:'))?.split(':')[1] || spec.nametag || '';

    this.group = new THREE.Group();
    this.group.name = `char_${id}`;

    this.rigRoot = new THREE.Group();
    this.group.add(this.rigRoot);

    this.bodyGroup = new THREE.Group();
    this.bodyGroup.position.set(0, 1.48 * this.H, 0);
    this.rigRoot.add(this.bodyGroup);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.48 * this.H + this.bodyH * 0.5 + this.H * 0.37, 0);
    this.rigRoot.add(this.headGroup);

    this._buildMeshes();
    this._buildShadowSilhouette();
  }

  _buildMeshes() {
    const H = this.H;
    const inkMat = new THREE.MeshBasicMaterial({ color: INK_COLOR, side: THREE.DoubleSide });
    this.inkMat = inkMat;

    // --- BODY ---
    const bodyShape = createBodyShape(this.bodyType, this.bodyW, this.bodyH);
    const bodyGeo = new THREE.ShapeGeometry(bodyShape, 28);
    // Normalize UVs for body canvas texture
    const bPos = bodyGeo.attributes.position;
    const bUv = new Float32Array(bPos.count * 2);
    for (let i = 0; i < bPos.count; i++) {
      bUv[i * 2] = bPos.getX(i) / (this.bodyW * 1.1) + 0.5;
      bUv[i * 2 + 1] = bPos.getY(i) / this.bodyH + 0.5;
    }
    bodyGeo.setAttribute('uv', new THREE.BufferAttribute(bUv, 2));

    this.bodyTex = this._createBodyTexture();
    this.bodyMat = new THREE.MeshBasicMaterial({
      map: this.bodyTex,
      color: new THREE.Color('#ffffff'),
      side: THREE.DoubleSide
    });
    this.bodyMesh = new THREE.Mesh(bodyGeo, this.bodyMat);
    this.bodyMesh.position.z = 0.01;
    this.bodyGroup.add(this.bodyMesh);

    // Body outline (scaled dynamically in screen pixels)
    this.bodyOutlineMesh = new THREE.Mesh(bodyGeo, inkMat);
    this.bodyOutlineMesh.position.z = -0.005;
    this.bodyGroup.add(this.bodyOutlineMesh);

    // --- HEAD ---
    const rx = H * 0.5;
    const ry = H * 0.46;
    const headShape = createOvalShape(rx, ry, 40);
    const headGeo = new THREE.ShapeGeometry(headShape, 40);
    const hPos = headGeo.attributes.position;
    const hUv = new Float32Array(hPos.count * 2);
    for (let i = 0; i < hPos.count; i++) {
      hUv[i * 2] = hPos.getX(i) / (rx * 2) + 0.5;
      hUv[i * 2 + 1] = hPos.getY(i) / (ry * 2) + 0.5;
    }
    headGeo.setAttribute('uv', new THREE.BufferAttribute(hUv, 2));

    this.headTex = this._createHeadTexture(1.0);
    this.headMat = new THREE.MeshBasicMaterial({
      map: this.headTex,
      color: new THREE.Color('#ffffff'),
      side: THREE.DoubleSide
    });
    this.headMesh = new THREE.Mesh(headGeo, this.headMat);
    this.headMesh.position.z = 0.03;
    this.headGroup.add(this.headMesh);

    this.headOutlineMesh = new THREE.Mesh(headGeo, inkMat);
    this.headOutlineMesh.position.z = 0.025;
    this.headGroup.add(this.headOutlineMesh);

    // Rim light mesh behind head/body
    this.rimMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0, side: THREE.DoubleSide });
    this.headRimMesh = new THREE.Mesh(headGeo, this.rimMat);
    this.headRimMesh.position.z = 0.022;
    this.headGroup.add(this.headRimMesh);

    // Face overlay plane
    const faceGeo = new THREE.PlaneGeometry(H * 0.96, H * 0.88);
    this.faceMat = new THREE.MeshBasicMaterial({
      map: getFaceTexture({}),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.faceMesh = new THREE.Mesh(faceGeo, this.faceMat);
    this.faceMesh.position.z = 0.04;
    this.headGroup.add(this.faceMesh);

    // Hair / Hat
    this._buildHairAndHat(rx, ry);

    // --- LIMBS (quadratic Bezier ribbons) ---
    this.limbs = {};
    this.hands = {};
    this.handSparks = {};
    this.feet = {};

    const limbNames = ['leftArm', 'rightArm', 'leftLeg', 'rightLeg'];
    const dotGeo = new THREE.CircleGeometry(H * 0.06, 16);
    const sparkGeo = new THREE.CircleGeometry(H * 0.018, 10);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const footGeo = new THREE.ShapeGeometry(createOvalShape(H * 0.09, H * 0.045, 16));

    for (const name of limbNames) {
      const geom = createRibbonGeometry(12);
      const mesh = new THREE.Mesh(geom, inkMat);
      mesh.position.z = name.includes('Arm') ? 0.015 : 0.005;
      mesh.castShadow = true;
      this.rigRoot.add(mesh);
      this.limbs[name] = mesh;

      if (name.includes('Arm')) {
        const hand = new THREE.Mesh(dotGeo, inkMat);
        hand.position.z = 0.018;
        hand.castShadow = true;
        this.rigRoot.add(hand);
        this.hands[name] = hand;

        // Signature 2px white highlight spark on dot-hand (Section 12.2)
        const spark = new THREE.Mesh(sparkGeo, sparkMat);
        spark.position.set(-H * 0.02, H * 0.02, 0.02);
        hand.add(spark);
        this.handSparks[name] = spark;
      } else {
        const foot = new THREE.Mesh(footGeo, inkMat);
        foot.position.z = 0.008;
        foot.castShadow = true;
        this.rigRoot.add(foot);
        this.feet[name] = foot;
      }
    }
  }

  _createHeadTexture(lightDirX = 1) {
    return createShapeTexture({
      width: 256,
      height: 256,
      drawFn: (ctx, w, h) => {
        ctx.fillStyle = '#fbfbf9';
        ctx.fillRect(0, 0, w, h);

        // Curved shading crescent (#d8d9e2, ~25% of head) on side away from key light
        ctx.save();
        const cx = w * 0.5;
        const cy = h * 0.5;
        const r = w * 0.52;
        const offset = lightDirX >= 0 ? w * 0.17 : -w * 0.17;
        ctx.fillStyle = '#d4d6e3';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
        const grad = ctx.createRadialGradient(cx + offset, cy - h * 0.12, r * 0.1, cx + offset, cy - h * 0.08, r * 0.92);
        grad.addColorStop(0.0, '#ffffff');
        grad.addColorStop(0.68, '#fbfbf9');
        grad.addColorStop(0.92, '#dfe1ec');
        grad.addColorStop(1.0, '#c7cada');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();

        // Soft specular highlight on the lit side
        const hx = lightDirX >= 0 ? w * 0.72 : w * 0.28;
        const hGrad = ctx.createRadialGradient(hx, h * 0.26, 2, hx, h * 0.26, w * 0.18);
        hGrad.addColorStop(0, 'rgba(255,255,255,0.9)');
        hGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = hGrad;
        ctx.fillRect(0, 0, w, h);
      }
    });
  }

  _createBodyTexture() {
    const base = new THREE.Color(this.color);
    const darker = base.clone().multiplyScalar(0.86);
    const baseHex = `#${base.getHexString()}`;
    const darkHex = `#${darker.getHexString()}`;

    return createShapeTexture({
      width: 256,
      height: 256,
      drawFn: (ctx, w, h) => {
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, baseHex);
        grad.addColorStop(1, darkHex);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Subtle left-side shading crescent
        const sGrad = ctx.createLinearGradient(0, 0, w * 0.35, 0);
        sGrad.addColorStop(0, 'rgba(20,16,30,0.16)');
        sGrad.addColorStop(1, 'rgba(20,16,30,0)');
        ctx.fillStyle = sGrad;
        ctx.fillRect(0, 0, w, h);

        // Outfit details in ink
        ctx.strokeStyle = '#231a17';
        ctx.fillStyle = '#231a17';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';

        // Collar V
        ctx.beginPath();
        ctx.moveTo(w * 0.38, h * 0.06);
        ctx.lineTo(w * 0.50, h * 0.19);
        ctx.lineTo(w * 0.62, h * 0.06);
        ctx.stroke();

        // 3 buttons
        for (let b = 0; b < 3; b++) {
          ctx.beginPath();
          ctx.arc(w * 0.50, h * (0.28 + b * 0.14), 5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Tie if requested
        if (this.extras.includes('tie')) {
          ctx.fillStyle = '#24305e';
          ctx.beginPath();
          ctx.moveTo(w * 0.47, h * 0.16);
          ctx.lineTo(w * 0.53, h * 0.16);
          ctx.lineTo(w * 0.55, h * 0.48);
          ctx.lineTo(w * 0.50, h * 0.56);
          ctx.lineTo(w * 0.45, h * 0.48);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Belt
        if (this.extras.includes('belt')) {
          ctx.fillStyle = '#231a17';
          ctx.fillRect(0, h * 0.72, w, h * 0.10);
          ctx.fillStyle = '#ffd84a';
          ctx.fillRect(w * 0.42, h * 0.71, w * 0.16, h * 0.12);
        }

        // Name tag
        if (this.nametag) {
          ctx.save();
          ctx.translate(w * 0.66, h * 0.28);
          ctx.rotate(-0.04);
          ctx.fillStyle = '#fbfbf9';
          ctx.strokeStyle = '#231a17';
          ctx.lineWidth = 4;
          ctx.fillRect(-52, -18, 104, 36);
          ctx.strokeRect(-52, -18, 104, 36);
          ctx.fillStyle = '#231a17';
          ctx.font = 'bold 20px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(this.nametag.slice(0, 8), 0, 1);
          ctx.restore();
        }

        // Badge
        if (this.extras.includes('badge')) {
          ctx.fillStyle = '#ffd84a';
          ctx.strokeStyle = '#231a17';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(w * 0.30, h * 0.28, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    });
  }

  _buildHairAndHat(rx, ry) {
    const H = this.H;
    const drawAccessory = (shape, colorHex, z = 0.035) => {
      const geo = new THREE.ShapeGeometry(shape, 20);
      const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide }));
      fill.position.z = z;
      const out = new THREE.Mesh(geo, this.inkMat);
      out.position.z = z - 0.003;
      out.scale.setScalar(1.07);
      this.headGroup.add(fill);
      this.headGroup.add(out);
    };

    if (this.hair === 'tuft-brown') {
      const s = new THREE.Shape();
      s.moveTo(-rx * 0.75, ry * 0.55);
      s.quadraticCurveTo(-rx * 0.55, ry * 1.15, -rx * 0.1, ry * 1.05);
      s.quadraticCurveTo(0, ry * 1.32, rx * 0.18, ry * 1.08);
      s.quadraticCurveTo(rx * 0.65, ry * 1.12, rx * 0.75, ry * 0.55);
      s.quadraticCurveTo(0, ry * 0.85, -rx * 0.75, ry * 0.55);
      drawAccessory(s, '#7a5230');
    } else if (this.hair === 'side-part-black') {
      const s = new THREE.Shape();
      s.moveTo(-rx * 0.92, ry * 0.25);
      s.quadraticCurveTo(-rx * 0.85, ry * 1.15, 0, ry * 1.10);
      s.quadraticCurveTo(rx * 0.85, ry * 1.12, rx * 0.92, ry * 0.28);
      s.quadraticCurveTo(rx * 0.3, ry * 0.65, -rx * 0.2, ry * 0.55);
      s.quadraticCurveTo(-rx * 0.65, ry * 0.62, -rx * 0.92, ry * 0.25);
      drawAccessory(s, '#332b28');
    } else if (this.hair === 'bun-pencil') {
      const s = new THREE.Shape();
      s.absarc(0, ry * 0.95, rx * 0.36, 0, Math.PI * 2);
      drawAccessory(s, '#6e4228', 0.032);
      const cap = createOvalShape(rx * 0.86, ry * 0.38, 24);
      const geo = new THREE.ShapeGeometry(cap, 24);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#6e4228', side: THREE.DoubleSide }));
      m.position.set(0, ry * 0.66, 0.034);
      this.headGroup.add(m);
    }

    if (this.hat === 'cap-police' || this.hat === 'cap-captain') {
      const s = new THREE.Shape();
      s.moveTo(-rx * 0.90, ry * 0.52);
      s.lineTo(-rx * 0.78, ry * 1.25);
      s.quadraticCurveTo(0, ry * 1.38, rx * 0.78, ry * 1.25);
      s.lineTo(rx * 0.90, ry * 0.52);
      s.closePath();
      drawAccessory(s, this.hat === 'cap-police' ? '#243a6e' : '#f4f4f6', 0.045);

      // Visor
      const v = new THREE.Shape();
      v.moveTo(-rx * 0.88, ry * 0.52);
      v.quadraticCurveTo(0, ry * 0.34, rx * 0.88, ry * 0.52);
      v.lineTo(rx * 0.88, ry * 0.62);
      v.lineTo(-rx * 0.88, ry * 0.62);
      drawAccessory(v, '#1a202c', 0.048);
    } else if (this.hat === 'beanie') {
      const s = new THREE.Shape();
      s.absarc(0, ry * 0.58, rx * 0.92, 0, Math.PI, false);
      s.closePath();
      drawAccessory(s, '#d9483b', 0.045);
    } else if (this.hat === 'hard-hat') {
      const s = new THREE.Shape();
      s.absarc(0, ry * 0.54, rx * 0.96, 0, Math.PI, false);
      s.lineTo(rx * 1.12, ry * 0.54);
      s.lineTo(-rx * 1.12, ry * 0.54);
      s.closePath();
      drawAccessory(s, '#f5c518', 0.046);
    } else if (this.hat === 'crown') {
      const s = new THREE.Shape();
      s.moveTo(-rx * 0.62, ry * 0.75);
      s.lineTo(-rx * 0.72, ry * 1.32);
      s.lineTo(-rx * 0.25, ry * 1.02);
      s.lineTo(0, ry * 1.42);
      s.lineTo(rx * 0.25, ry * 1.02);
      s.lineTo(rx * 0.72, ry * 1.32);
      s.lineTo(rx * 0.62, ry * 0.75);
      s.closePath();
      drawAccessory(s, '#ffd84a', 0.046);
    }

    // Optional headset extra
    if (this.extras.includes('headset')) {
      const band = new THREE.Shape();
      band.absarc(0, 0, rx * 1.02, 0.1, Math.PI - 0.1, false);
      band.absarc(0, 0, rx * 0.94, Math.PI - 0.1, 0.1, true);
      drawAccessory(band, '#333842', 0.046);
    }
  }

  _buildShadowSilhouette() {
    // Hidden duplicate silhouette mesh that casts a real 3D shadow on floor/walls
    this.shadowGroup = new THREE.Group();
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      colorWrite: false,
      depthWrite: false
    });

    const headShadow = new THREE.Mesh(this.headMesh.geometry, shadowMat);
    headShadow.castShadow = true;
    headShadow.position.copy(this.headGroup.position);
    this.shadowGroup.add(headShadow);
    this.headShadow = headShadow;

    const bodyShadow = new THREE.Mesh(this.bodyMesh.geometry, shadowMat);
    bodyShadow.castShadow = true;
    bodyShadow.position.copy(this.bodyGroup.position);
    this.shadowGroup.add(bodyShadow);
    this.bodyShadow = bodyShadow;

    this.rigRoot.add(this.shadowGroup);
  }

  /**
   * Updates character pose, face, screen-space stroke thickness, lighting tint, and rim light.
   */
  update({
    actorSpec,
    camera,
    localTime,
    globalTime,
    fps = 30,
    activeWord = null,
    keyLightPos = new THREE.Vector3(4, 8, 4),
    ambientTint = new THREE.Color(0xffffff),
    rimColor = null,
    rimStrength = 0
  }) {
    const H = this.H;
    const pos = actorSpec.pos || [0, 0, 0];
    this.group.position.set(pos[0], pos[1], pos[2]);
    if (actorSpec.scale) this.group.scale.setScalar(actorSpec.scale);
    else this.group.scale.setScalar(1);

    // Cylindrical billboard: rotate around world Y axis only to face camera
    const dx = camera.position.x - this.group.position.x;
    const dz = camera.position.z - this.group.position.z;
    this.group.rotation.set(0, Math.atan2(dx, dz), 0);

    // Evaluate deterministic rig
    const { rig, squash, face, sweatOffsetPx } = evaluateRig(actorSpec, {
      localTime,
      globalTime,
      fps,
      activeWord,
      charId: this.id
    });

    // Apply squash & stretch (volume preserved)
    const sy = squash;
    const sx = 1 / Math.sqrt(Math.max(0.5, squash));
    this.rigRoot.scale.set(sx, sy, 1);

    // Body & head transforms
    const baseBodyY = 1.48 * H;
    this.bodyGroup.position.set(rig.bodyOffset[0] * H, baseBodyY + rig.bodyOffset[1] * H, 0);
    this.bodyGroup.rotation.z = rig.bodyTilt;

    const baseHeadY = baseBodyY + this.bodyH * 0.5 + H * 0.37;
    this.headGroup.position.set(
      (rig.bodyOffset[0] + rig.headOffset[0]) * H,
      baseHeadY + (rig.bodyOffset[1] + rig.headOffset[1]) * H,
      0
    );
    this.headGroup.rotation.z = rig.bodyTilt * 0.5 + rig.headTilt;

    this.bodyShadow.position.copy(this.bodyGroup.position);
    this.bodyShadow.rotation.copy(this.bodyGroup.rotation);
    this.headShadow.position.copy(this.headGroup.position);
    this.headShadow.rotation.copy(this.headGroup.rotation);

    // Compute world units per screen pixel at character distance (at 1080 wide)
    const dist = Math.max(0.6, camera.position.distanceTo(this.group.position));
    const vFovRad = THREE.MathUtils.degToRad(camera.fov);
    const worldHeightAtDist = 2 * Math.tan(vFovRad / 2) * dist;
    const worldPerPx = worldHeightAtDist / 1920; // 1080x1920 vertical frame

    const outlinePx = clamp(8, 6, 10);
    const limbPx = 6.5;
    const outlineWorld = outlinePx * worldPerPx;
    const limbHalfWorld = (limbPx * 0.5) * worldPerPx;

    // Scale outlines in screen pixels
    this.headOutlineMesh.scale.set(
      (H * 0.5 + outlineWorld) / (H * 0.5),
      (H * 0.46 + outlineWorld) / (H * 0.46),
      1
    );
    this.bodyOutlineMesh.scale.set(
      (this.bodyW * 0.5 + outlineWorld) / (this.bodyW * 0.5),
      (this.bodyH * 0.5 + outlineWorld) / (this.bodyH * 0.5),
      1
    );

    // Update limbs
    for (const name of ['leftArm', 'rightArm', 'leftLeg', 'rightLeg']) {
      const l = rig[name];
      const r = [l.root[0] * H + rig.bodyOffset[0] * H, l.root[1] * H + rig.bodyOffset[1] * H];
      const c = [l.ctrl[0] * H + rig.bodyOffset[0] * H, l.ctrl[1] * H + rig.bodyOffset[1] * H];
      const e = [l.end[0] * H + rig.bodyOffset[0] * H, l.end[1] * H + rig.bodyOffset[1] * H];
      updateBezierRibbon(this.limbs[name].geometry, r, c, e, limbHalfWorld, 12);

      if (this.hands[name]) {
        this.hands[name].position.set(e[0], e[1], 0.018);
      }
      if (this.feet[name]) {
        const dir = name === 'leftLeg' ? -1 : 1;
        this.feet[name].position.set(e[0] + dir * H * 0.06, e[1], 0.008);
      }
    }

    // Update face texture
    this.faceMat.map = getFaceTexture({
      eyes: face.eyes,
      brows: face.brows,
      mouth: face.mouth,
      extras: face.extras,
      sweatOffsetPx
    });

    // Project key light direction into camera screen space to orient shading crescent
    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const toLight = keyLightPos.clone().sub(this.group.position).normalize();
    const screenLightX = toLight.dot(camRight);
    this.headMesh.scale.x = screenLightX >= 0 ? 1 : -1;

    // Scene light tinting (never drop below 65% brightness)
    const safeTint = new THREE.Color(
      clamp(ambientTint.r, 0.65, 1.15),
      clamp(ambientTint.g, 0.65, 1.15),
      clamp(ambientTint.b, 0.65, 1.15)
    );
    this.headMat.color.copy(safeTint);
    this.bodyMat.color.copy(safeTint);

    // Rim light stroke
    if (rimColor && rimStrength > 0) {
      this.rimMat.color.set(rimColor);
      this.rimMat.opacity = clamp(rimStrength, 0, 0.9);
      this.headRimMesh.scale.set(
        (H * 0.5 + outlineWorld * 1.4) / (H * 0.5),
        (H * 0.46 + outlineWorld * 1.4) / (H * 0.46),
        1
      );
      this.headRimMesh.position.y = -outlineWorld * 0.4;
    } else {
      this.rimMat.opacity = 0;
    }

    // Flip horizontally if facing left
    if (actorSpec.flipX) {
      this.rigRoot.scale.x *= -1;
    }
  }
}
