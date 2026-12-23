/* How the LEDs light the room and the tree.
 *
 * Every lit surface is lit by the LEDs, summed in clusters of a few
 * neighbouring LEDs, falling off with distance. The room is dark: a lamp
 * switched off, only the tree lights it.
 */
import * as THREE from '../../vendor/three/three.module.min.js';

/** The most clusters the shaders add up. More would be slower and look the same. */
export const LIGHTS = 50;

// Light adds up linearly; the screen gets a soft film-like curve, so the
// dark stays dark and bright light does not clip hard.
export const TONE = `vec3 tone(vec3 c){ return pow(1.0 - exp(-c), vec3(1.0 / 2.2)); }`;

// Light going through the tree loses some of itself in every branch on the
// way. The foliage is a cone: densest in the outer shell where the twigs
// are, thin near the trunk, with patchy gaps. Light from a cluster to a spot
// is weakened by how much foliage lies between them (three samples on the
// way), so the inside of the tree and its far side stay in shadow.
export const FOLIAGE = `
  uniform float uR0, uTop, uBase, uSize, uCx, uCz, uOcc;
  float gaps(vec3 q){
    float across = sin(q.x * 31.0 + sin(q.y * 23.0)) * sin(q.z * 29.0 + sin(q.x * 17.0));
    return 0.55 + 0.45 * across * sin(q.y * 37.0 + q.z * 11.0);
  }
  float leafy(vec3 q){
    float y = (q.y - uBase) / uSize, R = uSize * max(0.03, uR0 * (1.0 - (y - 0.22) / (uTop - 0.18)));
    float u = length(q.xz - vec2(uCx, uCz)) / R;
    float inTree = step(0.25, y) * step(y, uTop);
    return inTree * smoothstep(1.1, 0.85, u) * (0.3 + 0.7 * smoothstep(0.15, 0.75, u)) * gaps(q);
  }
  float through(vec3 from, vec3 to){
    vec3 d = to - from;
    float f = leafy(from + d * 0.2) + leafy(from + d * 0.45) + leafy(from + d * 0.7);
    return exp(-uOcc * f * length(d) / 3.0);
  }`;

/** The light of one 3D view: the clusters and the tree's shape, shared by all its materials. */
export function createLight() {
  const positions = Array.from({ length: LIGHTS }, () => new THREE.Vector3());
  const colours = Array.from({ length: LIGHTS }, () => new THREE.Vector3());
  const uniforms = {
    uL: { value: positions },
    uC: { value: colours },
    uAmb: { value: 0.006 },
    uR0: { value: 1 },
    uTop: { value: 1 },
    uBase: { value: 0 },
    uSize: { value: 1 },
    uCx: { value: 0 },
    uCz: { value: 0 },
    uOcc: { value: 9 },
  };
  let clusters = [];
  let power = 1;

  return {
    uniforms,

    /** Takes a new tree: its shape, and where its LEDs are, string by string. It
     * stands `base` metres above the floor; without needles nothing keeps the light back. */
    setTree({ top, radius, size, center }, strings, { base = 0, needles = true } = {}) {
      uniforms.uTop.value = top / size;
      uniforms.uSize.value = size;
      uniforms.uBase.value = base;
      uniforms.uOcc.value = needles ? 9 / size : 0;
      uniforms.uR0.value = radius / size;
      uniforms.uCx.value = center.x;
      uniforms.uCz.value = center.z;
      // Neighbouring LEDs of the same string make a cluster, as many as fit.
      const total = strings.reduce((n, s) => n + s.length, 0);
      const runs = strings.length <= LIGHTS ? strings : [strings.flat()];
      let per = Math.max(1, Math.floor(total / LIGHTS));
      while (runs.reduce((n, s) => n + Math.ceil(s.length / per), 0) > LIGHTS) per++;
      clusters = [];
      let first = 0;
      for (const run of runs) {
        for (let at = 0; at < run.length; at += per)
          clusters.push({ from: first + at, to: first + Math.min(run.length, at + per) });
        first += run.length;
      }
      const all = strings.flat();
      clusters.forEach(({ from, to }, c) => {
        positions[c].set(0, 0, 0);
        for (let i = from; i < to; i++) positions[c].add(all[i]);
        positions[c].multiplyScalar(1 / (to - from));
        positions[c].y += base;
      });
      colours.forEach(c => c.set(0, 0, 0));
      // Eyes get used to a small string's dimmer light, so it still lights the room.
      power = Math.min(3, Math.max(1, Math.sqrt(400 / Math.max(1, total))));
    },

    /** Takes the LEDs' colours, 0..1, three numbers for each. */
    shine(lit) {
      clusters.forEach(({ from, to }, c) => {
        let r = 0;
        let g = 0;
        let b = 0;
        for (let i = from; i < to; i++) {
          r += lit[i * 3];
          g += lit[i * 3 + 1];
          b += lit[i * 3 + 2];
        }
        colours[c].set(r * power, g * power, b * power);
      });
    },

    /** A solid surface lit by the clusters; `shaded` ones stand among the branches. */
    material(gain, wrap, shaded = false) {
      return new THREE.ShaderMaterial({
        uniforms: { ...uniforms, uK: { value: gain }, uWrap: { value: wrap } },
        vertexShader: `
          attribute vec3 tint; varying vec3 vW; varying vec3 vN; varying vec3 vC;
          void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
            vN = normalize(mat3(modelMatrix) * normal); vC = tint;
            gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `
          uniform vec3 uL[${LIGHTS}]; uniform vec3 uC[${LIGHTS}];
          uniform float uAmb, uK, uWrap; varying vec3 vW; varying vec3 vN; varying vec3 vC;
          ${TONE} ${shaded ? FOLIAGE : ''}
          void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
            vec3 acc = vec3(0.0);
            for (int i = 0; i < ${LIGHTS}; i++) { vec3 d = uL[i] - vW; float r2 = dot(d, d);
              float ndl = uWrap + (1.0 - uWrap) * max(dot(n, d * inversesqrt(r2)), 0.0);
              acc += uC[i] * ndl / (r2 + 0.03)${shaded ? ' * through(vW, uL[i])' : ''}; }
            gl_FragColor = vec4(tone(vC * (uAmb * vec3(1.0, 0.9, 0.78) + uK * acc)), 1.0); }`,
      });
    },
  };
}
