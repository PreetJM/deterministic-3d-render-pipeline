import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

const GradeVignetteGrainShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1.08 },
    uVignette: { value: 0.28 },
    uGrain: { value: 0.025 },
    uTime: { value: 0.0 },
    uWarmGain: { value: new THREE.Vector3(1.02, 1.0, 0.98) },
    uCoolLift: { value: new THREE.Vector3(0.0, 0.01, 0.02) }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uTime;
    uniform vec3 uWarmGain;
    uniform vec3 uCoolLift;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      // Split-tone lift / gain
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col + uCoolLift, col * uWarmGain, smoothstep(0.15, 0.85, luma));

      // Saturation
      vec3 gray = vec3(dot(col, vec3(0.2126, 0.7152, 0.0722)));
      col = mix(gray, col, uSaturation);

      // Vignette
      vec2 dist = vUv - 0.5;
      float vig = smoothstep(0.75, 0.22, length(dist));
      col *= mix(1.0 - uVignette, 1.0, vig);

      // Deterministic film grain (2-3%)
      float g = (hash12(vUv * 1080.0 + uTime * 37.0) - 0.5) * uGrain;
      col += g;

      gl_FragColor = vec4(max(col, 0.0), tex.a);
    }
  `
};

export function createPostPipeline(renderer, scene, camera, width = 1080, height = 1920) {
  const renderTarget = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    samples: 4
  });

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setSize(width, height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.42, 0.5, 1.05);
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(GradeVignetteGrainShader);
  composer.addPass(gradePass);

  const smaaPass = new SMAAPass();
  composer.addPass(smaaPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    composer,
    renderPass,
    bloomPass,
    gradePass,
    setSettings({ bloom = 0.42, grade = {}, time = 0 }) {
      bloomPass.strength = bloom;
      gradePass.uniforms.uSaturation.value = grade.saturation ?? 1.08;
      gradePass.uniforms.uVignette.value = grade.vignette ?? 0.28;
      gradePass.uniforms.uTime.value = time;
      if (grade.warmGain) gradePass.uniforms.uWarmGain.value.set(...grade.warmGain);
      if (grade.coolLift) gradePass.uniforms.uCoolLift.value.set(...grade.coolLift);
    },
    render() {
      composer.render();
    }
  };
}
