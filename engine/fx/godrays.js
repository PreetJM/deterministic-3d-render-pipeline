import * as THREE from 'three';

/**
 * Volumetric god-ray shaft cone with additive noise-scrolled shader (12-20% opacity).
 */
export function createGodRays({
  position = [1.8, 3.2, -1.5],
  target = [-0.4, 0.2, 0.4],
  radiusTop = 0.45,
  radiusBottom = 1.9,
  length = 5.2,
  color = 0xfff1dc,
  opacity = 0.16
} = {}) {
  const geom = new THREE.CylinderGeometry(radiusTop, radiusBottom, length, 24, 1, true);
  geom.translate(0, -length * 0.5, 0);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uTime: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;

      void main() {
        float fadeY = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.2, vUv.y);
        float streak = 0.65 + 0.35 * sin(vUv.x * 25.1327 + uTime * 0.9) * cos(vUv.x * 12.566 - uTime * 0.5);
        float fresnel = pow(abs(dot(normalize(vNormal), normalize(vViewPos))), 1.4);
        float alpha = uOpacity * fadeY * streak * fresnel;
        gl_FragColor = vec4(uColor, alpha);
      }
    `
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(...position);
  const dir = new THREE.Vector3(...target).sub(mesh.position).normalize();
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);

  return {
    mesh,
    update(localTime) {
      mat.uniforms.uTime.value = localTime;
    }
  };
}
