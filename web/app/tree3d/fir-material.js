/* What the needles look like. Each is lit by the four LEDs nearest to it, so every
 * bulb glows in the branches around it, and the rest of the tree catches the light
 * of the clusters (light.js).
 */
import * as THREE from '../../vendor/three/three.module.min.js';
import { FOLIAGE, LIGHTS, TONE } from './light.js';
import { TINT_SCALE } from './needles.js';

const VERTEX = `
  attribute vec4 tint; attribute vec4 near; attribute vec4 nearW;
  uniform vec3 uL[${LIGHTS}]; uniform vec3 uC[${LIGHTS}]; uniform sampler2D uLed;
  uniform float uLeds, uAmb, uK, uNear; varying vec3 vC;
  ${FOLIAGE}
  vec3 led(float i){ return texture2D(uLed, vec2((i + 0.5) / uLeds, 0.5)).rgb; }
  void main(){
    vec4 w = modelMatrix * vec4(position, 1.0);
    vec3 n = normalize(mat3(modelMatrix) * normal);
    float ao = tint.a;
    vec3 acc = vec3(0.0);
    for (int i = 0; i < ${LIGHTS}; i++) {
      vec3 d = uL[i] - w.xyz;
      float r2 = dot(d, d);
      acc += uC[i] * (0.55 + 0.45 * abs(dot(n, d * inversesqrt(r2)))) / (r2 + 0.05) * through(w.xyz, uL[i]);
    }
    vec3 nearL = led(near.x) * nearW.x + led(near.y) * nearW.y + led(near.z) * nearW.z + led(near.w) * nearW.w;
    vec3 around = uAmb * ao * vec3(1.0, 0.9, 0.78);
    vC = tint.rgb / ${TINT_SCALE}.0 * (around + uK * acc * (0.4 + 0.6 * ao) + uNear * nearL);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FRAGMENT = `
  uniform float uAlpha; varying vec3 vC; ${TONE}
  void main(){
    vec3 c = gl_FrontFacing ? vC : vC * vec3(1.1, 1.35, 1.5);
    gl_FragColor = vec4(tone(c), uAlpha);
  }`;

/** `light` is that of the view (light.js). Returns the material, setLeds(picture, count), the picture having
 * every LED's colour, and see(share): below 1 one looks through the fir. */
export function createFirMaterial(light) {
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      ...light.uniforms,
      uLed: { value: null },
      uLeds: { value: 1 },
      uK: { value: 0.0075 },
      uNear: { value: 0.008 },
      uAlpha: { value: 1 },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
  });
  return {
    material,
    setLeds(picture, count) {
      material.uniforms.uLed.value = picture;
      material.uniforms.uLeds.value = count;
    },
    see(share) {
      material.uniforms.uAlpha.value = share;
      material.transparent = share < 1;
      material.depthWrite = share >= 1;
      material.needsUpdate = true;
    },
  };
}
