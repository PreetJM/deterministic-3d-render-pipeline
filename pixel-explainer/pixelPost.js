import * as THREE from 'three';
import { WORKSHOP_PALETTE_HEX, hexToVec3Array } from './palette.js';

/**
 * True internal-resolution (270x480) Pixel-Art 3D post-processing shader:
 *  1) 1-internal-pixel dark outline (#0c0b22) from Depth + Normal Sobel edge detection
 *  2) 4x4 Bayer ordered dithering
 *  3) Exact WORKSHOP 26-colour palette quantisation
 *  4) Nearest-neighbour crisp rendering (ZERO anti-aliasing / smoothing)
 */
export function createPixelPipeline(renderer, width = 270, height = 480) {
  const colorRT = new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true
  });
  colorRT.depthTexture = new THREE.DepthTexture(width, height);
  colorRT.depthTexture.type = THREE.UnsignedIntType;
  colorRT.depthTexture.minFilter = THREE.NearestFilter;
  colorRT.depthTexture.magFilter = THREE.NearestFilter;

  const normalRT = new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType
  });

  const normalMat = new THREE.MeshNormalMaterial();
  const paletteVecs = hexToVec3Array(WORKSHOP_PALETTE_HEX).map((v) => new THREE.Vector3(v[0], v[1], v[2]));

  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const postMat = new THREE.ShaderMaterial({
    uniforms: {
      tColor: { value: colorRT.texture },
      tDepth: { value: colorRT.depthTexture },
      tNormal: { value: normalRT.texture },
      uRes: { value: new THREE.Vector2(width, height) },
      uNear: { value: 0.2 },
      uFar: { value: 30.0 },
      uPalette: { value: paletteVecs },
      uOutlineColor: { value: new THREE.Color('#0c0b22') },
      uDitherStrength: { value: 0.095 },
      uFlash: { value: 0.0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform sampler2D tNormal;
      uniform vec2 uRes;
      uniform float uNear;
      uniform float uFar;
      uniform vec3 uPalette[26];
      uniform vec3 uOutlineColor;
      uniform float uDitherStrength;
      uniform float uFlash;
      varying vec2 vUv;

      float linearDepth(vec2 uv) {
        float z = texture2D(tDepth, uv).r * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
      }

      float bayer4(vec2 p) {
        int x = int(mod(p.x, 4.0));
        int y = int(mod(p.y, 4.0));
        int idx = y * 4 + x;
        if (idx == 0) return 0.0 / 16.0;
        if (idx == 1) return 8.0 / 16.0;
        if (idx == 2) return 2.0 / 16.0;
        if (idx == 3) return 10.0 / 16.0;
        if (idx == 4) return 12.0 / 16.0;
        if (idx == 5) return 4.0 / 16.0;
        if (idx == 6) return 14.0 / 16.0;
        if (idx == 7) return 6.0 / 16.0;
        if (idx == 8) return 3.0 / 16.0;
        if (idx == 9) return 11.0 / 16.0;
        if (idx == 10) return 1.0 / 16.0;
        if (idx == 11) return 9.0 / 16.0;
        if (idx == 12) return 15.0 / 16.0;
        if (idx == 13) return 7.0 / 16.0;
        if (idx == 14) return 13.0 / 16.0;
        return 5.0 / 16.0;
      }

      vec3 quantisePalette(vec3 col, vec2 px) {
        float b = (bayer4(px) - 0.5) * uDitherStrength;
        vec3 target = clamp(col + b, 0.0, 1.0);
        vec3 best = uPalette[0];
        float bestDist = 999.0;
        for (int i = 0; i < 26; i++) {
          vec3 d = target - uPalette[i];
          // Perceptual weights so yellows, reds, blues stay crisp
          float dist = dot(d * vec3(1.15, 1.25, 0.95), d * vec3(1.15, 1.25, 0.95));
          if (dist < bestDist) {
            bestDist = dist;
            best = uPalette[i];
          }
        }
        return best;
      }

      void main() {
        vec2 texel = 1.0 / uRes;
        vec2 px = floor(vUv * uRes);
        vec2 uv = (px + 0.5) / uRes;

        vec4 base = texture2D(tColor, uv);
        float dC = linearDepth(uv);
        vec3 nC = texture2D(tNormal, uv).rgb;

        // 4-neighbour depth + normal edge detection for crisp 1px silhouettes & mechanical seams
        float dL = linearDepth(uv + vec2(-texel.x, 0.0));
        float dR = linearDepth(uv + vec2(texel.x, 0.0));
        float dU = linearDepth(uv + vec2(0.0, texel.y));
        float dD = linearDepth(uv + vec2(0.0, -texel.y));

        float depthEdge = max(max(abs(dC - dL), abs(dC - dR)), max(abs(dC - dU), abs(dC - dD)));
        float isSilhouette = step(0.18, depthEdge);

        vec3 nL = texture2D(tNormal, uv + vec2(-texel.x, 0.0)).rgb;
        vec3 nR = texture2D(tNormal, uv + vec2(texel.x, 0.0)).rgb;
        vec3 nU = texture2D(tNormal, uv + vec2(0.0, texel.y)).rgb;
        vec3 nD = texture2D(tNormal, uv + vec2(0.0, -texel.y)).rgb;

        float normEdge = max(
          max(length(nC - nL), length(nC - nR)),
          max(length(nC - nU), length(nC - nD))
        );
        // Only apply normal crease lines on foreground geometry (dC < 14.0), never on background glow rings
        float isCrease = step(0.42, normEdge) * step(dC, 14.0);

        // 1px rim highlight on top-left lit outer edges + bright toy-like gamma lift for vivid palette pop
        float rim = step(0.18, dL - dC) * step(dC, 16.0) * 0.16;

        vec3 col = pow(max(base.rgb, 0.0), vec3(0.82)) + rim;

        if (isSilhouette > 0.5 || isCrease > 0.5) {
          col = uOutlineColor;
        } else {
          col = quantisePalette(col, px);
        }

        // Flash white on REAL SPEED slam
        col = mix(col, vec3(0.99, 0.98, 0.94), clamp(uFlash, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
  postScene.add(quad);

  return {
    colorRT,
    normalRT,
    postMat,
    render(scene, camera, { flash = 0 } = {}) {
      postMat.uniforms.uNear.value = camera.near;
      postMat.uniforms.uFar.value = camera.far;
      postMat.uniforms.uFlash.value = flash;

      // 1. Render colour + depth
      renderer.setRenderTarget(colorRT);
      renderer.clear();
      renderer.render(scene, camera);

      // 2. Render normals (override material) — skip X-ray glass & wireframes so they keep crisp white lines
      const hiddenForNormals = [];
      scene.traverse((o) => {
        if (o.userData?.skipOutline && o.visible) {
          o.visible = false;
          hiddenForNormals.push(o);
        }
      });
      const prevBg = scene.background;
      scene.background = new THREE.Color(0x000000);
      scene.overrideMaterial = normalMat;
      renderer.setRenderTarget(normalRT);
      renderer.clear();
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
      scene.background = prevBg;
      for (const o of hiddenForNormals) o.visible = true;

      // 3. Render quantised + dithered + outlined pixel frame to default 270x480 WebGL canvas
      renderer.setRenderTarget(null);
      renderer.clear();
      renderer.render(postScene, postCam);
    }
  };
}
