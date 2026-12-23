/* The strings as the eye sees them: the wire, the bulbs, and the glare of a
 * bright point of light.
 */
import * as THREE from '../../vendor/three/three.module.min.js';

function picture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  return new THREE.CanvasTexture(canvas);
}
// A small hot core and thin sharp rays, not a foggy cloud. Drawn once, the
// same for every bulb.
const star = () =>
  picture(256, (g, S) => {
    g.translate(S / 2, S / 2);
    g.globalCompositeOperation = 'lighter';
    const ray = (angle, len, width, alpha) => {
      g.save();
      g.rotate(angle);
      const grad = g.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, `rgba(255,255,255,${alpha})`);
      grad.addColorStop(0.25, `rgba(255,255,255,${alpha * 0.35})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(0, -width);
      g.lineTo(len, 0);
      g.lineTo(0, width);
      g.closePath();
      g.fill();
      g.restore();
    };
    // Four long rays, a little off the axes, and four short faint ones between.
    for (let k = 0; k < 4; k++) ray(0.18 + (k * Math.PI) / 2, S / 2, 2.2, 0.9);
    for (let k = 0; k < 4; k++) ray(0.18 + Math.PI / 4 + (k * Math.PI) / 2, S * 0.22, 1.4, 0.45);
    const core = g.createRadialGradient(0, 0, 0, 0, 0, S * 0.09);
    core.addColorStop(0, 'rgba(255,255,255,1)');
    core.addColorStop(0.35, 'rgba(255,255,255,0.5)');
    core.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = core;
    g.fillRect(-S / 2, -S / 2, S, S);
  });
const dot = () =>
  picture(64, g => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.25, 'rgba(255,255,255,0.7)');
    r.addColorStop(0.55, 'rgba(255,255,255,0.08)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  });

// Points whose size is set per bulb (in metres at the bulb), added on top.
function layer(positions, colours, sizes, texture, scale, camera, depth) {
  const g = new THREE.BufferGeometry();
  const rays = !!depth;
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uScale: { value: scale },
      uPx: { value: 800 },
      uDepth: { value: depth || null },
      uTexel: { value: new THREE.Vector2(1, 1) },
      uNear: { value: camera.near },
      uFar: { value: camera.far },
    },
    vertexShader: `
      attribute vec3 color; attribute float size; uniform float uScale, uPx, uNear, uFar; uniform vec2 uTexel;
      uniform sampler2D uDepth; varying vec3 vC;
      float lin(float d){ return uNear * uFar / (uFar - d * (uFar - uNear)); }
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vec4 clip = projectionMatrix * mv;
        float vis = 1.0;
        ${
          rays
            ? `// How much of the bulb peeks out: a small ring of samples around it.
        vec2 uv = clip.xy / clip.w * 0.5 + 0.5; float z = -mv.z - 0.015; vis = 0.0;
        for (int k = 0; k < 9; k++) {
          float a = float(k) * 0.698, r = k == 0 ? 0.0 : 3.0;
          vis += step(z, lin(texture2D(uDepth, uv + vec2(cos(a), sin(a)) * r * uTexel).r));
        }
        vis /= 9.0;
        // Even a bulb just behind a twig sends a faint glint through.
        vis = 0.12 + 0.88 * sqrt(vis);`
            : ''
        }
        vC = color * vis;
        gl_PointSize = max(1.5, uScale * size * uPx / -mv.z); gl_Position = clip; }`,
    fragmentShader: `
      uniform sampler2D uMap; varying vec3 vC;
      void main(){ gl_FragColor = vec4(vC * texture2D(uMap, gl_PointCoord).rgb, 1.0); }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  // The rays are a glare in the eye: drawn over the branches in front.
  if (rays) m.depthTest = false;
  return new THREE.Points(g, m);
}

/** The strings of one tree. `strings` holds every LED's place, `depth` is the
 * depth picture of what stands in front of them. With `bare` there is no tree:
 * then the wire is easier to see. */
export function createBulbs(strings, camera, depth, { bare = false } = {}) {
  const leds = strings.flat();
  const n = leds.length;
  const object = new THREE.Group();
  // A small dark bulb at every LED, lit or not, and the wire from one to the next.
  object.add(
    new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(leds),
      new THREE.PointsMaterial({ color: 0x0a0a0a, size: 0.012, sizeAttenuation: true }),
    ),
  );
  const wire = new THREE.LineBasicMaterial({ color: bare ? 0x2c3a30 : 0x0d140c, transparent: true, opacity: 0.8 });
  for (const s of strings) object.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(s), wire));

  const places = new Float32Array(n * 3);
  leds.forEach((p, i) => p.toArray(places, i * 3));
  const coreColour = new Float32Array(n * 3);
  const rayColour = new Float32Array(n * 3);
  const raySize = new Float32Array(n);
  // A bright bulb burns white in the middle, like it does in the eye, with
  // sharp rays that grow with its brightness.
  const cores = layer(places, coreColour, new Float32Array(n).fill(1), dot(), 0.028, camera);
  const rays = layer(places, rayColour, raySize, star(), 0.22, camera, depth);
  object.add(cores, rays);

  return {
    object,
    places,

    /** Shows LED i in colour R, G, B, each 0..1. */
    set(i, R, G, B) {
      const o = i * 3;
      const m = Math.max(R, G, B);
      // How bright it looks: the eye lifts dim lights a lot, so a faint bulb
      // still shows as a small clear star. Same hue, seen brightness.
      const seen = m ** 0.45;
      const k = m > 0 ? seen / m : 0;
      const white = 0.35 * seen ** 3;
      coreColour[o] = R * k + white;
      coreColour[o + 1] = G * k + white;
      coreColour[o + 2] = B * k + white;
      // Rays grow with brightness: tiny on a faint bulb, long on a bright one.
      raySize[i] = 0.08 + 0.92 * seen ** 2.5;
      const ray = 0.3 + 0.45 * seen;
      for (let c = 0; c < 3; c++) rayColour[o + c] = coreColour[o + c] * ray;
    },
    changed() {
      cores.geometry.attributes.color.needsUpdate =
        rays.geometry.attributes.color.needsUpdate =
        rays.geometry.attributes.size.needsUpdate =
          true;
    },
    /** Point sizes are in pixels: `pixels` per metre at one metre keeps the bulbs the same size in the room. */
    resize(pixels, depthWidth, depthHeight) {
      for (const l of [cores, rays]) l.material.uniforms.uPx.value = pixels;
      rays.material.uniforms.uTexel.value.set(1 / depthWidth, 1 / depthHeight);
    },
    dispose() {
      object.traverse(o => {
        o.geometry?.dispose();
        o.material?.uniforms?.uMap.value.dispose();
        o.material?.dispose();
      });
    },
  };
}
